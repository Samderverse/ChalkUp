// The computer players. They line up shots with the real physics, then miss by a human amount.
import { World, isMoving } from './physics.js';
import { cueAngle } from './cue.js';
import { judge, targets, wants } from './rules.js';

// err: aiming wobble (radians). tries: shots considered. pos: how much they think about the next ball. pace: how hard they hit.
export const REGULARS = [
  { id: 'dan', name: 'Dizzy Dan', note: 'Two pints in. Sees three of every ball.', err: 0.018, tries: 5, pos: 0, pace: 1.15, chalk: '#d8527c',
    say: { pot: ['Which one did I aim at?', 'Meant that. Probably.'], miss: ['Table’s moving again.', 'Who moved that pocket?'], foul: ['That’s allowed, isn’t it?'], win: ['Did I win? I won!'], lose: ['Same again tomorrow?'], start: ['Am I on spots?'] } },
  { id: 'kev', name: 'Big Kev', note: 'Hits everything as hard as he can.', err: 0.0105, tries: 9, pos: 0.1, pace: 2, chalk: '#d2452f',
    say: { pot: ['Get in!', 'Power and precision. Mostly power.'], miss: ['Not enough welly.', 'Pocket spat it out.'], foul: ['Cushion’s dodgy.'], win: ['And that’s how it’s done.'], lose: ['I had you there.'], start: ['Stand back.'] } },
  { id: 'mo', name: 'Maureen', note: 'Never rushes. Never gives you a thing.', err: 0.0070, tries: 14, pos: 0.7, pace: 0.85, chalk: '#6f58c9',
    say: { pot: ['Lovely.', 'That’ll do nicely.'], miss: ['Oh, that’s a shame.', 'I’ll leave you there, love.'], foul: ['Well, that’s not like me.'], win: ['Yours is a lemonade, is it?'], lose: ['Well played, love.'], start: ['Take your time, love.'] } },
  { id: 'len', name: 'Lenny Two Shots', note: 'Knows every rule. Quotes most of them.', err: 0.0045, tries: 20, pos: 1, pace: 1, chalk: '#2f9a6a',
    say: { pot: ['Textbook.', 'Watch and learn.'], miss: ['Kicked. Did you see it kick?', 'Cloth wants a brush.'], foul: ['I’ll allow it.'], win: ['Rules are rules.'], lose: ['I’d like that checked.'], start: ['Two shots carry. Not on the black.'] } },
  { id: 'gov', name: 'The Landlord', note: 'His pub, his table, his cue. Good luck.', err: 0.0024, tries: 28, pos: 1.2, pace: 1, chalk: '#c79a2e',
    say: { pot: ['Mm-hm.', 'Every time.'], miss: ['Hm. Rare.', 'Enjoy it.'], foul: ['We won’t speak of that.'], win: ['Drink up.'], lose: ['Next one’s on the house.'], start: ['Mind the cloth.'] } }
];

const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

function blocked(balls, x0, y0, x1, y1, r, skip) {
  const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy;
  for (const b of balls) {
    if (!b.on || skip.includes(b)) continue;
    const t = Math.max(0, Math.min(1, ((b.x - x0) * dx + (b.y - y0) * dy) / L));
    if ((b.x - x0 - t * dx) ** 2 + (b.y - y0 - t * dy) ** 2 < (r + b.r - 0.0005) ** 2) return true;
  }
  return false;
}
// Every direct pot that's on from a given cue ball position, easiest first
export function pots(world, kinds, cx = world.balls[0].x, cy = world.balls[0].y) {
  const B = world.balls, c = B[0], HW = world.table.spec.W / 2, out = [];
  for (const b of B) {
    if (!b.on || b === c || !kinds.includes(b.kind)) continue;
    for (const h of world.table.holes) {
      const mid = h.x === 0, px = h.x, py = mid ? Math.sign(h.y) * (HW + 0.012) : h.y;
      const dx = px - b.x, dy = py - b.y, dp = Math.hypot(dx, dy), ux = dx / dp, uy = dy / dp;
      if (mid && Math.abs(uy) < 0.6) continue;
      const gx = b.x - ux * (b.r + c.r), gy = b.y - uy * (b.r + c.r), ax = gx - cx, ay = gy - cy, dc = Math.hypot(ax, ay);
      if (dc < 1e-4) continue;
      const cut = (ax * ux + ay * uy) / dc;
      if (cut < 0.2) continue;
      if (blocked(B, b.x, b.y, px - ux * 0.03, py - uy * 0.03, b.r, [b, c]) || blocked(B, cx, cy, gx, gy, c.r, [b, c])) continue;
      out.push({ b, ux, uy, dc, dp, cut, aim: Math.atan2(ay, ax), ease: Math.pow(cut, 1.3) * (mid ? Math.abs(uy) : 1) / (1 + 0.9 * dc + 1.5 * dp) });
    }
  }
  return out.sort((p, q) => q.ease - p.ease);
}
// Correct the aim for throw and spin by playing just the two balls until they meet
function tune(world, s, speed, vert) {
  let aim = s.aim; const want = Math.atan2(s.uy, s.ux);
  for (let k = 0; k < 4; k++) {
    const w = new World(world.table, world.feel, [{ ...world.balls[0] }, { ...s.b }]);
    w.strike(w.balls[0], aim, speed, 0, vert, cueAngle(world, aim, { x: 0, y: vert }));
    for (let i = 0; i < 6000 && !w.events.length; i++) if (!w.step()) break;
    if (!w.events.some(e => e.t === 'ball')) return s.aim;
    const o = w.balls[1], e = wrap(want - Math.atan2(o.vy, o.vx));
    if (Math.abs(e) < 0.002) break;
    aim -= e * (s.b.r + w.balls[0].r) * Math.max(0.3, s.cut) / s.dc * 0.9;
  }
  return aim;
}
// Play a shot out in full on a copy of the table
export function playOut(world, a) {
  const w = world.clone(), c = w.balls[0], shot = { first: null, potted: [], cueIn: false };
  w.events = [];
  w.strike(c, a.aim, a.speed, 0, a.vert, cueAngle(world, a.aim, { x: 0, y: a.vert }));
  for (let i = 0; i < 24000; i++) { if (!w.step()) break; if (i > 9000 && w.balls.every(b => !b.on || Math.hypot(b.vx, b.vy) < 0.05)) break; }
  readShot(w.events, c, shot);
  return { w, shot };
}
export function readShot(events, cue, shot) {
  for (const e of events) {
    if (e.t === 'ball' && !shot.first && (e.a === cue || e.b === cue)) shot.first = (e.a === cue ? e.b : e.a).kind;
    if (e.t === 'pot') { if (e.b === cue) shot.cueIn = true; else shot.potted.push(e.b.kind); }
  }
  return shot;
}
function score(world, frame, a, who) {
  const { w, shot } = playOut(world, a), f = { ...frame, colour: [...frame.colour] }, me = frame.turn, r = judge(f, shot, w.balls);
  if (r.rerack) return -50;
  if (f.over) return f.winner === me ? 1000 : -1000;
  const next = shot.cueIn ? 0.6 : pots(w, wants(f, w.balls))[0]?.ease || 0;
  if (r.foul) return -300 - 80 * next;
  return f.turn === me ? 120 + 40 * r.pots + 160 * who.pos * next : 20 - 130 * Math.max(0.3, who.pos) * next;
}

