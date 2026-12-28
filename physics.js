// Pool physics. Units: metres, seconds, radians. No rendering in here.
// Table lies in x (length) / y (width), z is up. The origin is the centre of the cloth.
const G = 9.81;
export const DT = 1 / 2000;

export const UK = {
  name: 'UK pub', L: 1.83, W: 0.915,
  ballR: 0.0254, cueR: 0.0238,          // 2 inch balls, 1 7/8 inch cue ball
  cornerMouth: 0.086, middleMouth: 0.090,
  jaw: 0.022,                            // radius of the rounded jaws
  cornerAngle: 40, middleAngle: 76,      // how the jaws turn into the pocket, degrees
  holeR: 0.045, cornerBack: 0.030, middleBack: 0.047,
  depth: 0.030, nose: 0.032              // cushion depth behind the jaw, height of the cushion nose
};

export const FEEL = { slide: 0.2, roll: 0.0095, spin: 10.9, ballE: 0.95, cushE: 0.80, cushMu: 0.25 };

const rad = d => d * Math.PI / 180;

// Each cushion is a convex core polygon. The real edge is that core grown by the jaw radius,
// which gives true rounded jaws and makes collision a single nearest-point test.
export function buildTable(spec, pocketScale = 1) {
  const { L, W, jaw: j, depth: d } = spec, hl = L / 2, hw = W / 2;
  const g = (spec.cornerMouth * pocketScale + 2 * j) / Math.SQRT2 - j;
  const m = spec.middleMouth * pocketScale / 2 + j;
  const ca = 1 / Math.tan(rad(spec.cornerAngle)), ma = 1 / Math.tan(rad(spec.middleAngle));
  const cush = [];
  const add = pts => {
    let a = 0;
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; });
    cush.push(a > 0 ? pts : pts.reverse());
  };
  for (const s of [-1, 1]) {
    const y = s * (hw + j), yb = s * (hw + j + d);
    for (const t of [-1, 1])
      add([[t * m, y], [t * (hl - g), y], [t * (hl - g + d * ca), yb], [t * (m - d * ma), yb]]);
    const x = s * (hl + j), xb = s * (hl + j + d);
    add([[x, -(hw - g)], [x, hw - g], [xb, hw - g + d * ca], [xb, -(hw - g + d * ca)]]);
  }
  const holes = [], c = spec.cornerBack;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) holes.push({ x: sx * (hl + c), y: sy * (hw + c), r: spec.holeR });
  for (const sy of [-1, 1]) holes.push({ x: 0, y: sy * (hw + spec.middleBack), r: spec.holeR });
  return { spec, cush, holes, jaw: j };
}

export function makeBall(id, kind, x, y, r) {
  return { id, kind, x, y, z: 0, r, m: (r / 0.0254) ** 3, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, on: true, fall: null };
}

export class World {
  constructor(table, feel, balls) { this.table = table; this.feel = feel; this.balls = balls; this.events = []; }
  clone() { return new World(this.table, this.feel, this.balls.map(b => ({ ...b }))); }
  moving() { return this.balls.some(b => b.fall || (b.on && isMoving(b))); }

  // dir: aim angle. speed: m/s for a centre hit. side/vert: tip offset as a fraction of the ball radius.
  // el: cue elevation. Hitting down with side tilts the spin axis along the shot, which is what makes a ball swerve.
  strike(b, dir, speed, side, vert, el = 0) {
    const dx = Math.cos(dir), dy = Math.sin(dir), ce = Math.cos(el), se = Math.sin(el);
    const v = speed * 1.3 / (1.3 + 2.5 * (side * side + vert * vert));
    const k = 2.5 * v / b.r;
    b.vx = v * ce * dx; b.vy = v * ce * dy;
    b.wx = k * (side * se * dx - vert * dy); b.wy = k * (side * se * dy + vert * dx); b.wz = k * side * ce;
  }

