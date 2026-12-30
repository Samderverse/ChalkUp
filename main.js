import * as THREE from './three.module.min.js';
import { World, buildTable, makeBall, isMoving, UK, FEEL, DT } from './physics.js';
import { TIP, speedOf, powerFor, safeRadius, chalkWear, miscueRisk, cueAngle } from './cue.js';
import { newFrame, judge, leftOf, wants, timeFoul } from './rules.js';
import { dayNumber, shotFor, points } from './daily.js';
import { makeSounds } from './sound.js';
import { paintCloth as wearCloth, paintRails } from './wear.js';
import { buildRoom } from './room.js';
import { REGULARS, think, readShot } from './ai.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SPEC = UK, HL = SPEC.L / 2, HW = SPEC.W / 2;
const BAULK = -HL + SPEC.L / 5, SPOT = SPEC.L / 4;

// ---------- Settings ----------
const DEF = { cloth: 5, cush: 5, spin: 5, pock: 5, aim: 3, clk: 45, bo: 1, mus: 5, snd: 1, pub: 5, gfx: 1, v: 7, chk: 1, blk: 0, chalkC: 0, cueC: 0, clothC: 0 };
const CHALKS = ['#3f86c6', '#3f9e63', '#c9463f', '#8a5cc2', '#e08a35', '#e2709c', '#e0b430'];
const CUES = [['#d9ab66', '#1b1010'], ['#8a5630', '#2a0d0a'], ['#e3c592', '#8f1f25'], ['#c9a877', '#1f4b6b'], ['#f0d9a6', '#c79a4b']]; // shaft, butt
const CLOTHS = ['#075a35', '#0b4a78', '#7a1a26', '#4a2a6e', '#2f3438'];
let set = { ...DEF };
try { set = { ...DEF, ...JSON.parse(localStorage.getItem('pubpool') || '{}') }; } catch {}
{ // bring older saves up to date
  let old = 7; try { const q = localStorage.getItem('pubpool'); if (q) old = JSON.parse(q).v || 0; } catch {}
  if (old < 5) set.aim = 3; if (old < 7) { set.pub = DEF.pub; set.mus = DEF.mus; } set.v = DEF.v;
}
const save = () => { try { localStorage.setItem('pubpool', JSON.stringify(set)); } catch {} };
const feel = { ...FEEL };
let table, stdTable = false;
function applyFeel() {
  const v = stdTable ? DEF : set;
  feel.roll = FEEL.roll * Math.pow(1.13, 5 - v.cloth);
  feel.cushE = FEEL.cushE + (v.cush - 5) * 0.018;
  feel.cushMu = FEEL.cushMu * (0.5 + v.spin / 10);
  table = buildTable(SPEC, 1 + (v.pock - 5) * 0.025);
}
applyFeel();

// ---------- Scene ----------
const view = $('view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('msg').textContent = 'This browser can’t draw the 3D table. Try an up-to-date Safari or Chrome.'; $('msg').classList.add('on'); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
view.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#1a0c0d');

const cam = new THREE.PerspectiveCamera(46, 1, 0.03, 14);
const world3 = new THREE.Group();                  // physics axes: x length, y width, z up
world3.rotation.x = -Math.PI / 2;
scene.add(world3);

{ // Reflections: a dark pub with a bright lamp over the table
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(8, 4, 8), new THREE.MeshBasicMaterial({ color: '#2a1412', side: THREE.BackSide })));
  const panel = (w, h, d, x, y, z, c, k) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }));
    m.position.set(x, y, z); s.add(m);
  };
  for (const x of [-1.1, 0, 1.1]) panel(0.7, 0.05, 0.5, x, 1.5, 0, '#ffe7bd', 14);
  panel(0.05, 0.8, 1.2, 3.9, 0.3, 1.5, '#ffb765', 3); panel(1.2, 0.8, 0.05, -1.5, 0.3, -3.9, '#ff9a55', 3);
  panel(0.05, 0.6, 0.8, -3.9, 0.4, -1, '#79c7b9', 2);
  const g = new THREE.PMREMGenerator(renderer);
  scene.environment = g.fromScene(s, 0.02).texture;
  scene.environmentIntensity = 0.55;
}
const lamp = new THREE.SpotLight('#ffdca6', 15, 0, 0.95, 0.7, 2);
lamp.position.set(0.12, 1.75, 0.1);
lamp.castShadow = true;
lamp.shadow.mapSize.set(2048, 2048);
lamp.shadow.camera.near = 0.8; lamp.shadow.camera.far = 3;
lamp.shadow.bias = -0.0004; lamp.shadow.radius = 5;
scene.add(lamp, lamp.target, new THREE.HemisphereLight('#ffdcb0', '#6b3a26', 0.85));

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
function speckle(g, w, h, n, a) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1);
  }
}
const wood = (base, dark) => canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = dark; g.globalAlpha = 0.05 + Math.random() * 0.16; g.lineWidth = 0.5 + Math.random() * 2.5;
    const y = Math.random() * h, k = Math.random() * 12; g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 80 + i) * k);
    g.stroke();
  }
}, [1.6, 1.6]);
const std = (o) => new THREE.MeshStandardMaterial(o);
const M = {
  rail: std({ roughness: 0.42 }),
  body: std({ map: wood('#7a3c20', '#200a04'), roughness: 0.5 }),
  leather: std({ color: '#120d0c', roughness: 0.7 }),
  rubber: std({ color: '#2a2523', roughness: 0.55 }),
  pit: new THREE.MeshBasicMaterial({ color: '#050303', side: THREE.DoubleSide }),
  brass: std({ color: '#c79a4b', metalness: 0.9, roughness: 0.3 }), chrome: std({ color: '#5f5b55', metalness: 0.8, roughness: 0.45 }),
  coin: std({ roughness: 0.6, map: canvasTex(384, 176, (g, w, h) => { g.fillStyle = '#7c1a22'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8c46a'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#f3e4bd'; g.textAlign = 'center'; g.font = '800 58px Rokkitt,Georgia,serif'; g.fillText('£1 a game', 190, 78); g.font = '700 25px Figtree,Arial'; g.fillText('Push in, pull out, no refunds', 192, 126); for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(240,230,210,.35)'; g.lineWidth = 1.5; const x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.random() * 30 - 15, y + Math.random() * 12); g.stroke(); } }) })
};

const pub = buildRoom(scene, canvasTex);

// ---------- Table ----------
const clothTex = canvasTex(2048, 1024, () => {});
function paintCloth() {
  const g = clothTex.image.getContext('2d'), w = 2048, h = 1024, col = CLOTHS[set.clothC] || CLOTHS[0];
  wearCloth(g, w, h, col, { HL, HW, BAULK, SPOT, holes: table.holes });
  clothTex.needsUpdate = true; cushMat.color.set(col).lerp(new THREE.Color('#8f8a5c'), 0.12).multiplyScalar(1.05);
}
clothTex.repeat.set(1 / 2.2, 1 / 1.1); clothTex.offset.set(0.5, 0.5);
clothTex.wrapS = clothTex.wrapT = THREE.RepeatWrapping;
const fluff = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#888'; g.fillRect(0, 0, w, h); speckle(g, w, h, 5000, 0.12); for (let i = 0; i < 90; i++) { const x = Math.random() * w, y = Math.random() * h, q = g.createRadialGradient(x, y, 0, x, y, 3.5); q.addColorStop(0, 'rgba(255,255,255,.75)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - 4, y - 4, 8, 8); } }, [5, 5]);
fluff.colorSpace = THREE.NoColorSpace;
const clothMat = std({ map: clothTex, roughness: 0.97, envMapIntensity: 0.22, bumpMap: fluff, bumpScale: 0.5 });
const cushTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#e9e9e0'; g.fillRect(0, 0, w, h); speckle(g, w, h, 16000, 0.09); for (let i = 0; i < 26; i++) { const x = Math.random() * w, y = Math.random() * h, q = g.createRadialGradient(x, y, 0, x, y, 40); q.addColorStop(0, Math.random() < 0.5 ? 'rgba(255,255,225,.5)' : 'rgba(40,50,30,.35)'); q.addColorStop(1, 'rgba(120,120,90,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } }, [3, 3]);
const cushMat = std({ color: '#07522f', map: cushTex, roughness: 0.95, envMapIntensity: 0.22 });
paintCloth();
{ // the wooden rails: one picture for the whole table, so every knock stays put
  const X = HL + SPEC.jaw + SPEC.depth, Y = HW + SPEC.jaw + SPEC.depth, t = canvasTex(2048, 1194, (g, w, h) => paintRails(g, w, h, { X, Y, holes: table.holes }));
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 2.4, 1 / 1.4); t.offset.set(0.5, 0.5); M.rail.map = t;
}
let tableGroup;

// Grow a convex polygon by r with rounded corners: exactly the edge the physics uses.
function grow(poly, r) {
  const out = [], n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[(i + n - 1) % n], q = poly[i], s = poly[(i + 1) % n];
    const a = Math.atan2(-(q[0] - p[0]), q[1] - p[1]); let b = Math.atan2(-(s[0] - q[0]), s[1] - q[1]);
    while (b < a) b += 2 * Math.PI;
    const k = Math.max(2, Math.ceil((b - a) / 0.12));
    for (let j = 0; j <= k; j++) { const t = a + (b - a) * j / k; out.push(new THREE.Vector2(q[0] + r * Math.cos(t), q[1] + r * Math.sin(t))); }
  }
  return out;
}
function buildTableMesh() {
  if (tableGroup) { world3.remove(tableGroup); tableGroup.traverse(o => o.geometry?.dispose()); }
  const g = tableGroup = new THREE.Group();
  const add = (geo, mat, z = 0, cast = false) => { const m = new THREE.Mesh(geo, mat); m.position.z = z; m.receiveShadow = true; m.castShadow = cast; g.add(m); return m; };
  const X = HL + SPEC.jaw + SPEC.depth, Y = HW + SPEC.jaw + SPEC.depth;
  const rect = (a, b) => new THREE.Shape([[-a, -b], [a, -b], [a, b], [-a, b]].map(p => new THREE.Vector2(...p)));
  const bed = rect(X + 0.05, Y + 0.05);
  for (const h of table.holes) { const p = new THREE.Path(); p.absarc(h.x, h.y, h.r, 0, Math.PI * 2, true); bed.holes.push(p); }
  add(new THREE.ShapeGeometry(bed, 40), clothMat);
  for (const c of table.cush)
    add(new THREE.ExtrudeGeometry(new THREE.Shape(grow(c, SPEC.jaw)), { depth: 0.034, bevelEnabled: false }), cushMat, 0.001, true);
  // Wooden frame, cut round the pockets
  const R = SPEC.holeR + 0.004, path = [];
  const order = [[-1, -1], [0, -1], [1, -1], [1, 1], [0, 1], [-1, 1]];
  for (const [sx, sy] of order) {
    const h = table.holes.find(q => Math.sign(Math.round(q.x * 10)) === sx && Math.sign(q.y) === sy);
    const pts = [];
    const dy = sy * Y - h.y, ex = Math.sqrt(R * R - dy * dy);
    if (sx === 0) pts.push([h.x - ex, sy * Y], [h.x + ex, sy * Y]);
    else { const dx = sx * X - h.x; pts.push([h.x - sx * ex, sy * Y], [sx * X, h.y - sy * Math.sqrt(R * R - dx * dx)]); }
    let a = pts.map(p => Math.atan2(p[1] - h.y, p[0] - h.x)), out = Math.atan2(sy, sx);
    const rel = v => { let d = v - out; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
    const [lo, hi] = a.map(rel).sort((p, q) => p - q);
    { const q = new THREE.Shape(); q.absarc(h.x, h.y, R + 0.013, out + lo + 0.05, out + hi - 0.05, false); q.absarc(h.x, h.y, R - 0.0005, out + hi - 0.05, out + lo + 0.05, true); add(new THREE.ExtrudeGeometry(q, { depth: 0.0035, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 2, curveSegments: 20 }), M.rubber, 0.0445); }
    for (let i = 0; i <= 28; i++) { const t = out + lo + (hi - lo) * i / 28; path.push(new THREE.Vector2(h.x + R * Math.cos(t), h.y + R * Math.sin(t))); }
  }
  const ox = X + 0.085, oy = Y + 0.085, rr = 0.05, frame = new THREE.Shape();
  frame.moveTo(-ox + rr, -oy); frame.lineTo(ox - rr, -oy); frame.absarc(ox - rr, -oy + rr, rr, -Math.PI / 2, 0); frame.lineTo(ox, oy - rr);
  frame.absarc(ox - rr, oy - rr, rr, 0, Math.PI / 2); frame.lineTo(-ox + rr, oy); frame.absarc(-ox + rr, oy - rr, rr, Math.PI / 2, Math.PI); frame.lineTo(-ox, -oy + rr);
  frame.absarc(-ox + rr, -oy + rr, rr, Math.PI, Math.PI * 1.5);
  frame.holes.push(new THREE.Path(path.reverse()));
  add(new THREE.ExtrudeGeometry(frame, { depth: 0.04, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 3, curveSegments: 10 }), [M.rail, M.leather], 0, true);
  add(new THREE.BoxGeometry(ox * 2 - 0.01, oy * 2 - 0.01, 0.002), M.leather, -0.165);
  const skirt = frame.clone(); skirt.holes = [new THREE.Path(rect(X + 0.05, Y + 0.05).getPoints().reverse())];
  add(new THREE.ExtrudeGeometry(skirt, { depth: 0.2, bevelEnabled: false, curveSegments: 10 }), M.body, -0.2);
  for (const h of table.holes) { const c = add(new THREE.CylinderGeometry(h.r, h.r, 0.16, 32, 1, true), M.pit, -0.081); c.rotation.x = Math.PI / 2; c.position.set(h.x, h.y, -0.081); const f = add(new THREE.CircleGeometry(h.r, 32), M.pit, -0.13); f.position.x = h.x; f.position.y = h.y; }
  for (const x of [-1, 1]) for (const y of [-1, 1]) { const l = add(new THREE.BoxGeometry(0.13, 0.13, 0.64), M.body, -0.5); l.position.x = x * (ox - 0.16); l.position.y = y * (oy - 0.14); }
  { // coin slot on one side, and a window at the end where potted balls line up
    const yf = -oy - 0.004, plate = add(new THREE.BoxGeometry(0.26, 0.012, 0.13), M.chrome, -0.1); plate.position.set(0.55, yf, -0.1);
    const label = add(new THREE.PlaneGeometry(0.24, 0.11), M.coin, -0.1); label.rotation.x = Math.PI / 2; label.position.set(0.55, yf - 0.0065, -0.1);
    const slide = add(new THREE.BoxGeometry(0.07, 0.024, 0.016), M.chrome); slide.position.set(0.6, yf - 0.016, -0.125);
    const hole = add(new THREE.BoxGeometry(0.62, 0.008, 0.075), M.pit); hole.position.set(-0.36, yf, -0.105);
    for (const z of [-0.063, -0.147]) { const t = add(new THREE.BoxGeometry(0.64, 0.02, 0.009), M.chrome); t.position.set(-0.36, yf - 0.004, z); }
  }
  world3.add(g);
}
// Potted balls, in the order they went down
const rackBalls = Array.from({ length: 15 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.0195, 18, 12), null); m.position.set(-0.645 + i * 0.041, -(HW + SPEC.jaw + SPEC.depth + 0.085) - 0.014, -0.105); m.visible = false; world3.add(m); return m; });
buildTableMesh();

// ---------- Balls, cue and guide ----------
const COL = { cue: '#f7f0df', red: '#c3101c', yellow: '#f2b90f', black: '#0c0c0e' };
function spots(g, w, h) { // red spots so you can read the spin
  g.fillStyle = '#c3202a';
  for (const x of [64, 192, 320, 448]) { g.beginPath(); g.arc(x, 128, 13, 0, 7); g.fill(); }
  g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
}
function ballTex(kind) {
  if (kind === 'red' || kind === 'yellow') return null;
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = COL[kind]; g.fillRect(0, 0, w, h);
    if (kind === 'cue') spots(g, w, h);
    else for (const x of [128, 384]) {
      g.fillStyle = '#f6f1e4'; g.beginPath(); g.arc(x, 128, 34, 0, 7); g.fill();
      g.fillStyle = '#0c0c0e'; g.font = '800 48px Figtree,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('8', x, 131);
    }
  });
}
const bMat = {};
for (const k in COL) { const t = ballTex(k); bMat[k] = std({ color: t ? '#fff' : COL[k], map: t, roughness: 0.07, envMapIntensity: 1.6 }); }
// Chalk left on the cue ball: each strike leaves a smudge where the tip landed, and it rubs off as the ball rolls
let marks = [];
function paintMarks() {
  const g = bMat.cue.map.image.getContext('2d'), w = 512, h = 256;
  g.globalAlpha = 1; g.fillStyle = COL.cue; g.fillRect(0, 0, w, h); spots(g, w, h);
  for (const m of marks) {
    const sx = 1 / Math.max(0.12, Math.sin(m.v * Math.PI));
    for (const u of [m.u - 1, m.u, m.u + 1]) for (const [ox, oy, rr, al] of m.blobs) {
      g.globalAlpha = Math.min(0.9, m.a * al); g.fillStyle = m.c; g.beginPath(); g.ellipse(u * w + ox * sx, m.v * h + oy, rr * sx, rr, 0, 0, 7); g.fill();
    }
  }
  g.globalAlpha = 1; bMat.cue.map.needsUpdate = true;
}
function markBall(n, color, amount) { // n: contact direction from the ball's centre, in table axes
  const p = new THREE.Vector3(...n).applyQuaternion(meshes[0].quaternion.clone().invert()).normalize();
  marks.forEach(m => { m.a *= 0.8; }); marks = marks.filter(m => m.a > 0.08).slice(-12);
  const blobs = [[0, 0, 11, 0.5], [0.5, 0.5, 7.5, 0.75]];
  for (let i = 0; i < 12; i++) { const a = Math.random() * 7, d = 7 + Math.random() * 10; blobs.push([Math.cos(a) * d, Math.sin(a) * d, 0.8 + Math.random() * 1.8, 0.75]); }
  if (amount > 0.05) marks.push({ u: (Math.atan2(p.z, -p.x) / (2 * Math.PI) + 1) % 1, v: Math.acos(clamp(p.y, -1, 1)) / Math.PI, c: color, a: 0.25 + 0.75 * amount, blobs });
  paintMarks();
}
function wipeBall() { if (marks.length) { marks = []; paintMarks(); } }

