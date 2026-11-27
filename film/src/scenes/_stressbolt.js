// Shared deformable M12 bolt for the "bolt stress" clip (bstress / bfatigue).
// The bolt is an axisymmetric lathe rebuilt every frame from a few state values:
//   e     : uniform elongation of the free length (mm, exaggerated for the viewer)
//   neck  : 0..~0.5 local radius reduction at the first engaged thread (necking)
//   split : true once fractured; gap = separation (mm); end = 'cup' | 'flat'
//   sigma : nominal stress (N/mm²) used for the stress colour map
// Material coordinate u runs along the bolt from the tip (u=0) to the head bearing face (u=56).
import * as THREE from 'three';
import { envMap, hexGeometry, castAll, clamp, lerp } from '../engine.js';
import * as K from '../kit.js';

export const G = { rMaj: 6, pitch: 1.75, uThread: 40, uHead: 56, k: 7.5, s: 19, nutLo: 6, nutHi: 16, u0: 17 };
G.h = 0.5413 * G.pitch; G.rMin = G.rMaj - G.h;
const A = G.nutHi, B = G.uHead;

const STOPS = [[0, 0xC9D2DD], [250, 0x7FAEE3], [500, 0x2B6FD6], [640, 0xFF7A00], [800, 0xD93A3A], [950, 0x8E1B1B]].map(([s, c]) => [s, new THREE.Color(c)]);
export function stressColor(s, out = new THREE.Color()) {
  if (s <= STOPS[0][0]) return out.copy(STOPS[0][1]);
  for (let i = 1; i < STOPS.length; i++) if (s <= STOPS[i][0]) { const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i]; return out.copy(ca).lerp(cb, (s - a) / (b - a)); }
  return out.copy(STOPS[STOPS.length - 1][1]);
}
const sstep = x => { x = clamp(x); return x * x * (3 - 2 * x); };

export function makeStressBolt({ withNut = true } = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.34, envMap, envMapIntensity: 1.0 });
  const root = new THREE.Group();
  const gA = new THREE.Group(), gB = new THREE.Group(); root.add(gA, gB);
  const mA = new THREE.Mesh(new THREE.BufferGeometry(), mat), mB = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  mA.castShadow = mB.castShadow = true; gA.add(mA); gB.add(mB);
  const headMat = mat.clone(); headMat.vertexColors = false; headMat.color.set(0xC9D2DD);
  const head = new THREE.Mesh(hexGeometry(G.s, G.k, 0.5), headMat); head.castShadow = true; gB.add(head);
  const wf = new THREE.Mesh(new THREE.CylinderGeometry(G.s * 0.47, G.s * 0.47, 0.5, 64), headMat); gB.add(wf);
  let nut = null;
  if (withNut) { nut = K.hexNut({ d: 12, s: 19, m: G.nutHi - G.nutLo }); castAll(nut); gA.add(nut); }
  const st = { e: 0, neck: 0, split: false, gap: 0, end: 'cup', sigma: 0, tiltA: 0, tiltB: 0 };

  const radius = u => {   // undeformed outer radius
    if (u < 0.8) return G.rMin - 0.9 + u;                         // chamfered tip
    if (u <= G.uThread) { const ph = (u / G.pitch) % 1; const tri = clamp(1.7 * (1 - Math.abs(2 * ph - 1)) - 0.35); return G.rMin + G.h * tri; }
    if (u <= G.uThread + 2) return lerp(G.rMin + G.h * 0.5, G.rMaj - 0.05, (u - G.uThread) / 2);
    return G.rMaj - 0.05;
  };
  const neckF = u => 1 - st.neck * Math.exp(-(((u - G.u0) / 3.0) ** 2));
  const yOf = u => u + st.e * clamp((u - A) / (B - A)) + st.neck * 7 * sstep((u - (G.u0 - 3)) / 6);
  const thin = u => 1 - 0.012 * st.e * (u > A && u < B ? 1 : 0);
  const stressAt = u => {
    let f = 1;
    if (u < G.nutLo) f = 0; else if (u < A) f = (u - G.nutLo) / (A - G.nutLo);
    else if (u > B) f = 0.3;
    const nf = neckF(u); return st.sigma * f / (nf * nf);
  };

  function profile(u1, u2, capLo, capHi) {
    const pts = [], sig = [];
    const push = (r, u, s) => { pts.push(new THREE.Vector2(Math.max(0.001, r), yOf(u))); sig.push(s); };
    if (capLo === 'axis') push(0, u1, stressAt(u1));
    if (capLo === 'cone') { const r = radius(u1) * neckF(u1) * thin(u1); push(0, u1 - 1.4, stressAt(u1)); push(r * 0.55, u1 - 1.4, stressAt(u1)); }
    if (capLo === 'flat') push(0, u1, stressAt(u1));
    const step = G.pitch / 10;
    for (let u = u1; u <= u2 + 1e-6; u += step) push(radius(u) * neckF(u) * thin(u), u, stressAt(u));
    const rEnd = radius(u2) * neckF(u2) * thin(u2);
    if (capHi === 'axis') push(0, u2, stressAt(u2));
    if (capHi === 'cup') { push(rEnd * 0.55, u2 - 1.4, stressAt(u2)); push(0, u2 - 1.4, stressAt(u2)); }
    if (capHi === 'flat') push(0, u2, stressAt(u2));
    return { pts, sig };
  }
  function lathe(mesh, prof, yPivot) {
    const seg = 72;
    const g = new THREE.LatheGeometry(prof.pts, seg);
    g.translate(0, -yPivot, 0);
    const n = prof.pts.length, col = new Float32Array((seg + 1) * n * 3), c = new THREE.Color();
    for (let i = 0; i <= seg; i++) for (let j = 0; j < n; j++) { stressColor(prof.sig[j], c); const k = (i * n + j) * 3; col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    mesh.geometry.dispose(); mesh.geometry = g;
  }
  function update(o = {}) {
    Object.assign(st, o);
    const yN = yOf(G.u0);
    gA.position.set(0, yN - st.gap / 2, 0); gB.position.set(0, yN + st.gap / 2, 0);
    gA.rotation.x = st.tiltA; gB.rotation.x = st.tiltB;
    if (!st.split) { lathe(mA, profile(0, B, 'axis', 'axis'), yN); mB.visible = false; }
    else {
      lathe(mA, profile(0, G.u0, 'axis', st.end === 'cup' ? 'cup' : 'flat'), yN);
      lathe(mB, profile(G.u0, B, st.end === 'cup' ? 'cone' : 'flat', 'axis'), yN); mB.visible = true;
    }
    const yH = yOf(B) - yN;
    head.position.y = yH; wf.position.y = yH + 0.2;
    head.rotation.x = 0; // head prism sits on y=0..k, bearing face down — fine as is
    stressColor(st.sigma * 0.3, headMat.color);
    if (nut) nut.position.y = G.nutLo - yN;
  }
  update();
  return { root, gA, gB, head, nut, update, state: st, yOf, mat };
}