  step() {
    const B = this.balls, n = B.length;
    let any = false;
    for (const b of B) {
      if (b.fall) { this.drop(b); any = true; }
      else if (b.on && isMoving(b)) { this.move(b); any = true; }
    }
    if (!any) return false;
    for (let it = 0; it < 12; it++) {
      let hit = false;
      for (let i = 0; i < n; i++) {
        const a = B[i]; if (!a.on) continue;
        const am = isMoving(a);
        for (let j = i + 1; j < n; j++) {
          const c = B[j]; if (!c.on || !(am || isMoving(c))) continue;
          const dx = c.x - a.x, dy = c.y - a.y, s = a.r + c.r;
          if (dx * dx + dy * dy < s * s && this.ballBall(a, c)) hit = true;
        }
        if (am && this.cushion(a)) hit = true;
      }
      if (!hit) break;
    }
    for (const b of B) if (b.on && isMoving(b)) for (const h of this.table.holes) {
      if ((b.x - h.x) ** 2 + (b.y - h.y) ** 2 < h.r * h.r) {
        b.on = false; b.fall = h; b.vz = 0;
        this.events.push({ t: 'pot', b, v: Math.hypot(b.vx, b.vy) });
        break;
      }
    }
    return true;
  }

  // Cloth friction: slide until the contact point stops slipping, then roll.
  move(b) {
    const f = this.feel, ux = b.vx - b.r * b.wy, uy = b.vy + b.r * b.wx, u = Math.hypot(ux, uy);
    const dv = f.slide * G * DT;
    const x0 = b.vx, y0 = b.vy;
    if (u > 3.5 * dv) {
      const ax = -dv * ux / u, ay = -dv * uy / u, k = 2.5 / b.r;
      b.vx += ax; b.vy += ay; b.wx += k * ay; b.wy -= k * ax;
    } else {
      b.vx -= ux * 2 / 7; b.vy -= uy * 2 / 7;
      const v = Math.hypot(b.vx, b.vy), d = f.roll * G * DT;
      if (v <= d) b.vx = b.vy = 0; else { b.vx *= 1 - d / v; b.vy *= 1 - d / v; }
      b.wx = -b.vy / b.r; b.wy = b.vx / b.r;
    }
    const s = f.spin * DT;
    b.wz = Math.abs(b.wz) <= s ? 0 : b.wz - Math.sign(b.wz) * s;
    b.x += (x0 + b.vx) / 2 * DT; b.y += (y0 + b.vy) / 2 * DT;
  }

  ballBall(a, b) {
    let dx = b.x - a.x, dy = b.y - a.y;
    const rx = b.vx - a.vx, ry = b.vy - a.vy, s = a.r + b.r;
    if (dx * rx + dy * ry >= 0) {                      // already parting: only fix overlap
      const d = Math.hypot(dx, dy) || 1e-9, o = (s - d) / 2 + 1e-9;
      if (o > 1e-7) { dx /= d; dy /= d; a.x -= dx * o; a.y -= dy * o; b.x += dx * o; b.y += dy * o; }
      return false;
    }
    // Rewind to the exact moment of contact so the contact angle is right at any speed.
    const A = rx * rx + ry * ry, H = dx * rx + dy * ry, C = dx * dx + dy * dy - s * s;
    const t = Math.min(DT, (H + Math.sqrt(Math.max(0, H * H - A * C))) / A);
    const back = Math.max(0, t);
    a.x -= a.vx * back; a.y -= a.vy * back; b.x -= b.vx * back; b.y -= b.vy * back;
    dx = b.x - a.x; dy = b.y - a.y;
    const d = Math.hypot(dx, dy), nx = dx / d, ny = dy / d, tx = -ny, ty = nx;
    const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (vn > 0) {
      const inv = 1 / a.m + 1 / b.m, jn = (1 + this.feel.ballE) * vn / inv;
      // Surface slip at the contact: this is what gives throw and spin transfer.
      const st = (a.vx - b.vx) * tx + (a.vy - b.vy) * ty + a.wz * a.r + b.wz * b.r;
      const sz = -(a.wx * a.r + b.wx * b.r) * -ny - (a.wy * a.r + b.wy * b.r) * nx;
      const sl = Math.hypot(st, sz);
      const mu = 0.00995 + 0.108 * Math.exp(-1.088 * sl);
      const jt = sl > 1e-9 ? Math.min(mu * jn, sl / (3.5 * inv)) / sl : 0;
      const pt = -jt * st, pz = -jt * sz;              // friction impulse on a
      a.vx += (-jn * nx + pt * tx) / a.m; a.vy += (-jn * ny + pt * ty) / a.m;
      b.vx += (jn * nx - pt * tx) / b.m; b.vy += (jn * ny - pt * ty) / b.m;
      for (const q of [a, b]) {
        const k = 2.5 / (q.m * q.r);                   // same torque sense on both balls
        q.wx += k * ny * pz; q.wy -= k * nx * pz; q.wz += k * pt;
      }
      this.events.push({ t: 'ball', a, b, v: vn });
    }
    a.x += a.vx * back; a.y += a.vy * back; b.x += b.vx * back; b.y += b.vy * back;
    return true;
  }