// Soft dark patch where each ball meets the cloth, so it sits on the table instead of floating
const contactMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(0,12,5,.95)'); r.addColorStop(0.35, 'rgba(0,12,5,.6)'); r.addColorStop(1, 'rgba(0,12,5,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); }) });
const contactGeo = new THREE.PlaneGeometry(1, 1);
let contacts = [];
const geoBall = new THREE.SphereGeometry(1, 40, 28);
let meshes = [];
function syncMeshes() {
  meshes.concat(contacts).forEach(m => world3.remove(m));
  contacts = world.balls.map(b => { const m = new THREE.Mesh(contactGeo, contactMat); m.scale.setScalar(b.r * 2.5); m.position.z = 0.0012; m.renderOrder = 1; world3.add(m); return m; });
  meshes = world.balls.map(b => {
    const m = new THREE.Mesh(geoBall, bMat[b.kind]); m.scale.setScalar(b.r); m.castShadow = true; m.receiveShadow = true;
    m.quaternion.setFromEuler(new THREE.Euler(b.kind === 'black' ? 0.5 : Math.random() * 6, Math.random() * 6, 0)); world3.add(m); return m;
  });
}
const cueG = new THREE.Group(); // points along +x with the tip at the origin
const tipMat = std({ color: '#2f7fb0', roughness: 0.95 }), shaftMat = std({ map: wood('#ffffff', '#5a3a1c'), roughness: 0.3 }), buttMat = std({ roughness: 0.25 });
{
  const cyl = (r1, r2, l, x, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, l, 20), mat); m.rotation.z = -Math.PI / 2; m.position.x = x - l / 2; m.castShadow = true; cueG.add(m); };
  cyl(0.0042, 0.0045, 0.006, 0, tipMat);
  cyl(0.0046, 0.0048, 0.012, -0.006, M.brass);
  cyl(0.0048, 0.0105, 0.95, -0.018, shaftMat);
  cyl(0.0105, 0.014, 0.44, -0.968, buttMat);
  world3.add(cueG);
}
class Ribbon {
  constructor(color, opacity) {
    this.n = 400; this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.n * 6); const idx = [];
    for (let i = 0; i < this.n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; world3.add(this.mesh);
  }
  set(pts, w = 0.0016) {
    const m = Math.min(pts.length, this.n);
    for (let i = 0; i < m; i++) {
      const p = pts[Math.max(0, i - 1)], q = pts[Math.min(m - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const nx = -(q[1] - p[1]) / l * w, ny = (q[0] - p[0]) / l * w;
      this.pos.set([pts[i][0] + nx, pts[i][1] + ny, 0.003, pts[i][0] - nx, pts[i][1] - ny, 0.003], i * 6);
    }
    this.geo.setDrawRange(0, Math.max(0, m - 1) * 6); this.geo.attributes.position.needsUpdate = true; this.mesh.visible = m > 1;
  }
}
const lineAim = new Ribbon('#ffffff', 0.75), lineObj = new Ribbon('#ffe27a', 0.95), lineCue = new Ribbon('#9be8ff', 0.95);
const ghost = new THREE.Mesh(new THREE.RingGeometry(SPEC.cueR - 0.0022, SPEC.cueR, 40), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
ghost.position.z = 0.003; ghost.renderOrder = 2; world3.add(ghost);
const halo = new THREE.Mesh(new THREE.RingGeometry(0.034, 0.039, 40), new THREE.MeshBasicMaterial({ color: '#f7c52d', transparent: true, depthWrite: false, toneMapped: false }));
halo.position.z = 0.003; world3.add(halo);

// ---------- Table set-ups ----------
const O = (kind, x, y) => [kind, x, y];
const SETUPS = [
  { name: 'Break', note: 'Full rack, black on its spot', hand: true, go() {
    const rows = ['R', 'YR', 'R8Y', 'YRYR', 'RYYRY'], out = [O('cue', -0.68, 0.12)], s = SPEC.ballR + 0.00005;
    rows.forEach((r, i) => [...r].forEach((c, j) => out.push(O({ R: 'red', Y: 'yellow', 8: 'black' }[c], SPOT + (i - 2) * s * 1.7321, (j - i / 2) * 2 * s + (Math.random() - .5) * 3e-5))));
    return out; }, dir: () => Math.atan2(-0.12, SPOT - 2 * SPEC.ballR * 1.732 + 0.68) },
  { name: 'Screw back', note: 'Dead straight. Strike low and bring it back', spin: [0, -0.4], go: () => [O('cue', 0.28, -0.18), O('red', 0.6, 0.14)], dir: () => Math.PI / 4 },
  { name: 'Middle pocket cut', note: 'Half-ball pot, then control the cue ball', go: () => [O('cue', -0.32, -0.1), O('yellow', -0.06, 0.24), O('black', SPOT, 0)], dir: () => Math.atan2(0.34, 0.26) },
  { name: 'Side off the cushion', note: 'Try left, none and right and watch the angle change', spin: [0.35, 0.1], go: () => [O('cue', -0.55, -0.2), O('red', 0.72, -0.3)], dir: () => 0.72 },
  { name: 'Open table', note: 'A random spread to clear', hand: true, go() {
    const out = [O('cue', -0.68, 0)], kinds = ['black', ...Array(5).fill('red'), ...Array(5).fill('yellow')];
    for (const k of kinds) for (let t = 0; t < 500; t++) { const x = (Math.random() - .42) * 1.45, y = (Math.random() - .5) * 0.78; if (out.every(o => Math.hypot(o[1] - x, o[2] - y) > 0.075)) { out.push(O(k, x, y)); break; } }
    return out; }, dir: () => 0 }
];

// ---------- Game state ----------
let world = new World(table, feel, []);
let aim = 0, spin = { x: 0, y: 0 }, elUser = 0, power = 0, busy = false, hand = false, topView = false, walk = false, shots = 0;
let before = null, strike = null, camH = 0.36, shotDir = 0, shotPos = [0, 0], dirty = 30, aimDirty = true;
let mode = 'menu', kind = '', opp = null, frame = null, chalks = [1, 1], cpu = null, ended = false, log = null, visit = 0, chalking = 0, cueEl = 0.07;
const cue = () => world.balls[0];
const poke = (n = 3) => { dirty = Math.max(dirty, n); };
const isCpu = i => !!opp && i === 1;
let match = { bo: 1, score: [0, 0], breaker: 0 }, held = false;
const canPlay = () => mode !== 'menu' && !busy && !cpu && !ended && !chalking && !day?.wait;
const seat = () => kind === 'two' && frame ? frame.turn : 0;                 // whose chalk and cue are in use
const level = () => cpu || (busy && frame && isCpu(frame.turn)) ? 0.8 : set.chk ? chalks[seat()] : 1;
const chalkColor = () => cpu || (busy && frame && isCpu(frame.turn)) ? opp.chalk : CHALKS[(set.chalkC + (seat() ? 2 : 0)) % CHALKS.length];
const angleNow = () => cueAngle(world, aim, spin, Math.max(0.07, elUser));

let store = { streak: 0, best: 0, won: 0, played: 0, high: 0, gold: false, game: null, rec: {}, tut: false };
try { store = { ...store, ...JSON.parse(localStorage.getItem('chalkup') || '{}') }; } catch {}
const keep = () => { try { localStorage.setItem('chalkup', JSON.stringify(store)); } catch {} };
const serial = () => {
  if (mode === 'menu' || ended || !frame && kind !== 'prac') return null;
  if (rp) return store.game;
  const b = busy && before ? before : null;
  return { kind, match, ext: clock.ext, opp: opp?.id || '', frame: b ? b.frame : frame, chalks: b ? b.chalks : chalks, hand: b ? b.hand : hand, shots, visit: b ? b.visit : visit, balls: (b ? b.balls : world.balls).map(x => ({ ...x, fall: null })) };
};
const saveGame = () => { if (frame && !rp) store.game = serial(); keep(); };

function setTable(list) {
  world = new World(table, feel, list.map((o, n) => makeBall(n, o[0], o[1], o[2], n ? SPEC.ballR : SPEC.cueR)));
  busy = false; strike = null; power = 0; elUser = 0; cpu = null; ended = false; before = null; chalking = 0; wipeBall(); syncMeshes();
}
function load(i) { // practice
  const s = SETUPS[i]; enter('prac'); opp = null; frame = null; shots = 0; chalks = [1, 1];
  setTable(s.go()); hand = !!s.hand; aim = s.dir(); setSpin(...(s.spin || [0, 0])); ui(); aimDirty = true; poke(60);
}
function enter(k) { // clear away whatever mode came before
  mode = 'play'; kind = k; if (k !== 'daily') { day = null; rings.visible = false; } if (k !== 'tut' && lesson) { lesson = null; showTip(); } rec = null; cine = null; rp = null; $('skip').hidden = true; tableFor();
}
function rackUp() { setTable(SETUPS[0].go()); hand = true; aim = SETUPS[0].dir(); setSpin(0, 0); }
function startMatch(k, reg, breaker = 0, keepMatch = false) {
  enter(k); opp = reg; if (!keepMatch) match = { bo: k === 'stay' ? 1 : set.bo, score: [0, 0], breaker }; match.breaker = breaker; clock.ext = [1, 1]; chalks = [1, 1]; visit = 0; shots = 0;
  rackUp(); frame = newFrame(k === 'two' ? ['Player 1', 'Player 2'] : ['You', reg.name], breaker, !!set.blk);
  saveGame(); nextTurn(true); ui(); aimDirty = true; poke(60);
  const who = breaker ? `${frame.names[1]} to break.` : `${frame.names[0] === 'You' ? 'You' : 'Player 1'} to break. Drag the cue ball to place it.`;
  say(who, reg && `${reg.name}: ${pick(reg.say.start)}`);
}
function resume(g) {
  enter(g.kind); match = g.match || { bo: 1, score: [0, 0], breaker: 0 }; clock.ext = g.ext || [1, 1]; opp = REGULARS.find(r => r.id === g.opp) || null; frame = g.frame; chalks = g.chalks; shots = g.shots; visit = g.visit || 0;
  setTable([]); world.balls = g.balls.map(b => ({ ...b })); hand = g.hand; syncMeshes(); setSpin(0, 0); aimAtNearest(); nextTurn(true); ui(); aimDirty = true; poke(60);
}
function toMenu() { if (rp) endReplay(); if (mode === 'play' && !ended) saveGame(); enter(kind === 'daily' || kind === 'tut' ? '' : kind); mode = 'menu'; frame = null; ended = false; cpu = null; busy = false; strike = null; topView = walk = false; say(''); ui(); poke(60); }
const pick = a => a[Math.floor(Math.random() * a.length)];
function aimAtNearest() { const c = cue(); let d = 9; for (const b of world.balls) if (b !== c && b.on) { const e = Math.hypot(b.x - c.x, b.y - c.y); if (e < d) { d = e; aim = Math.atan2(b.y - c.y, b.x - c.x); } } }

function nextTurn(quiet) {
  if (!isCpu(frame.turn)) { watch.held = false; watch.pitch = 0.62; settling = 0.9; }
  if (!frame || frame.over) return;
  resetClock();
  if (isCpu(frame.turn)) cpu = { gen: think(world, frame, opp), phase: 'think', t: 0, res: null };
  else { cpu = null; if (kind === 'two' && !quiet) aimDirty = true; }
}
function runCpu(dt) {
  cpu.t += dt; poke();
  if (cpu.phase === 'think') {
    const t0 = performance.now();
    while (!cpu.res && performance.now() - t0 < 9) { const r = cpu.gen.next(); if (r.done) cpu.res = r.value; }
    if (cpu.res && cpu.t > 0.9) {
      const r = cpu.res; if (r.place) { const c = cue(); c.x = r.place.x; c.y = r.place.y; }
      let d = r.aim - aim; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      hand = false; setSpin(r.side || 0, r.vert); Object.assign(cpu, { phase: 'aim', t: 0, from: aim, by: d, p: clamp(powerFor(r.speed), 0.04, 1) });
    }
  } else if (cpu.phase === 'aim') {
    const k = Math.min(1, cpu.t / 0.9), e = k * k * (3 - 2 * k); aim = cpu.from + cpu.by * e; if (k === 1) { cpu.phase = 'pull'; cpu.t = 0; }
  } else {
    const k = Math.min(1, cpu.t / 0.6); power = cpu.p * k * k * (3 - 2 * k); if (cpu.t > 0.75) { const p = cpu.p; shoot(p, true); }
  }
}

function shoot(p, byCpu) {
  if (busy || p < 0.03 || (!byCpu && !canPlay())) return;
  const off = Math.hypot(spin.x, spin.y), lvl = level(), col = chalkColor(), mis = !byCpu && Math.random() < miscueRisk(off, lvl);
  before = { balls: world.balls.map(b => ({ ...b })), aim, spin: { ...spin }, el: elUser, hand, shots, visit, chalks: [...chalks], marks: marks.map(m => ({ ...m })), frame: frame && { ...frame, colour: [...frame.colour] } };
  strike = { t: 0, p, speed: speedOf(p), dir: aim, side: spin.x, vert: spin.y, el: angleNow(), mis, lvl, col };
  if (mis) { // the tip slides off: weak, skewed, no spin to speak of
    const s = Math.abs(spin.x) > 0.06 ? Math.sign(spin.x) : Math.random() < 0.5 ? -1 : 1;
    strike.speed *= 0.22 + Math.random() * 0.2; strike.dir += s * (0.06 + Math.random() * 0.16); strike.side *= 0.2; strike.vert *= 0.1;
  }
  if (!byCpu && set.chk) chalks[seat()] = Math.max(0, chalks[seat()] - chalkWear(off, p) * (mis ? 2 : 1));
  plan = lookAhead(world, strike); cine = frame && !frame.isBreak ? planCine(plan, wants(frame, world.balls)[0] === 'black') : null; simT = 0;
  rec = { balls: before.balls.map(b => ({ ...b })), aim, spin: { ...spin }, strike: { ...strike }, pot: plan.pots.find(q => q.kind !== 'cue'), good: false };
  cpu = null; busy = true; hand = false; shots++; shotDir = strike.dir; if (!byCpu && !walk) { watch.a = strike.dir; watch.held = false; watch.pitch = 0.62; } shotPos = [cue().x, cue().y]; log = { first: null, potted: [], cueIn: false };
  aimDirty = true; say(''); ui(); poke(60);
}
function contact() { // the moment the tip meets the ball
  const s = strike, c = cue(), dx = Math.cos(aim), dy = Math.sin(aim), ce = Math.cos(s.el), se = Math.sin(s.el), a = spin.x, b = spin.y, m = Math.sqrt(1 - a * a - b * b);
  const n = [-m * ce * dx + a * dy + b * se * dx, -m * ce * dy - a * dx + b * se * dy, m * se + b * ce];
  world.events = []; world.strike(c, s.dir, s.speed, s.side, s.vert, s.el);
  markBall(n, s.col, s.mis ? 0.9 : s.lvl); if (!rp) clothMark(c.x, c.y, s.col, s.lvl);
  puff([c.x + n[0] * c.r, c.y + n[1] * c.r, c.r + n[2] * c.r], s.col, Math.round(4 + s.lvl * 16 * (0.4 + s.p)), 0.25);
  if (s.mis) { miscueSound(); if (!rp) say('Miscue! Chalk up, or strike nearer the centre.'); }
  else if (!files.play(ac, master, 'strike', 0.25 + s.p)) { burst(950, 1.1, 0.055, 0.25 + s.p * 0.8); tone(230, 0.08, 0.15 + s.p * 0.4); }
}
function retry() {
  if (!before || kind !== 'prac') return;
  const b = before; world.balls = b.balls.map(x => ({ ...x })); world.events = []; aim = b.aim; hand = b.hand; shots = b.shots; chalks = b.chalks; elUser = b.el;
  busy = false; strike = null; before = null; power = 0; syncMeshes(); marks = b.marks; paintMarks(); setSpin(b.spin.x, b.spin.y); say('Same shot again'); ui(); aimDirty = true; poke(60);
}
function respot() { // cue ball back behind the line
  const c = cue(); let y = 0; const free = v => world.balls.every(b => b === c || !b.on || Math.hypot(b.x + 0.68, b.y - v) > b.r + c.r + 0.002);
  while (!free(y) && y < 0.4) y = y <= 0 ? -y + 0.03 : -y;
  Object.assign(c, { x: -0.68, y, z: 0, on: true, fall: null }); hand = true; wipeBall();
}
function settle() {
  busy = false; power = 0; elUser = 0; setSpin(0, 0);            // every new shot starts from centre ball
  const c = cue(); if (rec) rec.good = !!rec.pot && !log.cueIn;
  if (kind === 'daily') { dailyDone(); if (!c.on) c.on = false; }
  else if (kind === 'tut') { if (!c.on) respot(); hand = false; lessonShot(); }
  else if (!frame) {
    if (!c.on) { respot(); say('In-off. Drag the cue ball anywhere behind the line.'); }
    else if (!world.balls.some(b => b.on && b !== c)) say(`Table cleared in ${shots} shot${shots === 1 ? '' : 's'}`);
  } else {
    const me = frame.turn, r = judge(frame, log, world.balls);
    if (r.rerack) { rackUp(); say(r.msg); }
    else {
      if (r.pots) { visit += r.pots; if (!isCpu(me)) store.high = Math.max(store.high, visit); }
      if (!c.on) respot();
      hand = frame.hand;
      if (frame.over) return finish();
      if (frame.turn !== me) visit = 0;
      let q = ''; if (isCpu(me)) { const k = r.foul ? 'foul' : r.pots ? 'pot' : 'miss'; if (Math.random() < { foul: 0.7, pot: 0.2, miss: 0.3 }[k]) q = pick(opp.say[k]); }
      let m = r.msg; if (hand && !isCpu(frame.turn)) m += ' Drag the cue ball to place it.'; if (!m && kind === 'two' && frame.turn !== me) m = `${frame.names[frame.turn]} to play.`;
      if (m || q) say(m, q && `${opp.name}: ${q}`);
    }
    if (!isCpu(frame.turn)) { const d = world.balls; if (!d[0].on) respot(); }
    saveGame(); nextTurn();
  }
  ui(); aimDirty = true; poke(60);
}
function finish() {
  ended = true; const won = frame.winner === 0, i = REGULARS.indexOf(opp), need = Math.ceil(match.bo / 2), w = frame.names[frame.winner]; let title, text = frame.reason, go;
  match.score[frame.winner]++; const over = match.score[frame.winner] >= need, [x, y] = match.score, tally = `${Math.max(x, y)}\u2013${Math.min(x, y)}`;
  if (opp) { store.played++; if (won) store.won++; const q = (store.rec[opp.id] ||= [0, 0]); q[won ? 0 : 1]++; text += ` “${pick(opp.say[won ? 'lose' : 'win'])}”`; }
  title = over && match.bo > 1 ? (w === 'You' ? `You win ${tally}` : `${w} wins ${tally}`) : w === 'You' ? 'Your frame' : match.bo > 1 ? `${w}’s frame` : `${w} wins`;
  if (!over) { text += x === y ? ` It’s ${x}\u2013${y}.` : ` ${x > y ? frame.names[0] : frame.names[1]} lead${(x > y ? frame.names[0] : '') === 'You' ? '' : 's'} ${tally}, best of ${match.bo}.`; go = 'Next frame'; }
  else go = match.bo > 1 ? 'Play another match' : kind === 'two' ? 'Rack them up again' : 'Rematch';
  if (kind === 'stay') {
    if (won) {
      store.streak++; store.best = Math.max(store.best, store.streak);
      if (i === REGULARS.length - 1 && !store.gold) { store.gold = true; title = 'You’ve cleared the pub'; text += ' The Landlord hands over his brass-butted cue and gold chalk. They’re yours in Settings.'; }
      else text += store.streak === 1 ? ' One down, four to go.' : ` That’s ${store.streak} on the trot.`;
      go = `Next up: ${REGULARS[store.streak % REGULARS.length].name}`;
    } else { text += store.streak ? ` Your run ends at ${store.streak}.` : ''; store.streak = 0; go = `Back in the queue: ${REGULARS[0].name}`; }
  }
  match.over = over; store.game = null; keep(); if (!files.play(ac, master, 'win', 0.8)) bell(); syncLook();
  $('endT').textContent = title; $('endP').textContent = text; $('endGo').textContent = go; $('endRe').hidden = !rec?.good; ui(); poke(60);
  setTimeout(() => { if (ended) $('sEnd').classList.add('on'); }, 900);
}
const nextFrame = () => { if (kind === 'stay') startMatch('stay', REGULARS[store.streak % REGULARS.length], 1 - match.breaker); else startMatch(kind, opp, 1 - match.breaker, !match.over); };
$('endGo').onclick = () => { $('sEnd').classList.remove('on'); audio(); nextFrame(); };
$('endMenu').onclick = () => { $('sEnd').classList.remove('on'); if (!match.over) nextFrame(); toMenu(); };

// ---------- Shot clock ----------
// Competition timing: 45 seconds a shot, counted down from 5, one 15 second extension each per frame. Running out is a foul.
const clock = { left: 0, ext: [1, 1], shown: -1, pull: 0 };
const clockOn = () => !!frame && set.clk > 0 && !frame.isBreak && !frame.over;
const paused = () => document.hidden || !!document.querySelector('.sheet.on:not(#sSpin)');
function resetClock() { clock.left = set.clk; clock.shown = -1; showClock(); }
function showClock() {
  const on = clockOn(), n = Math.max(0, Math.ceil(clock.left)), el = $('clock'), mine = on && !cpu && !busy && !isCpu(frame.turn); el.hidden = !on; if (!on) return;
  $('clockN').textContent = n; el.style.setProperty('--k', clamp(clock.left / set.clk, 0, 1)); el.classList.toggle('hot', n <= 5 && mine);
  const can = mine && clock.ext[frame.turn] > 0; el.disabled = !can; $('clockX').textContent = clock.ext[frame.turn] ? '+15' : 'used'; el.setAttribute('aria-label', `${n} seconds left. ${can ? 'Tap for 15 more' : ''}`);
}
function runClock(dt) {
  if (!clockOn() || busy || ended || rp || paused()) return;
  if (cpu) { clock.left = Math.max(9, clock.left - dt); if (Math.ceil(clock.left) !== clock.shown) { clock.shown = Math.ceil(clock.left); showClock(); } return; }
  clock.left -= dt; const n = Math.ceil(clock.left);
  if (n !== clock.shown) { if (n <= 5 && n > 0 && clock.shown > 0 && !(ac && files.play(ac, master, 'tick', 0.8))) { tone(n === 1 ? 1320 : 980, 0.07, 0.25); } clock.shown = n; showClock(); }
  if (clock.left <= 0) timeUp();
}
function extend() { if (!clockOn() || busy || cpu || !clock.ext[frame.turn]) return; clock.ext[frame.turn] = 0; clock.left += 15; clock.shown = -1; audio(); say('Extension. 15 more seconds.'); showClock(); }
function timeUp() {
  const r = timeFoul(frame, world.balls); clock.pull++; visit = 0; chalking = 0; elUser = 0; setSpin(0, 0); setPower(0); $('sSpin').classList.remove('on'); hand = frame.hand;
  if (!(ac && files.play(ac, master, 'timeup', 0.9))) { tone(330, 0.35, 0.3); tone(247, 0.5, 0.3, 0.2); }
  say(r.msg, opp && `${opp.name}: ${pick(['Any time you like.', 'We close at eleven, you know.', 'I’ve grown a beard.'])}`); saveGame(); nextTurn(); ui(); aimDirty = true; poke(60);
}
$('clock').onclick = extend;

// ---------- Big moments: slow camera on the black, and replays ----------
let simT = 0, plan = null, cine = null, rp = null, rec = null;
// Play the shot out ahead of time so the camera knows what's coming
function lookAhead(w, s) {
  w = w.clone(); w.events = []; const c = w.balls[0], black = w.balls.find(b => b.kind === 'black' && b.on), p = { pots: [], near: null }; w.strike(c, s.dir, s.speed, s.side, s.vert, s.el);
  for (let i = 0; i < 40000; i++) {
    if (!w.step()) break;
    if (w.events.length) { for (const e of w.events) if (e.t === 'pot') p.pots.push({ id: e.b.id, kind: e.b.kind, hole: e.b.fall || nearestHole(e.b), t: i * DT }); w.events = []; }
    if (black && black.on && !p.near && i % 20 === 0 && Math.hypot(black.vx, black.vy) > 0.05) { const h = nearestHole(black), dx = h.x - black.x, dy = h.y - black.y, d = Math.hypot(dx, dy); if (d < 0.2 && (black.vx * dx + black.vy * dy) / d > 0.6 * Math.hypot(black.vx, black.vy)) p.near = { hole: h, t: i * DT, id: black.id }; }
  }
  return p;
}
const nearestHole = b => table.holes.reduce((m, h) => Math.hypot(h.x - b.x, h.y - b.y) < Math.hypot(m.x - b.x, m.y - b.y) ? h : m);
function planCine(p, onBlack) {
  const b = p.pots.find(q => q.kind === 'black'), n = p.near; if (still || topView) return null;
  if (b) return { hole: b.hole, id: b.id, from: Math.max(0, b.t - 0.42), to: b.t + 0.12 };
  return n && onBlack ? { hole: n.hole, id: n.id, from: Math.max(0, n.t - 0.2), to: n.t + 0.5 } : null;
}
const cineOn = () => busy && ((cine && strike?.done && simT >= cine.from && simT <= cine.to) || !!rp);
const pace = () => rp ? (strike?.done ? 0.5 : 0.35) : cineOn() ? 0.2 : 1;
let wasCine = false;
function cineCam() { // low down behind the pocket, looking back at the ball coming in
  const h = rp ? rp.hole : cine.hole, b = world.balls.find(x => x.id === (rp ? rp.id : cine.id)), l = Math.hypot(h.x, h.y * (h.x ? 1.6 : 1)), ox = h.x / l, oy = h.y * (h.x ? 1.6 : 1) / l, seen = b.on || b.fall ? b : h, far = clamp(Math.hypot(seen.x - h.x, seen.y - h.y), 0.1, 1.4);
  gf = innerHeight > innerWidth ? 50 : 38; gu.set(0, 1, 0); const back = 0.2 + far * 0.22;
  gp.set(h.x + ox * back, 0.17 + far * 0.2, -(h.y + oy * back)); gt.set(h.x + (seen.x - h.x) * 0.6, 0.01, -(h.y + (seen.y - h.y) * 0.6));
}
const canReplay = () => !!rec && rec.good && !rp && !busy && !cpu && !chalking && mode !== 'menu';
function replay() {
  if (!canReplay()) return; audio(); setPower(0);
  rp = { hole: rec.pot.hole, id: rec.pot.id, end: rec.pot.t + 0.55, world, quats: meshes.map(m => m.quaternion.clone()), marks: marks.map(m => ({ ...m })), aim, spin: { ...spin }, el: elUser, hand, sheet: $('sEnd').classList.contains('on') ? 'sEnd' : $('sDay').classList.contains('on') ? 'sDay' : '' };
  $('sEnd').classList.remove('on'); $('sDay').classList.remove('on');
  world = new World(table, feel, rec.balls.map(b => ({ ...b }))); syncMeshes(); aim = rec.aim; setSpin(rec.spin.x, rec.spin.y); shotPos = [cue().x, cue().y]; shotDir = rec.strike.dir; log = { first: null, potted: [], cueIn: false };
  strike = { ...rec.strike, t: -0.25, done: false }; simT = 0; cueEl = strike.el; busy = true; hand = false; snap = true; $('skip').hidden = false; ui(); poke(60);
}
function endReplay() {
  if (!rp) return; const r = rp; rp = null; world = r.world; busy = false; strike = null; syncMeshes(); meshes.forEach((m, i) => m.quaternion.copy(r.quats[i])); marks = r.marks; paintMarks();
  aim = r.aim; elUser = r.el; hand = r.hand; setSpin(r.spin.x, r.spin.y); power = 0; snap = true; $('skip').hidden = true; if (r.sheet) $(r.sheet).classList.add('on'); ui(); aimDirty = true; poke(60);
}
$('skip').onclick = endReplay; $('bReplay').onclick = $('endRe').onclick = $('dayRe').onclick = replay;

// ---------- Daily shot ----------
let day = null; // { n, go, live }
const RINGS = [[0.03, 0.9], [0.12, 0.42], [0.24, 0.28], [0.36, 0.18]], rings = new THREE.Group(); rings.visible = false; world3.add(rings);
RINGS.forEach(([r, o], i) => { const m = new THREE.Mesh(i ? new THREE.RingGeometry(r - 0.004, r, 64) : new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: o, depthWrite: false })); m.position.z = 0.0016; m.renderOrder = 1; rings.add(m); });
const today = () => { const n = dayNumber(); if (store.day?.n !== n) store.day = { n, goes: [] }; return store.day; };
function setDaily() {
  day.wait = false; const s = shotFor(day.n), K = { c: 'cue', r: 'red', y: 'yellow', b: 'black' }; setTable(s.b.map(([k, x, y]) => [K[k], x, y])); chalks = [1, 1]; hand = false; rings.visible = true; rings.position.set(s.t[0], s.t[1], 0);
  const r = world.balls[1]; aim = Math.atan2(r.y - cue().y, r.x - cue().x); setSpin(0, 0); ui(); aimDirty = true; poke(60);
}
function startDaily() {
  const d = today(); enter('daily'); opp = null; frame = null; shots = 0; topView = true; walk = false; day = { n: d.n, live: d.goes.length < 3 }; setDaily();
  say(day.live ? 'Pot the red and finish the white in the rings. Three goes, best one counts.' : 'Your three goes are done, but you can keep practising it.');
}
function dailyDone() {
  const c = cue(), t = shotFor(day.n).t, pot = log.potted.includes('red') && log.first === 'red' && !log.cueIn && !log.potted.includes('black'), dist = c.on ? Math.hypot(c.x - t[0], c.y - t[1]) : 9, p = points(pot, dist), d = today(); rec.points = p;
  say(log.cueIn ? 'In-off. No score.' : !pot ? (log.first && log.first !== 'red' ? 'Wrong ball first. No score.' : 'Missed the pot. No score.') : p >= 98 ? `${p}! Dead centre.` : `${p} out of 100. ${Math.round(dist * 100)}cm from the middle.`);
  day.wait = true;
  if (day.live && d.n === day.n && d.goes.length < 3) {
    d.goes.push(p); if (d.goes.length === 1) { store.dayRun = store.lastDay === day.n - 1 ? (store.dayRun || 0) + 1 : 1; store.lastDay = day.n; } keep();
    if (d.goes.length === 3) { day.live = false; day.over = true; const at = day; setTimeout(() => { (function wait() { if (day !== at || kind !== 'daily' || mode !== 'play') return; rp || busy ? setTimeout(wait, 500) : dayEnd(); })(); }, 1700); day.wait = true; return; }
  }
  const at = world; setTimeout(function again() { if (world === at && kind === 'daily' && mode === 'play' && !busy) setDaily(); else if (rp && rp.world === at) setTimeout(again, 800); }, 2100);
}
const best = g => Math.max(0, ...g), squares = g => g.map(p => p >= 90 ? '🟡' : p >= 70 ? '🟢' : p >= 40 ? '🔴' : '⚫').join('');
const shareText = () => { const d = today(), u = /claude/.test(location.host) ? '' : '\n' + location.origin + location.pathname; return `Chalk Up daily shot ${d.n}\n${squares(d.goes)} Best: ${best(d.goes)}/100${u}`; };
function dayEnd() {
  const d = today(), b = best(d.goes); day.over = false; bell(); $('dayT').textContent = `${b} out of 100`; $('dayP').textContent = `${b >= 95 ? 'That’s going on the wall.' : b >= 75 ? 'Tidy. Very tidy.' : b >= 40 ? 'Potted it. Now find the rings.' : 'Tough one. Same time tomorrow?'}${store.dayRun > 1 ? ` That’s ${store.dayRun} days running.` : ''}`;
  $('dayGoes').replaceChildren(...d.goes.map((p, i) => { const r = document.createElement('div'), a = document.createElement('span'), e = document.createElement('i'), n = document.createElement('b'); a.textContent = `Go ${i + 1}`; e.style.setProperty('--w', p + '%'); n.textContent = p; if (p === b) r.className = 'top'; r.append(a, e, n); return r; }));
  $('dayRe').hidden = !rec?.good; $('dayShare').textContent = 'Share your score'; $('sDay').classList.add('on'); ui();
}
$('dayShare').onclick = async () => {
  const t = shareText(); let ok = false;
  if (navigator.share) try { await navigator.share({ text: t }); ok = true; } catch (e) { if (e.name === 'AbortError') return; }
  if (!ok) try { await navigator.clipboard.writeText(t); $('dayShare').textContent = 'Copied. Paste it in the chat'; } catch { $('dayShare').textContent = 'Couldn’t copy. Take a screenshot'; }
};
$('dayAgain').onclick = () => { $('sDay').classList.remove('on'); startDaily(); }; $('dayMenu').onclick = () => { $('sDay').classList.remove('on'); toMenu(); };

// ---------- First lesson ----------
let lesson = null; // { step, then }
const STEPS = [
  { set: 'pot', el: 'view', text: 'Drag left or right on the table until the line runs through the red.', ok: () => Math.abs(aim) < 0.014 && !lesson.touch },
  { el: 'pow', text: 'Lovely. Now pull the power bar down about a third and let go.', shot: r => r ? 'Get in! That’s a pot.' : null, miss: 'Close. Line it up and try again.' },
  { set: 'screw', el: 'spin', text: 'Now make the white come back. Tap the white ball at the bottom, then drag the dot low.', ok: () => spin.y < -0.2 && !$('sSpin').classList.contains('on') },
  { el: 'pow', text: 'Pull the power back to about halfway and let go.', shot: () => 'See it come back? That’s screw. Left and right add side.' },
  { set: 'chalk', el: 'chalk', text: 'Spin wears your chalk off, and low chalk means miscues. Tap the cube to chalk up.', ok: () => chalks[0] > 0.95 && !chalking },
  { text: 'That’s all you need. Drag to look round while the balls are rolling, and tap a ball to line up on it.', done: true }
];
function startLesson(then) { enter('tut'); opp = null; frame = null; topView = walk = false; lesson = { step: -1, then }; stepTo(0); }
function stepTo(i) {
  const s = STEPS[i]; lesson.step = i;
  if (s.set) { setTable([['cue', -0.1, 0], ['red', 0.42, 0]]); if (s.set === 'pot') { const h = table.holes.find(q => q.x > 0 && q.y > 0); setTable([['cue', h.x - 0.78, h.y - 0.78], ['red', h.x - 0.34, h.y - 0.34]]); }
    else { const h = table.holes.find(q => q.x > 0 && q.y < 0); setTable([['cue', h.x - 0.66, h.y + 0.66], ['red', h.x - 0.36, h.y + 0.36]]); }
    lesson.line = Math.atan2(world.balls[1].y - cue().y, world.balls[1].x - cue().x); aim = lesson.line + (s.set === 'pot' ? 0.16 : 0); chalks = [s.set === 'chalk' ? 0.15 : 1, 1]; hand = false; setSpin(0, 0); aimDirty = true; }
  ui(); showTip(); poke(60);
}
function showTip(extra) {
  const s = lesson && STEPS[lesson.step]; $('tip').hidden = !s; document.querySelectorAll('.pulse').forEach(e => e.classList.remove('pulse')); if (!s) return;
  $('tipT').textContent = (extra ? extra + ' ' : '') + s.text; $('tipGo').hidden = !s.done; $('tipSkip').hidden = !!s.done; if (s.el && s.el !== 'view') $(s.el).classList.add('pulse'); $('tip').style.top = $('hud').getBoundingClientRect().bottom + 8 + 'px';
}
function runLesson() { const s = STEPS[lesson.step]; if (!s.ok || busy || chalking) return; if (lesson.step === 0) { if (Math.abs(aim - lesson.line) < 0.012 && !held) stepTo(1); } else if (s.ok()) stepTo(lesson.step + 1); }
function lessonShot() {
  const s = STEPS[lesson.step], pot = log.potted.includes('red'); if (!s.shot) { const i = STEPS.slice(0, lesson.step + 1).findLastIndex(x => x.set); stepTo(i); return; }
  const at = lesson, m = s.shot(pot); setTimeout(() => { if (lesson !== at || busy) return; if (m) { stepTo(lesson.step + 1); showTip(m); } else { stepTo(0); showTip(s.miss); } }, 700);
}
function endLesson() { const then = lesson?.then; lesson = null; store.tut = true; keep(); showTip(); busy = false; strike = null; if (then) then(); else toMenu(); }
$('tipGo').onclick = $('tipSkip').onclick = () => { audio(); endLesson(); };
const first = go => () => { audio(); if (!store.tut && !store.played) startLesson(go); else go(); };

// Daily shots always use the standard table, so scores are fair whatever you've changed in Settings
function tableFor() { const std = kind === 'daily' || kind === 'tut'; if (std === stdTable) return; stdTable = std; applyFeel(); buildTableMesh(); }

// ---------- Chalk: dust, the cube, and marks on the cloth ----------
const DN = 90, dustPos = new Float32Array(DN * 3).fill(9), dustV = [], dustGeo = new THREE.BufferGeometry(), dustCol = new Float32Array(DN * 3);
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3)); dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.009, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, map: canvasTex(32, 32, g => { const r = g.createRadialGradient(16, 16, 1, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }) }));
dust.frustumCulled = false; world3.add(dust); let dustT = 0, dustI = 0;
function puff(p, col, n, v) {
  const c = new THREE.Color(col).lerp(new THREE.Color('#fff'), 0.25);
  for (let i = 0; i < n; i++) {
    const k = dustI++ % DN, a = Math.random() * 7, u = Math.random() * v; dustPos.set([p[0], p[1], p[2]], k * 3); c.toArray(dustCol, k * 3);
    dustV[k] = [Math.cos(a) * u, Math.sin(a) * u, Math.random() * v * 0.9, 0.5 + Math.random() * 0.6];
  }
  dustT = 1.2; dustGeo.attributes.color.needsUpdate = true; poke();
}
function runDust(dt) {
  dustT -= dt; poke();
  for (let k = 0; k < DN; k++) { const v = dustV[k]; if (!v) continue; v[3] -= dt; if (v[3] <= 0) { dustPos[k * 3 + 2] = 9; dustV[k] = null; continue; } const f = Math.exp(-dt * 4); v[0] *= f; v[1] *= f; v[2] = v[2] * f - dt * 0.18; for (let j = 0; j < 3; j++) dustPos[k * 3 + j] += v[j] * dt; if (dustPos[k * 3 + 2] < 0.001) dustPos[k * 3 + 2] = 0.001; }
  dustGeo.attributes.position.needsUpdate = true;
}
const smudges = [], smudgeTex = canvasTex(64, 64, g => { for (let i = 0; i < 260; i++) { const a = Math.random() * 7, d = Math.abs(Math.random() + Math.random() - 1) * 30; g.fillStyle = `rgba(255,255,255,${0.5 * (1 - d / 31)})`; g.fillRect(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 2, 2); } }); let smudgeI = 0;
function clothMark(x, y, col, amount) {
  const i = smudgeI++ % 24; let m = smudges[i];
  if (!m) { m = smudges[i] = new THREE.Mesh(contactGeo, new THREE.MeshBasicMaterial({ map: smudgeTex, transparent: true, depthWrite: false })); m.position.z = 0.0008; world3.add(m); }
  m.material.color.set(col); m.material.opacity = 0.15 + 0.4 * amount; m.position.x = x - Math.cos(aim) * 0.02; m.position.y = y - Math.sin(aim) * 0.02; m.rotation.z = Math.random() * 7; m.scale.setScalar(0.03 + Math.random() * 0.02);
}
const cubeMat = std({ roughness: 0.95 }), cubeG = new THREE.Group();
{ const paper = std({ color: '#efe6d2', roughness: 0.8 }), body = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.022), cubeMat), band = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.0226, 0.0226), paper);
  body.castShadow = true; body.position.x = 0.012; band.position.x = 0.0165; cubeG.add(body, band); cubeG.visible = false; world3.add(cubeG); }
