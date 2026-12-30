// Thirty years of pub use, painted once at load. Looks only: none of this touches how the balls roll.
function seeded(n) { return () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const blob = (g, x, y, rx, ry, rgb, a, rot = 0) => {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(1, ry / rx);
  const r = g.createRadialGradient(0, 0, 0, 0, 0, rx); r.addColorStop(0, `rgba(${rgb},${a})`); r.addColorStop(0.55, `rgba(${rgb},${a * 0.45})`); r.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = r; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
};
function ring(g, R, x, y, r, rgb, a, w) { // a wet glass: broken ring, never quite round
  g.lineCap = 'round'; let t = R() * 6;
  for (let i = 0; i < 26; i++) { const s = 0.24 * (0.6 + R()); g.strokeStyle = `rgba(${rgb},${a * (0.25 + R() * 0.9)})`; g.lineWidth = w * (0.5 + R() * 0.8); g.beginPath(); g.ellipse(x, y, r, r * 0.97, 0, t, t + s); g.stroke(); t += s; }
}

export function paintCloth(g, w, h, color, o) { // o: { HL, HW, BAULK, SPOT, holes }
  const R = seeded(1987), S = w / 2.2, X = x => (x / 2.2 + 0.5) * w, Y = y => (0.5 - y / 1.1) * h;
  g.globalAlpha = 1; g.fillStyle = color; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(112,100,66,.3)'; g.fillRect(0, 0, w, h);                       // sun, smoke and time
  for (let i = 0; i < 46; i++) blob(g, R() * w, R() * h, 120 + R() * 260, 90 + R() * 160, R() < 0.5 ? '10,20,8' : '205,205,150', 0.035 + R() * 0.05, R() * 3);
  // Where it gets played most: the break, the pack, and the runs into the pockets
  blob(g, X(o.BAULK - 0.06), Y(0), 0.2 * S, 0.3 * S, '226,224,178', 0.2); blob(g, X(o.SPOT), Y(0), 0.24 * S, 0.2 * S, '226,224,178', 0.22);
  blob(g, X(0.1), Y(0), 0.75 * S, 0.17 * S, '220,220,175', 0.1);
  for (const p of o.holes) {
    const mx = p.x * 0.93, my = p.y * 0.9;
    blob(g, X(mx), Y(my), 0.13 * S, 0.13 * S, '206,200,150', 0.16); blob(g, X(p.x), Y(p.y), 0.085 * S, 0.085 * S, '20,18,10', 0.5);
    for (let i = 0; i < 26; i++) { const a = Math.atan2(-p.y, -p.x) + (R() - 0.5) * 1.3, l = 0.1 + R() * 0.4; g.strokeStyle = `rgba(222,216,172,${0.008 + R() * 0.018})`; g.lineWidth = 5 + R() * 14; g.beginPath(); g.moveTo(X(mx), Y(my)); g.lineTo(X(mx + Math.cos(a) * l), Y(my + Math.sin(a) * l)); g.stroke(); }
  }
  for (let i = 0; i < 46; i++) { // ball tracks
    g.strokeStyle = `rgba(${R() < 0.6 ? '230,230,190' : '10,24,10'},${0.01 + R() * 0.022})`; g.lineWidth = 3 + R() * 8; g.beginPath(); g.moveTo(X((R() - 0.7) * 1.6), Y((R() - 0.5) * 0.9)); g.lineTo(X((R() - 0.2) * 1.7), Y((R() - 0.5) * 0.95)); g.stroke();
  }
  // The faint triangle left by years of racking up
  g.strokeStyle = 'rgba(226,222,180,.1)'; g.lineWidth = 9; g.lineJoin = 'round'; g.beginPath(); g.moveTo(X(o.SPOT - 0.135), Y(0)); g.lineTo(X(o.SPOT + 0.12), Y(0.148)); g.lineTo(X(o.SPOT + 0.12), Y(-0.148)); g.closePath(); g.stroke();
  for (let i = 0; i < 6500; i++) { // bobbles and fluff
    const x = R() * w, y = R() * h, d = R() < 0.5; g.fillStyle = d ? `rgba(0,12,0,${0.08 + R() * 0.14})` : `rgba(236,238,205,${0.06 + R() * 0.13})`; g.beginPath(); g.arc(x, y, 0.7 + R() * 1.5, 0, 7); g.fill();
  }
  for (let i = 0; i < 90000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.045)' : 'rgba(255,255,235,.04)'; g.fillRect(R() * w, R() * h, 1 + R() * 3, 1); }
  // Old chalk that never brushed out
  const chalks = ['92,146,196', '92,146,196', '110,150,180', '96,150,120'];
  for (let i = 0; i < 34; i++) { const near = R() < 0.6, x = near ? o.BAULK - R() * 0.3 : (R() - 0.5) * 1.8, y = (R() - 0.5) * 0.86; blob(g, X(x), Y(y), 8 + R() * 17, 6 + R() * 12, chalks[i % 4], 0.12 + R() * 0.2, R() * 3); }
  // Someone's pint, 2004
  { const x = X(-0.2), y = Y(-0.27); blob(g, x, y, 82, 64, '58,38,8', 0.3, 0.4); blob(g, x + 60, y - 28, 40, 30, '58,38,8', 0.22, 1); ring(g, R, x, y, 58, '48,30,8', 0.3, 5); ring(g, R, x + 62, y - 30, 26, '48,30,8', 0.2, 4); }
  // A miscue tear, stitched up by the landlady
  { const pts = [[0.36, 0.2], [0.4, 0.235], [0.455, 0.243]].map(p => [X(p[0]), Y(p[1])]); g.lineCap = 'round'; g.strokeStyle = 'rgba(8,18,8,.6)'; g.lineWidth = 4; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke();
    g.strokeStyle = 'rgba(176,182,132,.8)'; g.lineWidth = 2.6; for (let k = 0; k < 2; k++) { const [a, b] = [pts[k], pts[k + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; for (let t = 5; t < L; t += 10) { const x = a[0] + (b[0] - a[0]) * t / L, y = a[1] + (b[1] - a[1]) * t / L, q = 7 + R() * 2; g.beginPath(); g.moveTo(x - nx * q, y - ny * q); g.lineTo(x + nx * q + 3, y + ny * q); g.stroke(); } } }
  for (const [x, y, r] of [[0.62, -0.38, 6], [-0.78, 0.31, 5]]) { blob(g, X(x), Y(y), r * 3, r * 2.4, '40,22,6', 0.6); blob(g, X(x), Y(y), r * 1.3, r, '8,5,2', 0.95); } // from before the smoking ban
  // Settle all of that back into the cloth. Raise SOFTEN for a cleaner table, lower it for a rougher one
  const SOFTEN = 0.4; g.globalAlpha = SOFTEN; g.fillStyle = color; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(112,100,66,.3)'; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
  // Baulk line, redrawn more than once
  for (let k = 0; k < 2; k++) for (let y = -o.HW - 0.03; y < o.HW + 0.03; y += 0.012) { g.strokeStyle = `rgba(236,238,222,${k ? 0.25 + R() * 0.3 : 0.45 + R() * 0.4})`; g.lineWidth = 2.6 + R() * 1.4; g.beginPath(); g.moveTo(X(o.BAULK + k * 0.0035) + R() * 0.8, Y(y)); g.lineTo(X(o.BAULK + k * 0.003) + R() * 0.8, Y(y + 0.0125)); g.stroke(); }
  g.fillStyle = '#12160f'; g.beginPath(); g.arc(X(o.SPOT), Y(0), 7, 0, 7); g.fill(); g.strokeStyle = 'rgba(230,230,200,.35)'; g.lineWidth = 1.5; g.stroke();
}

export function paintRails(g, w, h, o) { // o: { X, Y, holes } inner edges of the wood. Covers 2.4m by 1.4m
  const R = seeded(77), S = w / 2.4, PX = x => (x / 2.4 + 0.5) * w, PY = y => (0.5 - y / 1.4) * h, ox = o.X + 0.09, oy = o.Y + 0.09;
  const board = (pts, along) => { // grain runs down each rail, with mitred corners
    g.save(); g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](PX(p[0]), PY(p[1]))); g.closePath(); g.clip(); g.fillStyle = '#4e2614'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) { const v = R(), k = 1 + R() * 5, dark = R() < 0.6; g.strokeStyle = dark ? '#1a0903' : '#8a4c26'; g.globalAlpha = 0.05 + R() * 0.16; g.lineWidth = 0.6 + R() * 2.4; const f = R() * 6; g.beginPath(); for (let t = 0; t <= 1.001; t += 0.04) { const d = Math.sin(t * 9 + f) * k; along ? g.lineTo(t * w, v * h + d) : g.lineTo(v * w + d, t * h); } g.stroke(); }
    g.restore();
  };
  const c = [[-ox, -oy], [ox, -oy], [ox, oy], [-ox, oy]], n = [[-o.X + .03, -o.Y + .03], [o.X - .03, -o.Y + .03], [o.X - .03, o.Y - .03], [-o.X + .03, o.Y - .03]];
  board([c[0], c[1], n[1], n[0]], true); board([c[2], c[3], n[3], n[2]], true); board([c[1], c[2], n[2], n[1]], false); board([c[3], c[0], n[0], n[3]], false);
  const spot = () => { const long = R() < 0.65, s = R() < 0.5 ? -1 : 1, d = 0.012 + R() * 0.066; return long ? [(R() * 2 - 1) * ox, s * (o.Y + d)] : [s * (o.X + d), (R() * 2 - 1) * oy]; };
  for (let i = 0; i < 60; i++) { const [x, y] = spot(); blob(g, PX(x), PY(y), 30 + R() * 60, 18 + R() * 20, R() < 0.55 ? '196,140,86' : '12,5,2', 0.1 + R() * 0.16); }      // varnish gone patchy
  for (let i = 0; i < 260; i++) { const [x, y] = spot(), a = R() * 7, l = 4 + R() * 26; g.strokeStyle = `rgba(${R() < 0.6 ? '222,178,128' : '14,6,2'},${0.15 + R() * 0.35})`; g.lineWidth = 0.7 + R() * 1.2; g.beginPath(); g.moveTo(PX(x), PY(y)); g.lineTo(PX(x) + Math.cos(a) * l, PY(y) + Math.sin(a) * l); g.stroke(); }
  for (let i = 0; i < 90; i++) { const along = R() * 2 - 1, long = R() < 0.6, s = R() < 0.5 ? -1 : 1; blob(g, PX(long ? along * ox : s * ox), PY(long ? s * oy : along * oy), 10 + R() * 26, 5 + R() * 8, '206,160,108', 0.3 + R() * 0.3, long ? 0 : 1.57); }       // knocked edges
  for (const p of o.holes) blob(g, PX(p.x * 1.03), PY(p.y * 1.05), 0.12 * S, 0.12 * S, '200,150,96', 0.35);
  ring(g, R, PX(-0.42), PY(o.Y + 0.045), 0.033 * S, '222,190,150', 0.6, 4); ring(g, R, PX(-0.355), PY(o.Y + 0.052), 0.033 * S, '222,190,150', 0.35, 3); ring(g, R, PX(0.55), PY(-o.Y - 0.045), 0.033 * S, '16,7,3', 0.6, 4); ring(g, R, PX(o.X + 0.045), PY(0.16), 0.033 * S, '222,190,150', 0.45, 4);
  for (const [x, y] of [[-0.62, -o.Y - 0.05], [0.31, o.Y + 0.04], [-o.X - 0.045, 0.2]]) { blob(g, PX(x), PY(y), 16, 9, '10,4,1', 0.9, R() * 3); }                         // cigarette burns
  for (const [x, y] of [[-o.X - 0.045, -0.16], [-0.5, -o.Y - 0.04], [0.72, o.Y + 0.045], [o.X + 0.04, -0.2]]) for (let i = 0; i < 26; i++) blob(g, PX(x) + (R() - 0.5) * 70, PY(y) + (R() - 0.5) * 40, 3 + R() * 9, 3 + R() * 7, '104,160,208', 0.2 + R() * 0.3); // chalk cube marks
}
