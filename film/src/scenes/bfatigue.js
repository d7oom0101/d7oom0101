// Clip "bolt stress", part 2: fatigue — low preload + vibration -> crack at the thread root
// -> sudden flat fracture with beach marks; closing: the correct-tightening band.
import * as THREE from 'three';
import { stage, fader } from '../director.js';
import { v3, seg, win, easeOut, lerp, clamp, el, place, cutaway } from '../engine.js';
import * as K from '../kit.js';
import { G, makeStressBolt, beachTexture } from './_stressbolt.js';

export default function bfatigue(ctx) {
  const D = stage(ctx, { target: v3(0, 30, 0), size: 160, floorY: -32 });
  const s = D.s, e = D.e, T = ctx.duration;
  const logo = el('logo', '<img src="/assets/pg_logo_circle.png" style="width:86px;height:86px">', { transform: 'none' });
  D.on(() => { logo.style.opacity = 1; });
  D.header('الكلل', 'Fatigue', 0.3);

  const rig = new THREE.Group(); D.add(rig);
  const B = makeStressBolt(); rig.add(B.root);
  cutaway(B.nut, new THREE.Vector3(0, 0, -1), 0);
  const plates = new THREE.Group();
  const p1 = K.plate({ w: 110, dpt: 70, t: 18.6, holes: [[0, 0, 6.6]] }); p1.position.y = G.nutHi + 0.6;
  const p2 = K.plate({ w: 110, dpt: 70, t: 18.6, holes: [[0, 0, 6.6]] }); p2.position.y = G.nutHi + 20.2;
  plates.add(p1, p2); cutaway(plates, new THREE.Vector3(0, 0, -1), 0); rig.add(plates);
  const plateFade = fader(plates);
  // crack on the surface at the root of the first engaged thread
  const crackMat = new THREE.MeshStandardMaterial({ color: 0x5A0A0A, roughness: 0.8 });
  const crack = new THREE.Mesh(new THREE.BufferGeometry(), crackMat); B.gA.add(crack);
  let lastArc = -1;
  const setCrack = a => {
    if (Math.abs(a - lastArc) < 1e-3) return; lastArc = a;
    crack.geometry.dispose(); crack.geometry = new THREE.TorusGeometry(G.rMin + 0.05, 0.45, 8, 72, Math.max(0.001, a));
    crack.rotation.set(Math.PI / 2, 0, Math.PI / 2 - a / 2); // centred on +Z (towards the camera)
  };
  // fatigue fracture face (beach marks), on top of the lower piece
  const face = new THREE.Mesh(new THREE.CircleGeometry(G.rMin + 0.4, 72), new THREE.MeshStandardMaterial({ map: beachTexture(), roughness: 0.7, metalness: 0.3, transparent: true }));
  face.rotation.x = -Math.PI / 2; face.position.y = 0.03; B.gA.add(face);

  // cards
  const intro = el('card', `<div style="font:700 64px Plex;color:#003DA5">الكلل <span style="font:600 40px PlexLatin;color:#0A6FD6">Fatigue</span></div>
    <div style="font:600 34px Plex;color:#10213F;margin-top:10px">السبب الأكثر شيوعًا لكسر البراغي في الخطوط</div>`);
  const wave = el('card', `<div style="font:600 32px Plex;color:#10213F;margin-bottom:6px">حمل متكرّر مع الاهتزاز</div>
    <svg width="460" height="150" viewBox="0 0 460 150" style="direction:ltr"><path d="M20 130 H440 M20 20 V130" stroke="#10213F" stroke-width="3" fill="none"/>
    <path class="w" fill="none" stroke="#2B6FD6" stroke-width="5"/><circle class="wd" r="9" fill="#FF7A00" stroke="#fff" stroke-width="3"/>
    <text class="cn" x="440" y="22" font-family="PlexLatin" font-weight="700" font-size="24" fill="#5C6E8A" text-anchor="end"></text></svg>`);
  const W = wave.querySelector('.w'), WD = wave.querySelector('.wd'), CN = wave.querySelector('.cn');
  const flat = el('card', '<div style="font:700 36px Plex;color:#10213F">سطح مستوٍ… دون استطالة أو تخصّر</div>');
  const band = el('card', `<div style="font:700 46px Plex;color:#003DA5;margin-bottom:16px">اشدد بالعزم الصحيح</div>
    <svg width="820" height="170" viewBox="0 0 820 170" style="direction:ltr">
      <defs><linearGradient id="gb" x1="0" x2="1"><stop offset="0" stop-color="#F4B9B9"/><stop offset=".38" stop-color="#FBE3C2"/><stop offset=".5" stop-color="#BFE7CF"/><stop offset=".68" stop-color="#BFE7CF"/><stop offset=".8" stop-color="#FFD3A8"/><stop offset="1" stop-color="#F4B9B9"/></linearGradient></defs>
      <rect x="10" y="40" width="800" height="44" rx="22" fill="url(#gb)"/>
      <rect x="410" y="34" width="150" height="56" rx="14" fill="none" stroke="#1E9E5A" stroke-width="5"/>
      <text x="485" y="24" font-family="Plex" font-weight="700" font-size="28" fill="#1E9E5A" text-anchor="middle">الشدّ الصحيح</text>
      <text x="485" y="118" font-family="Plex" font-weight="600" font-size="22" fill="#5C6E8A" text-anchor="middle">(حسب جدول العزم)</text>
      <text x="20" y="150" font-family="Plex" font-weight="700" font-size="26" fill="#D93A3A">أقلّ: ارتخاء وكلل</text>
      <text x="800" y="150" font-family="Plex" font-weight="700" font-size="26" fill="#D93A3A" text-anchor="end">أكثر: خضوع وكسر</text>
      <circle class="nd" cy="62" r="15" fill="#003DA5" stroke="#fff" stroke-width="4"/></svg>
    <div style="font:700 40px Plex;color:#B54F00;margin-top:8px">لا أكثر… ولا أقلّ</div>`);
  const ND = band.querySelector('.nd');

  const yN = () => B.yOf(G.u0);
  const wp = (o, p) => { D.scene.updateMatrixWorld(true); return o.localToWorld(p); };

  const tB = s('f3') + 0.4; // sudden break
  D.on(t => {
    place(intro, 1420, 560, win(t, s('f1') + 1.4, e('f1') + 0.3));
    // vibration & cyclic stress (low preload)
    const vib = win(t, s('f2') - 0.2, tB, 0.3);
    const ph = t * 2 * Math.PI * 3.2;
    rig.position.x = 0.9 * Math.sin(ph) * vib;
    rig.rotation.z = 0.006 * Math.sin(ph + 0.7) * vib;
    const sigma = 150 + 150 * Math.sin(ph) * vib;
    // crack growth
    const a = Math.PI * 1.35 * Math.pow(seg(t, s('f2') + 2.6, tB, x => x), 1.4);
    setCrack(a); crack.visible = t > s('f2') + 2.6 && t < tB;
    // break
    const broke = t >= tB, k = t - tB;
    const reset = seg(t, s('f4') - 0.4, s('f4') + 0.4);
    const lift = broke ? lerp(0, 5, seg(k, 0, 0.18, easeOut)) + lerp(0, 34, seg(t, s('f3') + 1.2, s('f3') + 2.6)) : 0;
    B.update({ e: 0, neck: 0, split: broke && reset < 0.5, gap: lift * (1 - reset), end: 'flat', sigma: broke && reset < 0.5 ? 0 : (reset > 0 ? lerp(0, 460, reset) : sigma), tiltA: 0, tiltB: broke && reset < 0.5 ? -0.35 * seg(k, 0, 0.3) : 0 });
    B.gA.position.y = yN(); B.gB.position.y = yN() + B.state.gap;
    B.gB.position.x = broke && reset < 0.5 ? lerp(0, 26, seg(t, s('f3') + 1.2, s('f3') + 2.6)) : 0;
    face.visible = broke && reset < 0.5;
    plateFade(broke && reset < 0.5 ? 1 - seg(t, s('f3') + 0.9, s('f3') + 1.6) : 1);
    // cards
    place(wave, 1440, 600, win(t, s('f2') + 0.3, tB + 0.2));
    let d = ''; const tt = t * 3.2; for (let i = 0; i <= 84; i++) { const x = 20 + i * 5; d += (i ? ' L' : 'M') + x + ' ' + (75 - 42 * Math.sin((tt - (84 - i) * 0.06) * 2 * Math.PI)).toFixed(1); }
    W.setAttribute('d', d); WD.setAttribute('cx', 440); WD.setAttribute('cy', 75 - 42 * Math.sin(tt * 2 * Math.PI));
    CN.textContent = (Math.floor(Math.max(0, t - s('f2')) * 3.2 * 3200)).toLocaleString('en') + ' cycles';
    place(flat, 960, 930, win(t, s('f3') + 4.4, e('f3') + 0.6));
    place(band, 1380, 560, win(t, s('f4') + 0.2, T + 1));
    ND.setAttribute('cx', lerp(60, 485, seg(t, s('f4') + 1.0, s('f4') + 2.6, easeOut)));
  });

  D.label('شرخ عند جذر السنّ', () => wp(B.gA, v3(0, 0, G.rMin + 0.3)), [-280, -110], s('f2') + 3.2, e('f2') + 0.6, { track: true });
  D.label('علامات الكلل', () => wp(B.gA, v3(-1, 0.05, 3)), [-300, 40], s('f3') + 2.6, e('f3') + 0.3, { track: true });
  D.label('منطقة الكسر النهائي', () => wp(B.gA, v3(1, 0.05, -3.2)), [300, -60], s('f3') + 3.4, e('f3') + 0.3);
  D.shots([
    [0, v3(70, 58, 230), v3(30, 32, 0)],
    [s('f2') + 1.0, v3(70, 58, 230), v3(30, 32, 0)],
    [s('f2') + 3.0, v3(28, 30, 110), v3(12, 19, 0)],
    [tB + 0.6, v3(28, 30, 110), v3(12, 19, 0)],
    [s('f3') + 2.4, v3(6, 62, 62), v3(0, 17, 0)],
    [e('f3') + 0.2, v3(4, 60, 58), v3(0, 17, 0)],
    [s('f4') + 0.4, v3(60, 56, 240), v3(34, 32, 0)],
    [T, v3(56, 54, 230), v3(34, 32, 0)],
  ]);
  return { scene: D.scene, camera: D.camera, update: t => D.update(t) };
}
bfatigue.sfx = ({ cue }) => {
  const s = id => cue(id), e = id => cue(id, 'end'), tB = s('f3') + 0.4;
  return [
    { t: s('f1') + 1.4, name: 'pop', gain: 0.22 },
    { t: s('f2') - 0.2, name: 'rattle', gain: 0.55, dur: tB - s('f2') + 0.2 },
    { t: s('f2') + 3.0, name: 'creak', gain: 0.22 },
    { t: tB, name: 'snap', gain: 0.85 }, { t: tB + 0.5, name: 'drop', gain: 0.3 },
    { t: s('f4') + 0.2, name: 'whoosh', gain: 0.15 }, { t: s('f4') + 2.6, name: 'right', gain: 0.3 },
  ];
};