function chalkUp() { if (!canPlay() || !set.chk) return; $('sSpin').classList.remove('on'); chalking = 0.0001; audio(); squeak(); ui(); poke(60); }
function runChalk(dt) {
  const was = chalking; chalking += dt; poke();
  const start = chalks[seat()]; chalks[seat()] = Math.max(start, Math.min(1, chalking / 0.8));
  if (Math.floor(was / 0.12) !== Math.floor(chalking / 0.12)) { const p = cueG.position; puff([p.x, p.y, p.z], chalkColor(), 7, 0.1); }
  if (chalking > 0.85) { chalks[seat()] = 1; chalking = 0; saveGame(); ui(); aimDirty = true; }
  showChalk();
}

// ---------- Aim guide: runs the real physics ahead of the shot ----------
// 3 full, 2 short, 1 line and ghost ball, 0 just a stub, -1 off. On Auto, better opponents give you less.
const guide = () => kind === 'daily' ? 2 : kind === 'tut' ? 3 : set.aim === 3 ? (opp ? opp.guide : 3) : set.aim ? set.aim + 1 : -1;
function predict() {
  aimDirty = false;
  const lv = guide(), show = canPlay() && lv >= 0;
  ghost.visible = false; lineAim.set([]); lineObj.set([]); lineCue.set([]);
  if (!show) return;
  const w = world.clone(), c = w.balls[0], path = [[c.x, c.y]], cp = [], op = [];
  w.strike(c, aim, speedOf(power > 0.03 ? power : 0.42), spin.x, spin.y, angleNow());
  const cap = lv === 3 ? 0.34 : lv === 2 ? 0.1 : 0; let obj = null, cl = 0, ol = 0, ended = false;
  for (let i = 1; i < 9000; i++) {
    if (!w.step()) break;
    if (!obj) {
      const h = w.events.find(e => e.t === 'ball'), k = w.events.find(e => e.t === 'cush');
      if (h) { obj = h.a === c ? h.b : h.a; path.push([c.x, c.y]); cp.push([c.x, c.y]); op.push([obj.x, obj.y]); ghost.position.x = c.x; ghost.position.y = c.y; ghost.visible = true; continue; }
      if (k && !cp.length) { path.push([c.x, c.y]); cp.push([c.x, c.y]); ended = true; }
      if (!c.on) { path.push([c.x, c.y]); break; }
      if (ended) { if (i % 12 === 0) { const l = cp[cp.length - 1]; cl += Math.hypot(c.x - l[0], c.y - l[1]); cp.push([c.x, c.y]); if (cl > cap) break; } }
      else if (i % 12 === 0) path.push([c.x, c.y]);
    } else if (i % 8 === 0) {
      if (cl < cap && c.on) { const l = cp[cp.length - 1]; cl += Math.hypot(c.x - l[0], c.y - l[1]); cp.push([c.x, c.y]); }
      if (ol < cap && obj.on) { const l = op[op.length - 1]; ol += Math.hypot(obj.x - l[0], obj.y - l[1]); op.push([obj.x, obj.y]); }
      if ((cl >= cap || !c.on || !isMoving(c)) && (ol >= cap || !obj.on || !isMoving(obj))) break;
    }
  }
  const thin = p => { const k = Math.ceil(p.length / 380); return k < 2 ? p : p.filter((_, i) => i % k === 0 || i === p.length - 1); };
  if (lv === 0) { ghost.visible = false; let l = 0, i = 1; for (; i < path.length && l < 0.32; i++) l += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); if (l > 0.32) { const [a, b] = [path[0], path[i - 1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(1, 0.32 / d); path.length = 1; path.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); } }
  if (lv < 2) { op.length = 0; cp.length = 0; }
  lineAim.set(thin(path)); lineObj.set(thin(op), 0.0024); lineCue.set(thin(cp), 0.0024);
}