  cushion(b) {
    const { cush, jaw, spec } = this.table, R = b.r + jaw;
    if (Math.abs(b.x) < spec.L / 2 - b.r && Math.abs(b.y) < spec.W / 2 - b.r) return false;
    for (const p of cush) {
      let best = 1e9, qx = 0, qy = 0;
      for (let i = 0; i < p.length; i++) {
        const a = p[i], c = p[(i + 1) % p.length], ex = c[0] - a[0], ey = c[1] - a[1];
        const t = Math.max(0, Math.min(1, ((b.x - a[0]) * ex + (b.y - a[1]) * ey) / (ex * ex + ey * ey)));
        const x = a[0] + t * ex, y = a[1] + t * ey, d = (b.x - x) ** 2 + (b.y - y) ** 2;
        if (d < best) { best = d; qx = x; qy = y; }
      }
      const d = Math.sqrt(best);
      if (d >= R || d < 1e-6) continue;
      const nx = (qx - b.x) / d, ny = (qy - b.y) / d;  // towards the cushion
      const vn = b.vx * nx + b.vy * ny;
      if (vn <= 0) { b.x -= nx * (R - d + 1e-9); b.y -= ny * (R - d + 1e-9); continue; }
      const back = Math.min(DT, (R - d) / vn);
      b.x -= b.vx * back; b.y -= b.vy * back;
      const tx = -ny, ty = nx, sn = (spec.nose - b.r) / b.r, cs = Math.sqrt(1 - sn * sn);
      const e = Math.max(0.5, this.feel.cushE - 0.045 * vn), jn = (1 + e) * vn;   // per unit mass
      // Spin along the contact axes: about vertical, about the rail, and about the normal.
      const wt = b.wx * tx + b.wy * ty, wn = b.wx * nx + b.wy * ny;
      const st = b.vx * tx + b.vy * ty + b.r * (b.wz * cs - wn * sn);
      const sk = -vn * sn - b.r * wt;
      const sl = Math.hypot(st, sk);
      const j = sl > 1e-9 ? Math.min(this.feel.cushMu * jn, sl * 2 / 7) / sl : 0;
      const pt = -j * st, pk = -j * sk, k = 2.5 / b.r;
      const dn = -jn - pk * sn;
      b.vx += dn * nx + pt * tx; b.vy += dn * ny + pt * ty;
      const dwn = -k * sn * pt, dwt = -k * pk;
      b.wx += dwn * nx + dwt * tx; b.wy += dwn * ny + dwt * ty; b.wz += k * cs * pt;
      b.x += b.vx * back; b.y += b.vy * back;
      this.events.push({ t: 'cush', b, v: vn });
      return true;
    }
    return false;
  }

  drop(b) {
    const h = b.fall;
    b.vz -= G * DT; b.z += b.vz * DT; b.x += b.vx * DT; b.y += b.vy * DT;
    const dx = b.x - h.x, dy = b.y - h.y, d = Math.hypot(dx, dy), lim = h.r - b.r * 0.9;
    if (d > lim && b.vx * dx + b.vy * dy > 0) {        // rattles down the back of the pocket
      const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
      b.vx = (b.vx - 1.35 * vn * nx) * 0.8; b.vy = (b.vy - 1.35 * vn * ny) * 0.8;
    }
    if (b.z < -0.16) { b.fall = null; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; this.events.push({ t: 'down', b }); }
  }
}

export function isMoving(b) { return b.vx !== 0 || b.vy !== 0 || b.wz !== 0 || b.wx !== 0 || b.wy !== 0; }
