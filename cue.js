// Everything about the cue that isn't drawing: how high it must be raised, power, chalk and miscues.
export const TIP = 0.5;                                   // furthest the tip can strike from centre, in ball radii
export const speedOf = p => 0.12 + 7.2 * Math.pow(p, 1.85);
export const powerFor = v => Math.pow(Math.max(0, (v - 0.12) / 7.2), 1 / 1.85);

// ---- Chalk. 1 is freshly chalked, 0 is bare leather. Centre-ball hits are safe at any level.
export const safeRadius = chalk => 0.14 + (TIP - 0.14) * Math.min(1, chalk / 0.45);
export const chalkWear = (off, p) => 0.045 + 0.16 * (off / TIP) * (0.6 + 0.6 * p);
export function miscueRisk(off, chalk) {
  const over = off - safeRadius(chalk);
  return over <= 0.004 ? 0 : Math.min(0.95, 0.25 + over / 0.2 * 0.7);
}

// ---- Raise the butt until the cue clears cushions, rails and other balls
const CUSH_TOP = 0.036, RAIL_TOP = 0.045, REACH = 1.4;
const rad = d => 0.0052 + 0.0066 * d;
export function cueAngle(world, aim, spin, min = 0.07) {
  const spec = world.table.spec, HL = spec.L / 2, HW = spec.W / 2, RAIL = spec.jaw + spec.depth, EDGE = RAIL + 0.09;
  const c = world.balls[0], dx = -Math.cos(aim), dy = -Math.sin(aim);
  const x0 = c.x + dy * spin.x * c.r, y0 = c.y - dx * spin.x * c.r, base = c.r * (1 + spin.y);
  let el = min;
  const clear = (d, top) => { d = Math.max(d, 0.004); for (let i = 0; i < 3; i++) el = Math.max(el, Math.atan((top + (rad(d) + 0.003) / Math.cos(el) - base) / d)); };
  for (let d = 0.004; d < REACH; d += 0.004) {
    const out = Math.max(Math.abs(x0 + dx * d) - HL, Math.abs(y0 + dy * d) - HW) + rad(d);
    if (out > EDGE + 0.02) break;
    if (out > RAIL) clear(d, RAIL_TOP); else if (out > 0) clear(d, CUSH_TOP);
  }
  for (const b of world.balls) if (b !== c && b.on) {
    const rx = b.x - x0, ry = b.y - y0, d = rx * dx + ry * dy, side = Math.abs(rx * dy - ry * dx), r = b.r + 0.002;
    if (d > 0 && d < REACH && side < r + rad(d)) clear(d - b.r * 0.4, b.r + Math.sqrt(Math.max(0, r * r - Math.max(0, side - rad(d)) ** 2)));
  }
  return Math.min(el, 1.15);
}