// ---------- Sound (made in code, no files) ----------
let ac, noise, master; const files = makeSounds(), playFile = files.play; files.play = (...a) => set.snd ? playFile(...a) : true;
function audio() {
  if (!set.snd) return;
  if (!ac) {
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    master = ac.createDynamicsCompressor(); master.connect(ac.destination); files.load(ac);
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
  playMusic(); murmur();
}
const playMusic = () => { if (ac) files.music(ac, !document.hidden && !!set.mus && !!set.snd, set.mus / 10); };
const showTrack = () => { $('trackN').textContent = files.own || (files.tracks ? 'Built-in music' : 'No music yet'); $('trackX').hidden = !files.own; $('trackGo').textContent = files.own ? 'Change track' : 'Pick a track'; };
document.addEventListener('soundsready', showTrack); files.findOwn().then(showTrack);
document.addEventListener('visibilitychange', () => { if (!ac) return; playMusic(); (document.hidden ? ac.suspend() : ac.resume()).catch(() => {}); });
function burst(freq, q, dur, vol, type = 'bandpass', delay = 0) {
  if (!ac || !set.snd || vol < 0.003) return;
  const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.5, dur + 0.02);
}
function tone(freq, dur, vol, delay = 0) {
  if (!ac || !set.snd || vol < 0.003) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur);
}
function sounds(ev) {
  if (!ac || !set.snd) { if (ev.some(e => e.t === 'pot') && navigator.vibrate) try { navigator.vibrate(14); } catch {} return; }
  let clicks = 0;
  for (const e of ev) {
    if (e.t === 'ball' && clicks++ < 4) { const v = clamp(e.v / 4, 0, 1); if (files.play(ac, master, 'ball', v * 1.3, 0.94 + Math.random() * 0.12)) continue; burst(1750 + 700 * v, 1.6, 0.045, 0.1 + v * 1.1 - (v < 0.02 ? 0.09 : 0)); tone(1180 + Math.random() * 60, 0.05, v * 0.32); tone(190, 0.07, v * 0.55); }
    if (e.t === 'cush') { const v = clamp(e.v / 4, 0, 1); if (files.play(ac, master, 'cushion', v * 1.4)) continue; burst(180, 0.8, 0.14, v * 1.7, 'lowpass'); tone(85, 0.12, v * 0.5); }
    if (e.t === 'pot') {
      if (navigator.vibrate) try { navigator.vibrate(e.b.kind === 'cue' ? [20, 60, 20] : e.v > 1.5 ? 28 : 14); } catch {}
      if (files.play(ac, master, 'pot', 0.6 + Math.min(0.5, e.v / 6))) continue; const v = 0.6 + Math.min(0.5, e.v / 6);
      tone(88, 0.2, 0.75 * v); tone(142, 0.11, 0.4 * v); burst(520, 0.9, 0.07, 1.1 * v, 'lowpass'); burst(1500, 1.4, 0.03, 0.35 * v); // the thunk of leather and slate
    }
    if (e.t === 'down') { if (files.play(ac, master, 'return', 0.7)) continue; burst(300, 0.7, 0.13, 0.9, 'lowpass'); burst(240, 0.9, 0.7, 0.22, 'lowpass', 0.12); }
  }
}