/** simple 3D arrow along +Y (base at origin), length L */
export function arrow(L = 20, color = 0xFF7A00, r = 1.6) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05, envMap, envMapIntensity: 0.5 });
  const g = new THREE.Group();
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L - r * 3.2, 24), m); sh.position.y = (L - r * 3.2) / 2; g.add(sh);
  const hd = new THREE.Mesh(new THREE.ConeGeometry(r * 2.4, r * 3.2, 32), m); hd.position.y = L - r * 1.6; g.add(hd);
  g.userData.mat = m;
  return g;
}

/** beach-mark fracture face texture (fatigue): crack origin at the front edge */
export function beachTexture() {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const c = cv.getContext('2d');
  c.fillStyle = '#8E98A6'; c.beginPath(); c.arc(256, 256, 254, 0, Math.PI * 2); c.fill();
  c.save(); c.beginPath(); c.arc(256, 256, 254, 0, Math.PI * 2); c.clip();
  // final overload zone: rough, darker speckle
  for (let i = 0; i < 2600; i++) { const a = rnd() * Math.PI * 2, r = rnd() * 254; c.fillStyle = `rgba(60,66,76,${0.15 + rnd() * 0.3})`; c.fillRect(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, 3, 3); }
  // smooth fatigue zone with beach marks, from the origin at the bottom edge
  const ox = 256, oy = 508;
  for (let r = 330; r > 0; r -= 22) {
    c.beginPath(); c.arc(ox, oy, r, 0, Math.PI * 2); c.fillStyle = (r / 22) % 2 < 1 ? '#C3CBD5' : '#B1BAC6'; c.fill();
  }
  c.strokeStyle = 'rgba(70,80,95,.55)'; c.lineWidth = 3;
  for (let r = 330; r > 0; r -= 22) { c.beginPath(); c.arc(ox, oy, r, 0, Math.PI * 2); c.stroke(); }
  c.fillStyle = '#D93A3A'; c.beginPath(); c.arc(ox, oy - 8, 12, 0, Math.PI * 2); c.fill();
  c.restore();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