// Runs a slice at a time so the game never freezes: yields between shots, returns the choice.
export function* think(world, frame, who) {
  world = world.clone();
  const c = world.balls[0], spec = world.table.spec, line = -spec.L / 2 + spec.L / 5;
  const hit = targets(frame, world.balls), want = wants(frame, world.balls);
  let place = null;
  if (frame.isBreak) {
    place = { x: line - 0.05, y: (Math.random() < 0.5 ? -1 : 1) * (0.1 + Math.random() * 0.12) };
    const apex = world.balls.filter(b => b !== c).sort((p, q) => p.x - q.x)[0];
    return { place, aim: Math.atan2(apex.y - place.y, apex.x - place.x) + gauss() * who.err * 0.3, speed: Math.min(7.2, 5.6 + who.pace * 0.7), vert: 0 };
  }
  if (frame.hand) { // ball in hand: pick the spot behind the line with the best pot
    let best = -1;
    for (const x of [line - 0.002, line - 0.12, line - 0.25]) for (let y = -0.4; y <= 0.4; y += 0.08) {
      if (world.balls.some(b => b !== c && b.on && Math.hypot(b.x - x, b.y - y) < b.r + c.r + 0.004)) continue;
      const e = pots(world, want, x, y)[0]?.ease || 0; if (e > best) { best = e; place = { x, y }; }
    }
    if (place) { c.x = place.x; c.y = place.y; } c.on = true; c.fall = null;
  }
  let best = null; const consider = a => { a.s = score(world, frame, a, who) + (a.bonus || 0); if (!best || a.s > best.s) best = a; };
  const list = pots(world, want); let n = 0;
  for (const s of list) {
    if (n >= who.tries) break;
    const need = Math.sqrt(2 * 0.13 * s.dp) / Math.max(0.3, s.cut) * 1.15 + 0.35 + 0.25 * s.dc;
    const plans = who.pos ? [[1.25, 0], [1.9, 0], [1.4, -0.32], [1.3, 0.3]] : [[1.4, 0]];
    for (const [k, vert] of plans) {
      if (n++ >= who.tries) break;
      const speed = Math.min(6, need * k * who.pace), aim = tune(world, s, speed, vert);
      consider({ aim, speed, vert, bonus: 90 * s.ease }); yield;
    }
  }
  if (!best || best.s < 0) { // nothing on: tuck it away, or at least hit something legal
    for (const b of world.balls) {
      if (!b.on || b === c || !hit.includes(b.kind)) continue;
      const d = Math.hypot(b.x - c.x, b.y - c.y), a0 = Math.atan2(b.y - c.y, b.x - c.x), half = Math.asin(Math.min(1, (b.r + c.r) / d));
      for (const t of who.pos ? [-0.7, 0, 0.7] : [0]) { const aim = a0 + t * half; consider({ aim, speed: 0.55 + d * 0.5 + Math.random() * 0.7, vert: 0 }); yield; }
    }
  }
  if (!best || best.s < -100) { // snookered: look for a way in off the cushions
    const ways = [];
    for (let i = 0; i < 90; i++) {
      const aim = i / 90 * 2 * Math.PI + Math.random() * 0.05, w = world.clone(), q = w.balls[0]; w.events = [];
      w.strike(q, aim, 2.6, 0, 0, cueAngle(world, aim, { x: 0, y: 0 }));
      for (let k = 0; k < 7000 && q.on && isMoving(q); k++) { w.step(); if (w.events.some(e => e.t === 'ball')) break; }
      const e = w.events.find(e => e.t === 'ball'); if (e && hit.includes((e.a === q ? e.b : e.a).kind)) ways.push(aim);
      if (i % 4 === 3) yield;
    }
    for (const aim of ways.slice(0, 6)) { consider({ aim, speed: 2.6, vert: 0 }); yield; }
  }
  best ||= { aim: Math.random() * 6.28, speed: 1.5, vert: 0 };
  return { place, aim: best.aim + gauss() * who.err, speed: best.speed * (1 + gauss() * who.err * 4), vert: best.vert };
}