// Pub noise: a dozen made-up voices talking over each other in the next room, rendered once then looped
let hum = null, humming = false, humOwn = false;
async function murmur() {
  const want = set.pub && set.snd && ac && mode !== undefined;
  if (hum) { hum.gain.setTargetAtTime(want ? (humOwn ? 0.36 : 2) * (set.pub / 10) ** 2 : 0, ac.currentTime, 0.4); return; }
  if (!want || humming) return; humming = true;
  try {
    await files.load(ac); let own = files.get('pub'); if (own) { // skip the sliver of silence MP3s add at each end, so the loop has no gap
      const d = own.getChannelData(0); let a = 0, b = d.length - 1; while (a < b && Math.abs(d[a]) < 0.002) a++; while (b > a && Math.abs(d[b]) < 0.002) b--; humOwn = true;
      const src = ac.createBufferSource(); src.buffer = own; src.loop = true; src.loopStart = a / own.sampleRate; src.loopEnd = b / own.sampleRate; hum = ac.createGain(); hum.gain.value = 0; src.connect(hum).connect(ac.destination); src.start(); return murmur(); }
    const sr = 22050, T = 14, F = 1.5, off = new OfflineAudioContext(1, sr * (T + F), sr), out = off.createBiquadFilter(); out.type = 'lowpass'; out.frequency.value = 1100; out.connect(off.destination);
    for (let v = 0; v < 13; v++) {
      const o = off.createOscillator(), a = off.createBiquadFilter(), b = off.createBiquadFilter(), g = off.createGain(), base = v % 3 ? 95 + Math.random() * 45 : 170 + Math.random() * 50, vol = 0.05 + Math.random() * 0.1; o.type = 'sawtooth';
      a.type = b.type = 'bandpass'; a.Q.value = 5; b.Q.value = 7; g.gain.value = 0; let t = Math.random() * 2;
      while (t < T + F) { const words = 3 + Math.random() * 12; for (let i = 0; i < words && t < T + F; i++) { const d = 0.09 + Math.random() * 0.16; o.frequency.setTargetAtTime(base * (1.18 - 0.35 * i / words + Math.random() * 0.12), t, 0.03); a.frequency.setTargetAtTime(300 + Math.random() * 450, t, 0.025); b.frequency.setTargetAtTime(900 + Math.random() * 1100, t, 0.025); g.gain.setTargetAtTime(vol * (0.4 + Math.random()), t, 0.02); g.gain.setTargetAtTime(vol * 0.06, t + d * 0.7, 0.03); t += d; } g.gain.setTargetAtTime(0, t, 0.05); t += 0.4 + Math.random() * 2.6; }
      o.connect(a).connect(g); o.connect(b).connect(g); g.connect(out); o.start();
    }
    const raw = (await off.startRendering()).getChannelData(0), n = sr * T, f = sr * F, buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0); let pk = 0;
    for (let i = 0; i < n; i++) { const k = i / f; d[i] = i < f ? raw[i] * k + raw[n + i] * (1 - k) : raw[i]; pk = Math.max(pk, Math.abs(d[i])); } for (let i = 0; i < n; i++) d[i] *= 0.22 / (pk || 1);
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; hum = ac.createGain(); hum.gain.value = 0; src.connect(hum).connect(ac.destination); src.start(); murmur();
  } catch { humming = false; }
}
const squeak = () => { if (files.play(ac, master, 'chalk', 0.8)) return; for (let i = 0; i < 4; i++) burst(2300 + (i % 2) * 700, 5, 0.12, 0.3, 'bandpass', i * 0.15); };
const miscueSound = () => { if (files.play(ac, master, 'miscue', 1)) return; burst(3800, 3, 0.07, 1.1); tone(1500, 0.05, 0.3); tone(900, 0.09, 0.2, 0.02); };
const bell = () => { for (const [f, d] of [[1240, 0], [1240, 0.28]]) { tone(f, 0.9, 0.22, d); tone(f * 2.76, 0.4, 0.07, d); } };

