// People: skinned bodies (sculpted in tools/build-people.mjs), painted clothes and faces, and all of their movement.
import * as THREE from 'three';
import { BONES, PEOPLE } from './people-data.js';
import { canvas, canvasTex } from './gfx.js';

const dec = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
const geos = {};
function geo(name) {
  if (geos[name]) return geos[name];
  return geos[name] = PEOPLE[name].map(d => {
    const g = new THREE.BufferGeometry(); const pi = dec(d.pos, Int16Array), p = new Float32Array(pi.length); for (let i = 0; i < p.length; i++) p[i] = pi[i] / 16000;
    const ao = dec(d.ao, Uint8Array), c = new Uint8Array(ao.length * 4); for (let i = 0; i < ao.length; i++) { c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = ao[i]; c[i * 4 + 3] = 255; }
    const n3 = dec(d.nor, Int8Array), n4 = new Int8Array(d.n * 4); for (let i = 0; i < d.n; i++) for (let k = 0; k < 3; k++) n4[i * 4 + k] = n3[i * 3 + k];
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n4, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(dec(d.uv, Uint16Array), 2, true)); g.setAttribute('color', new THREE.BufferAttribute(c, 4, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(dec(d.si, Uint8Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(dec(d.sw, Uint8Array), 4, true)); g.setIndex(new THREE.BufferAttribute(dec(d.idx, Uint16Array), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .95, 0), 1.25); return g;
  });
}

// ------------------------------------------------------------------ painting
const J = Object.fromEntries(BONES.map(b => [b[0], b[2]]));
function painter(size, seed) {
  const c = canvas(size), x = c.getContext('2d'); let s = seed * 9301 + 49297; const R = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const kx = size * .5 / 1.32, ky = size / 1.92; let back = false;
  const X = v => back ? size * .5 + (.66 - v) * kx : (v + .66) * kx, Y = v => size - v * ky;
  const P = {
    x, size, R, X, Y, kx, ky, side(b) { back = b; x.save(); x.beginPath(); x.rect(b ? size / 2 : 0, 0, size / 2, size); x.clip(); }, end() { x.restore(); },
    rect(x0, y0, x1, y1, col) { x.fillStyle = col; const a = X(x0), b = X(x1); x.fillRect(Math.min(a, b), Y(y1), Math.abs(b - a), (y1 - y0) * ky); },
    oval(cx, cy, rx, ry, col) { x.fillStyle = col; x.beginPath(); x.ellipse(X(cx), Y(cy), rx * kx, ry * ky, 0, 0, 7); x.fill(); },
    line(pts, w, col) { x.strokeStyle = col; x.lineWidth = w * kx; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); x.stroke(); },
    band(bone, t, w, col, len = .2) { // stripe across an arm or a leg
      const b = BONES.find(q => q[0] === bone); const A = b[2], B = b[3]; const px = A[0] + (B[0] - A[0]) * t, py = A[1] + (B[1] - A[1]) * t, l = Math.hypot(B[0] - A[0], B[1] - A[1]); const dx = -(B[1] - A[1]) / l, dy = (B[0] - A[0]) / l; x.strokeStyle = col; x.lineWidth = w * ky; x.lineCap = 'butt'; x.beginPath(); x.moveTo(X(px - dx * len / 2), Y(py - dy * len / 2)); x.lineTo(X(px + dx * len / 2), Y(py + dy * len / 2)); x.stroke();
    },
    limb(a, b, w, col) { P.line([a, b], w, col); },
    text(str, cx, cy, h, col, font = 'Arial') { x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.save(); x.translate(X(cx), Y(cy)); x.scale(kx / ky, 1); x.font = `900 ${h * ky}px ${font}, sans-serif`; x.fillText(str, 0, 0); x.restore(); },
    folds(cx, cy, w, h, n, dark = .16) { for (let i = 0; i < n; i++) { const fx = cx + (R() - .5) * w, fy = cy + (R() - .5) * h, a = (R() - .5) * 1.4, l = .02 + R() * .05; const pts = [[fx - Math.cos(a) * l, fy - Math.sin(a) * l], [fx, fy + .006], [fx + Math.cos(a) * l, fy + Math.sin(a) * l]]; P.line(pts, .010, `rgba(0,0,0,${dark})`); P.line(pts.map(p => [p[0], p[1] + .009]), .006, `rgba(255,255,255,${dark * .55})`); } },
    fabric(a = .05) { const n = size * size / 22 | 0; for (let i = 0; i < n; i++) { x.fillStyle = R() < .5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`; x.fillRect(R() * size, R() * size, 2, 1); } },
    allFolds(d) { for (const b of [false, true]) { P.side(b); for (const s of [1, -1]) { P.folds(s * .33, 1.19, .12, .10, 9, d); P.folds(s * .24, 1.33, .10, .10, 5, d); P.folds(s * .45, 1.02, .08, .08, 5, d); P.folds(s * .105, .50, .12, .12, 10, d); P.folds(s * .11, .16, .12, .10, 7, d); P.folds(s * .08, .85, .14, .08, 6, d); P.folds(s * .10, 1.12, .16, .2, 6, d); } P.end(); } },
    face(o) {
      const sk = o.skin, dk = o.skinDark; P.side(false); if (!o.helmet) { P.rect(-.13, 1.505, .13, 1.92, o.hair); if (o.longHair) { P.rect(.055, 1.485, .15, 1.75, o.hair); P.rect(-.15, 1.485, -.055, 1.75, o.hair); for (const s of [1, -1]) P.oval(s * .088, 1.475, .030, .060, o.hair); } }
      P.rect(-.066, 1.492, .066, 1.60, dk); P.oval(0, 1.632, .070, .088, sk); if (o.helmet) P.rect(-.075, 1.62, .075, 1.70, sk);
      P.oval(.086, 1.648, .014, .030, sk); P.oval(-.086, 1.648, .014, .030, sk);
      for (const s of [1, -1]) { P.oval(s * .030, 1.655, .020, .014, o.shade); P.oval(s * .031, 1.654, .0125, .0065, '#e9e4dc'); P.oval(s * .031, 1.654, .0062, .0068, o.eye || '#3b2a1c'); P.oval(s * .031, 1.654, .003, .0034, '#0b0a09'); P.line([[s * .017, 1.660], [s * .031, 1.6635], [s * .044, 1.657]], .004, 'rgba(30,18,12,.75)'); P.line([[s * .015, 1.673], [s * .031, 1.679], [s * .047, 1.672]], .0085, o.brow || o.hair); P.oval(s * .040, 1.622, .020, .014, o.cheek); }
      P.line([[.008, 1.655], [.011, 1.630]], .005, o.shade); P.oval(.007, 1.6215, .004, .003, 'rgba(60,20,15,.6)'); P.oval(-.007, 1.6215, .004, .003, 'rgba(60,20,15,.6)'); P.oval(0, 1.632, .008, .008, 'rgba(255,240,225,.18)');
      P.line([[-.020, 1.602], [0, 1.6045], [.020, 1.602]], .009, o.lip); P.line([[-.020, 1.6015], [0, 1.6025], [.020, 1.6015]], .003, 'rgba(70,20,18,.8)'); P.line([[-.012, 1.589], [.012, 1.589]], .004, o.shade);
      if (o.beard) { x.globalAlpha = .9; P.oval(0, 1.580, .058, .030, o.hair); P.oval(.050, 1.605, .014, .040, o.hair); P.oval(-.050, 1.605, .014, .040, o.hair); P.line([[-.026, 1.612], [0, 1.6155], [.026, 1.612]], .011, o.hair); x.globalAlpha = 1; P.line([[-.018, 1.601], [.018, 1.601]], .007, o.lip); }
      if (o.stubble) { x.globalAlpha = .16; P.oval(0, 1.585, .056, .034, '#1a1410'); x.globalAlpha = 1; }
      P.end(); P.side(true); P.rect(-.15, 1.60, .15, 1.92, o.helmet ? dk : o.hair); P.rect(-.085, 1.51, .085, 1.60, dk); if (!o.helmet) { P.oval(0, 1.62, .075, .055, o.hair); if (o.longHair) { P.rect(-.15, 1.50, .15, 1.72, o.hair); P.oval(0, 1.47, .098, .115, o.hair); } if (o.tail) P.rect(-.035, 1.47, .035, 1.7, o.hair); } P.end();
      if (!o.helmet) for (const b of [false, true]) { P.side(b); const y0 = o.longHair ? 1.50 : 1.60; for (let i = 0; i < 90; i++) { const hx = (R() - .5) * .24, hy = y0 + R() * (1.80 - y0); if (!b && Math.hypot(hx / .072, (hy - 1.625) / .092) < 1) continue; P.line([[hx, hy], [hx * 1.06, hy - .04]], .003, R() < .5 ? 'rgba(255,240,220,.10)' : 'rgba(0,0,0,.20)'); } P.end(); }
    },
    done() { P.fabric(.035); return canvasTex(c, { aniso: 4 }); },
  };
  return P;
}
const SKINS = [['#e8b998', '#c8926f'], ['#d9a27c', '#b57f5b'], ['#b97b54', '#965e3d'], ['#8a5638', '#6b3f27'], ['#5f3a26', '#472a1b'], ['#f0c9ac', '#cf9f80']];
const skinOf = i => { const [a, b] = SKINS[i % SKINS.length]; const dark = i % 6 === 3 || i % 6 === 4; return { skin: a, skinDark: b, shade: dark ? 'rgba(30,12,6,.35)' : 'rgba(120,60,40,.35)', cheek: dark ? 'rgba(130,50,30,.15)' : 'rgba(220,110,90,.18)', lip: dark ? '#7a4238' : '#b9685a' }; };
const HAIRS = ['#2a1c13', '#4a3020', '#15110f', '#7a5632', '#9a9590', '#5b2f1b', '#b08a52'];
const texCache = {};
const cache = (k, f) => texCache[k] || (texCache[k] = f());

function fireTex(v) {
  return cache('fire' + v, () => {
    const P = painter(1024, 11 + v); const x = P.x; x.fillStyle = '#a98a55'; x.fillRect(0, 0, 1024, 1024); const lime = '#cfe03a', silver = '#dfe4e6', hel = ['#d8a81c', '#b3231b', '#e6e4dd'][v % 3];
    for (const b of [false, true]) {
      P.side(b); P.rect(-.3, 0, .3, .80, '#9c7d4a'); P.rect(-.3, .30, .3, .795, '#a08150');
      for (const s of [1, -1]) { P.rect(s * .02, .40, s * .20, .57, '#8d6f40'); }
      const str = (y, w) => { P.rect(-.3, y - w / 2, .3, y + w / 2, lime); P.rect(-.3, y - w / 6, .3, y + w / 6, silver); };
      P.rect(-.21, .79, .21, 1.52, '#b0905a'); str(.855, .055); if (!b) str(1.225, .055); else str(1.02, .055);
      for (const s of ['L', 'R']) { P.band('arm' + s, .92, .055, lime, .22); P.band('arm' + s, .92, .018, silver, .22); P.band('fore' + s, .72, .055, lime, .20); P.band('fore' + s, .72, .018, silver, .20); P.band('fore' + s, .95, .05, '#3a3128', .2); P.limb([J['hand' + s][0] * 1.02, .965], [J['hand' + s][0] * 1.17, .84], .13, '#4a3a22'); P.band('hand' + s, .22, .03, '#d9a21c', .16); }
      P.rect(-.3, .335, .3, .39, lime); P.rect(-.3, .352, .3, .373, silver); P.rect(-.3, 0, .3, .29, '#1d1c1b'); P.rect(-.3, .262, .3, .285, '#c9a21e'); P.rect(-.3, 0, .3, .022, '#0c0c0c');
      if (!b) { P.line([[0, 1.50], [0, .81]], .026, '#8d6f41'); P.line([[.016, 1.50], [.016, .81]], .004, '#5d4624'); for (const y of [1.40, 1.12, .95]) P.rect(-.022, y - .012, .022, y + .012, '#33302b'); for (const s of [1, -1]) { P.rect(s * .055, .90, s * .16, 1.05, '#a28350'); P.line([[s * .055, 1.05], [s * .16, 1.05]], .008, '#6d5430'); P.rect(s * .08, 1.29, s * .15, 1.385, '#a28350'); } P.rect(.075, 1.30, .125, 1.36, '#1d1f22'); P.line([[.10, 1.36], [.10, 1.43]], .008, '#111'); for (const s of [1, -1]) P.line([[s * .108, 1.50], [s * .125, 1.12]], .040, '#1e1e1f'); }
      else { P.rect(-.075, .97, .075, 1.45, hel === '#e6e4dd' ? '#d7d9da' : '#e2c02a'); P.rect(-.075, 1.36, .075, 1.39, '#26282a'); P.rect(-.075, 1.12, .075, 1.15, '#26282a'); P.rect(-.11, 1.06, .11, 1.095, '#1b1b1c'); P.rect(-.11, 1.315, .11, 1.345, '#1b1b1c'); P.rect(-.030, .97, .030, 1.045, '#3a3c3e'); P.text('CALDER FIRE', 0, .945, .055, lime); }
      P.end();
    }
    P.allFolds(.17); P.face({ ...skinOf(v * 2 + 1), hair: HAIRS[v], helmet: true, stubble: v !== 1 });
    P.side(false); P.rect(-.3, 1.702, .3, 1.92, hel); P.rect(-.3, 1.698, .3, 1.708, 'rgba(0,0,0,.55)'); P.x.fillStyle = '#17181a'; P.rect(-.030, 1.735, .030, 1.80, v === 1 ? '#f0ead8' : '#1b1c1e'); P.text(String(7 + v * 5), 0, 1.765, .045, v === 1 ? '#a51d16' : '#f4d23a'); P.line([[-.10, 1.722], [.10, 1.722]], .008, 'rgba(255,255,255,.25)'); P.line([[-.078, 1.70], [-.05, 1.57]], .012, '#222'); P.line([[.078, 1.70], [.05, 1.57]], .012, '#222'); P.end();
    P.side(true); P.rect(-.3, 1.645, .3, 1.92, hel); P.rect(-.12, 1.52, .12, 1.645, '#2a2723'); for (const s of [1, -1]) P.rect(s * .05, 1.735, s * .085, 1.765, '#dfe9ea'); P.end();
    return P.done();
  });
}
function medicTex(v, fem) {
  return cache('medic' + v + fem, () => {
    const P = painter(1024, 31 + v); const x = P.x; const teal = '#16795f', hv = '#d8ea3c', silver = '#e4e9ea'; x.fillStyle = teal; x.fillRect(0, 0, 1024, 1024);
    for (const b of [false, true]) {
      P.side(b); P.rect(-.3, 0, .3, .885, '#1c2734'); P.rect(-.22, .88, .22, 1.52, teal); P.rect(-.22, 1.30, .22, 1.52, hv); P.rect(-.22, 1.285, .22, 1.30, '#0e5a46');
      for (const y of [1.06, .925]) { P.rect(-.3, y - .024, .3, y + .024, silver); P.line([[-.3, y - .026], [.3, y - .026]], .004, 'rgba(0,0,0,.35)'); }
      for (const s of [1, -1]) P.line([[s * .11, 1.50], [s * .11, 1.08]], .032, silver);
      for (const s of ['L', 'R']) { P.limb([J['arm' + s][0], 1.43], [J['fore' + s][0], 1.20], .19, hv); P.band('arm' + s, .84, .04, silver, .2); P.limb([J['fore' + s][0], 1.185], [J['hand' + s][0], 1.0], .15, teal); P.band('fore' + s, .62, .04, silver, .2); P.band('fore' + s, .97, .02, '#0d4c3b', .2); P.limb([J['hand' + s][0] * 1.03, .965], [J['hand' + s][0] * 1.17, .84], .12, '#3568b8'); }
      for (const s of [1, -1]) { P.rect(s * .115, .56, s * .20, .745, '#202d3c'); P.line([[s * .115, .74], [s * .20, .74]], .006, '#0e151d'); P.line([[s * .155, .53], [s * .16, .12]], .010, '#33465a'); } P.rect(-.3, 0, .3, .125, '#141414'); P.rect(-.3, 0, .3, .02, '#050505');
      if (!b) { P.line([[0, 1.50], [0, .89]], .008, '#0a3f31'); P.rect(.066, 1.30, .13, 1.375, '#f2f4f4'); P.x.fillStyle = '#0f6e53'; P.rect(.091, 1.312, .105, 1.363, '#0f6e53'); P.rect(.074, 1.331, .122, 1.345, '#0f6e53'); P.rect(-.13, 1.325, -.06, 1.355, '#17332b'); P.line([[-.05, 1.47], [-.06, 1.36], [-.02, 1.27]], .010, '#1c1e22'); P.line([[.05, 1.47], [.03, 1.33], [-.02, 1.27]], .010, '#1c1e22'); P.oval(-.02, 1.265, .014, .014, '#c9ced2'); }
      else { P.rect(-.13, 1.15, .13, 1.255, silver); P.text('MEDIC', 0, 1.202, .092, '#0c4637'); }
      P.end();
    }
    P.allFolds(.17); P.face({ ...skinOf(v * 3 + (fem ? 3 : 0)), hair: HAIRS[(v + (fem ? 1 : 2)) % 7], tail: fem }); return P.done();
  });
}
function policeTex(v) {
  return cache('police' + v, () => {
    const P = painter(1024, 51 + v); const x = P.x; const navy = '#1f2c4a'; x.fillStyle = navy; x.fillRect(0, 0, 1024, 1024);
    for (const b of [false, true]) {
      P.side(b); P.rect(-.3, 0, .3, .955, '#161d2e'); for (const s of [1, -1]) P.line([[s * .150, .93], [s * .150, .12]], .014, '#2a4a86'); P.rect(-.22, .93, .22, 1.52, navy); P.rect(-.19, 1.035, .19, 1.44, '#10141d');
      P.rect(-.3, .955, .3, 1.015, '#0b0c0e'); P.rect(-.3, 0, .3, .12, '#0c0c0d'); for (const s of ['L', 'R']) { P.limb([J['hand' + s][0] * 1.03, .965], [J['hand' + s][0] * 1.17, .84], .12, skinOf(v + 1).skin); P.band('fore' + s, .97, .022, '#141c30', .2); P.band('arm' + s, .40, .075, '#27406f', .10); P.band('arm' + s, .40, .045, '#d8b24a', .05); }
      if (!b) { P.line([[0, 1.50], [0, 1.44]], .010, '#0a0f1a'); P.oval(.085, 1.375, .020, .024, '#d9b03e'); P.oval(.085, 1.375, .010, .013, '#f3dc8a'); P.rect(-.13, 1.36, -.045, 1.392, '#c9ced4'); for (let i = 0; i < 3; i++) P.rect(-.13 + i * .09, 1.08, -.055 + i * .09, 1.19, '#181d28'); P.rect(-.11, 1.24, .11, 1.30, '#0a0d13'); P.text('POLICE', 0, 1.27, .045, '#e9edf2'); P.rect(-.026, .965, .026, 1.005, '#b9bdc2'); P.line([[-.15, 1.42], [-.15, 1.30]], .012, '#060708'); }
      else { P.rect(-.14, 1.22, .14, 1.335, '#0a0d13'); P.text('POLICE', 0, 1.278, .092, '#eef1f5'); }
      P.end();
    }
    P.allFolds(.22); P.face({ ...skinOf(v + 1), hair: HAIRS[(v * 2) % 7], stubble: v % 2 === 0 });
    P.side(false); P.rect(-.2, 1.714, .2, 1.92, '#18223c'); P.rect(-.2, 1.714, .2, 1.745, '#0c111d'); P.rect(-.085, 1.700, .085, 1.722, '#08090b'); P.oval(0, 1.752, .016, .022, '#dcb646'); P.end(); P.side(true); P.rect(-.2, 1.714, .2, 1.92, '#18223c'); P.rect(-.2, 1.714, .2, 1.745, '#0c111d'); P.end();
    return P.done();
  });
}
const TOPS = ['#8f3b36', '#37587c', '#d8d3c6', '#4c6a49', '#2d2f36', '#c98a3a', '#6d5a86', '#9fb4c0', '#2f6e6a', '#a85a4a', '#e3dfd6'], BOTS = ['#2f4159', '#3c4a5e', '#25272c', '#6e5f49', '#54606a', '#7d776a'];
// What people wear. Each look is painted on: collars, buttons, hoods, quilting, plaid, ties, pockets.
const WEAR = { manA: ['print', 'stripes', 'polo', 'number', 'plaid', 'vest'], manB: ['open', 'suit', 'hoodie', 'puffer', 'cardigan', 'denim'], womanA: ['scarf', 'breton', 'cardigan', 'puffer', 'denim', 'blouse'], womanB: ['dots', 'flowers', 'belt', 'plaid', 'block', 'wrap'] };
function outfit(P, k, b, top, v) {
  const x = P.x, dk = 'rgba(0,0,0,.42)', lt = 'rgba(255,255,255,.16)', y0 = .86, sl = (t, w, c) => { for (const s of ['L', 'R']) P.band('arm' + s, t, w, c, .2); }, fs = (t, w, c) => { for (const s of ['L', 'R']) P.band('fore' + s, t, w, c, .18); };
  const placket = (w, c, n = 6, bc = '#e8e4da') => { P.rect(-w, y0, w, 1.5, c); P.line([[w, 1.48], [w, y0]], .005, dk); for (let i = 0; i < n; i++) P.oval(0, .92 + i * .5 / (n - 1), .006, .006, bc); };
  const collar = c => { for (const s of [1, -1]) { P.line([[s * .010, 1.455], [s * .062, 1.505]], .030, c); P.line([[s * .008, 1.440], [s * .070, 1.490]], .005, dk); } };
  const pocket = (cx, cy, w, h) => { P.rect(cx - w, cy - h, cx + w, cy + h, 'rgba(0,0,0,.10)'); P.line([[cx - w, cy + h], [cx - w, cy - h], [cx + w, cy - h], [cx + w, cy + h], [cx - w, cy + h]], .005, dk); };
  const plaid = (c1, c2) => { for (let i = 0; i < 24; i++) { P.rect(-.3, .84 + i * .056, .3, .84 + i * .056 + .020, i % 2 ? c1 : c2); } for (let i = -6; i < 7; i++) { P.rect(i * .05, .84, i * .05 + .017, 1.52, i % 2 ? c1 : c2); } };
  const quilt = (a, z) => { for (let y = a; y < z; y += .062) { P.line([[-.24, y], [.24, y]], .007, 'rgba(0,0,0,.40)'); P.line([[-.24, y + .022], [.24, y + .022]], .016, lt); } };
  const lapels = (c, in1) => { if (b) return; P.rect(-.032, 1.10, .032, 1.5, in1); for (const s of [1, -1]) { P.line([[s * .052, 1.50], [s * .064, 1.36], [s * .014, 1.12]], .036, c); P.line([[s * .036, 1.50], [s * .046, 1.36], [s * .004, 1.12]], .005, dk); P.line([[s * .064, 1.385], [s * .090, 1.40]], .005, dk); } P.line([[.006, 1.12], [.012, y0]], .006, dk); for (const y of [1.09, 1.0]) P.oval(-.006, y, .007, .007, '#15161a'); };
  switch (k) {
    case 'print': if (!b) { P.oval(0, 1.30, .062, .062, 'rgba(255,255,255,.75)'); P.oval(.004, 1.306, .040, .040, 'rgba(210,90,50,.9)'); P.rect(-.062, 1.262, .062, 1.284, 'rgba(40,60,90,.85)'); } break;
    case 'stripes': for (let y = .87; y < 1.50; y += .058) P.rect(-.3, y, .3, y + .024, 'rgba(255,255,255,.42)'); break;
    case 'polo': sl(.76, .022, 'rgba(255,255,255,.7)'); if (!b) { P.rect(-.014, 1.34, .014, 1.49, 'rgba(0,0,0,.16)'); P.line([[.014, 1.48], [.014, 1.34]], .004, dk); for (const y of [1.37, 1.43]) P.oval(0, y, .005, .005, '#f0ece2'); P.oval(.082, 1.365, .011, .011, '#e8dfc4'); collar(top); } else P.rect(-.07, 1.47, .07, 1.51, 'rgba(0,0,0,.18)'); break;
    case 'number': P.text(b ? '27' : '27', 0, b ? 1.22 : 1.24, b ? .20 : .13, '#f1ede2'); if (b) P.text('CALDER BAY', 0, 1.375, .040, '#f1ede2'); sl(.62, .018, '#f1ede2'); sl(.70, .018, '#f1ede2'); P.rect(-.3, .875, .3, .888, '#f1ede2'); break;
    case 'plaid': plaid('rgba(20,18,22,.34)', 'rgba(235,220,190,.17)'); if (!b) { placket(.014, 'rgba(0,0,0,.12)'); collar(top); pocket(.085, 1.31, .034, .038); pocket(-.085, 1.31, .034, .038); } break;
    case 'vest': { const hv = '#e8702a'; P.rect(-.135, .90, .135, 1.5, hv); for (const s of [1, -1]) P.rect(s * .070, .90, s * .105, 1.5, '#dfe5e6'); P.rect(-.135, 1.04, .135, 1.085, '#dfe5e6'); if (!b) P.line([[0, 1.5], [0, .9]], .008, '#2b1a10'); break; }
    case 'suit': if (!b) { lapels(top, '#eceae4'); P.line([[0, 1.465], [0, 1.14]], .020, '#7a2430'); P.oval(0, 1.462, .013, .012, '#6a1c28'); P.rect(.070, 1.325, .105, 1.335, '#eceae4'); for (const s of [1, -1]) P.line([[s * .075, 1.02], [s * .145, 1.02]], .012, dk); } else P.line([[0, 1.05], [0, .84]], .006, dk); fs(.98, .012, '#eceae4'); break;
    case 'hoodie': if (!b) { P.line([[-.075, 1.505], [-.040, 1.44], [0, 1.425], [.040, 1.44], [.075, 1.505]], .030, 'rgba(0,0,0,.24)'); for (const s of [1, -1]) P.line([[s * .022, 1.44], [s * .026, 1.31]], .006, '#e8e4da'); P.line([[-.115, .885], [-.085, 1.02], [.085, 1.02], [.115, .885]], .006, dk); P.text('CB', 0, 1.215, .085, 'rgba(255,255,255,.7)'); } else { P.oval(0, 1.415, .105, .085, 'rgba(0,0,0,.20)'); P.line([[-.10, 1.45], [-.05, 1.345], [.05, 1.345], [.10, 1.45]], .007, dk); } P.rect(-.3, .862, .3, .888, 'rgba(0,0,0,.22)'); fs(.95, .035, 'rgba(0,0,0,.22)'); break;
    case 'puffer': quilt(.88, 1.50); for (const s of ['L', 'R']) for (const t of [.25, .5, .75]) { P.band('arm' + s, t, .008, 'rgba(0,0,0,.4)', .2); P.band('fore' + s, t, .008, 'rgba(0,0,0,.4)', .2); } if (!b) { P.line([[0, 1.5], [0, .87]], .010, '#1a1b1e'); P.line([[.006, 1.5], [.006, .87]], .003, '#c9ced0'); } break;
    case 'cardigan': if (!b) { P.rect(-.052, .865, .052, 1.5, '#e9e4d8'); for (const s of [1, -1]) { P.line([[s * .055, 1.5], [s * .055, .87]], .016, 'rgba(0,0,0,.22)'); pocket(s * .115, .985, .036, .040); } for (let i = 0; i < 5; i++) P.oval(.058, .93 + i * .09, .006, .006, '#3a2a1c'); } for (let i = -11; i < 12; i++) if (b || Math.abs(i * .02) > .06) P.line([[i * .02, 1.48], [i * .02, .87]], .003, 'rgba(0,0,0,.14)'); fs(.94, .03, 'rgba(0,0,0,.2)'); break;
    case 'denim': { const st = 'rgba(222,170,96,.75)'; P.rect(-.22, .865, .22, 1.52, '#4f6a8c'); for (const s of ['L', 'R']) { P.limb([J['arm' + s][0], J['arm' + s][1]], [J['fore' + s][0], J['fore' + s][1]], .19, '#4f6a8c'); P.limb([J['fore' + s][0], J['fore' + s][1]], [J['hand' + s][0], J['hand' + s][1] + .02], .14, '#4a6484'); P.band('fore' + s, .93, .03, '#5c789a', .16); } if (!b) { P.rect(-.034, .865, .034, 1.5, top); for (const s of [1, -1]) { P.line([[s * .040, 1.5], [s * .040, .87]], .006, st); pocket(s * .092, 1.315, .034, .034); P.line([[s * .058, 1.345], [s * .126, 1.345]], .005, st); P.line([[s * .15, 1.40], [s * .06, 1.40]], .004, st); } collar('#5c789a'); } else { P.line([[-.17, 1.38], [.17, 1.38]], .005, st); for (const s of [1, -1]) P.line([[s * .08, 1.38], [s * .05, .92]], .005, st); } P.rect(-.22, .865, .22, .90, '#5c789a'); break; }
    case 'scarf': if (!b) { P.line([[-.075, 1.505], [-.03, 1.46], [.04, 1.455], [.078, 1.505]], .045, '#c4553f'); P.line([[.022, 1.45], [.036, 1.22]], .042, '#b54a36'); for (let i = 0; i < 5; i++) P.line([[.018 + i * .009, 1.215], [.018 + i * .009, 1.19]], .004, '#8c3322'); } else P.rect(-.08, 1.455, .08, 1.51, '#b54a36'); break;
    case 'breton': P.rect(-.3, .84, .3, 1.52, '#ece8dd'); for (const s of ['L', 'R']) { P.limb([J['arm' + s][0], J['arm' + s][1]], [J['fore' + s][0], J['fore' + s][1]], .19, '#ece8dd'); P.limb([J['fore' + s][0], J['fore' + s][1]], [J['hand' + s][0], J['hand' + s][1] + .02], .14, '#ece8dd'); for (let t = .12; t < .95; t += .16) { P.band('arm' + s, t, .011, '#26365a', .2); P.band('fore' + s, t, .011, '#26365a', .16); } } for (let y = .90; y < 1.42; y += .040) P.rect(-.2, y, .2, y + .013, '#26365a'); break;
    case 'blouse': if (!b) { placket(.012, 'rgba(255,255,255,.10)'); collar(top); } for (let i = 0; i < 70; i++) { const X = (P.R() - .5) * .5, Y = .88 + P.R() * .6; P.oval(X, Y, .007, .010, 'rgba(255,255,255,.30)'); } fs(.94, .02, 'rgba(255,255,255,.25)'); break;
    case 'dots': for (let i = 0; i < 26; i++) for (let j = -7; j < 8; j++) P.oval(j * .042 + (i % 2) * .021, .57 + i * .036, .0068, .0068, 'rgba(255,255,255,.62)'); break;
    case 'flowers': for (let i = 0; i < 90; i++) { const X = (P.R() - .5) * .5, Y = .57 + P.R() * .92, c = ['#f1d9a8', '#e8836a', '#f4efe2'][i % 3]; for (let a = 0; a < 5; a++) P.oval(X + Math.cos(a * 1.257) * .010, Y + Math.sin(a * 1.257) * .010, .0065, .0065, c); P.oval(X, Y, .005, .005, '#8a5a1c'); P.oval(X + .018, Y - .012, .009, .004, 'rgba(50,90,50,.7)'); } break;
    case 'block': P.rect(-.3, .55, .3, 1.02, '#23262e'); P.rect(-.3, 1.02, .3, 1.05, '#efece4'); break;
    case 'wrap': if (!b) { P.line([[.085, 1.50], [-.10, 1.07]], .010, dk); P.line([[-.085, 1.50], [-.01, 1.31]], .010, dk); P.line([[-.06, 1.05], [.02, .57]], .007, dk); } break;
  }
  if (k === 'belt') { P.line([[0, 1.5], [0, 1.08]], .005, dk); for (let i = -6; i < 7; i++) P.line([[i * .022, 1.04], [i * .040, .57]], .006, 'rgba(0,0,0,.20)'); if (!b) for (let i = 0; i < 5; i++) P.oval(0, 1.13 + i * .075, .007, .007, '#efe6cf'); }
  void v;
}
function civTex(model, v) {
  return cache(model + v, () => {
    const P = painter(512, 71 + v * 7); const x = P.x; const wear = WEAR[model][v % 6], top = wear === 'suit' ? ['#343a48', '#3a3632', '#4a5262'][v % 3] : TOPS[(v * 3 + model.charCodeAt(model.length - 1) + model.length) % 11], bot = wear === 'suit' ? top : BOTS[(v * 2 + model.length) % 6], sk = skinOf(v * 5 + model.charCodeAt(model.length - 1)); x.fillStyle = top; x.fillRect(0, 0, 512, 512); const fem = model.startsWith('wo');
    for (const b of [false, true]) {
      P.side(b);
      if (model === 'womanB') { P.rect(-.3, 0, .3, .56, sk.skin); P.rect(-.3, .55, .3, 1.5, top); if (wear === 'plaid') outfit(P, 'plaid', true, top, v); else outfit(P, wear, b, top, v); P.rect(-.3, .555, .3, .568, 'rgba(0,0,0,.3)'); if (wear !== 'block') P.rect(-.16, 1.045, .16, 1.075, '#2b2320'); }
      else { P.rect(-.3, 0, .3, model === 'manB' ? .862 : model === 'womanA' ? .93 : .90, bot); P.rect(-.3, .10, .3, .125, 'rgba(0,0,0,.25)'); for (const s of [1, -1]) { P.line([[s * .165, .86], [s * .155, .12]], .006, 'rgba(0,0,0,.3)'); P.oval(s * .10, .55, .05, .16, 'rgba(255,255,255,.07)'); if (b) { P.line([[s * .055, .80], [s * .055, .725], [s * .10, .705], [s * .145, .725], [s * .145, .80], [s * .055, .80]], .005, 'rgba(0,0,0,.35)'); } else P.line([[s * .075, .865], [s * .115, .80], [s * .165, .79]], .005, 'rgba(0,0,0,.35)'); } if (!b) P.line([[0, .87], [0, .76]], .006, 'rgba(0,0,0,.35)'); P.rect(-.3, .855, .3, .880, 'rgba(20,14,10,.55)'); if (!b) P.oval(0, .867, .012, .009, '#c9b06a'); if (model === 'manA' && (v === 2 || v === 3)) { P.rect(-.3, .10, .3, .47, sk.skin); P.rect(-.3, .47, .3, .482, 'rgba(0,0,0,.4)'); P.rect(-.3, .10, .3, .17, '#e9e6de'); } }
      P.rect(-.3, 0, .3, .10, v % 2 ? '#d9d6cf' : '#2c2a29'); P.rect(-.3, 0, .3, .028, '#efece6'); if (model === 'womanB') P.rect(-.3, .085, .3, .56, sk.skin);
      if (model !== 'womanB') outfit(P, wear, b, top, v); for (const s of ['L', 'R']) { const E = J['fore' + s], H = J['hand' + s]; if (model === 'manA') { P.limb([E[0] * .97, E[1] + .03], [H[0], H[1]], .13, sk.skin); P.band('arm' + s, .74, .012, 'rgba(0,0,0,.35)', .17); } if (model === 'womanB') { P.limb([J['arm' + s][0] * 1.48, 1.31], [H[0], H[1]], .11, sk.skin); } P.limb([H[0] * 1.03, .965], [H[0] * 1.17, .84], .12, sk.skin); if (model === 'manB' || model === 'womanA') P.band('fore' + s, .95, .02, 'rgba(0,0,0,.35)', .16); }
      if (!b) { if (wear === 'open') { P.rect(-.035, .86, .035, 1.5, '#d9d4c8'); P.line([[.037, 1.5], [.037, .86]], .006, 'rgba(0,0,0,.5)'); P.line([[-.037, 1.5], [-.037, .86]], .006, 'rgba(0,0,0,.5)'); for (const s of [1, -1]) P.line([[s * .07, .99], [s * .14, 1.04]], .008, 'rgba(0,0,0,.4)'); } P.oval(0, 1.475, .055, .035, sk.skinDark); }
      P.end();
    }
    P.allFolds(.15); P.face({ ...sk, hair: model === 'manB' && v % 3 === 1 ? '#a5a09a' : sk.lip === '#7a4238' ? ['#15110f', '#241914', '#1b1512'][v % 3] : HAIRS[(v * 3 + model.charCodeAt(model.length - 1)) % 7], longHair: model === 'womanA', beard: model === 'manB', stubble: model === 'manA' && v % 2 === 0, eye: v % 3 === 1 ? '#3f5f78' : '#3b2a1c' }); return P.done();
  });
}

// ------------------------------------------------------------------ poses. Angles in radians.
// [hipY, hipTiltX, hipTiltZ, spineX, chestY, chestX, headX, headY, | L arm: swing, out, turn, bend | R arm | L leg: fwd, out, knee, foot | R leg]
const N = 24; const Pz = (...a) => { const o = new Float32Array(N); o.set(a); return o; };
const POSE = {
  stand: Pz(0, 0, 0, .02, 0, 0, 0, 0, .05, .10, 0, .22, .05, .10, 0, .22, .02, .05, .04, 0, .02, .05, .04, 0),
  hose: Pz(-.07, .10, 0, .10, -.35, .06, -.10, .30, .75, .06, .25, .95, .20, .18, -.35, 1.25, .45, .10, .50, 0, -.38, .12, .30, .1),
  nozzleHigh: Pz(-.07, .02, 0, .02, -.35, -.08, -.30, .30, 1.10, .06, .25, .85, .55, .18, -.35, 1.15, .45, .10, .50, 0, -.38, .12, .30, .1),
  kneel: Pz(-.415, .20, 0, .28, 0, .22, .25, 0, .75, .10, .30, .55, .70, .10, -.30, .70, 1.45, .12, 1.75, .2, .10, .10, 1.75, -.6),
  crouchWork: Pz(-.24, .32, 0, .30, .15, .15, -.05, 0, .85, .06, .3, .80, .80, .10, -.3, .85, 1.00, .12, 1.10, .1, .35, .14, .85, 0),
  carry: Pz(-.03, .02, 0, .16, 0, .06, .02, .25, .95, .45, .5, 1.75, .55, .15, -.3, 1.30, .05, .08, .10, 0, .05, .08, .10, 0),
  carried: Pz(0, .5, 0, .55, 0, .45, .4, .2, 1.5, .15, 0, .2, 1.6, .15, 0, .25, .75, .08, .35, .3, .65, .08, .45, .3),
  lie: Pz(0, 0, 0, 0, .05, 0, .05, .35, .15, .55, .2, .55, .1, .25, .1, .35, .12, .14, .30, .4, .02, .10, .05, .5),
  stretcher: Pz(0, 0, 0, .05, 0, .05, .25, .1, .10, .02, .2, .55, .10, .02, -.2, .55, .02, .05, .06, .4, .02, .05, .06, .4),
  wave: Pz(0, 0, 0, 0, 0, 0, -.12, 0, .15, 2.55, 0, .45, .15, 2.45, 0, .55, .04, .10, .05, 0, .04, .10, .05, 0),
  point: Pz(0, 0, 0, .02, -.2, 0, -.05, 0, 1.35, .12, 0, .10, .05, .12, 0, .3, .04, .07, .05, 0, .02, .07, .05, 0),
  drip: Pz(0, 0, 0, 0, .05, 0, 0, 0, .35, .25, 0, .35, 2.45, .30, 0, .35, .04, .09, .05, 0, .04, .09, .05, 0),
  stopTraffic: Pz(0, 0, 0, 0, .1, 0, 0, 0, 1.45, .25, 0, .12, .30, 1.35, 0, .15, .04, .09, .05, 0, .04, .09, .05, 0),
  scared: Pz(-.05, .10, 0, .22, 0, .15, .12, 0, .85, .02, .6, 1.95, .85, .02, -.6, 1.95, .20, .05, .30, 0, .15, .05, .25, 0),
  watch: Pz(0, -.02, 0, -.02, .06, 0, -.10, 0, .30, .02, .9, 1.55, .35, .02, -.9, 1.45, .02, .07, .04, 0, .08, .10, .12, 0),
  phone: Pz(0, 0, 0, .02, 0, 0, -.06, .1, .75, .06, .2, 1.45, .05, .10, 0, .25, .02, .05, .04, 0, .08, .07, .12, 0),
  cuffed: Pz(0, .02, 0, .14, 0, .05, .25, 0, -.55, .02, -.8, .55, -.55, .02, .8, .55, .02, .05, .04, 0, .02, .05, .04, 0),
  hurt: Pz(-.03, .12, .04, .20, 0, .12, .20, .1, .55, .02, .9, 1.25, .10, .12, 0, .2, .05, .06, .10, 0, .15, .06, .25, 0),
  hips: Pz(0, 0, .03, -.02, .08, -.02, -.02, 0, -.42, .62, -.95, 1.55, -.42, .62, -.95, 1.55, .02, .10, .05, 0, .06, .13, .10, 0),
  radio: Pz(0, 0, -.02, .02, .12, 0, .06, -.18, .05, .12, 0, .28, .62, .20, -.55, 2.15, .02, .07, .04, 0, .06, .10, .10, 0),
  drive: Pz(0, 0, 0, 0, 0, 0, 0, 0, .8, .05, .2, .9, .8, .05, -.2, .9, 1.5, .1, 1.4, 0, 1.5, .1, 1.4, 0),
};
const ORD = {}; BONES.forEach((b, i) => ORD[b[0]] = i);
const armDir = s => { const a = J['arm' + s], b = J['fore' + s]; return new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); };
const AX = { L: null, R: null }; for (const s of ['L', 'R']) { const d = armDir(s); AX[s] = { d, flex: new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 0, 1)).normalize() }; }
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), A0 = 34 * Math.PI / 180; const XAX = new THREE.Vector3(1, 0, 0);
const REST = BONES.map(b => { const p = b[1] < 0 ? [0, 0, 0] : BONES[b[1]][2]; return new THREE.Vector3(b[2][0] - p[0], b[2][1] - p[1], b[2][2] - p[2]); });
const INV = BONES.map(b => new THREE.Matrix4().makeTranslation(-b[2][0], -b[2][1], -b[2][2]));

const RET = { value: 0 };
function cloth(m, crew) { // creases that catch the light, and reflective stripes that flare when lamps are on them
  m.userData.cloth = 1; m.defines.LK_SKIN = ''; m.onBeforeCompile = s => { s.uniforms.uRet = crew ? RET : { value: 0 }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRp=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRp; uniform float uRet; float hh(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); } float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if(vRp.y<1.50){ vec3 K=vec3(17.,11.,17.),q=vRp*K; float e=.12,h=n3(q); vec3 G=vec3(n3(q+vec3(e,0.,0.))-h,n3(q+vec3(0.,e,0.))-h,n3(q+vec3(0.,0.,e))-h)/e*K*.024; vec3 dx=dFdx(vRp),dy=dFdy(vRp); float px=length(dx)+length(dy); G*=smoothstep(.060,.012,px); vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal),r2=cross(normal,sx); float d=dot(sx,r1); vec3 g=sign(d)*(dot(G,dx)*r1+dot(G,dy)*r2); normal=normalize(abs(d)*normal-g); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float k=smoothstep(.40,.56,diffuseColor.g)*step(vRp.y,1.50)*step(diffuseColor.r,diffuseColor.g*1.12); totalEmissiveRadiance+=diffuseColor.rgb*k*uRet; }'); };
}
const KIND = { fire: 'fire', medic: 'medic', medicF: 'medicF', police: 'police' };
export class Person {
  constructor(kind, variant = 0, scale = 1) {
    this.kind = kind; const model = KIND[kind] || kind; this.geo = geo(model);
    const map = kind === 'fire' ? fireTex(variant % 3) : kind === 'medic' ? medicTex(variant % 2, false) : kind === 'medicF' ? medicTex(variant % 2, true) : kind === 'police' ? policeTex(variant % 3) : civTex(model, variant % 6);
    const mk = 'm' + map.uuid; this.mat = texCache[mk] || (texCache[mk] = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .82, metalness: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: Person.glow, envMapIntensity: .8 })); if (!this.mat.userData.cloth) cloth(this.mat, !!KIND[kind]); Person.mats.add(this.mat);
    this.bones = BONES.map((b, i) => { const o = new THREE.Bone(); o.position.copy(REST[i]); return o; }); BONES.forEach((b, i) => { if (b[1] >= 0) this.bones[b[1]].add(this.bones[i]); });
    this.mesh = new THREE.SkinnedMesh(this.geo[1], this.mat); this.mesh.add(this.bones[0]); this.mesh.bind(new THREE.Skeleton(this.bones, INV), new THREE.Matrix4()); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .95, 0), 1.3);
    this.root = new THREE.Group(); this.root.add(this.mesh); this.root.scale.setScalar(scale * (.965 + (variant * 37 % 7) * .01));
    this.cur = Float32Array.from(POSE.stand); this.out = new Float32Array(N); this.poseName = 'stand'; this.phase = Math.random() * 6; this.speed = 0; this.t = Math.random() * 50; this.lieAmt = 0; this.look = 0; this.turn = 0; this.lod = 1;
  }
  bone(n) { return this.bones[ORD[n]]; }
  setPose(n) { this.poseName = POSE[n] ? n : 'stand'; }
  setLod(l) { if (l !== this.lod) { this.lod = l; this.mesh.geometry = this.geo[l]; } }
  snap() { this.cur.set(POSE[this.poseName]); this.lieAmt = this.poseName === 'lie' || this.poseName === 'stretcher' ? 1 : 0; }
  update(dt, animate = true) {
    this.t += dt; if (!animate) return; const c = this.cur, T = POSE[this.poseName], k = 1 - Math.exp(-dt * 8); for (let i = 0; i < N; i++) c[i] += (T[i] - c[i]) * k;
    const o = this.out; o.set(c); const sp = this.speed, t = this.t, n = this.poseName;
    if (sp > .15) {
      const run = Math.min(1, Math.max(0, (sp - 1.9) / 1.6)); this.phase += dt * (sp < 1.9 ? 3.6 + sp * 1.55 : 6.2 + sp * 1.25); const a = this.phase, s = Math.sin(a), amp = Math.min(1, sp / 1.3);
      for (const [b, sg] of [[16, 1], [20, -1]]) { const ph = a + (sg < 0 ? Math.PI : 0), f = Math.sin(ph), kn = Math.max(0, Math.sin(ph + 1.9)); const base = n === 'hose' || n === 'kneel' || n === 'crouchWork' || n === 'nozzleHigh' ? 0 : 1; o[b] = (f * (.46 + run * .34) + run * .22 + .04) * amp; o[b + 2] = (.10 + kn * (.85 + run * .85)) * amp + run * .15; o[b + 3] = (-f * .25 + kn * .2) * amp; o[b + 1] = .035; }
      o[0] = -.018 - run * .03 + Math.abs(Math.cos(a)) * (.022 + run * .03); o[1] += .03 + run * .14; o[2] += Math.cos(a) * .035 - this.turn * .05 * (.4 + run); o[4] += s * (.10 + run * .10); o[3] += run * .06;
      if (n !== 'carry' && n !== 'hose' && n !== 'cuffed' && n !== 'scared' && n !== 'nozzleHigh' && n !== 'drip') { o[8] = -s * (.42 + run * .45) * amp + .05; o[12] = s * (.42 + run * .45) * amp + .05; o[11] = .30 + run * 1.15 + Math.max(0, -s) * .25; o[15] = .30 + run * 1.15 + Math.max(0, s) * .25; o[9] = o[13] = .09 + run * .05; o[10] = run * .35; o[14] = -run * .35; }
    } else {
      const b = Math.sin(t * 1.7); o[5] += b * .012; o[3] += Math.sin(t * .6) * .012; o[7] += Math.sin(t * .37 + this.phase) * .22 + Math.sin(t * .91) * .06; o[2] += Math.sin(t * .45) * .012;
      if (n === 'kneel') { o[8] += Math.sin(t * 3.1) * .14; o[12] += Math.sin(t * 3.1 + 1) * .14; o[11] += Math.sin(t * 2.3) * .16; }
      if (n === 'crouchWork') { const z = Math.sin(t * 5); o[8] += z * .10; o[12] += z * .10; o[3] += z * .03; }
      if (n === 'wave') { const z = Math.sin(t * 5.2); o[9] += z * .28; o[13] -= z * .28; }
      if (n === 'hose' || n === 'nozzleHigh') { o[4] += Math.sin(t * 1.1) * .10; o[8] += Math.sin(t * 9) * .012; }
      if (n === 'stopTraffic') { o[13] += Math.sin(t * 2.6) * .25; o[15] += .4 + Math.sin(t * 2.6) * .4; }
      if (n === 'scared') { o[3] += Math.sin(t * 2.6) * .03; }
      if (n === 'lie' || n === 'stretcher') { o[7] = .3 + Math.sin(t * .5) * .1; o[5] += b * .02; }
    }
    if (this.look) o[7] += this.look;
    const B = this.bones, E = (i, x, y, z, ord = 'XYZ') => B[i].quaternion.setFromEuler(_e.set(x, y, z, ord));
    B[0].position.y = REST[0].y + o[0]; E(0, o[1], 0, o[2]); E(1, o[3], o[4] * .4, -o[2] * .6); E(2, o[5], o[4] * .6, 0); E(3, o[6], Math.max(-1.1, Math.min(1.1, o[7])), 0);
    for (const [i, s, b, m] of [[4, 'L', 8, 1], [7, 'R', 12, -1]]) {
      const q = B[i].quaternion; q.setFromAxisAngle(XAX, -o[b]); _q.setFromEuler(_e.set(0, 0, m * (o[b + 1] - A0))); q.multiply(_q); _q.setFromAxisAngle(AX[s].d, -m * o[b + 2]); q.multiply(_q); B[i + 1].quaternion.setFromAxisAngle(AX[s].flex, o[b + 3]);
    }
    for (const [i, b, m] of [[10, 16, 1], [13, 20, -1]]) { E(i, -o[b], 0, m * o[b + 1]); E(i + 1, o[b + 2], 0, 0); E(i + 2, o[b + 3] + (n === 'lie' || n === 'stretcher' ? 0 : o[b] - o[b + 2] - o[1]) * (sp > .15 ? .35 : 1), 0, 0); }
    const lie = n === 'lie' || n === 'stretcher' ? 1 : 0; this.lieAmt += (lie - this.lieAmt) * (1 - Math.exp(-dt * 5)); this.mesh.rotation.x = -Math.PI / 2 * this.lieAmt; this.mesh.position.set(0, .115 * this.lieAmt, .9 * this.lieAmt);
  }
}
Person.glow = .02; Person.mats = new Set(); Person.setGlow = v => { Person.glow = v; RET.value = v > .08 ? .85 : v > .03 ? .40 : .06; for (const m of Person.mats) m.emissiveIntensity = v; };
