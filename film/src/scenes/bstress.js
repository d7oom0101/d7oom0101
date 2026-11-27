// Clip "bolt stress": tightening = stretching (preload), torque split, stress = F/A,
// then a tensile test on the stress–strain curve: elastic -> yield -> plastic (permanent set)
// -> UTS -> necking at the first engaged thread -> cup-and-cone fracture.
import * as THREE from 'three';
import { stage, fader } from '../director.js';
import { v3, seg, win, easeOut, easeIn, easeIO, lerp, clamp, el, place, cutaway } from '../engine.js';
import * as K from '../kit.js';
import { G, makeStressBolt, arrow, stressColor } from './_stressbolt.js';

// stress–strain curve in graph pixels: x 80..600 (strain), sigma in N/mm²
const X0 = 80, XY = 170, XU = 470, XF = 600, SLOPE = 640 * 0.4 / (XY - X0);
export function sigmaOf(x) {
  if (x <= XY) return 640 * Math.max(0, x - X0) / (XY - X0);
  if (x <= XU) return 640 + 160 * (1 - Math.pow(1 - (x - XY) / (XU - XY), 2.2));
  return 800 - 110 * Math.pow((x - XU) / (XF - XU), 1.8);
}
const gy = s => 420 - s * 0.4;
export const E_MAX = 14; // exaggerated elongation (mm) at fracture strain