// ---------- Interface ----------
let msgT;
function say(t, quote) {
  const m = $('msg'); clearTimeout(msgT); if (!t && !quote) return m.classList.remove('on');
  m.replaceChildren(t || ''); if (quote) { const q = document.createElement('q'); q.textContent = quote; m.append(q); }
  m.style.top = $('hud').getBoundingClientRect().bottom + 8 + 'px'; m.classList.add('on'); msgT = setTimeout(() => m.classList.remove('on'), quote ? 5000 : 4200);
}
const pip = (c, gone) => { const i = document.createElement('i'); i.style.background = c === 'black' ? '#000' : COL[c]; if (gone) i.className = 'gone'; return i; };
function ui() {
  const B = document.body.classList; B.toggle('busy', !canPlay()); B.toggle('topv', topView); B.toggle('menu', mode === 'menu'); B.toggle('match', !!frame && mode !== 'menu');
  $('bView').textContent = topView ? 'Walk' : walk ? 'Cue view' : 'Top view'; $('bRetry').disabled = !before; $('bRetry').hidden = kind !== 'prac'; $('bReplay').hidden = !frame && kind !== 'daily'; $('bReplay').disabled = !canReplay() || ended; showClock();
  $('info').hidden = kind !== 'daily' || mode === 'menu'; if (day) { const g = today().goes; $('info').textContent = `Daily shot ${day.n}. ` + (day.live ? `Go ${g.length + (day.wait ? 0 : 1)} of 3. ` : 'Just practising. ') + (g.length ? `Best ${best(g)}` : ''); } $('bMenu').textContent = kind === 'prac' ? 'Shots' : 'Menu';
  $('tray').replaceChildren(...world.balls.filter(b => !b.on && !b.fall && b.kind !== 'cue').map(b => pip(b.kind)));
  if (frame) for (const i of [0, 1]) {
    const el = $('p' + i), col = frame.colour[i], on = frame.turn === i && !frame.over; el.classList.toggle('on', on);
    el.querySelector('b').textContent = frame.names[i]; const sc = el.querySelector('i.sc'); sc.hidden = match.bo < 2; sc.textContent = match.score[i]; el.querySelector('em').textContent = on && frame.shots > 1 ? '2 shots' : on && cpu ? 'Thinking' : '';
    const d = el.querySelector('.dots'), n = col ? leftOf(world.balls, col) : 0;
    if (!col) { const s = document.createElement('span'); s.textContent = frame.isBreak ? 'Ready to break' : 'Open table'; d.replaceChildren(s); }
    else if (!n) { const s = document.createElement('span'); s.textContent = 'On the black'; d.replaceChildren(pip('black'), s); }
    else d.replaceChildren(...Array.from({ length: 7 }, (_, k) => pip(col, k >= n)));
  }
  const down = world.balls.filter(b => !b.on && !b.fall && b.kind !== 'cue'); rackBalls.forEach((m, i) => { m.visible = !!down[i]; if (down[i]) m.material = bMat[down[i].kind]; });
  const key = store.streak + '/' + store.best; if (key !== boardKey) { boardKey = key; pub.chalkboard({ streak: store.streak, best: store.best, next: REGULARS[store.streak % REGULARS.length].name }); }
  if (mode === 'menu') home(); else drawFine();
  setPower(power); showChalk();
}
let boardKey = '';
document.fonts?.load?.('800 40px Rokkitt').then(() => { boardKey = ''; ui(); poke(); }).catch(() => {});
function home() {
  const g = store.game, r = $('mResume'), n = REGULARS[store.streak % REGULARS.length]; r.hidden = !g;
  if (g) r.textContent = g.kind === 'two' ? 'Carry on: two players' : `Carry on against ${REGULARS.find(x => x.id === g.opp)?.name}`;
  $('mStayN').textContent = store.streak ? `${store.streak} on the trot. Next up: ${n.name}` : `Beat all five regulars in a row. First up: ${n.name}`;
  { const d = today().goes; $('mDayN').textContent = !d.length ? 'Everyone gets the same shot. Three goes' : d.length < 3 ? `${3 - d.length} ${d.length === 2 ? 'go' : 'goes'} left. Best so far ${best(d)}` : `Today: ${best(d)} out of 100. New one tomorrow`; }
  $('stats').textContent = store.played ? `Won ${store.won} of ${store.played}. Best run ${store.best}. Most potted in a visit ${store.high}.` : '';
}
const mix = new THREE.Color();
function showChalk() {
  const l = set.chk ? chalks[seat()] : 1; document.body.style.setProperty('--chalk', CHALKS[(set.chalkC + (seat() ? 2 : 0)) % CHALKS.length]);
  $('lvl').firstElementChild.style.transform = `scaleX(${l})`; $('chalk').classList.toggle('low', l < 0.4); $('chalk').setAttribute('aria-label', `Chalk the cue. ${Math.round(l * 100)}% left`);
  mix.set(chalkColor()); tipMat.color.set('#6b4630').lerp(mix, Math.min(1, level() * 1.15)); cubeMat.color.copy(mix);
  $('safe').style.width = $('safe').style.height = safeRadius(l) * 100 + '%'; $('chalk').hidden = $('chalk2').hidden = !set.chk;
}
function setPower(p) {
  power = p; const H = $('pow').clientHeight - 50;
  $('grip').style.transform = `translateY(${p * H}px)`; $('grip').textContent = Math.round(p * 100); $('fill').style.clipPath = `inset(0 0 ${100 - p * 100}% 0)`;
}
function setSpin(x, y) {
  const l = Math.hypot(x, y); if (l > TIP) { x *= TIP / l; y *= TIP / l; }
  spin = { x, y };
  for (const d of [$('dot'), $('bigDot')]) { d.style.left = 50 + x * 50 + '%'; d.style.top = 50 - y * 50 + '%'; }
  const v = y > 0.3 ? 'Strong follow' : y > 0.08 ? 'Follow' : y < -0.3 ? 'Deep screw' : y < -0.08 ? 'Stun and screw' : '', s = Math.abs(x) > 0.08 ? (Math.abs(x) > 0.3 ? 'heavy ' : 'a touch of ') + (x > 0 ? 'right' : 'left') + ' side' : '';
  const t = v && s ? `${v}, ${s}` : v || s || 'Centre ball', risk = miscueRisk(Math.hypot(x, y), level()), n = $('spinName'), sm = document.createElement('small');
  sm.textContent = risk ? `Outside your chalk: ${Math.round(risk * 100)}% chance of a miscue` : 'Safe with the chalk you have';
  n.replaceChildren(t[0].toUpperCase() + t.slice(1), sm); n.classList.toggle('risk', risk > 0);
  $('fEl').value = Math.round(elUser * 57.3); $('oEl').textContent = elUser ? `${Math.round(elUser * 57.3)}°` : 'Flat'; showChalk();
  aimDirty = true; poke();
}
const drag = (el, down, move, up) => { // one finger at a time
  let id = null;
  el.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch {} audio(); e.preventDefault(); held = true; down(e); });
  el.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
  const end = ok => e => { if (e.pointerId !== id) return; id = null; held = false; if (lesson) poke(); up(e, ok); };
  el.addEventListener('pointerup', end(true)); el.addEventListener('pointercancel', end(false));
};
// Power: pull down, let go to shoot, push back to the top to cancel
{ let y0 = 0, live = false, turnId = 0; // turnId: a pull left over from before a time foul mustn't play the next shot
  drag($('pow'), e => { live = canPlay(); turnId = clock.pull; y0 = e.clientY; }, e => { if (live && turnId === clock.pull && canPlay()) { setPower(clamp((e.clientY - y0) / ($('pow').clientHeight - 50), 0, 1)); aimDirty = true; poke(); } },
    (e, ok) => { if (!live || turnId !== clock.pull) return; live = false; const p = power; if (ok && p >= 0.03) shoot(p); else { setPower(0); aimDirty = true; poke(); } }); }
