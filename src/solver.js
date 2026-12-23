// solver.js: a small SPICE-style transient simulator, built to run in real time at audio rate.
// Nodal analysis, sparse LU with a fixed elimination order, Newton-Raphson for the nonlinear parts,
// theta-method integration, and sub-step event location for switching parts (555, logic, PWM).
//
// The trick that makes it fast: nodes touched only by linear parts are eliminated first. That half of
// the factorisation is reused until something changes, so Newton only iterates on the small
// nonlinear remainder.

const VT = 0.025852;
const GMIN = 1e-11;

function hash01(str) { // deterministic 0..1 from a string: gives every part its own tolerance
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

class Circuit {
  constructor(nNodes) {
    this.nExt = nNodes;            // nodes 1..nNodes are board nets, 0 is ground
    this.nn = nNodes;
    this.terms = [];               // terminal -> node
    this.partOf = [];              // terminal -> part index
    this.r = []; this.c = []; this.l = []; this.k = []; this.g = []; this.i = [];
    this.d = []; this.q = []; this.m = []; this.ota = []; this.os = [];
    this.behs = []; this.srcs = [];
    this.t = 0; this.dirty = true; this.snap = false; this.fh = 0; this.fth = 0; this.be = true;
    this.pt = { start: 9, g0: .2, lo: .9, up: 3, dn: .15, max: 120, look: 2, gs: 1e-3, grow: 4 };
    this.stats = { steps: 0, iters: 0, fails: 0, factors: 0 };
  }
  node() { return ++this.nn; }
  term(node, part) { this.terms.push(node); this.partOf.push(part); return this.terms.length - 1; }

  finalize() {
    const N = this.nn, T = this.terms;
    const nl = new Uint8Array(N + 1);
    for (const e of this.d) { nl[T[e.a]] = nl[T[e.k]] = 1; }
    for (const e of this.q) { nl[T[e.c]] = nl[T[e.b]] = nl[T[e.e]] = 1; }
    for (const e of this.m) { nl[T[e.d]] = nl[T[e.g]] = nl[T[e.s]] = 1; }
    for (const e of this.ota) { nl[T[e.p]] = nl[T[e.n]] = nl[T[e.x]] = 1; }
    for (const e of this.os) { nl[T[e.x]] = nl[T[e.o]] = nl[T[e.vp]] = nl[T[e.vn]] = 1; }
    // connectivity pattern
    const adj = Array.from({ length: N + 1 }, () => new Set());
    const link = (...ns) => { for (const a of ns) for (const b of ns) if (a && b && a !== b) adj[a].add(b); };
    const tn = (...ts) => link(...ts.map(x => T[x]));
    for (const e of this.r) tn(e.a, e.b);
    for (const e of this.c) tn(e.a, e.b);
    for (const e of this.l) tn(e.a, e.b);
    for (const e of this.k) tn(e.a1, e.b1, e.a2, e.b2);
    for (const e of this.g) tn(e.op, e.on, e.ip, e.in);
    for (const e of this.d) tn(e.a, e.k);
    for (const e of this.q) tn(e.c, e.b, e.e);
    for (const e of this.m) tn(e.d, e.g, e.s);
    for (const e of this.ota) tn(e.p, e.n, e.x);
    for (const e of this.os) tn(e.x, e.o, e.vp, e.vn);
    // minimum-degree order, linear nodes first
    const work = adj.map(s => new Set(s)), left = new Set(); for (let n = 1; n <= N; n++) left.add(n);
    const order = [];
    for (const phase of [0, 1]) {
      for (;;) {
        let best = -1, bd = 1e9;
        for (const n of left) if (nl[n] === phase && work[n].size < bd) { bd = work[n].size; best = n; }
        if (best < 0) break;
        if (phase === 0 && bd > 4) { for (const n of left) nl[n] = 1; break; } // hubs such as the supply rail go last, or everything fills in
        const nb = [...work[best]];
        for (const a of nb) { work[a].delete(best); for (const b of nb) if (a !== b) work[a].add(b); }
        left.delete(best); order.push(best);
      }
      if (phase === 0) this.nLin = order.length;
    }
    const perm = this.perm = new Int32Array(N + 1); perm[0] = N;
    order.forEach((n, i) => { perm[n] = i; });
    this.N = N;
    // sparse structure with fill
    const has = Array.from({ length: N }, () => new Uint8Array(N));
    for (let n = 1; n <= N; n++) { has[perm[n]][perm[n]] = 1; for (const b of adj[n]) has[perm[n]][perm[b]] = 1; }
    for (let k = 0; k < N; k++) for (let i = k + 1; i < N; i++) if (has[i][k]) for (let j = k + 1; j < N; j++) if (has[k][j]) has[i][j] = 1;
    const slot = Array.from({ length: N + 1 }, () => new Int32Array(N + 1));
    let nnz = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (has[i][j]) slot[i][j] = nnz++; else slot[i][j] = -1;
    for (let i = 0; i <= N; i++) { slot[i][N] = nnz; slot[N][i] = nnz; }
    this.nnz = nnz; this.slotDebug = slot;
    const nL = this.nLin, tr = [];
    for (let i = nL; i < N; i++) for (let j = nL; j < N; j++) if (has[i][j]) tr.push(slot[i][j]);
    this.tr = Int32Array.from(tr); this.K = new Float64Array(tr.length);
    const prog = (from, to) => {
      const p = [];
      for (let k = from; k < to; k++) {
        const rows = []; for (let i = k + 1; i < N; i++) if (has[i][k]) rows.push(i);
        p.push(slot[k][k], rows.length);
        for (const i of rows) {
          const cols = []; for (let j = k + 1; j < N; j++) if (has[k][j]) cols.push(j);
          p.push(slot[i][k], cols.length);
          for (const j of cols) p.push(slot[i][j], slot[k][j]);
        }
      }
      return Int32Array.from(p);
    };
    const fwd = (from, to) => {
      const p = [];
      for (let k = from; k < to; k++) {
        const rows = []; for (let i = k + 1; i < N; i++) if (has[i][k]) rows.push(i);
        p.push(k, rows.length); for (const i of rows) p.push(i, slot[i][k]);
      }
      return Int32Array.from(p);
    };
    const back = (from, to) => {
      const p = [];
      for (let k = to - 1; k >= from; k--) {
        const cols = []; for (let j = k + 1; j < N; j++) if (has[k][j]) cols.push(j);
        p.push(k, slot[k][k], cols.length); for (const j of cols) p.push(j, slot[k][j]);
      }
      return Int32Array.from(p);
    };
    this.p1 = prog(0, nL); this.p2 = prog(nL, N);
    this.f1 = fwd(0, nL); this.f2 = fwd(nL, N);
    this.b1 = back(0, nL); this.b2 = back(nL, N);
    this.diag = Int32Array.from({ length: N }, (_, i) => slot[i][i]);
    this.A = new Float64Array(nnz + 1); this.W = new Float64Array(nnz + 1);
    this.x = new Float64Array(N + 1); this.xs = new Float64Array(N + 1); this.xp = new Float64Array(N + 1); this.dx = new Float64Array(N + 1); this.xl = new Float64Array(N + 1); this.hl = 1; this.its = 99;
    this.b = new Float64Array(N + 1); this.bt = new Float64Array(N + 1);
    // resolve terminals to solver indices and matrix slots
    const P = t => perm[T[t]], S = (a, b) => slot[a][b];
    const four = (e, a, b) => { e.saa = S(a, a); e.sbb = S(b, b); e.sab = S(a, b); e.sba = S(b, a); };
    for (const list of [this.r, this.c, this.l, this.i]) for (const e of list) { e.na = P(e.a); e.nb = P(e.b); if (list !== this.i) four(e, e.na, e.nb); }
    for (const e of this.k) {
      e.n = [P(e.a1), P(e.b1), P(e.a2), P(e.b2)]; const D = e.L1 * e.L2 - e.M * e.M;
      e.g11 = e.L2 / D; e.g22 = e.L1 / D; e.g12 = -e.M / D; const [a, b, c, d] = e.n;
      e.s = [S(a, a), S(b, b), S(a, b), S(b, a), S(c, c), S(d, d), S(c, d), S(d, c), S(a, c), S(a, d), S(b, c), S(b, d), S(c, a), S(c, b), S(d, a), S(d, b)];
    }
    for (const e of this.g) { const o = P(e.op), q = P(e.on), i = P(e.ip), j = P(e.in); e.n = [o, q, i, j]; e.s = [S(o, i), S(o, j), S(q, i), S(q, j)]; }
    for (const e of this.d) { e.na = P(e.a); e.nb = P(e.k); four(e, e.na, e.nb); }
    for (const e of this.q) {
      const c = e.nc = P(e.c), b = e.nb = P(e.b), x = e.ne = P(e.e);
      e.cc = S(c, c); e.cb = S(c, b); e.ce = S(c, x); e.bc = S(b, c); e.bb = S(b, b); e.bee = S(b, x); e.ec = S(x, c); e.eb = S(x, b); e.ee = S(x, x);
    }
    for (const e of this.m) {
      const d = e.nd = P(e.d), g = e.ng = P(e.g), s = e.ns = P(e.s);
      e.dd = S(d, d); e.dg = S(d, g); e.ds = S(d, s); e.sd = S(s, d); e.sg = S(s, g); e.ss = S(s, s);
    }
    for (const e of this.ota) { const p = e.np = P(e.p), n = e.nn = P(e.n), x = e.nx = P(e.x); e.sp = S(x, p); e.sn = S(x, n); }
    for (const e of this.os) {
      const x = e.nx = P(e.x), o = e.no = P(e.o), p = e.np = P(e.vp), n = e.nn = P(e.vn);
      e.sox = S(o, x); e.soo = S(o, o); e.sop = S(o, p); e.son = S(o, n);
      e.spx = S(p, x); e.spo = S(p, o); e.spp = S(p, p); e.spn = S(p, n);
      e.snx = S(n, x); e.sno = S(n, o); e.snp = S(n, p); e.snn = S(n, n);
      e.sxx = S(x, x); e.sxp = S(x, p); e.sxn = S(x, n);
    }
    // hot data lives in flat typed arrays; the element objects keep live views of their state
    const view = (e, k, arr, i) => { arr[i] = e[k] || 0; Object.defineProperty(e, k, { get: () => arr[i], set: v => { arr[i] = v; }, configurable: true }); };
    const CF = this.CF = new Float64Array(this.c.length * 3), CI = this.CI = new Int32Array(this.c.length * 2);
    this.c.forEach((e, k) => { CF[3 * k] = e.C; view(e, 'v', CF, 3 * k + 1); view(e, 'i', CF, 3 * k + 2); CI[2 * k] = e.na; CI[2 * k + 1] = e.nb; });
    const DF = this.DF = new Float64Array(this.d.length * 9), DI = this.DI = new Int32Array(this.d.length * 6);
    this.d.forEach((e, k) => { DF.set([e.is, e.nvt, e.vc, e.bv || 0, e.nbv || 0, e.ibv || 0, e.bvc || 0], 9 * k); view(e, 'v', DF, 9 * k + 7); view(e, 'i', DF, 9 * k + 8); DI.set([e.na, e.nb, e.saa, e.sbb, e.sab, e.sba], 6 * k); });
    const QF = this.QF = new Float64Array(this.q.length * 11), QI = this.QI = new Int32Array(this.q.length * 12);
    this.q.forEach((e, k) => { QF.set([e.is, 1 / e.bf, 1 / e.br, 1 / e.vaf, 1 / e.ikf, e.vc, e.pol], 11 * k); ['vbe', 'vbc', 'ic', 'ib'].forEach((n, j) => view(e, n, QF, 11 * k + 7 + j)); QI.set([e.nc, e.nb, e.ne, e.cc, e.cb, e.ce, e.bc, e.bb, e.bee, e.ec, e.eb, e.ee], 12 * k); });
    for (const s of this.behs) if (s.bind) s.bind(P);
    this.nlAny = this.d.length + this.q.length + this.m.length + this.ota.length + this.os.length > 0;
    this.dirty = true;
  }
  vt(t) { return this.x[this.perm[this.terms[t]]]; }

  static lu(p, A) {
    let i = 0; const n = p.length;
    while (i < n) {
      let d = A[p[i]]; let rows = p[i + 1]; i += 2;
      if (d < 1e-30 && d > -1e-30) d = 1e-30;
      d = 1 / d;
      while (rows-- > 0) {
        const s = p[i], cnt = p[i + 1]; i += 2;
        const l = A[s] * d; A[s] = l;
        const end = i + 2 * cnt;
        if (l !== 0) for (; i < end; i += 2) A[p[i]] -= l * A[p[i + 1]]; else i = end;
      }
    }
  }
  static fw(p, A, b) {
    let i = 0; const n = p.length;
    while (i < n) { const bk = b[p[i]]; const end = i + 2 + 2 * p[i + 1]; i += 2; for (; i < end; i += 2) b[p[i]] -= A[p[i + 1]] * bk; }
  }
  static bw(p, A, b, x) {
    let i = 0; const n = p.length;
    while (i < n) { const k = p[i], d = A[p[i + 1]], end = i + 3 + 2 * p[i + 2]; let s = b[k]; i += 3; for (; i < end; i += 2) s -= A[p[i + 1]] * x[p[i]]; x[k] = s / d; }
  }

  factorLin(h, th) {
    const A = this.A; A.fill(0);
    for (let i = 0; i < this.N; i++) A[this.diag[i]] = GMIN;
    for (const e of this.r) { const g = e.g; A[e.saa] += g; A[e.sbb] += g; A[e.sab] -= g; A[e.sba] -= g; }
    const kc = 1 / (th * h), kl = th * h;
    for (const e of this.c) { const g = e.C * kc; A[e.saa] += g; A[e.sbb] += g; A[e.sab] -= g; A[e.sba] -= g; }
    for (const e of this.l) { const g = kl / e.L; A[e.saa] += g; A[e.sbb] += g; A[e.sab] -= g; A[e.sba] -= g; }
    for (const e of this.k) {
      const s = e.s, a = kl * e.g11, d = kl * e.g22, m = kl * e.g12;
      A[s[0]] += a; A[s[1]] += a; A[s[2]] -= a; A[s[3]] -= a; A[s[4]] += d; A[s[5]] += d; A[s[6]] -= d; A[s[7]] -= d;
      A[s[8]] += m; A[s[9]] -= m; A[s[10]] -= m; A[s[11]] += m; A[s[12]] += m; A[s[13]] -= m; A[s[14]] -= m; A[s[15]] += m;
    }
    for (const e of this.g) { const s = e.s, g = e.gm; A[s[0]] += g; A[s[1]] -= g; A[s[2]] -= g; A[s[3]] += g; }
    Circuit.lu(this.p1, A);
    this.fh = h; this.fth = th; this.dirty = false; this.stats.factors++;
  }

  loadNL(A, b, x) {
    let ok = true; const DF = this.DF, DI = this.DI, QF = this.QF, QI = this.QI, UT = 1 / VT, T2 = 2 * VT;
    for (let f = 0, k = 0; f < DF.length; f += 9, k += 6) {
      const na = DI[k], nb = DI[k + 1], is = DF[f], nv = DF[f + 1], bv = DF[f + 3], vo = DF[f + 7]; let v = x[na] - x[nb], g, i;
      if (bv > 0 && v < -bv + 10 * DF[f + 4]) { // breakdown side, limited the same way
        const nz = DF[f + 4], vc = DF[f + 6], uo = -(vo + bv); let u = -(v + bv);
        if (u > vc && Math.abs(u - uo) > 2 * nz) { if (uo > 0) { const q = 1 + (u - uo) / nz; u = q > 0 ? uo + nz * Math.log(q) : vc; } else u = nz * Math.log(Math.max(u / nz, 1.0001)); ok = false; v = -u - bv; }
        const ex = DF[f + 5] * Math.exp(Math.min(u / nz, 80)); g = ex / nz + 1e-12; i = -ex - is;
      } else {
        if (v > DF[f + 2] && Math.abs(v - vo) > 2 * nv) {
          if (vo > 0) { const q = 1 + (v - vo) / nv; v = q > 0 ? vo + nv * Math.log(q) : DF[f + 2]; } else v = nv * Math.log(Math.max(v / nv, 1.0001));
          ok = false;
        }
        if (v < -5 * nv) { i = -is; g = 1e-12; } else { const ex = is * Math.exp(Math.min(v / nv, 80)); g = ex / nv + 1e-12; i = ex - is; }
      }
      DF[f + 7] = v; DF[f + 8] = i; const q = i - g * v;
      A[DI[k + 2]] += g; A[DI[k + 3]] += g; A[DI[k + 4]] -= g; A[DI[k + 5]] -= g; b[na] -= q; b[nb] += q;
    }
    for (let f = 0, k = 0; f < QF.length; f += 11, k += 12) {
      const nc = QI[k], nb = QI[k + 1], ne = QI[k + 2], is = QF[f], ibf = QF[f + 1], ibr = QF[f + 2], iva = QF[f + 3], iik = QF[f + 4], vc = QF[f + 5], p = QF[f + 6];
      const vb = x[nb], obe = QF[f + 7], obc = QF[f + 8]; let vbe = p * (vb - x[ne]), vbc = p * (vb - x[nc]);
      if (vbe > vc && Math.abs(vbe - obe) > T2) { if (obe > 0) { const q = 1 + (vbe - obe) * UT; vbe = q > 0 ? obe + VT * Math.log(q) : vc; } else vbe = VT * Math.log(vbe * UT); ok = false; }
      if (vbc > vc && Math.abs(vbc - obc) > T2) { if (obc > 0) { const q = 1 + (vbc - obc) * UT; vbc = q > 0 ? obc + VT * Math.log(q) : vc; } else vbc = VT * Math.log(vbc * UT); ok = false; }
      if (vbe < -5) { // base-emitter junction breaks down near 7 V, limited like a diode
        let u = -(vbe + 7.2); const uo = -(obe + 7.2), n = .06, vz = .638;
        if (u > vz && Math.abs(u - uo) > 2 * n) { if (uo > 0) { const q = 1 + (u - uo) / n; u = q > 0 ? uo + n * Math.log(q) : vz; } else u = n * Math.log(Math.max(u / n, 1.0001)); ok = false; vbe = -u - 7.2; }
      }
      QF[f + 7] = vbe; QF[f + 8] = vbc;
      let If = -is, gf = 0, Ir = -is, gr = 0;
      if (vbe > -.4) { const ex = is * Math.exp(Math.min(vbe * UT, 60)); If = ex - is; gf = ex * UT; }
      if (vbc > -.4) { const ex = is * Math.exp(Math.min(vbc * UT, 60)); Ir = ex - is; gr = ex * UT; }
      const q1 = 1 / Math.max(1 - vbc * iva, .05), sq = Math.sqrt(1 + 4 * Math.max(If, 0) * iik), qb = .5 * q1 * (1 + sq), iq = 1 / qb;
      const dqe = If > 0 ? q1 * gf * iik / sq : 0, dqc = qb * q1 * iva, it = (If - Ir) * iq;
      const ic = it - Ir * ibr; let ib = If * ibf + Ir * ibr;
      const gce = (gf - it * dqe) * iq, gcc = (-gr - it * dqc) * iq - gr * ibr, gbc = gr * ibr + 1e-12; let gbe = gf * ibf + 1e-12;
      if (vbe < -5) { const ex = 1e-6 * Math.exp(Math.min((-vbe - 7.2) / .06, 40)); ib -= ex; gbe += ex / .06; }
      QF[f + 9] = p * ic; QF[f + 10] = p * ib;
      const qc = p * (ic - gce * vbe - gcc * vbc), qe = p * (ib - gbe * vbe - gbc * vbc), gs = gce + gcc, gt = gbe + gbc;
      // currents into collector and base; the emitter takes the balance
      A[QI[k + 4]] += gs; A[QI[k + 5]] -= gce; A[QI[k + 3]] -= gcc;
      A[QI[k + 7]] += gt; A[QI[k + 8]] -= gbe; A[QI[k + 6]] -= gbc;
      A[QI[k + 10]] -= gs + gt; A[QI[k + 11]] += gce + gbe; A[QI[k + 9]] += gcc + gbc;
      b[nc] -= qc; b[nb] -= qe; b[ne] += qc + qe;
    }
    for (let z = 0; z < this.m.length; z++) {
      const e = this.m[z], p = e.pol, xs = x[e.ns]; let vg = p * (x[e.ng] - xs), vd = p * (x[e.nd] - xs); const og = e.vgs, od = e.vds;
      if (Math.abs(vg - og) > 1) { vg = og + (vg > og ? 1 : -1); ok = false; }
      const nd = od >= 3.5 ? (vd > od ? Math.min(vd, 3 * od + 2) : vd < 3.5 ? Math.max(vd, 2) : vd) : od < -3.5 ? Math.min(vd, -2 > vd ? vd : -2) : vd > od ? Math.min(vd, od < 0 ? .5 : 4) : Math.max(vd, od > 0 ? -.5 : -4);
      if (nd !== vd) { vd = nd; ok = false; }
      e.vgs = vg; e.vds = vd; const rev = vd < 0, vgs = rev ? vg - vd : vg, vds = rev ? -vd : vd;
      const nt = 0.045, u = (vgs - e.vto) / nt; const ex = u > 40 ? 0 : Math.exp(u); // smooth turn-on
      const ve = u > 40 ? vgs - e.vto : nt * Math.log(1 + ex), dve = u > 40 ? 1 : ex / (1 + ex);
      let id, gm, gd; const lam = 1 + e.lam * vds;
      if (vds < ve) { id = e.kp * (ve - vds / 2) * vds * lam; gm = e.kp * vds * lam * dve; gd = e.kp * (ve - vds) * lam + e.kp * (ve - vds / 2) * vds * e.lam; }
      else { id = 0.5 * e.kp * ve * ve * lam; gm = e.kp * ve * lam * dve; gd = 0.5 * e.kp * ve * ve * e.lam; }
      gd += 1e-10; const q = p * (id - gm * vgs - gd * vds);
      e.id = rev ? -p * id : p * id;
      const nH = rev ? e.ns : e.nd, nLo = rev ? e.nd : e.ns;
      if (!rev) { A[e.dg] += gm; A[e.dd] += gd; A[e.ds] -= gm + gd; A[e.sg] -= gm; A[e.sd] -= gd; A[e.ss] += gm + gd; }
      else { A[e.sg] += gm; A[e.ss] += gd; A[e.sd] -= gm + gd; A[e.dg] -= gm; A[e.ds] -= gd; A[e.dd] += gm + gd; }
      b[nH] -= q; b[nLo] += q;
    }
    for (let z = 0; z < this.ota.length; z++) {
      const e = this.ota[z]; const vd = x[e.np] - x[e.nn], u = e.gm * vd / e.im, th = Math.tanh(u);
      const i = e.im * th, g = e.gm * (1 - th * th) + e.gm * 1e-5; // current i flows into x
      A[e.sp] -= g; A[e.sn] += g; b[e.nx] += i - g * vd;
    }
    for (let z = 0; z < this.os.length; z++) {
      const e = this.os[z]; const X = x[e.nx], O = x[e.no], vp = x[e.np], vn = x[e.nn];
      const hi = Math.max(vp - e.hi, vn + 0.02), lo = Math.min(vn + e.lo, hi - 0.01), w = 0.015;
      const a = (X - hi) / w, c = (lo - X) / w;
      const sa = a > 40 ? 1 : a < -40 ? 0 : 1 / (1 + Math.exp(-a)), sc = c > 40 ? 1 : c < -40 ? 0 : 1 / (1 + Math.exp(-c));
      const la = a > 40 ? a * w : a < -40 ? 0 : w * Math.log(1 + Math.exp(a)), lc = c > 40 ? c * w : c < -40 ? 0 : w * Math.log(1 + Math.exp(c));
      const tg = X - la + lc; // soft clip to the rails
      let u = tg - O; const uo = e.u || 0, lm = 1.5 * (u > uo ? e.isrc : e.isnk) / e.go;
      if (Math.abs(u - uo) > lm) { u = uo + (u > uo ? lm : -lm); ok = false; }
      e.u = u; const im = u > 0 ? e.isrc : e.isnk, th = Math.tanh(u * e.go / im), io = im * th + .004 * e.go * u, go = e.go * (1 - th * th + .004);
      e.io = io;
      const gx = go * (1 - sa - sc), gp = go * sa, gn = go * sc; // d(io)/dX, /dVp, /dVn, and -go for O
      const q = io + go * (tg - u) - gx * X - gp * vp - gn * vn;
      // io flows into O, supplied by vp (sourcing) or returned to vn (sinking)
      A[e.sox] -= gx; A[e.sop] -= gp; A[e.son] -= gn; A[e.soo] += go; b[e.no] += q;
      if (io > 0) { A[e.spx] += gx; A[e.spp] += gp; A[e.spn] += gn; A[e.spo] -= go; b[e.np] -= q; }
      else { A[e.snx] += gx; A[e.snp] += gp; A[e.snn] += gn; A[e.sno] -= go; b[e.nn] -= q; }
      if (e.gc) { // keeps the gain stage from winding up past the rails
        const ga = e.gc * sa, gb = e.gc * sc; A[e.sxx] += ga + gb; A[e.sxp] -= ga; A[e.sxn] -= gb;
        const cur = e.gc * (la - lc), lin = (ga + gb) * X - ga * vp - gb * vn; b[e.nx] -= cur - lin;
      }
    }
    return ok;
  }

  solve(h, th) {
    if (this.dirty || h !== this.fh || th !== this.fth) this.factorLin(h, th);
    const { A, W, x, b, bt, N, nLin } = this;
    const tn = this.t + h, kc = 1 / (th * h), kr = (1 - th) / th;
    b.fill(0);
    for (const s of this.srcs) s(tn);
    for (const e of this.i) { b[e.na] -= e.I; b[e.nb] += e.I; }
    const CF = this.CF, CI = this.CI; for (let f = 0, k = 0; f < CF.length; f += 3, k += 2) { const q = CF[f] * kc * CF[f + 1] + kr * CF[f + 2]; b[CI[k]] += q; b[CI[k + 1]] -= q; }
    for (const e of this.l) { const q = e.i + (1 - th) * h / e.L * e.v; b[e.na] -= q; b[e.nb] += q; }
    for (const e of this.k) {
      const w = (1 - th) * h, q1 = e.i1 + w * (e.g11 * e.v1 + e.g12 * e.v2), q2 = e.i2 + w * (e.g12 * e.v1 + e.g22 * e.v2), n = e.n;
      b[n[0]] -= q1; b[n[1]] += q1; b[n[2]] -= q2; b[n[3]] += q2;
    }
    Circuit.fw(this.f1, A, b);
    let done = true;
    if (this.N > nLin) {
      done = false; const tr = this.tr, tl = tr.length, xp = this.xp;
      let gp = 0, mp = 1; const PT = this.pt; this.snap = false;
      for (let it = 0; it < PT.max; it++) {
        for (let i = 0; i < tl; i++) W[tr[i]] = A[tr[i]];
        for (let i = nLin; i < N; i++) { bt[i] = b[i]; xp[i] = x[i]; }
        const ok = this.loadNL(W, bt, x);
        // A regenerative snap (multivibrator, latch) has no nearby solution. Following it with a fading
        // fictitious capacitor on each node lands on the same state the real circuit falls into.
        if (it === PT.start && !gp) { gp = PT.g0; this.snap = true; }
        if (it >= PT.look) { const K = this.K; for (let i = 0; i < tl; i++) K[i] = W[tr[i]]; }
        if (gp > 0) for (let i = nLin; i < N; i++) W[this.diag[i]] += gp;
        Circuit.lu(this.p2, W);
        // A negative determinant means this point is past the fold: a plain Newton step would head back to a balance
        // point that no longer exists. Adding damping until the sign is right makes every step go the way the circuit falls.
        if (it >= PT.look) for (let z = 0; z < 14; z++) {
          let neg = false; for (let i = nLin; i < N; i++) if (W[this.diag[i]] < 0) neg = !neg;
          if (!neg) break;
          gp = gp > 0 ? gp * PT.grow : PT.gs; this.snap = true; const K = this.K; for (let i = 0; i < tl; i++) W[tr[i]] = K[i];
          for (let i = nLin; i < N; i++) W[this.diag[i]] += gp;
          Circuit.lu(this.p2, W);
        }
        if (gp > 0) for (let i = nLin; i < N; i++) bt[i] += gp * xp[i];
        Circuit.fw(this.f2, W, bt); Circuit.bw(this.b2, W, bt, x);
        this.stats.iters++;
        let m = 0, dot = 0; const dx = this.dx; for (let i = nLin; i < N; i++) { const e = x[i] - xp[i], d = Math.abs(e); dot += e * dx[i]; dx[i] = e; if (!(d <= m)) m = d; }
        this.its = it + 1; if (ok && m < 4e-4 && gp < 1e-7) { done = true; break; }
        if (!(m < 1e6)) break;
        if (gp > 0) { if (dot < 0 && it > PT.start && m > 1e-3) gp = Math.min(2, gp * PT.up); else if (m < mp * PT.lo || (m <= mp && m < .05)) gp *= PT.dn; if (gp < 1e-6) gp = 0; }
        mp = m;
      }
    }
    Circuit.bw(this.b1, A, b, x);
    this.stats.steps++;
    return done;
  }

  commit(h, th) {
    const x = this.x, kc = 1 / (th * h), kr = (1 - th) / th;
    const CF = this.CF, CI = this.CI; for (let f = 0, k = 0; f < CF.length; f += 3, k += 2) { const v = x[CI[k]] - x[CI[k + 1]]; CF[f + 2] = CF[f] * kc * (v - CF[f + 1]) - kr * CF[f + 2]; CF[f + 1] = v; }
    for (const e of this.l) { const v = x[e.na] - x[e.nb]; e.i += h / e.L * (th * v + (1 - th) * e.v); e.v = v; }
    for (const e of this.k) {
      const n = e.n, v1 = x[n[0]] - x[n[1]], v2 = x[n[2]] - x[n[3]], a = h * (th * v1 + (1 - th) * e.v1), c = h * (th * v2 + (1 - th) * e.v2);
      e.i1 += e.g11 * a + e.g12 * c; e.i2 += e.g12 * a + e.g22 * c; e.v1 = v1; e.v2 = v2;
    }
    this.t += h;
  }

  // Advance by exactly H seconds, landing on switching events inside the step.
  advance(H) {
    let rem = H, h = H, guard = 0; const { x, xs, behs } = this, nb = behs.length;
    while (rem > H * 1e-9) {
      if (h > rem) h = rem;
      for (let i = 0; i < nb; i++) { const n = behs[i].next; if (n !== undefined && n - this.t < h) h = Math.max(n - this.t, 1e-9); }
      const th = this.be ? 1 : 0.58;
      const quiet = !this.be && !this.snap && this.its < 5, r = quiet ? h / this.hl : 0, xl = this.xl, nL = this.nLin;
      for (let i = 0; i < this.N; i++) { const v = x[i]; xs[i] = v; if (quiet && i >= nL) { const d = (v - xl[i]) * r; if (d < .15 && d > -.15) x[i] = v + d; } }
      if (!this.solve(h, th) && h > 2e-10) { this.stats.fails++; x.set(xs); this.be = true; h = h / 8; if (++guard > 400) { h = rem; } else continue; }
      if (guard < 60 && h > 1.2e-7) {
        let f = 1; for (let i = 0; i < nb; i++) { const b = behs[i]; if (b.cross) { const q = b.cross(xs, x); if (q < f) f = q; } }
        if (f < 0.97) { x.set(xs); h = Math.max(h * f + 1e-8, 5e-8); guard++; if (!this.solve(h, th)) { this.stats.fails++; } }
      }
      this.commit(h, th); rem -= h; this.hl = h; xl.set(xs); this.be = this.snap; // after a snap, one damped step stops the integrator ringing
      for (let i = 0; i < nb; i++) if (behs[i].update && behs[i].update(x, this.t)) { this.be = true; }
      h = guard > 60 ? rem : Math.min(rem, h * 4 > H ? H : Math.max(h * 4, 2e-8));
      if (this.be) h = rem;
    }
  }

  // Sum each part's terminal currents into out[terminal] (current flowing INTO the part)
  currents(out) {
    const x = this.x;
    for (const e of this.r) { const i = (x[e.na] - x[e.nb]) * e.g; out[e.a] += i; out[e.b] -= i; }
    for (const e of this.c) { out[e.a] += e.i; out[e.b] -= e.i; }
    for (const e of this.l) { out[e.a] += e.i; out[e.b] -= e.i; }
    for (const e of this.k) { out[e.a1] += e.i1; out[e.b1] -= e.i1; out[e.a2] += e.i2; out[e.b2] -= e.i2; }
    for (const e of this.i) { out[e.a] += e.I; out[e.b] -= e.I; }
    for (const e of this.d) { out[e.a] += e.i; out[e.k] -= e.i; }
    for (const e of this.q) { out[e.c] += e.ic; out[e.b] += e.ib; out[e.e] -= e.ic + e.ib; }
    for (const e of this.m) { out[e.d] += e.id; out[e.s] -= e.id; }
    for (const e of this.os) { out[e.o] -= e.io; if (e.io > 0) out[e.vp] += e.io; else out[e.vn] += e.io; }
  }
}

export { VT, hash01, Circuit };