export default function bstress(ctx) {
  const D = stage(ctx, { target: v3(0, 30, 0), size: 160, floorY: -32 });
  const s = D.s, e = D.e, T = ctx.duration;
  const logo = el('logo', '<img src="/assets/pg_logo_circle.png" style="width:86px;height:86px">', { transform: 'none' });
  D.on(() => { logo.style.opacity = 1; });

  // ---------- objects ----------
  const B = makeStressBolt(); D.add(B.root);
  cutaway(B.nut, new THREE.Vector3(0, 0, -1), 0);
  const plates = new THREE.Group();
  const p1 = K.plate({ w: 110, dpt: 70, t: 18.6, holes: [[0, 0, 6.6]] }); p1.position.y = G.nutHi + 0.6;
  const p2 = K.plate({ w: 110, dpt: 70, t: 18.6, holes: [[0, 0, 6.6]] }); p2.position.y = G.nutHi + 20.2;
  plates.add(p1, p2); cutaway(plates, new THREE.Vector3(0, 0, -1), 0); D.add(plates);
  const plateFade = fader(plates);
  // compression arrows on the plates (blue) and the test-machine pull arrows (orange)
  const comp = [];
  for (const [x, y, dir] of [[-34, 78, -1], [34, 78, -1], [-34, -6, 1], [34, -6, 1]]) {
    const a = arrow(20, 0x2B6FD6, 1.5); a.position.set(x, y, 0); if (dir < 0) a.rotation.z = Math.PI; D.add(a); comp.push(a);
  }
  const compFade = comp.map(fader);
  const pullUp = arrow(24, 0xFF7A00, 2), pullDn = arrow(24, 0xFF7A00, 2); pullDn.rotation.z = Math.PI; D.add(pullUp); D.add(pullDn);
  const pullFade = [fader(pullUp), fader(pullDn)];
  // cross-section disc (stress = F / A)
  const secMat = new THREE.MeshStandardMaterial({ color: 0xFF7A00, transparent: true, opacity: 0.85, roughness: 0.5, side: THREE.DoubleSide });
  const sec = new THREE.Mesh(new THREE.CylinderGeometry(G.rMaj + 0.15, G.rMaj + 0.15, 0.8, 72), secMat); D.add(sec);
  // ghost of the original head position (shows permanent elongation)
  const ghostMat = new THREE.LineBasicMaterial({ color: 0x003DA5, transparent: true, opacity: 0 });
  const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(G.s * 0.55, G.s * 0.55, 0.01, 6)), ghostMat);
  ghost.position.y = G.uHead; D.add(ghost);

  // ---------- overlay cards ----------
  const titleBg = el('card', '', { width: '1500px', height: '230px', padding: 0 });
  const title = el('big', '<div style="text-align:center"><div style="font:700 78px Plex;color:#003DA5">كيف يُجهَد البرغي… ويستطيل… وينكسر؟</div><div style="font:600 36px PlexLatin;color:#0A6FD6;margin-top:10px">Bolt stress, elongation &amp; fracture</div></div>');
  D.header('إجهاد البرغي واستطالته وكسره', 'Bolt stress, elongation & fracture', s('s1') - 0.4);
  const spring = el('card', `<div style="font:600 34px Plex;color:#10213F;margin-bottom:10px">البرغي = نابض قويّ</div>
    <svg width="420" height="230" viewBox="0 0 420 230"><rect x="40" y="10" width="340" height="16" rx="6" fill="#5C6E8A"/><path class="sp" fill="none" stroke="#2B6FD6" stroke-width="7" stroke-linejoin="round"/><rect class="wt" x="150" width="120" height="34" rx="8" fill="#FF7A00"/></svg>`);
  const springPath = spring.querySelector('.sp'), springW = spring.querySelector('.wt');
  const drawSpring = L => { let d = 'M210 26'; const n = 9; for (let i = 0; i < n; i++) { const y = 26 + (i + 0.5) * L / n; d += ` L${i % 2 ? 160 : 260} ${y.toFixed(1)}`; } d += ` L210 ${26 + L}`; springPath.setAttribute('d', d); springW.setAttribute('y', 26 + L); };
  const torqueCard = el('card', `<div style="font:700 38px Plex;color:#10213F;margin-bottom:18px">أين يذهب عزم الشدّ؟</div>
    <div style="display:flex;width:760px;height:76px;border-radius:16px;overflow:hidden;direction:rtl;font:700 30px Plex;color:#fff">
      <div class="t1" style="width:50%;background:#003DA5;display:flex;align-items:center;justify-content:center">50% تحت الرأس</div>
      <div class="t2" style="width:40%;background:#2BA8E8;display:flex;align-items:center;justify-content:center">40% في الأسنان</div>
      <div class="t3" style="width:10%;background:#FF7A00;display:flex;align-items:center;justify-content:center">10%</div></div>
    <div style="display:flex;justify-content:space-between;width:760px;margin-top:14px;font:600 30px Plex;direction:rtl"><span style="color:#5C6E8A">احتكاك ≈ 90%</span><span class="t4" style="color:#B54F00">شدّ فعليّ في البرغي ≈ 10%</span></div>`);
  const formula = el('card', `<div style="font:700 92px PlexLatin;color:#003DA5;direction:ltr">σ = F ÷ A</div>
    <div style="font:600 36px Plex;color:#10213F;margin-top:6px">الإجهاد = القوّة ÷ مساحة المقطع</div>`);
  // stress–strain graph
  let curveD = '', plastD = `M${XY} 420`, neckD = `M${XU} 420`;
  for (let x = X0; x <= XF; x += 4) { const p = `${x} ${gy(sigmaOf(x)).toFixed(1)}`; curveD += (x === X0 ? 'M' : ' L') + p; if (x >= XY && x <= XU) plastD += ' L' + p; if (x >= XU) neckD += ' L' + p; }
  plastD += ` L${XU} 420 Z`; neckD += ` L${XF} 420 Z`;
  const graph = el('card', `<svg width="760" height="500" viewBox="0 0 760 500" style="direction:ltr">
    <path class="zE" d="M${X0} 420 L${XY} ${gy(640)} L${XY} 420 Z" fill="#DCEAF9"/>
    <path class="zP" d="${plastD}" fill="#FFE7D1"/><path class="zN" d="${neckD}" fill="#FAD9D9"/>
    <text class="lE" x="${(X0 + XY) / 2 + 22}" y="400" font-family="Plex" font-weight="700" font-size="26" fill="#0A6FD6" text-anchor="middle">مرنة</text>
    <text class="lP" x="${(XY + XU) / 2}" y="400" font-family="Plex" font-weight="700" font-size="26" fill="#B54F00" text-anchor="middle">لدنة (دائمة)</text>
    <text class="lN" x="${(XU + XF) / 2}" y="400" font-family="Plex" font-weight="700" font-size="26" fill="#D93A3A" text-anchor="middle">تخصّر</text>
    <path d="M${X0} 440 V40 M${X0 - 10} 420 H700" stroke="#10213F" stroke-width="4" fill="none"/>
    <text x="700" y="468" font-family="Plex" font-size="26" fill="#5C6E8A" text-anchor="end">الاستطالة</text>
    <text x="${X0 + 12}" y="40" font-family="Plex" font-size="26" fill="#5C6E8A">الإجهاد (N/mm²)</text>
    <path class="ghostC" d="${curveD}" fill="none" stroke="#C9D2DD" stroke-width="4" stroke-dasharray="6 8"/>
    <g class="yL"><line x1="${X0}" y1="${gy(640)}" x2="${XY + 60}" y2="${gy(640)}" stroke="#FF7A00" stroke-width="3" stroke-dasharray="9 7"/>
      <text x="${XY + 70}" y="${gy(640) + 9}" font-family="Plex" font-weight="700" font-size="28" fill="#B54F00">حدّ الخضوع 640</text></g>
    <g class="uL"><line x1="${X0}" y1="${gy(800)}" x2="${XU}" y2="${gy(800)}" stroke="#D93A3A" stroke-width="3" stroke-dasharray="9 7"/>
      <text x="${X0 + 14}" y="${gy(800) - 14}" font-family="Plex" font-weight="700" font-size="28" fill="#D93A3A">أقصى مقاومة شدّ 800</text></g>
    <path class="cur" fill="none" stroke="#003DA5" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <line class="unl" stroke="#5C6E8A" stroke-width="4" stroke-dasharray="8 7"/>
    <g class="perm"><line x1="${X0}" y1="436" x2="${X0}" y2="436" stroke="#B54F00" stroke-width="6"/><text y="482" font-family="Plex" font-weight="700" font-size="24" fill="#B54F00" text-anchor="middle">استطالة دائمة</text></g>
    <circle class="dot" r="12" fill="#FF7A00" stroke="#fff" stroke-width="4"/>
    <text class="bx" x="${XF + 6}" y="${gy(sigmaOf(XF)) + 14}" font-family="PlexLatin" font-weight="700" font-size="46" fill="#D93A3A">✕</text>
    <text class="sv" x="700" y="74" font-family="PlexLatin" font-weight="700" font-size="34" fill="#10213F" text-anchor="end"></text></svg>`);
  const q = c => graph.querySelector(c);
  const note = el('chip', '* الاستطالة مُكبَّرة للتوضيح', { left: 'auto', right: '48px' });

  // ---------- test state as a function of time ----------
  const tF = s('s9') + 7.0; // fracture
  function testState(t) {
    let xm = X0, uf = 0;
    xm = lerp(xm, 150, seg(t, s('s5') + 0.6, s('s5') + 3.2));
    uf = seg(t, s('s5') + 3.8, s('s5') + 6.0) * (1 - seg(t, s('s5') + 7.0, s('s5') + 9.0));
    xm = lerp(xm, XY, seg(t, s('s6') + 0.3, s('s6') + 3.0));
    xm = lerp(xm, 300, seg(t, s('s7') + 0.2, s('s7') + 3.0));
    uf = Math.max(uf, seg(t, s('s7') + 3.6, s('s7') + 5.4) * (1 - seg(t, e('s7') - 1.4, e('s7') + 0.2)));
    xm = lerp(xm, XU, seg(t, s('s8') + 0.2, s('s8') + 3.6));
    xm = lerp(xm, XF, seg(t, s('s9') + 0.3, tF, easeIn));
    const P = [xm, gy(sigmaOf(xm))];
    const Q = [xm - (420 - P[1]) / SLOPE, 420];
    const cur = [lerp(P[0], Q[0], uf), lerp(P[1], Q[1], uf)];
    return { xm, uf, P, Q, cur, sigma: (420 - cur[1]) / 0.4 };
  }

  D.on(t => {
    // title
    const ti = win(t, 0.15, s('s1') - 0.3, 0.4);
    place(title, 960, 470, ti, lerp(0.94, 1, seg(t, 0.15, 0.8, easeOut))); place(titleBg, 960, 470, ti * 0.92);
    // phases
    const test = seg(t, e('s4') + 0.1, s('s5') + 0.4);       // 0 = joint, 1 = tensile test
    plateFade(1 - test);
    const S = testState(t);
    let sigma, eL = 0, neck = 0, split = false, gap = 0, tiltA = 0, tiltB = 0;
    if (t < s('s5')) {
      sigma = lerp(0, 300, seg(t, s('s1') + 0.3, e('s1'))) + lerp(0, 180, seg(t, s('s2') + 0.4, s('s2') + 3.5));
      sigma *= 1 - test;
    } else {
      sigma = S.sigma; eL = (S.cur[0] - X0) / (XF - X0) * E_MAX;
      neck = S.xm > XU ? 0.42 * Math.pow((S.xm - XU) / (XF - XU), 1.6) : 0;
      if (t >= tF) {
        split = true; const k = t - tF;
        sigma = lerp(sigmaOf(XF), 0, seg(k, 0, 0.5)); eL -= (sigmaOf(XF) / SLOPE * 0.4) / (XF - X0) * E_MAX * seg(k, 0, 0.3) * 0; // elastic recoil (kept implicit)
        gap = lerp(0, 4, seg(k, 0, 0.2, easeOut)) + lerp(0, 22, seg(t, s('s10') - 0.4, s('s10') + 1.2));
        tiltA = lerp(0, 0.5, seg(t, s('s10') - 0.4, s('s10') + 1.4)); tiltB = -tiltA;
      }
    }
    B.update({ e: eL, neck, split, gap, end: 'cup', sigma, tiltA, tiltB });
    B.nut.rotation.y = -seg(t, s('s1') + 0.2, e('s1')) * Math.PI * 1.5;
    // arrows
    comp.forEach((a, i) => compFade[i](win(t, s('s2') + 3.2, e('s2') + 0.2, 0.4)));
    const pu = win(t, s('s5') + 0.1, s('s10') - 0.2, 0.4) * (t > tF ? 1 - seg(t, tF, tF + 0.4) : 1);
    pullFade[0](pu); pullFade[1](pu);
    const pullL = 1 + 0.5 * clamp(sigma / 800);
    pullUp.scale.set(1, pullL, 1); pullDn.scale.set(1, pullL, 1);
    pullUp.position.set(0, B.yOf(G.uHead) + B.state.gap / 2 + G.k + 3, 0); pullDn.position.set(0, -3 - B.state.gap / 2, 0);
    // cross-section
    const so = win(t, s('s4') + 0.6, e('s4') + 0.5, 0.4); sec.visible = so > 0.01; secMat.opacity = 0.85 * so; sec.position.y = 46;
    // ghost head (original length)
    ghostMat.opacity = 0.9 * win(t, s('s5') + 0.4, s('s9') + 1.5, 0.4) * clamp(eL / 0.6);
    // cards
    place(spring, 1460, 560, win(t, s('s2') + 0.8, e('s2') + 0.2), lerp(0.92, 1, seg(t, s('s2') + 0.8, s('s2') + 1.2)));
    drawSpring(120 + 60 * seg(t, s('s2') + 1.4, s('s2') + 4.0) - 25 * seg(t, s('s2') + 4.6, s('s2') + 6.0));
    place(torqueCard, 1400, 560, win(t, s('s3') + 0.2, e('s3') + 0.3));
    torqueCard.querySelector('.t3').style.filter = `brightness(${1 + 0.25 * Math.sin(t * 5) * win(t, s('s3') + 4, e('s3'))})`;
    torqueCard.querySelector('.t4').style.opacity = seg(t, s('s3') + 4.0, s('s3') + 4.6);
    place(formula, 1420, 560, win(t, s('s4') + 0.4, e('s4') + 0.4));
    // graph
    const go = win(t, s('s5') - 0.2, s('s10') + 0.2, 0.5);
    place(graph, 1380, 560, go, lerp(0.94, 1, seg(t, s('s5') - 0.2, s('s5') + 0.4)));
    place(note, 0, 0, go * 0.9); note.style.transform = 'none'; note.style.left = 'auto'; note.style.top = 'auto';
    let d = ''; for (let x = X0; x <= S.xm; x += 3) d += (d ? ' L' : 'M') + x + ' ' + gy(sigmaOf(x)).toFixed(1); d += ` L${S.xm.toFixed(1)} ${S.P[1].toFixed(1)}`;
    q('.cur').setAttribute('d', d);
    const ul = q('.unl'); ul.setAttribute('x1', S.P[0]); ul.setAttribute('y1', S.P[1]); ul.setAttribute('x2', S.cur[0]); ul.setAttribute('y2', S.cur[1]);
    ul.style.opacity = S.uf > 0.01 ? 1 : 0;
    const pm = q('.perm'); const plastic = S.Q[0] > X0 + 3 && S.uf > 0.6 && t < s('s8');
    pm.style.opacity = plastic ? 1 : 0; pm.querySelector('line').setAttribute('x2', S.Q[0]); pm.querySelector('text').setAttribute('x', (X0 + S.Q[0]) / 2);
    const dt = q('.dot'); dt.setAttribute('cx', S.cur[0]); dt.setAttribute('cy', S.cur[1]); dt.style.opacity = t < tF ? 1 : 0;
    q('.sv').textContent = t < tF ? `σ ≈ ${Math.round(S.sigma / 10) * 10}` : '';
    q('.sv').setAttribute('fill', '#' + stressColor(S.sigma).getHexString());
    q('.zE').style.opacity = q('.lE').style.opacity = seg(t, s('s5') + 0.4, s('s5') + 1.0);
    q('.yL').style.opacity = seg(t, s('s6') + 2.4, s('s6') + 3.0);
    q('.zP').style.opacity = q('.lP').style.opacity = seg(t, s('s7') + 1.0, s('s7') + 1.6);
    q('.uL').style.opacity = seg(t, s('s8') + 3.0, s('s8') + 3.6);
    q('.zN').style.opacity = q('.lN').style.opacity = seg(t, s('s9') + 1.6, s('s9') + 2.2);
    q('.bx').style.opacity = seg(t, tF, tF + 0.2);
  });

  const wp = (o, p) => { D.scene.updateMatrixWorld(true); return o.localToWorld(p); };
  // ---------- labels ----------
  const neckP = () => v3(-G.rMin * (1 - B.state.neck) - 0.5, B.yOf(G.u0), 0);
  D.label('عزم الشدّ ↻', () => v3(-9, G.nutLo + 4, 0), [-230, 60], s('s1') + 0.3, e('s1') + 0.3);
  D.label('الشدّ المسبق', () => v3(-6, 40, 0), [-280, -30], s('s2') + 1.0, e('s2'), { track: true });
  D.label('ضغط على القطعتين', () => v3(-34, 80, 0), [-150, -70], s('s2') + 3.5, e('s2'));
  D.label('احتكاك تحت الرأس', () => v3(-9, G.uHead + 0.3, 0), [-300, -90], s('s3') + 1.8, e('s3'));
  D.label('احتكاك في الأسنان', () => v3(-6.5, 11, 0), [-300, 60], s('s3') + 2.4, e('s3'));
  D.label('مساحة المقطع A', () => v3(-G.rMaj - 0.2, 46, 0), [-260, -40], s('s4') + 1.0, e('s4') + 0.4, { track: true });
  D.label('ΔL', () => v3(G.s * 0.55, (G.uHead + B.yOf(G.uHead)) / 2 + 3, 0), [120, 0], s('s7') + 3.8, e('s7') - 0.2, { track: true });
  D.label('تمدّد الأسنان', () => v3(-G.rMaj, B.yOf(28), 0), [-260, 20], s('s7') + 6.0, e('s7') + 0.2);
  D.label('تخصّر', neckP, [-240, -30], s('s9') + 2.6, s('s10') - 0.2, { track: true });
  D.label('كأس', () => wp(B.gA, v3(-2.5, -1.0, 0)), [-230, 90], s('s10') + 0.6, T + 1);
  D.label('مخروط', () => wp(B.gB, v3(-1.5, -1.0, 0)), [-230, -90], s('s10') + 1.0, T + 1, { track: true });

  const yn = () => B.yOf(G.u0);
  D.shots([
    [0, v3(0, 48, 300), v3(0, 32, 0)],
    [s('s1') - 0.4, v3(0, 48, 300), v3(0, 32, 0)],
    [s('s1') + 1.2, v3(70, 58, 225), v3(30, 32, 0)],
    [s('s4') - 0.2, v3(70, 58, 225), v3(30, 32, 0)],
    [s('s4') + 0.8, v3(50, 62, 165), v3(24, 42, 0)],
    [e('s4') + 0.1, v3(50, 62, 165), v3(24, 42, 0)],
    [s('s5') + 0.6, v3(0, 34, 300), v3(44, 30, 0)],
    [s('s9') + 1.0, v3(0, 34, 300), v3(44, 32, 0)],
    [s('s9') + 3.0, v3(12, 30, 215), v3(34, 26, 0)],
    [s('s10') - 0.3, v3(12, 30, 215), v3(34, 26, 0)],
    [s('s10') + 1.4, v3(40, 46, 150), v3(4, 24, 0)],
    [T, v3(44, 44, 140), v3(4, 24, 0)],
  ]);
  return { scene: D.scene, camera: D.camera, update: t => D.update(t) };
}
bstress.sfx = ({ cue }) => {
  const s = id => cue(id), e = id => cue(id, 'end'), tF = s('s9') + 7.0;
  return [
    { t: 0.1, name: 'whoosh', gain: 0.35 }, { t: 0.4, name: 'chime', gain: 0.2 },
    { t: s('s1') + 0.3, name: 'ratchet', gain: 0.35 }, { t: s('s1') + 1.6, name: 'ratchet', gain: 0.3 },
    { t: s('s2') + 3.3, name: 'stamp', gain: 0.25 },
    { t: s('s3') + 0.3, name: 'pop', gain: 0.22 }, { t: s('s4') + 0.6, name: 'pop', gain: 0.22 },
    { t: s('s5') + 0.6, name: 'strain', gain: 0.12, dur: 2.6 },
    { t: s('s6') + 0.3, name: 'strain', gain: 0.18, dur: 2.7 }, { t: s('s6') + 2.5, name: 'tick', gain: 0.25 },
    { t: s('s7') + 0.2, name: 'creak', gain: 0.3 }, { t: s('s7') + 0.2, name: 'strain', gain: 0.25, dur: 2.8 },
    { t: s('s8') + 0.2, name: 'strain', gain: 0.32, dur: 3.4 }, { t: s('s8') + 3.0, name: 'tick', gain: 0.25 },
    { t: s('s9') + 0.3, name: 'strain', gain: 0.45, dur: tF - s('s9') - 0.3 }, { t: s('s9') + 3.0, name: 'creak', gain: 0.35 },
    { t: tF, name: 'snap', gain: 0.9 }, { t: tF + 0.7, name: 'drop', gain: 0.3 },
    { t: s('s10') - 0.4, name: 'whoosh', gain: 0.15 },
  ];
};
