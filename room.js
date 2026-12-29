// The pub. Lighting on everything here is worked out once at load and stored in the vertices,
// so the room costs the phone almost nothing while you play.
import * as THREE from './three.module.min.js';
const RX = 3.7, RZ = 2.95, FLOOR = -0.82, CEIL = 1.75, WALL = CEIL - FLOOR;
const lin = c => new THREE.Color(c);

export function buildRoom(scene, canvasTex) {
  const room = new THREE.Group(), overhead = new THREE.Group(); scene.add(room); room.add(overhead);
  const LIGHTS = [
    { p: [0, 1.15, 0], c: '#ffd49a', i: 2.3, table: true },
    ...[-1.35, 0, 1.35].map(z => ({ p: [3.1, 1.25, z], c: '#ffae5c', i: 0.5 })), { p: [3.35, 0.7, 0], c: '#ff9a45', i: 0.32 },
    { p: [-3.2, 1.25, 1.0], c: '#ffd08a', i: 0.34 }, { p: [-3.2, 1.45, -0.7], c: '#ffd08a', i: 0.3 },
    { p: [1.9, 0.35, -2.2], c: '#ff5fa2', i: 0.2 }, { p: [1.9, -0.1, -2.1], c: '#58c7ff', i: 0.13 },
    { p: [-1.7, 0.7, -2.5], c: '#8fb4ff', i: 0.2 }, { p: [0.1, 0.7, -2.5], c: '#8fb4ff', i: 0.2 },
    { p: [-2.1, 0.75, 2.65], c: '#ffb566', i: 0.3 }, { p: [0, 0.75, 2.65], c: '#ffb566', i: 0.3 }, { p: [2.0, 0.75, 2.65], c: '#ffb566', i: 0.3 }
  ].map(l => ({ ...l, c: lin(l.c) }));
  const AMB = lin('#6b4636').multiplyScalar(0.2), smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  function light(x, y, z, nx, ny, nz, out) {
    out.copy(AMB);
    for (const l of LIGHTS) {
      const dx = l.p[0] - x, dy = l.p[1] - y, dz = l.p[2] - z, d = Math.hypot(dx, dy, dz) || 1e-3; let k = l.i * Math.max(0, (nx * dx + ny * dy + nz * dz) / d * 0.85 + 0.15) / (d * d + 0.18);
      if (l.table) { // shaded lamp: strong below, spill above, and the table blocks most of the floor
        k *= 0.16 + 0.84 * smooth(0.22, 0.6, dy / d);
        if (y < -0.25) k *= 0.1 + 0.9 * smooth(0, 0.5, Math.max(Math.abs(x) - 1.35, Math.abs(z) - 0.85));
      }
      out.r += l.c.r * k; out.g += l.c.g * k; out.b += l.c.b * k;
    }
  }
  const tmp = new THREE.Color(), v = new THREE.Vector3(), nv = new THREE.Vector3();
  const place = (geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z));
  function lit(geo, color = '#fff', glow = 0) {
    const c = lin(color), p = geo.attributes.position, n = geo.attributes.normal, a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { if (glow) tmp.setScalar(glow); else light(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), tmp); a[i * 3] = tmp.r * c.r; a[i * 3 + 1] = tmp.g * c.g; a[i * 3 + 2] = tmp.b * c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
  }
  // Plain-coloured props all go into one mesh
  const bag = { room: [], over: [] };
  const put = (geo, color, pos, glow = 0, where = 'room') => { place(geo, ...pos); bag[where].push(lit(geo.index ? geo.toNonIndexed() : geo, color, glow)); };
  const box = (w, h, d, color, pos, glow, where) => put(new THREE.BoxGeometry(w, h, d, Math.ceil(w / 0.35), Math.ceil(h / 0.35), Math.ceil(d / 0.35)), color, pos, glow, where);
  const cyl = (a, b, h, color, pos, glow, seg = 12, where) => put(new THREE.CylinderGeometry(a, b, h, seg), color, pos, glow, where);
  const ball = (r, color, pos, glow) => put(new THREE.SphereGeometry(r, 10, 7), color, pos, glow);
  const lathe = (pts, color, pos, glow) => put(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 9), color, pos, glow);
  const picture = (w, h, tex, pos, glow = 0, parent = room, opts = {}) => { const g = place(new THREE.PlaneGeometry(w, h, Math.ceil(w / 0.2), Math.ceil(h / 0.2)), ...pos); const m = new THREE.Mesh(lit(g, '#fff', glow), new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, ...opts })); parent.add(m); return m; };
  const noise = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,240,210,${a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random()); } };

  // ---- Shell
  const carpet = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#5c2a28'; g.fillRect(0, 0, w, h);
    const motif = (x, y, s, c, n) => { g.fillStyle = c; for (let i = 0; i < n; i++) { g.save(); g.translate(x, y); g.rotate(i * 2 * Math.PI / n); g.beginPath(); g.ellipse(0, -s, s * 0.36, s * 0.8, 0, 0, 7); g.fill(); g.restore(); } };
    for (const [x, y] of [[0, 0], [512, 0], [0, 512], [512, 512], [256, 256]]) { motif(x, y, 62, '#9c6a2f', 8); motif(x, y, 38, '#2c4a45', 8); motif(x, y, 15, '#c39a55', 5); }
    for (const [x, y] of [[256, 0], [256, 512], [0, 256], [512, 256]]) { motif(x, y, 30, '#2c4a45', 6); motif(x, y, 13, '#b5803c', 6); }
    g.strokeStyle = '#4a141b'; g.lineWidth = 5; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(i * 256, 0); g.lineTo(i * 256 + 512, 512); g.moveTo(i * 256 + 256, 0); g.lineTo(i * 256 - 256, 512); g.stroke(); }
    g.fillStyle = 'rgba(84,62,46,.36)'; g.fillRect(0, 0, w, h); noise(g, w, h, 26000, 0.09);
  }, [13, 10]);
  { const g = place(new THREE.PlaneGeometry(RX * 2, RZ * 2, 56, 44), 0, FLOOR, 0, 0, -Math.PI / 2); room.add(new THREE.Mesh(lit(g), new THREE.MeshBasicMaterial({ map: carpet, vertexColors: true }))); }
  const paper = canvasTex(256, 256, (g, w, h) => { // flock wallpaper, a bit nicotine
    g.fillStyle = '#6f5a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#4e4a30';
    for (const [x, y] of [[64, 64], [192, 192], [64, 320], [192, -64]]) { for (const s of [-1, 1]) { g.save(); g.translate(x, y); g.scale(s, 1); g.beginPath(); g.moveTo(0, -56); g.bezierCurveTo(46, -34, 40, 6, 6, 14); g.bezierCurveTo(34, 18, 30, 46, 0, 56); g.fill(); g.restore(); } g.fillStyle = '#7d6843'; g.beginPath(); g.ellipse(x, y - 14, 7, 20, 0, 0, 7); g.fill(); g.fillStyle = '#4e4a30'; }
    noise(g, w, h, 6000, 0.06);
  }), wood = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#5e3019'; g.fillRect(0, 0, w, h); for (let i = 0; i < 120; i++) { g.strokeStyle = i % 3 ? '#1c0a04' : '#8a5230'; g.globalAlpha = 0.06 + Math.random() * 0.15; g.lineWidth = 1 + Math.random() * 2; const x = Math.random() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 8, 80, x - 8, 170, x, 256); g.stroke(); }
    g.globalAlpha = 1; g.strokeStyle = '#1f0c06'; g.lineWidth = 7; g.strokeRect(26, 30, 204, 190); g.strokeStyle = '#8d5936'; g.lineWidth = 3; g.strokeRect(33, 37, 190, 176); noise(g, w, h, 2500, 0.05);
  });
  const DADO = 0.98;
  for (const [w, x, z, ry] of [[RZ * 2, RX, 0, -Math.PI / 2], [RZ * 2, -RX, 0, Math.PI / 2], [RX * 2, 0, -RZ, 0], [RX * 2, 0, RZ, Math.PI]]) {
    const sheet = (h, y, tex, rep) => { const g = new THREE.PlaneGeometry(w, h, 36, 12), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / rep, uv.getY(i) * h / rep); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; place(g, x, y, z, ry); room.add(new THREE.Mesh(lit(g), new THREE.MeshBasicMaterial({ map: tex, vertexColors: true }))); };
    sheet(WALL - DADO, FLOOR + DADO + (WALL - DADO) / 2, paper, 0.42); sheet(DADO, FLOOR + DADO / 2, wood, 0.6);
    const c = Math.cos(ry), s = Math.sin(ry), at = (y, d) => [x + s * d, y, z + c * d, ry]; box(w, 0.05, 0.05, '#6b3a20', at(FLOOR + DADO, 0.02)); box(w, 0.13, 0.03, '#3d1d10', at(FLOOR + 0.065, 0.015)); box(w, 0.07, 0.06, '#5b3a22', at(CEIL - 0.035, 0.03), 0, 'over');
  }
  put(new THREE.PlaneGeometry(RX * 2, RZ * 2, 24, 20), '#a58a5e', [0, CEIL, 0, 0, Math.PI / 2], 0, 'over');
  for (const x of [-2.6, -0.9, 0.9, 2.6]) box(0.16, 0.15, RZ * 2, '#2a130a', [x, CEIL - 0.07, 0], 0, 'over');

  // ---- The bar, facing you when you break
  const BX = 2.98;
  box(0.46, 1.08, 4.2, '#5a2b16', [BX + 0.05, FLOOR + 0.54, 0]); box(0.6, 0.05, 4.32, '#8a4d28', [BX, FLOOR + 1.1, 0]); box(0.03, 0.05, 4.3, '#b98246', [BX - 0.3, FLOOR + 1.1, 0]);
  for (let z = -1.8; z < 2; z += 0.6) { box(0.02, 0.72, 0.46, '#77401f', [BX - 0.185, FLOOR + 0.52, z]); box(0.02, 0.56, 0.32, '#4a2211', [BX - 0.197, FLOOR + 0.52, z]); }
  cyl(0.018, 0.018, 4.1, '#d9a650', [BX - 0.3, FLOOR + 0.2, 0, 0, Math.PI / 2]);
  { // back shelves: mirror, bottles, optics
    box(0.05, 1.5, 4.1, '#3a1a0d', [RX - 0.04, 0.72, 0]); picture(3.8, 1.2, canvasTex(512, 160, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#c98a48'); r.addColorStop(1, '#5a3018'); g.fillStyle = r; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const x = Math.random() * w, q = g.createRadialGradient(x, h * Math.random(), 0, x, h * 0.4, 30); q.addColorStop(0, 'rgba(255,226,160,.5)'); q.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } }), [RX - 0.07, 0.74, 0, -Math.PI / 2], 0.72);
    const cols = ['#3f7a3a', '#7a3a14', '#c98a2a', '#7a1f1f', '#cfd6d0', '#2f5a78', '#a85a1c', '#513019', '#d8b860'];
    for (const y of [0.24, 0.62, 1.0]) { box(0.2, 0.025, 3.9, '#6d3a1e', [RX - 0.16, y, 0]); box(0.01, 0.012, 3.9, '#ffce7a', [RX - 0.262, y + 0.004, 0], 0.9);
      for (let z = -1.85, i = 0; z < 1.86; z += 0.1 + Math.random() * 0.05, i++) { const h = 0.75 + Math.random() * 0.4, c = cols[(i * 5 + Math.round(y * 7)) % 9], r = 0.03 + Math.random() * 0.01; lathe([[0, 0], [r, 0], [r, 0.13 * h], [r * 0.4, 0.19 * h], [r * 0.36, 0.25 * h], [0, 0.25 * h]], c, [RX - 0.17, y + 0.013, z], 0.35 + Math.random() * 0.4); box(0.004, 0.05, 0.04, '#e9dcc0', [RX - 0.17 - r, y + 0.07 * h, z], 0.42); } }
    box(0.5, 0.16, 4.2, '#4a2211', [RX - 0.28, 1.36, 0]); for (const z of [-1.35, 0, 1.35]) cyl(0.07, 0.07, 0.02, '#fff0c8', [RX - 0.35, 1.27, z], 2.4);
  }
  for (let i = 0; i < 5; i++) { // hand pumps
    const z = -0.62 + i * 0.27; cyl(0.03, 0.04, 0.12, '#d9a650', [BX, FLOOR + 1.18, z]); cyl(0.013, 0.018, 0.2, '#26120b', [BX, FLOOR + 1.34, z]); ball(0.024, '#d9a650', [BX, FLOOR + 1.45, z]); put(new THREE.CylinderGeometry(0.052, 0.052, 0.012, 18), ['#c0392f', '#e0b030', '#2f7a55', '#34679a', '#b06ac0'][i], [BX - 0.045, FLOOR + 1.27, z, 0, 0, Math.PI / 2], 0.75); put(new THREE.CylinderGeometry(0.034, 0.034, 0.014, 16), '#f3e6c8', [BX - 0.047, FLOOR + 1.27, z, 0, 0, Math.PI / 2], 0.8);
  }
  const pint = (x, y, z, full = 1) => { const T = 0.15; lathe([[0, 0], [0.028, 0], [0.028 + 0.012 * full, T * 0.86 * full], [0, T * 0.86 * full]], '#b8691a', [x, y, z], 0.85); lathe([[0.029 + 0.012 * full, T * 0.86 * full], [0.041, T], [0.036, T], [0, T * (full > 0.8 ? 0.99 : 0.86 * full + 0.02)]], '#f4e8cf', [x, y, z], 0.75); };
  pint(BX - 0.12, FLOOR + 1.125, 0.95); pint(BX - 0.1, FLOOR + 1.125, 1.12, 0.45); pint(BX - 0.13, FLOOR + 1.125, -1.2, 0.7);
  box(0.24, 0.22, 0.3, '#3a3230', [BX + 0.1, FLOOR + 1.23, 1.6]); box(0.02, 0.09, 0.2, '#7fe0a0', [BX - 0.03, FLOOR + 1.31, 1.6], 0.6);
  const stool = (x, z, c = '#7d2027') => { cyl(0.16, 0.165, 0.07, c, [x, FLOOR + 0.74, z], 0, 18); cyl(0.168, 0.168, 0.015, '#d9a650', [x, FLOOR + 0.705, z], 0, 18); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; cyl(0.014, 0.017, 0.72, '#3a1a0d', [x + Math.cos(a) * 0.13, FLOOR + 0.35, z + Math.sin(a) * 0.13], 0, 6); } put(new THREE.TorusGeometry(0.135, 0.008, 5, 18), '#d9a650', [x, FLOOR + 0.26, z, 0, Math.PI / 2]); };
  for (const z of [-1.55, -0.75, 0.3, 1.25]) stool(2.52, z);

  // ---- Behind you: dartboard and the winner-stays-on board
  { const x = -RX + 0.03, z = 1.0; box(0.03, 0.95, 0.95, '#2b1a12', [x, 0.62, z]);
    picture(0.7, 0.7, canvasTex(512, 512, (g) => { g.translate(256, 256); g.fillStyle = '#14110f'; g.beginPath(); g.arc(0, 0, 254, 0, 7); g.fill(); const seg = Math.PI / 10; for (let i = 0; i < 20; i++) { const a = i * seg - seg / 2 - Math.PI / 2, wedge = (r0, r1, c) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r1, a, a + seg); g.arc(0, 0, r0, a + seg, a, true); g.fill(); }; wedge(0, 190, i % 2 ? '#e2cfa2' : '#1d1a18'); wedge(178, 190, i % 2 ? '#2c7a45' : '#b3262a'); wedge(108, 120, i % 2 ? '#2c7a45' : '#b3262a'); } g.fillStyle = '#2c7a45'; g.beginPath(); g.arc(0, 0, 20, 0, 7); g.fill(); g.fillStyle = '#b3262a'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); g.fillStyle = '#e8dcc0'; g.font = '700 34px Figtree,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5].forEach((n, i) => g.fillText(n, Math.sin(i * seg) * 221, -Math.cos(i * seg) * 221)); }), [x + 0.03, 0.62, z, Math.PI / 2], 0, room, { transparent: true });
    for (const [dy, dz] of [[0.09, 0.02], [0.12, -0.03], [-0.02, 0.16]]) { put(new THREE.CylinderGeometry(0.004, 0.006, 0.09, 6), '#d9a650', [x + 0.08, 0.62 + dy, z + dz, 0, 0, Math.PI / 2 + 0.15]); box(0.05, 0.03, 0.003, '#c0392f', [x + 0.14, 0.63 + dy, z + dz]); }
    cyl(0.09, 0.05, 0.06, '#1d1a18', [x + 0.2, 1.24, z]); cyl(0.07, 0.07, 0.01, '#fff0c8', [x + 0.2, 1.205, z], 2); }
  const boardTex = canvasTex(512, 640, () => {}); box(0.04, 1.12, 0.92, '#5e3019', [-RX + 0.02, 0.66, -0.75]); picture(0.82, 1.02, boardTex, [-RX + 0.05, 0.66, -0.75, Math.PI / 2], 0.62);
  function chalkboard(s) {
    const g = boardTex.image.getContext('2d'); g.fillStyle = '#1c2420'; g.fillRect(0, 0, 512, 640); for (let i = 0; i < 30; i++) { g.strokeStyle = 'rgba(230,235,225,.035)'; g.lineWidth = 20 + Math.random() * 30; g.beginPath(); g.moveTo(Math.random() * 512, Math.random() * 640); g.lineTo(Math.random() * 512, Math.random() * 640); g.stroke(); }
    const t = (x, y, size, c, str) => { g.fillStyle = c; g.font = `800 ${size}px Rokkitt,Georgia,serif`; g.textAlign = 'center'; g.save(); g.translate(x, y); g.rotate((Math.random() - 0.5) * 0.03); g.fillText(str, 0, 0, 460); g.restore(); };
    t(256, 84, 60, '#f3efe2', 'Winner stays on'); g.strokeStyle = '#f0c64a'; g.lineWidth = 5; g.beginPath(); g.moveTo(70, 112); g.lineTo(440, 106); g.stroke();
    t(256, 178, 40, '#cfd8cf', 'On the trot'); t(256, 322, 150, '#f0c64a', String(s.streak)); t(256, 398, 40, '#cfd8cf', `Best run ${s.best}`); t(256, 482, 36, '#8fc4e8', 'Next on the table'); t(256, 546, 56, '#f3efe2', s.next); t(256, 612, 28, '#d98a8a', 'No cash bets. No drinks on table.'); boardTex.needsUpdate = true;
  }
  stool(-3.2, 0.1); stool(-3.25, 1.75);

  // ---- Fruit machine and frosted windows
  const fruit = canvasTex(1024, 1024, (g) => { for (const k of [0, 1]) { g.save(); g.translate(k * 512, 0); const r = g.createLinearGradient(0, 0, 0, 1024); r.addColorStop(0, '#3a1466'); r.addColorStop(0.5, '#a3123f'); r.addColorStop(1, '#2a0f4a'); g.fillStyle = r; g.fillRect(0, 0, 512, 1024);
    g.fillStyle = k ? '#ffe15a' : '#ffb52e'; g.font = '800 150px Rokkitt,Georgia,serif'; g.textAlign = 'center'; g.fillText('TILT', 256, 170); g.fillStyle = '#fff'; g.font = '700 40px Figtree,Arial'; g.fillText(k ? 'JACKPOT' : 'HAVE A GO', 256, 232);
    g.fillStyle = '#f6efdc'; for (let i = 0; i < 3; i++) g.fillRect(56 + i * 138, 290, 124, 220); const sym = (x, y, n) => { g.fillStyle = ['#d8262c', '#f2b90f', '#5a2a86', '#2c8a4a'][n]; g.beginPath(); if (n === 1) g.ellipse(x, y, 40, 27, -0.4, 0, 7); else if (n === 3) g.rect(x - 38, y - 20, 76, 40); else { g.arc(x - 16, y + 10, 22, 0, 7); g.arc(x + 16, y + 6, 22, 0, 7); } g.fill(); }; [[0, 1, 2], [3, 0, 1], [0, 0, 3]].forEach((c, i) => c.forEach((n, j) => sym(118 + i * 138, 326 + j * 74, n)));
    for (let i = 0; i < 26; i++) { const top = i < 13, on = (i + k) % 2; g.fillStyle = on ? ['#ffe97a', '#7ae0ff', '#ff8ac0'][i % 3] : '#3a2050'; g.beginPath(); g.arc(28 + (i % 13) * 38, top ? 262 : 540, 13, 0, 7); g.fill(); }
    for (let i = 0; i < 12; i++) { g.fillStyle = (i + k) % 3 ? '#5a2a70' : ['#ffd23a', '#40d0a0', '#ff6a5a'][i % 3]; g.fillRect(50 + (i % 4) * 106, 590 + Math.floor(i / 4) * 62, 94, 50); } for (let i = 0; i < 5; i++) { g.fillStyle = (i + k) % 2 ? '#ffe15a' : '#b88a20'; g.beginPath(); g.arc(86 + i * 85, 836, 30, 0, 7); g.fill(); } g.restore(); } });
  fruit.repeat.set(0.5, 1);
  { const x = 1.9, z = -RZ + 0.27; box(0.62, 1.72, 0.48, '#2a0f3a', [x, FLOOR + 0.86, z]); picture(0.56, 1.36, fruit, [x, FLOOR + 1.0, z + 0.245], 0.95); box(0.64, 0.05, 0.3, '#c9b0d8', [x, FLOOR + 0.42, z + 0.2]); }
  const pane = canvasTex(256, 384, (g, w, h) => { const r = g.createRadialGradient(150, 130, 10, 130, 170, 300); r.addColorStop(0, '#ffdf9a'); r.addColorStop(0.18, '#c39a72'); r.addColorStop(0.5, '#41587c'); r.addColorStop(1, '#141d33'); g.fillStyle = r; g.fillRect(0, 0, w, h); noise(g, w, h, 9000, 0.06); g.strokeStyle = 'rgba(230,240,255,.35)'; g.lineWidth = 3; g.strokeRect(20, 20, w - 40, h - 40); g.beginPath(); g.ellipse(128, 190, 66, 96, 0, 0, 7); g.stroke(); g.fillStyle = 'rgba(235,242,255,.5)'; g.font = '800 40px Rokkitt,Georgia,serif'; g.textAlign = 'center'; g.fillText('SMOKE', 128, 184); g.fillText('ROOM', 128, 224); for (let i = 0; i < 50; i++) { g.strokeStyle = 'rgba(200,220,255,.13)'; g.lineWidth = 2; const x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y + 20 + Math.random() * 50); g.stroke(); } });
  for (const x of [-1.7, 0.1]) { const z = -RZ + 0.02; box(1.12, 1.16, 0.05, '#3d1d10', [x, 0.82, z]); picture(1.0, 1.04, pane, [x, 0.82, z + 0.03], 0.75); box(0.035, 1.04, 0.03, '#4a2413', [x, 0.82, z + 0.04]); box(1.0, 0.035, 0.03, '#4a2413', [x, 0.98, z + 0.04]);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) cyl(0.035, 0.045, 1.35, i % 2 ? '#6e1b25' : '#571219', [x + s * (0.53 + i * 0.055), 0.76, z + 0.07 + (i % 2) * 0.02], 0, 8); cyl(0.014, 0.014, 1.75, '#d9a650', [x, 1.46, z + 0.09, 0, 0, Math.PI / 2]); box(1.0, 0.55, 0.09, '#d8ccb0', [x, FLOOR + 0.42, z + 0.05]); for (let i = 0; i < 12; i++) box(0.03, 0.5, 0.03, '#b9ac8f', [x - 0.44 + i * 0.08, FLOOR + 0.42, z + 0.11]); }

  // ---- The regulars' side: bench, tables, pints and people (kept soft, as if out of focus)
  const table = (x, z) => { cyl(0.33, 0.33, 0.035, '#7a4022', [x, FLOOR + 0.74, z], 0, 24); cyl(0.034, 0.045, 0.72, '#241c1a', [x, FLOOR + 0.37, z]); cyl(0.2, 0.24, 0.04, '#241c1a', [x, FLOOR + 0.02, z], 0, 18); };
  box(6.4, 0.42, 0.48, '#3d1d10', [0, FLOOR + 0.21, RZ - 0.26]); for (let i = 0; i < 9; i++) { box(0.69, 0.1, 0.5, '#80222a', [-2.84 + i * 0.71, FLOOR + 0.47, RZ - 0.27]); box(0.69, 0.5, 0.1, '#74202a', [-2.84 + i * 0.71, FLOOR + 0.79, RZ - 0.07]); ball(0.014, '#d9a650', [-2.84 + i * 0.71, FLOOR + 0.82, RZ - 0.125]); }
  for (const x of [-2.1, 0, 2.0]) { table(x, 2.12); put(new THREE.CylinderGeometry(0.02, 0.05, 0.1, 10), '#d9a650', [x, 0.78, RZ - 0.06]); put(new THREE.CylinderGeometry(0.05, 0.085, 0.12, 14, 1, true), '#ffd79a', [x, 0.88, RZ - 0.09], 1.5); }
  const TT = FLOOR + 0.76; pint(-2.2, TT, 2.05); pint(-1.98, TT, 2.2, 0.4); pint(0.08, TT, 2.02, 0.8); pint(1.9, TT, 2.18, 0.3); pint(2.12, TT, 2.06); cyl(0.05, 0.05, 0.02, '#2a4a7a', [-0.1, TT + 0.01, 2.1]); table(-3.1, -2.2); pint(-3.02, TT, -2.12, 0.6); stool(-2.6, -2.35);
  const person = (shirt, hair, skin, seat) => canvasTex(40, 53, (g, w, h) => { // drawn tiny, so it comes out blurred
    g.scale(40 / 72, 40 / 72); w = 72; h = 96;
    g.fillStyle = shirt; g.beginPath(); g.moveTo(8, h); g.bezierCurveTo(4, 56, 16, 46, 36, 45); g.bezierCurveTo(56, 46, 68, 56, 64, h); g.fill(); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(36, 100, 26, 30, 0, 0, 7); g.fill();
    g.fillStyle = skin; g.fillRect(31, 36, 10, 13); g.beginPath(); g.ellipse(36, 28, 10.5, 13, 0, 0, 7); g.fill(); g.fillStyle = hair; g.beginPath(); g.ellipse(36, 20, 11.5, 9, 0, Math.PI, 0); g.fill(); if (seat) g.fillRect(24.5, 18, 5, 15);
    g.fillStyle = shirt; g.beginPath(); g.ellipse(53, 70, 8, 16, -0.6, 0, 7); g.fill(); g.fillStyle = skin; g.beginPath(); g.arc(46, 60, 4.5, 0, 7); g.fill(); g.fillStyle = '#c07a22'; g.fillRect(42, 48, 8, 11); g.fillStyle = '#f0e2c0'; g.fillRect(42, 46, 8, 3);
    const s = g.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(20,8,4,.5)'); s.addColorStop(0.6, 'rgba(255,190,110,.12)'); s.addColorStop(1, 'rgba(20,8,4,.35)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = s; g.fillRect(0, 0, w, h);
  });
  const sit = [['#5a6a78', '#4a3a2c', '#c99a7c'], ['#7a3a30', '#8d8a86', '#b98a6c'], ['#3f5a48', '#2a1a14', '#8a5a40'], ['#8a7a50', '#6a3a1c', '#d2a88a']];
  [[-2.45, 0], [-1.75, 1], [0.35, 2], [1.75, 3]].forEach(([x, i]) => picture(0.74, 0.98, person(...sit[i], i % 2), [x, FLOOR + 0.92, RZ - 0.4, Math.PI + (i % 2 ? 0.12 : -0.12)], 0.27, room, { transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  picture(0.74, 0.98, person('#d8cdb8', '#3a2a20', '#c99a7c', 1), [BX + 0.42, FLOOR + 1.3, 0.75, -Math.PI / 2], 0.42, room, { transparent: true, side: THREE.DoubleSide, depthWrite: false }); // behind the bar
  // Pictures nobody has looked at since they went up
  const print = (a, b, c) => canvasTex(160, 120, (g, w, h) => { g.fillStyle = '#e6d6b0'; g.fillRect(0, 0, w, h); g.fillStyle = a; g.fillRect(14, 12, w - 28, h - 24); g.fillStyle = b; g.beginPath(); g.moveTo(14, 78); g.bezierCurveTo(50, 40, 80, 84, 146, 56); g.lineTo(146, 108); g.lineTo(14, 108); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(112, 36, 9, 0, 7); g.fill(); noise(g, w, h, 1200, 0.06); });
  const hang = (x, y, z, ry, w, h, t) => { const c = Math.cos(ry), s = Math.sin(ry); box(w + 0.07, h + 0.07, 0.03, '#a87a35', [x, y, z, ry]); picture(w, h, t, [x + s * 0.02, y, z + c * 0.02, ry]); };
  hang(-1.05, 0.95, RZ - 0.02, Math.PI, 0.6, 0.44, print('#a8b8a8', '#5a6a40', '#f0d890')); hang(1.0, 0.98, RZ - 0.02, Math.PI, 0.52, 0.4, print('#c8a070', '#6a3a2a', '#fff0c0')); hang(-3.0, 0.9, RZ - 0.02, Math.PI, 0.4, 0.52, print('#7a90a8', '#3a4a5a', '#e8e0d0')); hang(-3.05, 0.95, -RZ + 0.02, 0, 0.5, 0.4, print('#b89a78', '#4a5a3a', '#f0c880')); hang(2.85, 0.95, -RZ + 0.02, 0, 0.42, 0.52, print('#8a9a88', '#5a4030', '#f0e0b0'));

  // ---- The light over the table
  { const y = 1.2; put(new THREE.BoxGeometry(0.69, 0.025, 0.24), '#8a5a2a', [0, y + 0.2, 0], 0, 'over'); const g = new THREE.CylinderGeometry(0.24, 0.5, 0.2, 4, 1, true); g.rotateY(Math.PI / 4); g.scale(1.95, 1, 0.62); put(g, '#1f5a3c', [0, y + 0.1, 0], 0.5, 'over'); const inn = g.clone(); inn.index?.array.reverse(); put(inn, '#ffe9b8', [0, 0, 0], 1.6, 'over'); for (let i = 0; i < 56; i++) for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.008, 0.05, 0.004), '#c79a4b', [-0.68 + i * 0.0247, y - 0.022, s * 0.215], 0.55, 'over'); for (const x of [-0.5, 0.5]) cyl(0.008, 0.008, CEIL - y - 0.2, '#b98a3a', [x, (CEIL + y + 0.2) / 2, 0], 0, 6, 'over'); for (const x of [-0.4, 0, 0.4]) put(new THREE.SphereGeometry(0.05, 12, 8), '#fff2cf', [x, y + 0.05, 0], 3, 'over'); }

  for (const k of ['room', 'over']) { // merge
    let n = 0; for (const g of bag[k]) n += g.attributes.position.count; const p = new Float32Array(n * 3), c = new Float32Array(n * 3); let o = 0;
    for (const g of bag[k]) { p.set(g.attributes.position.array, o); c.set(g.attributes.color.array, o); o += g.attributes.position.array.length; g.dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); (k === 'room' ? room : overhead).add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true })));
  }
  return { room, overhead, chalkboard, blink: t => { fruit.offset.x = Math.floor(t * 1.6) % 2 ? 0.5 : 0; } };
}