// Fine aim
let fineOff = 0;
{ let x0 = 0;
  drag($('fine'), e => { x0 = e.clientX; }, e => { const d = e.clientX - x0; x0 = e.clientX; fineOff += d; turn(-d * 0.00035); drawFine(); }, () => {}); }
function drawFine() {
  const c = $('fine').firstElementChild, w = $('fine').clientWidth, h = $('fine').clientHeight, k = Math.min(devicePixelRatio || 1, 2);
  if (c.width !== w * k) { c.width = w * k; c.height = h * k; }
  const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
  for (let i = -20; i <= 20; i++) { // ridges on a thumb wheel
    const a = (i + (fineOff / 11 % 1 + 1) % 1) * 0.085; if (Math.abs(a) > 1.5) continue;
    g.strokeStyle = `rgba(255,243,223,${0.12 + 0.55 * Math.cos(a)})`; g.lineWidth = 2; const x = w / 2 + Math.sin(a) * w * 0.5; g.beginPath(); g.moveTo(x, 12); g.lineTo(x, h - 12); g.stroke();
  }
  g.fillStyle = '#f7c52d'; g.fillRect(w / 2 - 1.5, 5, 3, h - 10);
}
function turn(d) { if (!canPlay()) return; aim += d; aimDirty = true; poke(); }
// Spin picker
$('spin').onclick = () => { if (canPlay()) { setSpin(spin.x, spin.y); open('sSpin'); } };
{ const go = e => { const r = $('big').getBoundingClientRect(); setSpin((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); }; drag($('big'), go, go, () => {}); }
$('spin0').onclick = () => setSpin(0, 0);
const open = id => { $(id).classList.add('on'); audio(); };
document.querySelectorAll('.sheet').forEach(s => s.addEventListener('click', e => { if (e.target === s || e.target.closest('[data-close]')) s.classList.remove('on'); }));
$('chalk').onclick = chalkUp; $('chalk2').onclick = chalkUp;
$('fEl').oninput = e => { elUser = e.target.value / 57.3; setSpin(spin.x, spin.y); };
$('bMenu').onclick = () => kind === 'prac' ? open('sPrac') : toMenu(); $('bSet').onclick = $('mSet').onclick = () => open('sTable'); $('mHelp').onclick = () => open('sHelp');
$('bRetry').onclick = retry; $('bView').onclick = () => { if (topView) { topView = false; walk = true; watch.a = camAim; watch.pitch = 0.5; say('Drag to walk round the table. The wheel still aims.'); } else if (walk) walk = false; else topView = true; ui(); poke(90); };
const item = (list, name, note, go) => { const b = document.createElement('button'); b.textContent = name; if (note) { const n = document.createElement('small'); n.textContent = note; b.append(n); } b.onclick = () => { b.closest('.sheet').classList.remove('on'); audio(); go(); }; $(list).append(b); };
SETUPS.forEach((s, i) => item('setups', s.name, s.note, () => { load(i); if (s.hand) say('Drag the cue ball to place it behind the line'); }));
item('setups', 'Main menu', '', toMenu);
const GUIDES = ['almost no aim guide', 'line and ghost ball only', 'short aim guide', 'full aim guide'];
for (const [id, k, out] of [['fMus', 'mus', 'oMus'], ['fPub', 'pub', 'oPub']]) { const show = () => { $(id).value = set[k]; $(out).textContent = set[k] || 'Off'; }; show(); $(id).oninput = e => { set[k] = +e.target.value; show(); save(); audio(); murmur(); playMusic(); }; }
$('trackGo').onclick = () => $('trackF').click(); $('trackX').onclick = async () => { await files.setOwn(ac, null); showTrack(); };
$('trackF').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (!set.mus) { set.mus = 5; save(); $('fMus').value = 5; $('oMus').textContent = 5; } audio(); const kept = await files.setOwn(ac, f); playMusic(); showTrack(); if (!kept) $('trackN').textContent = f.name + ' (this visit only)'; };
const listRegs = () => { $('regs').replaceChildren(); REGULARS.forEach(r => { const q = store.rec[r.id]; item('regs', r.name + (q ? `  ${q[0]}\u2013${q[1]}` : ''), `${r.note} You get ${/^[aeiou]/.test(GUIDES[r.guide]) ? '' : 'the '}${GUIDES[r.guide]}.`.replace('the line', 'the line').replace('the short', 'a short').replace('the full', 'the full'), () => startMatch('one', r)); }); };
$('mResume').onclick = () => { audio(); if (store.game) resume(store.game); };
$('mStay').onclick = first(() => startMatch('stay', REGULARS[store.streak % REGULARS.length])); $('mDay').onclick = first(startDaily); $('mLesson').onclick = () => { audio(); $('sHelp').classList.remove('on'); startLesson(null); };
$('mPick').onclick = first(() => { if (mode !== 'menu') toMenu(); listRegs(); open('sPick'); }); $('mPrac').onclick = () => open('sPrac'); $('mTwo').onclick = first(() => { if (mode !== 'menu') toMenu(); open('sTwo'); }); $('twoGo').onclick = () => { $('sTwo').classList.remove('on'); audio(); startMatch('two', null); };
const SEGS = [['segClk', 'clk'], ['segBo', 'bo'], ['segBo2', 'bo'], ['segGfx', 'gfx'], ['segAim', 'aim'], ['segSnd', 'snd'], ['segChk', 'chk'], ['segBlk', 'blk']];
const SL = { fCloth: ['cloth', 'oCloth', ['Slow', 'Pub normal', 'Fast']], fCush: ['cush', 'oCush', ['Dead', 'Pub normal', 'Lively']], fSpin: ['spin', 'oSpin', ['Less', 'Pub normal', 'More']], fPock: ['pock', 'oPock', ['Tighter', 'Pub normal', 'Bigger']] };
function syncSet() {
  for (const id in SL) { const [k, o, n] = SL[id], d = set[k] - 5; $(id).value = set[k]; $(o).textContent = d === 0 ? n[1] : `${n[d < 0 ? 0 : 2]} ${Math.abs(d)}`; }
  for (const [id, k] of SEGS) $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === set[k]));
}
function changed(pock) { applyFeel(); world.table = table; if (pock) buildTableMesh(); save(); syncSet(); if (frame) frame.carryBlack = !!set.blk; applyGfx(); murmur(); playMusic(); if (clockOn() && clock.left > set.clk) clock.left = set.clk; ui(); aimDirty = true; poke(); }
for (const id in SL) $(id).oninput = e => { set[SL[id][0]] = +e.target.value; changed(id === 'fPock'); };
for (const [id, k] of SEGS) $(id).onclick = e => { const b = e.target.closest('button'); if (b) { set[k] = +b.dataset.v; changed(); audio(); } };
$('defaults').onclick = () => { for (const k of ['cloth', 'cush', 'spin', 'pock']) set[k] = DEF[k]; changed(true); };

const SW = [['swChalk', 'chalkC', CHALKS, 6, 'Chalk'], ['swCue', 'cueC', CUES, 4, 'Cue'], ['swCloth', 'clothC', CLOTHS, 9, 'Cloth']];
function syncLook() { // colours; the last chalk and cue are won from The Landlord
  for (const [id, k, list, locked, name] of SW) $(id).replaceChildren(...list.map((c, i) => {
    const b = document.createElement('button'); b.style.background = Array.isArray(c) ? `linear-gradient(90deg,${c[0]} 55%,${c[1]} 55%)` : c; b.setAttribute('aria-pressed', set[k] === i); b.setAttribute('aria-label', `${name} ${i + 1}`);
    b.disabled = i === locked && !store.gold; b.onclick = () => { set[k] = i; save(); syncLook(); ui(); aimDirty = true; poke(); if (k === 'clothC') paintCloth(); }; return b;
  }));
  $('lock').hidden = store.gold;
  const [a, b] = CUES[set.cueC] || CUES[0]; shaftMat.color.set(a); buttMat.color.set(b); buttMat.metalness = set.cueC === 4 ? 0.8 : 0; buttMat.needsUpdate = true;
}

// Dragging on the table
const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), v3 = new THREE.Vector3();
const toScreen = (x, y, z) => { v3.set(x, z, -y).project(cam); return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight]; };
function toTable(e, z) {
  v2.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(v2, cam);
  const o = ray.ray.origin, d = ray.ray.direction; if (d.y > -0.01) return null; const t = (z - o.y) / d.y; return [o.x + d.x * t, -(o.z + d.z * t)];
}
{ let grab = '', lx = 0, ly = 0, sx = 0, sy = 0, t0 = 0, la = 0, moved = false;
  const angle = e => { const c = toScreen(cue().x, cue().y, cue().r); return Math.atan2(-(e.clientY - c[1]), e.clientX - c[0]); };
  drag(view, e => {
    lx = sx = e.clientX; ly = sy = e.clientY; t0 = performance.now(); moved = false; grab = watching() ? 'orbit' : canPlay() ? 'aim' : ''; la = angle(e);
    if (canPlay() && hand && grab) { const c = toScreen(cue().x, cue().y, cue().r); if (Math.hypot(e.clientX - c[0], e.clientY - c[1]) < 44) grab = 'place'; }
  }, e => {
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 7) moved = true;
    if (!grab) return;
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
    if (grab === 'orbit') { if (moved) { watch.a -= dx * 0.0065; watch.pitch = clamp(watch.pitch + dy * 0.005, 0.16, 1.35); watch.held = true; poke(40); } return; }
    if (!canPlay()) return;
    if (grab === 'place') {
      const p = toTable(e, cue().r); if (!p) return; const c = cue();
      const x = clamp(p[0], -HL + c.r + 0.002, BAULK - 0.001), y = clamp(p[1], -HW + c.r + 0.002, HW - c.r - 0.002);
      if (world.balls.every(b => b === c || !b.on || Math.hypot(b.x - x, b.y - y) > b.r + c.r + 0.001)) { c.x = x; c.y = y; aimDirty = true; poke(20); }
    } else if (!moved) return;
    else if (topView) { // the line follows your finger round the cue ball
      const a = angle(e); let d = a - la; la = a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      const c = toScreen(cue().x, cue().y, cue().r); if (Math.hypot(e.clientX - c[0], e.clientY - c[1]) > 26) turn(d);
    } else { // slow drags are finer than quick flicks
      turn(-dx * 0.0011 * clamp(0.45 + Math.abs(dx) / 7, 0.45, 2.6)); camH = clamp(camH + dy * 0.0016, 0.13, 0.95); poke(20);
    }
  }, (e, ok) => {
    if (!ok || moved || !grab || !canPlay() || performance.now() - t0 > 350) return;
    let best = 40, hit = null; // tap a ball to line up on it
    for (const b of world.balls) if (b.on && b !== cue()) { const s = toScreen(b.x, b.y, b.r), d = Math.hypot(e.clientX - s[0], e.clientY - s[1]); if (d < best) { best = d; hit = b; } }
    if (hit) { aim = Math.atan2(hit.y - cue().y, hit.x - cue().x); aimDirty = true; poke(40); }
  }); }
