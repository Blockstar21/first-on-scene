// Sculpts every person in the game from smooth distance fields, meshes them, and writes js/people-data.js.
// Run: node tools/build-people.mjs
import fs from 'node:fs';
const { sqrt, min, max, abs, hypot, exp } = Math;
const clamp = (x, a, b) => min(b, max(a, x));
export const BONES = [ // name, parent, joint position, end position
  ['hips', -1, [0, .96, 0], [0, 1.06, 0]], ['spine', 0, [0, 1.06, -.005], [0, 1.24, 0]], ['chest', 1, [0, 1.24, 0], [0, 1.46, 0]], ['head', 2, [0, 1.52, .0], [0, 1.72, .01]],
  ['armL', 2, [.168, 1.405, -.005], [.330, 1.195, -.01]], ['foreL', 4, [.330, 1.195, -.01], [.475, .985, .015]], ['handL', 5, [.475, .985, .015], [.555, .865, .03]],
  ['armR', 2, [-.168, 1.405, -.005], [-.330, 1.195, -.01]], ['foreR', 7, [-.330, 1.195, -.01], [-.475, .985, .015]], ['handR', 8, [-.475, .985, .015], [-.555, .865, .03]],
  ['thighL', 0, [.092, .93, 0], [.105, .50, .012]], ['shinL', 10, [.105, .50, .012], [.112, .085, -.02]], ['footL', 11, [.112, .085, -.02], [.128, .035, .13]],
  ['thighR', 0, [-.092, .93, 0], [-.105, .50, .012]], ['shinR', 13, [-.105, .50, .012], [-.112, .085, -.02]], ['footR', 14, [-.112, .085, -.02], [-.128, .035, .13]],
];
const J = Object.fromEntries(BONES.map(b => [b[0], b[2]])), E = Object.fromEntries(BONES.map(b => [b[0], b[3]]));
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
const smax = (a, b, k) => -smin(-a, -b, k);
// primitives: sx squashes in depth so bodies are wider than deep
const cap = (a, b, r1, r2 = r1, dz = 1) => p => { const ax = a[0], ay = a[1], az = a[2], bx = b[0] - ax, by = b[1] - ay, bz = b[2] - az, x = p[0] - ax, y = p[1] - ay, z = p[2] - az; const t = clamp((x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz), 0, 1); return (hypot(x - bx * t, y - by * t, (z - bz * t) * dz) - (r1 + (r2 - r1) * t)) / (dz > 1 ? 1 + (dz - 1) * .35 : 1); };
const ell = (c, r) => p => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2]; const k = hypot(x, y, z), k2 = hypot(x / r[0], y / r[1], z / r[2]); return k < 1e-6 ? -min(...r) : k * (k - 1) / k2; };
const box = (c, h, r) => p => { const x = abs(p[0] - c[0]) - h[0] + r, y = abs(p[1] - c[1]) - h[1] + r, z = abs(p[2] - c[2]) - h[2] + r; return hypot(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r; };
const sm = (k, ...fs) => p => { let d = fs[0](p); for (let i = 1; i < fs.length; i++) d = smin(d, fs[i](p), k); return d; };
const cut = (f, g, k) => p => smax(f(p), -g(p), k);
const above = (y, f, k = .02) => p => smax(f(p), y - p[1], k);
const below = (y, f, k = .02) => p => smax(f(p), p[1] - y, k);
const mir = f => p => f([abs(p[0]), p[1], p[2]]);
const nse = (f, a, q) => p => f(p) + a * Math.sin(p[0] * q + 1.3) * Math.sin(p[1] * q * .8 + .7) * Math.sin(p[2] * q + 2.1);
const g = (f, bone) => ({ f, bone });

function head({ hair, beard, fem } = {}) {
  const H = [];
  const skull = sm(.05, ell([0, 1.665, -.008], [.074, .098, .092]), ell([0, 1.605, .028], [fem ? .046 : .052, .052, .056]), mir(ell([.030, 1.632, .040], [.030, .028, .032])));
  let face = sm(.018, skull, cap([0, 1.655, .080], [0, 1.628, .101], .009, .0125), mir(ell([.030, 1.673, .078], [.024, .009, .012])), ell([0, 1.602, .080], [.022, .008, .012]), ell([0, 1.575, .062], [.020, .016, .018]));
  face = cut(face, mir(ell([.031, 1.655, .096], [.016, .010, .014])), .014);
  const ears = mir(ell([.077, 1.648, -.004], [.010, .028, .017]));
  H.push(g(sm(.012, face, ears), 'head'));
  H.push(g(sm(.03, cap([0, 1.46, -.012], [0, 1.60, -.004], fem ? .046 : .056, fem ? .044 : .054))));
  const faceCut = ell([0, 1.615, .095], [.066, .085, .085]);
  if (hair === 'short') H.push(g(nse(cut(ell([0, 1.683, -.016], [.083, .100, .100]), sm(.02, faceCut, p => p[1] - 1.635 + max(0, p[2]) * .5), .012), .007, 60), 'head'));
  if (hair === 'thin') H.push(g(nse(cut(ell([0, 1.665, -.022], [.082, .092, .094]), sm(.03, faceCut, p => 1.70 - p[1], p => p[1] - 1.615), .012), .003, 80), 'head'));
  if (hair === 'long') { H.push(g(nse(cut(sm(.05, ell([0, 1.683, -.018], [.088, .102, .102]), cap([0, 1.62, -.050], [0, 1.43, -.075], .078, .062, 1.5), mir(cap([.070, 1.64, -.01], [.080, 1.47, -.01], .024, .020))), faceCut, .012), .005, 60), 'head')); }
  if (hair === 'bun') { H.push(g(nse(cut(sm(.03, ell([0, 1.683, -.018], [.083, .100, .100]), ell([0, 1.72, -.115], [.042, .040, .036])), sm(.02, faceCut, p => p[1] - 1.61), .012), .004, 70), 'head')); }
  if (hair === 'tail') { H.push(g(nse(cut(sm(.03, ell([0, 1.683, -.018], [.083, .099, .100]), cap([0, 1.70, -.105], [0, 1.50, -.150], .030, .018)), sm(.02, faceCut, p => p[1] - 1.61), .012), .004, 70), 'head')); }
  if (beard) H.push(g(nse(cut(ell([0, 1.600, .030], [.060, .056, .066]), sm(.01, ell([0, 1.665, .095], [.060, .052, .075])), .01), .003, 80), 'head'));
  return H;
}
const legs = (rT, rK, rA, k = 0) => sm(.045, mir(cap([.088, .93, -.005], J.thighL.map((v, i) => i === 1 ? v : v), rT, rT)), mir(cap([.090, .92, -.005], [.104, .50, .010], rT, rK)), mir(cap([.104, .50, .010], [.112, .10 + k, -.018], rK, rA)));
const shoes = (w = 1) => mir(sm(.03, cap([.114, .055, -.050], [.130, .040, .115], .044 * w, .040 * w), cap([.112, .07, -.025], [.112, .12, -.022], .046 * w, .046 * w)));
const flatSole = f => p => smax(f(p), .004 - p[1], .006);
const arms = (rS, rE, rW, k = .02) => mir(sm(k, cap(J.armL, J.foreL, rS, rE), cap(J.foreL, [.462, 1.004, .012], rE, rW)));
const hands = (w = 1) => mir(sm(.016, ell([.505, .940, .022], [.030 * w, .046 * w, .030 * w].map(v => v)), cap([.515, .925, .026], [.552, .872, .038], .021 * w, .015 * w), cap([.490, .955, .038], [.503, .912, .066], .012 * w, .010 * w)));
function torso({ sh = .150, waist = .118, hip = .128, dz = 1.42, fem }) {
  const parts = [cap([-.070, 1.365, -.005], [.070, 1.365, -.005], sh - .035, sh - .035, dz * .95), cap([0, 1.36, 0], [0, 1.10, 0], sh, waist, dz), cap([0, 1.10, 0], [0, .95, -.008], waist, hip, dz * .92), mir(ell([.140, 1.398, -.005], [.060, .052, .056]), cap([.03, 1.47, -.012], [.13, 1.415, -.01], .050, .046))];
  if (fem) parts.push(mir(ell([.062, 1.315, .062], [.056, .056, .052])));
  return sm(.07, ...parts);
}
const lowerTrunk = (hip, dz = 1.32) => cap([0, 1.02, -.004], [0, .93, -.01], hip * .96, hip, dz);

const MODELS = {
  fire() {
    const coat = sm(.05, torso({ sh: .186, waist: .172, hip: .180, dz: 1.34 }), cap([0, 1.0, -.004], [0, .82, -.006], .172, .196, 1.22), arms(.078, .070, .064, .03));
    const G = [g(below(1.515, above(.80, coat, .012), .02)), g(mir(cap([0, 1.49, -.02], [.05, 1.50, -.02], .078, .078, 1.1)))];
    G.push(g(sm(.05, legs(.103, .088, .082), lowerTrunk(.15)))); G.push(g(flatSole(sm(.02, shoes(1.22), mir(cap([.111, .30, -.004], [.112, .10, -.018], .076, .070))))));
    G.push(g(hands(1.18))); G.push(...head({}));
    const brim = p => { const x = p[0], z = p[2] + .035, y = p[1] - 1.715 - z * .10; const r = hypot(x / .132, z / .178); return max((r - 1) * .13, abs(y + r * r * .018) - .007); };
    const dome = cut(ell([0, 1.705, -.012], [.108, .108, .125]), p => p[1] - 1.708, .01);
    const ridge = p => max(abs(p[0]) - .008, hypot(p[1] - 1.705, (p[2] + .012) * .87) - .118, 1.72 - p[1]);
    G.push(g(sm(.014, dome, brim, ridge, cap([0, 1.75, .118], [0, 1.80, .100], .026, .018, 1.8)), 'head'));
    G.push(g(sm(.02, cap([0, 1.05, -.225], [0, 1.40, -.222], .070, .070), cap([0, 1.02, -.222], [0, 1.03, -.222], .032)), 'chest'));
    G.push(g(sm(.02, box([0, 1.21, -.165], [.095, .20, .028], .02), box([0, 1.085, -.215], [.085, .016, .078], .012), box([0, 1.33, -.215], [.085, .016, .078], .012)), 'chest'));
    G.push(g(mir(cap([.105, 1.47, .02], [.125, 1.14, .135], .020, .018)), 'chest'));
    return G;
  },
  medic(o = {}) {
    const f = !!o.fem; const T = torso({ sh: f ? .148 : .164, waist: f ? .130 : .150, hip: f ? .148 : .152, dz: 1.36, fem: f });
    const jacket = below(1.505, above(.885, sm(.045, T, cap([0, 1.0, 0], [0, .90, -.004], .148, .162, 1.25), arms(f ? .058 : .066, f ? .052 : .059, .050, .03)), .010), .02);
    const G = [g(jacket), g(mir(cap([0, 1.478, -.015], [.04, 1.482, -.02], .066, .066, 1.1)))];
    G.push(g(sm(.05, legs(f ? .086 : .090, .072, .066), lowerTrunk(.142), mir(box([.168, .66, .0], [.024, .085, .062], .018)))));
    G.push(g(flatSole(shoes(1.10)))); G.push(g(hands(1.0))); G.push(...head({ hair: f ? 'tail' : 'short', fem: f }));
    G.push(g(box([.10, 1.33, .138], [.028, .048, .016], .01), 'chest'));
    return G;
  },
  medicF() { return MODELS.medic({ fem: true }); },
  police() {
    const shirt = below(1.505, above(.93, sm(.045, torso({ sh: .164, waist: .146, hip: .150, dz: 1.36 }), arms(.064, .057, .049, .03)), .010), .02);
    const G = [g(shirt), g(mir(cap([0, 1.475, -.015], [.035, 1.478, -.02], .064, .064, 1.1)))];
    G.push(g(below(1.44, above(1.03, sm(.05, cap([0, 1.36, 0], [0, 1.08, .0], .182, .166, 1.22), cap([-.06, 1.36, 0], [.06, 1.36, 0], .150, .150, 1.05)), .014), .02), 'chest'));
    G.push(g(sm(.05, legs(.091, .072, .065), lowerTrunk(.144)))); G.push(g(flatSole(shoes(1.10))));
    const belt = p => max(cap([0, .99, -.004], [0, 1.0, -.004], .170, .170, 1.2)(p), abs(p[1] - .985) - .026);
    G.push(g(sm(.01, belt, box([-.185, .945, .005], [.026, .070, .042], .016), box([.178, .965, .03], [.024, .045, .034], .012), box([.10, .975, -.125], [.034, .038, .022], .012), box([.09, .975, .128], [.026, .034, .018], .01), box([-.09, .975, .128], [.026, .034, .018], .01)), 'hips'));
    G.push(g(hands(1.0))); G.push(...head({ hair: 'short' }));
    const top = p => { const z = p[2] + .012, y = p[1] - 1.768 - z * .22; return max(hypot(p[0] / .118, z / .130) * .12 - .12, abs(y) - .015 - max(0, .02 - hypot(p[0], z) * .2)); };
    const band = p => max(ell([0, 1.735, -.014], [.093, .20, .107])(p), abs(p[1] - 1.738 - p[2] * .14) - .024);
    const visor = p => { const r = hypot(p[0] / .075, (p[2] - .085) / .060); return max((r - 1) * .06, abs(p[1] - 1.722 + (p[2] - .07) * .45) - .006, .05 - p[2]); };
    G.push(g(sm(.012, top, band, visor), 'head'));
    return G;
  },
  manA() {
    const G = [g(below(1.50, above(.90, sm(.045, torso({ sh: .160, waist: .142, hip: .150, dz: 1.36 }), cap([0, 1.0, 0], [0, .91, 0], .146, .154, 1.28), mir(cap(J.armL, [.290, 1.255, -.008], .068, .066))), .010), .02))];
    G.push(g(arms(.050, .042, .031))); G.push(g(sm(.05, legs(.088, .066, .060), lowerTrunk(.140)))); G.push(g(flatSole(shoes(1.03)))); G.push(g(hands(1.0))); G.push(...head({ hair: 'short' })); return G;
  },
  manB() {
    const G = [g(below(1.505, above(.86, sm(.05, torso({ sh: .176, waist: .166, hip: .166, dz: 1.30 }), cap([0, 1.0, 0], [0, .88, 0], .160, .168, 1.22), arms(.068, .060, .050, .03)), .012), .02)), g(sm(.03, mir(cap([0, 1.485, -.04], [.055, 1.480, -.03], .074, .066, 1.0))))];
    G.push(g(sm(.05, legs(.092, .072, .066), lowerTrunk(.144)))); G.push(g(flatSole(shoes(1.08)))); G.push(g(hands(1.02))); G.push(...head({ hair: 'thin', beard: true })); return G;
  },
  womanA() {
    const G = [g(below(1.485, above(.93, sm(.045, torso({ sh: .138, waist: .112, hip: .138, dz: 1.40, fem: true }), cap([0, 1.0, 0], [0, .94, 0], .128, .142, 1.25), arms(.048, .042, .036, .025)), .010), .02))];
    G.push(g(sm(.05, legs(.086, .058, .044), lowerTrunk(.140)))); G.push(g(flatSole(shoes(.88)))); G.push(g(hands(.88))); G.push(...head({ hair: 'long', fem: true })); return G;
  },
  womanB() {
    const skirt = p => { const t = clamp((1.02 - p[1]) / .46, 0, 1), r = .130 + .105 * t; const a = Math.atan2(p[0], p[2]); return max(hypot(p[0], p[2] * 1.18) - r - .006 * t * Math.sin(a * 9), p[1] - 1.05, .56 - p[1]) * .9; };
    const G = [g(sm(.03, below(1.485, sm(.045, torso({ sh: .138, waist: .110, hip: .132, dz: 1.40, fem: true }), mir(cap(J.armL, [.270, 1.285, -.008], .054, .052))), .02), skirt))];
    G.push(g(arms(.042, .036, .028))); G.push(g(sm(.05, legs(.074, .052, .036)))); G.push(g(flatSole(shoes(.86)))); G.push(g(hands(.86))); G.push(...head({ hair: 'bun', fem: true })); return G;
  },
};
// ---------- meshing: surface nets on a grid that is finer around the head
function lines(a, b, step) { const o = [a]; while (o[o.length - 1] < b) o.push(o[o.length - 1] + step(o[o.length - 1])); return o; }
function mesh(groups, q) {
  const xs = (() => { const h = lines(0, .66, x => (x < .11 ? .0125 : .019) * q); return [...h.slice(1).reverse().map(v => -v), ...h]; })();
  const ys = lines(-.02, 1.90, y => (y > 1.52 ? .0115 : y < .14 ? .015 : .020) * q), zs = lines(-.34, .27, z => (abs(z) < .13 ? .0135 : .019) * q);
  const nx = xs.length, ny = ys.length, nz = zs.length, D = new Float32Array(nx * ny * nz); const id = (i, j, k) => i + nx * (j + ny * k);
  const F = p => { let d = 1e9; for (const gr of groups) { const e = gr.f(p); if (e < d) d = e; } return d; };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[id(i, j, k)] = F([xs[i], ys[j], zs[k]]);
  const vid = new Int32Array(nx * ny * nz).fill(-1), P = [];
  const C = []; for (let c = 0; c < 8; c++) C.push([c & 1, c >> 1 & 1, c >> 2 & 1]); const ED = []; for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) if ([1, 2, 4].includes(a ^ b)) ED.push([a, b]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; const v = C.map((c, n) => { const d = D[id(i + c[0], j + c[1], k + c[2])]; if (d < 0) m |= 1 << n; return d; }); if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0; for (const [a, b] of ED) { if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); const l = (A, s, o) => A[s + C[a][o]] + (A[s + C[b][o]] - A[s + C[a][o]]) * t; x += l(xs, i, 0); y += l(ys, j, 1); z += l(zs, k, 2); n++; }
    vid[id(i, j, k)] = P.length; P.push([x / n, y / n, z / n]);
  }
  const grad = p => { const e = .0025, r = [0, 1, 2].map(a => { const u = [...p], w = [...p]; u[a] += e; w[a] -= e; return F(u) - F(w); }); const l = hypot(...r) || 1; return r.map(v => v / l); };
  for (const p of P) for (let s = 0; s < 2; s++) { const d = F(p), n = grad(p); for (let a = 0; a < 3; a++) p[a] -= clamp(d, -.006, .006) * n[a] * .8; }
  const T = []; const quad = (a, b, c, d, f) => { if (min(a, b, c, d) < 0) return; if (f) T.push([a, b, c], [a, c, d]); else T.push([a, c, b], [a, d, c]); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = D[id(i, j, k)] < 0;
    if (s !== D[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], s);
    if (s !== D[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], s);
    if (s !== D[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], s);
  }
  // keep the outer skin only: drop pieces fully buried or loose
  const N = P.map(grad);
  const AO = P.map((p, i) => { let o = 0, w = 1; for (const h of [.02, .045, .08, .13]) { const d = F([p[0] + N[i][0] * h, p[1] + N[i][1] * h, p[2] + N[i][2] * h]); o += w * max(0, h - d) / h; w *= .8; } return clamp(1 - o * .42, .25, 1); });
  // skin weights
  const seg = (p, a, b) => { const t = clamp(((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]) + (p[2] - a[2]) * (b[2] - a[2])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2), 0, 1); return hypot(p[0] - a[0] - (b[0] - a[0]) * t, p[1] - a[1] - (b[1] - a[1]) * t, p[2] - a[2] - (b[2] - a[2]) * t); };
  const rad = { hips: .10, spine: .11, chest: .12, head: .06, arm: .03, fore: .02, hand: .01, thigh: .06, shin: .035, foot: .02 };
  const W = P.map(p => {
    let best = null, bd = 1e9; for (const gr of groups) { const e = gr.f(p); if (e < bd) { bd = e; best = gr; } }
    if (best.bone) { const b = BONES.findIndex(q => q[0] === best.bone); return [[b, 1]]; }
    const ds = BONES.map((b, i) => { const n = b[0].replace(/[LR]$/, ''); let d = seg(p, b[2], b[3]) - rad[n]; if (/L$/.test(b[0]) && p[0] < -.02) d += .3; if (/R$/.test(b[0]) && p[0] > .02) d += .3; return [i, d]; }).sort((a, b) => a[1] - b[1]).slice(0, 4);
    const m = ds[0][1]; const w = ds.map(([i, d]) => [i, exp(-(d - m) / .022)]); const s = w.reduce((a, b) => a + b[1], 0); return w.map(([i, v]) => [i, v / s]).filter(v => v[1] > .02);
  });
  // split front/back so a front and a back picture can be painted on
  const out = { pos: [], nor: [], uv: [], si: [], sw: [], ao: [], idx: [] }, map = new Map();
  const put = (i, back) => { const key = i * 2 + back; if (map.has(key)) return map.get(key); const n = out.ao.length; map.set(key, n); const p = P[i]; out.pos.push(...p.map(v => Math.round(v * 16000))); out.nor.push(...N[i].map(v => Math.round(v * 127))); const u = back ? .5 + (.66 - p[0]) / 1.32 * .5 : (p[0] + .66) / 1.32 * .5; out.uv.push(Math.round(clamp(u, 0, 1) * 65535), Math.round(clamp(p[1] / 1.92, 0, 1) * 65535)); const w = W[i]; let left = 255; for (let k = 0; k < 4; k++) { const e = w[k]; out.si.push(e ? e[0] : 0); let q8 = e ? Math.round(e[1] * 255) : 0; q8 = min(q8, left); left -= q8; out.sw.push(q8); } out.sw[out.sw.length - 4] += left; out.ao.push(Math.round(AO[i] * 255)); return n; };
  for (const t of T) { const nzs = t.reduce((a, i) => a + N[i][2], 0); const b = nzs < 0 ? 1 : 0; out.idx.push(...t.map(i => put(i, b))); }
  return out;
}
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const res = {}; const only = process.argv[2];
for (const [name, fn] of Object.entries(MODELS)) {
  if (only && only !== name) continue; res[name] = [];
  for (const q of [1.5, 2.4, 3.9]) { const m = mesh(fn(), q); console.log(name, q, 'verts', m.ao.length, 'tris', m.idx.length / 3); if (m.ao.length > 65535) throw 1;
    res[name].push({ n: m.ao.length, pos: b64(Int16Array.from(m.pos)), nor: b64(Int8Array.from(m.nor)), uv: b64(Uint16Array.from(m.uv)), si: b64(Uint8Array.from(m.si)), sw: b64(Uint8Array.from(m.sw)), ao: b64(Uint8Array.from(m.ao)), idx: b64(Uint16Array.from(m.idx)) }); }
}
fs.writeFileSync(new URL('../js/people-data.js', import.meta.url), '// Made by tools/build-people.mjs. Do not edit by hand.\nexport const BONES = ' + JSON.stringify(BONES) + ';\nexport const PEOPLE = ' + JSON.stringify(res) + ';\n');
