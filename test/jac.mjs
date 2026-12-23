import { Circuit } from '../src/solver.js'; import { BJTS } from '../src/devices.js';
// numerical check of every nonlinear stamp: residual F(x)=A(x)x-b(x) must have dF/dx = A at the linearisation point
function check(name, build, xs) {
  const ck = new Circuit(4); const t = [0, 1, 2, 3, 4].map(n => ck.term(n, 0)); build(ck, t); ck.finalize();
  const N = ck.N, load = x => { ck.x.set(x); for (const e of [...ck.d]) e.v = x[e.na] - x[e.nb]; for (const e of ck.q) { e.vbe = e.pol * (x[e.nb] - x[e.ne]); e.vbc = e.pol * (x[e.nb] - x[e.nc]); } for (const e of ck.m) { const p = e.pol; e.vgs = p * (x[e.ng] - x[e.ns]); e.vds = p * (x[e.nd] - x[e.ns]); } for (const e of ck.os) { const hi = Math.max(x[e.np] - e.hi, x[e.nn] + .02), lo = x[e.nn] + e.lo; e.u = Math.min(hi, Math.max(lo, x[e.nx])) - x[e.no]; } const A = new Float64Array(ck.nnz + 1), b = new Float64Array(N + 1); ck.loadNL(A, b, ck.x); const M = Array.from({ length: N }, () => new Float64Array(N)); let ok = true; const inv = []; for (let n = 1; n <= 4; n++) inv[ck.perm[n]] = n; return { A, b }; };
  // rebuild slot map from diag/prog is awkward, so recover it by re-deriving with has[][] order
  const slot = ck.slotDebug; const F = x => { const { A, b } = load(x); const f = new Float64Array(N); for (let i = 0; i < N; i++) { let s = -b[i]; for (let j = 0; j < N; j++) if (slot[i][j] >= 0) s += A[slot[i][j]] * x[j]; f[i] = s; } return f; };
  let worst = 0, at = ''; for (const v of xs) { const x = new Float64Array(N + 1); for (let n = 1; n <= 4; n++) x[ck.perm[n]] = v[n - 1]; const { A } = load(x), J = Float64Array.from(A); for (let j = 0; j < N; j++) { const d = 1e-6, a = x.slice(), c = x.slice(); a[j] += d; c[j] -= d; const fa = F(a), fc = F(c); for (let i = 0; i < N; i++) { const num = (fa[i] - fc[i]) / (2 * d), an = slot[i][j] >= 0 ? J[slot[i][j]] : 0; const e = Math.abs(num - an) / (Math.abs(num) + Math.abs(an) + 1e-7); if (e > worst) { worst = e; at = `row ${i} col ${j} numeric ${num.toExponential(3)} stamp ${an.toExponential(3)} at ${v}`; } } } }
  console.log(worst < 2e-3 ? 'ok  ' : 'FAIL', name, worst.toExponential(2), worst < 2e-3 ? '' : at); return worst < 2e-3;
}
let ok = true; const q = m => (ck, t) => ck.q.push({ c: t[1], b: t[2], e: t[3], ...m, vc: .7, vbe: 0, vbc: 0, ic: 0, ib: 0 });
ok &= check('NPN active, saturated, reverse', q(BJTS['2N3904']), [[5, .7, 0, 0], [.1, .72, 0, 0], [0, .65, 3, 0], [5, .3, 1, 0], [6, -7.6, 0, 0]]);
ok &= check('PNP', q(BJTS['2N3906']), [[1, 8.3, 9, 0], [8.9, 8.25, 9, 0]]);
ok &= check('MOSFET', (ck, t) => ck.m.push({ d: t[1], g: t[2], s: t[3], pol: 1, vto: 2, kp: .17, lam: .02, vgs: 0, vds: 0 }), [[5, 3, 0, 0], [.1, 5, 0, 0], [0, 4, 2, 0], [3, 2.02, 0, 0]]);
ok &= check('diode and zener', (ck, t) => { const e = { a: t[1], k: t[2], is: 1e-9, nvt: .049, vc: .9, v: 0, bv: 5, nbv: .03, ibv: 1e-3, bvc: .2 }; ck.d.push(e); }, [[.6, 0, 0, 0], [0, 5.05, 0, 0], [0, 3, 0, 0]]);
ok &= check('op-amp input', (ck, t) => ck.ota.push({ p: t[1], n: t[2], x: t[3], gm: .006, im: 5e-4 }), [[.02, 0, 1, 0], [.3, 0, 1, 0]]);
ok &= check('output stage', (ck, t) => ck.os.push({ x: t[1], o: t[2], vp: t[3], vn: t[4], go: .025, isrc: .03, isnk: .02, hi: 1.4, lo: .02, gc: 1e-3 }), [[4, 3.9, 9, 0], [4, 4.2, 9, 0], [7.6, 7.3, 9, 0], [.01, .2, 9, 0], [8, 7.4, 9, 0]]);
process.exit(ok ? 0 : 1);