addEventListener('keydown', e => {
  if (e.target.matches('input')) return; const s = e.shiftKey ? 0.0005 : 0.006;
  if (e.key === 'ArrowLeft') turn(s); else if (e.key === 'ArrowRight') turn(-s); else if (e.key === 'v') $('bView').click(); else if (e.key === 'r') retry();
  else if (e.key === 'Escape') document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on'));
});
document.addEventListener('gesturestart', e => e.preventDefault());

// ---------- Camera ----------
const cp = new THREE.Vector3(0, 2, 1), ct = new THREE.Vector3(), cu = new THREE.Vector3(0, 1, 0);
const gp = new THREE.Vector3(), gt = new THREE.Vector3(), gu = new THREE.Vector3();
// The watching camera: used while balls are moving, on the other player's turn, and in Walk round
const watch = { a: 0, pitch: 0.62, held: false }; let settling = 0;
const watching = () => mode !== 'menu' && !topView && (walk || !!cpu || ended || (busy && strike && strike.t > 0.22));
let snap = true, gf = 46, camAim = 0, orbit = 2.2; const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
function camera(dt) {
  const W = innerWidth, H = innerHeight, tall = H > W * 1.05;
  const near = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  if (cineOn()) cineCam();
  else if (mode === 'menu') { // slow drift round the table behind the menu
    const a = orbit, r = tall ? 2.1 : 1.7; gf = tall ? 50 : 42; gu.set(0, 1, 0); gp.set(Math.cos(a) * r * 1.05, 0.62, Math.sin(a) * r); gt.set(0, tall ? 0.22 : 0.1, 0);
  } else if (topView) {
    gf = 30; const TL = SPEC.L + 0.29, TW = SPEC.W + 0.29, t2 = Math.tan(gf * Math.PI / 360);
    // Centred between the buttons and the controls. On a phone the power bar may cover a little of the wood, never the cushion.
    const top = $('hud').getBoundingClientRect().bottom + (tall ? 12 : 4), bot = H - $('spin').getBoundingClientRect().top + 8, sideR = tall ? 32 : 92, sideL = sideR, w = W - sideL - sideR, h = H - top - bot;
    const mpp = Math.max((tall ? TW : TL) / w, (tall ? TL : TW) / h), dist = mpp * H / 2 / t2;
    const ox = (sideL + w / 2 - W / 2) * mpp, oy = (top + h / 2 - H / 2) * mpp;
    if (tall) { gt.set(oy, 0, -ox); gu.set(1, 0, 0); } else { gt.set(-ox, 0, -oy); gu.set(0, 0, -1); }
    if (tall) { gt.x = oy; gt.z = -ox; }
    gp.copy(gt); gp.y = dist;
  } else if (watching()) { // stand back far enough to keep every ball in shot, from whichever side you choose
    if (!watch.held && (cpu || strike)) watch.a += near(watch.a, cpu ? aim : shotDir) * (1 - Math.exp(-dt * 1.6));
    gf = tall ? 56 : 42; gu.set(0, 1, 0);
    const tv = Math.tan(gf * Math.PI / 360) * (tall ? 0.66 : 0.72), th = Math.tan(gf * Math.PI / 360) * W / H * (canPlay() ? 0.74 : 0.87), ca = Math.cos(watch.a), sa = Math.sin(watch.a);
    let p = watch.pitch, r = 2;
    for (let i = 0; i < 4; i++) {
      const cq = Math.cos(p), sq = Math.sin(p); r = 0;
      for (const x of [-HL - 0.06, HL + 0.06]) for (const y of [-HW - 0.06, HW + 0.06]) { const f = x * ca + y * sa, side = Math.abs(x * sa - y * ca); r = Math.max(r, side / th - f * cq, Math.abs(f * sq) / tv - f * cq); }
      if (r * cq > 2.35) p = Math.min(1.35, Math.acos(Math.min(1, 2.35 / r))); // no room to step back: look from higher up
    }
    const cq = Math.cos(p), sq = Math.sin(p); gt.set(0, tall ? -0.02 : -0.06, 0); gp.set(-ca * r * cq, sq * r, sa * r * cq); camAim = watch.a;
  } else {
    const a = busy ? shotDir : aim, b = busy ? { x: shotPos[0], y: shotPos[1] } : cue();
    camAim += near(camAim, a) * (snap ? 1 : 1 - Math.exp(-dt * 16));
    const c = Math.cos(camAim), s = Math.sin(camAim), h = camH, back = 0.52 + camH * 0.75, over = busy ? 0 : 0.0238 + back * Math.tan(cueEl) + 0.13;
    gf = tall ? 56 : 42; gu.set(0, 1, 0);
    gp.set(b.x - c * back, Math.max(h, over), -(b.y - s * back));     // stay above a raised cue
    gt.set(b.x + c * 0.42, 0, -(b.y + s * 0.42));
    if (tall) gt.y -= 0.04 + camH * 0.12;
  }
  const k = snap ? 1 : 1 - Math.exp(-dt * (topView ? 7 : watching() ? (watch.held ? 11 : 4.5) : settling > 0 ? 5 : 12)); snap = false; settling -= dt;
  const move = cp.distanceTo(gp) + ct.distanceTo(gt) + cu.distanceTo(gu);
  cp.lerp(gp, k); ct.lerp(gt, k); cu.lerp(gu, k).normalize(); cam.fov += (gf - cam.fov) * k;
  cam.position.copy(cp); cam.up.copy(cu); cam.lookAt(ct); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  pub.overhead.visible = cam.position.y < 1.02;
  if (move > 0.0008) poke();
}
function applyGfx() { // Low draws fewer pixels and softer shadows, for older phones
  const hi = !!set.gfx, pr = Math.min(devicePixelRatio || 1, hi ? 2 : 1.25), sz = hi ? 2048 : 1024;
  if (renderer.getPixelRatio() !== pr) { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight); }
  if (lamp.shadow.mapSize.x !== sz) { lamp.shadow.mapSize.set(sz, sz); lamp.shadow.map?.dispose(); lamp.shadow.map = null; }
  if (!!clothMat.bumpMap !== hi) { clothMat.bumpMap = hi ? fluff : null; clothMat.needsUpdate = true; }
}
function resize() { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; drawFine(); setPower(power); snap = true; poke(5); }
addEventListener('resize', resize);

// ---------- Main loop ----------
const q = new THREE.Quaternion(), ax = new THREE.Vector3();
let last = 0, acc = 0;
function advance(dt) {
  if (strike) {
    strike.t += dt; if (strike.t < 0.07) return;
    if (!strike.done) { strike.done = true; contact(); acc = 0; }
  }
  if (!busy || !strike?.done) return;
  acc += dt; const from = world.balls.map(b => [b.wx, b.wy, b.wz]); let going = true;
  while (acc >= DT && going) { going = world.step(); acc -= DT; simT += DT; }
  world.balls.forEach((b, i) => {
    const w = from[i]; ax.set((b.wx + w[0]) / 2, (b.wy + w[1]) / 2, (b.wz + w[2]) / 2); const l = ax.length();
    if (l > 1e-4) meshes[i].quaternion.premultiply(q.setFromAxisAngle(ax.multiplyScalar(1 / l), l * dt));
  });
  if (world.events.length) { const potted = world.events.some(e => e.t === 'down'); readShot(world.events, cue(), log); sounds(world.events); world.events = []; if (potted) ui(); }
  if (rp) { if (!going || simT > rp.end) endReplay(); } else if (!going) { strike = null; settle(); }
}
function draw() {
  world.balls.forEach((b, i) => { const m = meshes[i]; m.visible = b.on || !!b.fall; m.position.set(b.x, b.y, b.r + b.z); const s = contacts[i]; s.visible = b.on; s.position.x = b.x; s.position.y = b.y; });
  const c = cue(), pull = strike ? strike.p * clamp(1 - strike.t / 0.07, 0, 1) : power;
  cueG.visible = mode !== 'menu' && (!ended || rp) && (cpu ? cpu.phase !== 'think' : !busy || (strike && strike.t < 0.45));
  if (cueG.visible) {
    const follow = strike ? Math.min(0.05, Math.max(0, strike.t - 0.07) * 0.5) : 0, gap = strike ? pull * 0.24 - follow : 0.012 + pull * 0.24 + (chalking ? 0.05 : 0), el = cueEl, ce = Math.cos(el), se = Math.sin(el);
    const d = c0(c), px = Math.sin(aim), py = -Math.cos(aim), R = c.r, back = R * Math.sqrt(1 - spin.x ** 2 - spin.y ** 2) + gap;
    const out = back * ce - spin.y * R * se; // the cue always points through the chosen spot on the ball
    cueG.position.set(d[0] - Math.cos(aim) * out + px * spin.x * R, d[1] - Math.sin(aim) * out + py * spin.x * R, R + spin.y * R * ce + back * se);
    cueG.rotation.set(0, 0, 0); cueG.rotateZ(aim); cueG.rotateY(el);
  }
  cubeG.visible = !!chalking;
  if (chalking) { cubeG.position.copy(cueG.position); cubeG.rotation.copy(cueG.rotation); cubeG.rotateX(Math.sin(chalking * 24) * 0.9); cubeG.rotateZ(Math.sin(chalking * 17) * 0.14); }
  halo.visible = hand && canPlay(); halo.position.x = c.x; halo.position.y = c.y;
  if (!window.__noDraw) renderer.render(scene, cam);
}
const c0 = c => busy ? shotPos : [c.x, c.y];
function frameLoop(t) {
  requestAnimationFrame(frameLoop);
  const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
  tick(dt);
}
function tick(dt) {
  runClock(dt); if (lesson && !busy) runLesson();
  if (busy) { const slow = pace(); advance(dt * slow); poke(); const c = cineOn(); if (c !== wasCine) { wasCine = c; snap = true; } } else wasCine = false;
  if (cpu && mode !== 'menu') runCpu(dt);
  if (chalking) runChalk(dt);
  if (dustT > 0) runDust(dt);
  if (mode === 'menu' && !still) { orbit += dt * 0.05; poke(); }
  if (dirty <= 0 && !aimDirty) return;
  dirty--; if (aimDirty) predict();
  if (!busy && mode !== 'menu') { const e = angleNow(), d = e - cueEl; cueEl += d * (1 - Math.exp(-dt * (d > 0 ? 30 : 9))); if (Math.abs(d) > 0.002) poke(); else cueEl = e; }
  pub.blink(performance.now() / 1000); camera(dt); draw();
}

// ---------- Start, keeping the table if the page reloads itself ----------
syncSet(); syncLook(); paintMarks(); applyGfx();
setTable(SETUPS[0].go());
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ v: 6, game: serial(), topView, walk, watch }));
const boot = d => { if (d?.v === 6 && d.game?.balls?.length) { topView = !!d.topView; walk = !!d.walk; Object.assign(watch, d.watch); resume(d.game); } ui(); resize(); };
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
if (!window.__noLoop) requestAnimationFrame(frameLoop);
window.pool = { clock, replay, endReplay, startDaily, startLesson, dayEnd, set, store, shareText, get rp() { return rp; }, get cine() { return cine; }, get rec() { return rec; }, get lesson() { return lesson; }, get day() { return day; }, get match() { return match; }, get simT() { return simT; }, timeUp, extend,  info: () => ({ ...renderer.info.render }), raw: () => renderer.render(scene, cam), watch, pub, get walk() { return walk; }, zoom(b) { const p = b ? cueG.position : meshes[0].position; cam.position.set(p.x - 0.16, 0.12, -p.y + 0.1); cam.up.set(0, 1, 0); cam.fov = 24; cam.lookAt(p.x, p.z, -p.y); cam.updateProjectionMatrix(); renderer.render(scene, cam); }, cam, think, tick, load, shoot, setSpin, startMatch, toMenu, resume, chalkUp, REGULARS, serial, get world() { return world; }, get busy() { return busy; }, get cpu() { return cpu; }, get frame() { return frame; }, get ended() { return ended; }, get chalks() { return chalks; }, set aim(a) { aim = a; aimDirty = true; }, get aim() { return aim; }, set hand(h) { hand = h; } };
