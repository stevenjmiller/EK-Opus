// devices.js: electrical models for every part in the kit, built from solver primitives.
import { VT, hash01 } from './solver.js';
import { compileSketch, SketchVM } from './sketch.js';

const OFF = 1e10;
const rise = (a, b) => a < 0 && b >= 0 ? a / (a - b) : 1; // fraction of the step at which a..b crosses zero upward

const DIODES = {
  '1N4148': { is: 4.35e-9, n: 1.906, bv: 100 }, '1N4007': { is: 7e-9, n: 1.8, bv: 1000 }, '1N5819': { is: 3e-6, n: 1.05, bv: 40 },
  '5V1 zener': { is: 2e-15, n: 1.0, bv: 5.1, nbv: 0.028, ibv: 5e-3 }, '3V3 zener': { is: 2e-15, n: 1.0, bv: 3.3, nbv: 0.05, ibv: 5e-3 },
};
const LEDS = { red: [1.9, .062], green: [2.15, .066], yellow: [2.0, .064], orange: [1.98, .063], blue: [3.05, .085], white: [3.05, .085] };
const BJTS = {
  '2N3904': { pol: 1, is: 6.7e-15, bf: 210, br: 4, vaf: 74, ikf: .12 }, '2N3906': { pol: -1, is: 1.4e-15, bf: 190, br: 4, vaf: 40, ikf: .1 },
  'PN2222A': { pol: 1, is: 1.4e-14, bf: 220, br: 6, vaf: 74, ikf: .5 }, 'BC547B': { pol: 1, is: 1.8e-14, bf: 300, br: 6, vaf: 63, ikf: .15 },
  'TIP31C': { pol: 1, is: 1e-12, bf: 60, br: 5, vaf: 100, ikf: 3 },
};
const FETS = {
  '2N7000': { pol: 1, vto: 2.0, kp: .17, lam: .02, cg: 5e-11, pins: [0, 1, 2] }, 'IRLZ44N': { pol: 1, vto: 1.8, kp: 12, lam: .01, cg: 1.7e-9, pins: [2, 0, 1] },
  'VP2106': { pol: -1, vto: 2.4, kp: .09, lam: .02, cg: 4e-11, pins: [0, 1, 2] },
};
const OPAMPS = { 'LM358': { gbw: 1e6, sr: .5e6, hi: 1.4, lo: .02, src: .03, snk: .018 }, 'TL072': { gbw: 3e6, sr: 12e6, hi: 1.5, lo: 1.5, src: .025, snk: .025 } };

// Heat: degrees per watt, failure rise in degrees, time constant in seconds
const HEAT = {
  r: [200, 260, 2.5], led: [450, 150, .25], d: [200, 160, 1], bjt: [200, 165, 1.6], fet: [200, 165, 1.6], pwr: [55, 140, 4], ic: [95, 140, 2.5], spk: [70, 170, 3], reg: [150, 150, 3], relay: [40, 150, 6],
};

class Builder {
  constructor(ck, pi, part) {
    this.ck = ck; this.pi = pi; this.id = part.id; this.t0 = ck.terms.length; this.np = part.nets.length;
    this.p = part.nets.map(n => ck.term(n, pi)); this.k = 0;
  }
  key() { return this.id + ':' + this.k++; }
  n() { return this.ck.term(this.ck.node(), this.pi); }
  R(a, b, ohm) { const e = { a, b, g: 1 / Math.max(ohm, 1e-3) }, ck = this.ck; ck.r.push(e); e.set = o => { const g = 1 / Math.max(o, 1e-3); if (g !== e.g) { e.g = g; ck.dirty = true; } }; return e; }
  C(a, b, C) { const e = { a, b, C, v: 0, i: 0, key: this.key() }; this.ck.c.push(e); return e; }
  L(a, b, L) { const e = { a, b, L, v: 0, i: 0, key: this.key() }; this.ck.l.push(e); return e; }
  K(a1, b1, a2, b2, L1, L2, k) { const e = { a1, b1, a2, b2, L1, L2, M: k * Math.sqrt(L1 * L2), i1: 0, i2: 0, v1: 0, v2: 0, key: this.key() }; this.ck.k.push(e); return e; }
  I(a, b, I) { const e = { a, b, I }; this.ck.i.push(e); return e; } // flows from a, through the source, into b
  V(a, b, v, rs) { const r = this.R(a, b, rs), i = this.I(b, a, v / rs); return { set: x => { i.I = x / rs; }, r }; }
  G(op, on, ip, inn, gm) { const e = { op, on, ip, in: inn, gm }; this.ck.g.push(e); return e; }
  D(a, k, m) { const nvt = m.nvt || m.n * VT, e = { a, k, is: m.is, nvt, vc: nvt * Math.log(nvt / (1.414 * m.is)), v: 0, i: 0, bv: m.bv && m.bv < 60 ? m.bv : 0, nbv: m.nbv || .05, ibv: m.ibv || 1e-3 }; e.bvc = e.nbv * Math.log(e.nbv / (1.414 * e.ibv)); this.ck.d.push(e); return e; }
  Q(c, b, e, m, tol) { const q = { c, b, e, ...m, bf: m.bf * tol, vc: VT * Math.log(VT / (1.414 * m.is)), vbe: 0, vbc: 0, ic: 0, ib: 0 }; this.ck.q.push(q); this.C(b, e, 1.2e-11); this.C(b, c, 5e-12); this.D(m.pol > 0 ? e : c, m.pol > 0 ? c : e, { is: 1e-15, n: 1.6, bv: 55, nbv: .4 }); return q; }
  M(d, g, s, m) { const e = { d, g, s, ...m, vgs: 0, vds: 0, id: 0 }; this.ck.m.push(e); this.C(g, s, m.cg); this.C(g, d, m.cg / 6); this.D(m.pol > 0 ? s : d, m.pol > 0 ? d : s, { is: 1e-12, n: 1.2, bv: 58, nbv: .4 }); return e; }
  ota(p, n, x, gm, im) { this.ck.ota.push({ p, n, x, gm, im }); }
  outst(x, o, vp, vn, s) { const e = { x, o, vp, vn, io: 0, ...s }; this.ck.os.push(e); return e; }
  beh(b) { this.ck.behs.push(b); return b; }
}

// Push-pull output switched between two rails
const drive = (b, hi, lo, out, ron) => { const h = b.R(hi, out, OFF), l = b.R(out, lo, OFF); return s => { h.set(s === 1 ? ron : OFF); l.set(s === 0 ? ron : OFF); }; };

// CMOS chip: inputs switch at a fraction of the supply, outputs drive through a resistance that grows as the supply drops
function cmos(b, vdd, vss, ins, outs, fn, o = {}) {
  const hi = o.schmitt ? .6 : .515, lo = o.schmitt ? .37 : .485, lev = o.lev || new Uint8Array(ins.length), q = new Int8Array(outs.length).fill(-1), last = new Int8Array(outs.length).fill(-1);
  const hs = outs.map(p => b.R(vdd, p, OFF)), ls = outs.map(p => b.R(p, vss, OFF)); let I, D, S, on = false, first = true, ron = 400, tl = -1, race = 0;
  b.R(vdd, vss, 1e6);
  b.beh({
    bind(P) { I = ins.map(P); D = P(vdd); S = P(vss); },
    cross(a, x) {
      if (!on) return 1; let f = 1; const va = a[D] - a[S], vx = x[D] - x[S];
      for (let i = 0; i < I.length; i++) { const k = lev[i] ? lo : hi, s = lev[i] ? -1 : 1, q = rise(s * (a[I[i]] - a[S] - k * va), s * (x[I[i]] - x[S] - k * vx)); if (q < f) f = q; }
      return f;
    },
    update(x, t) {
      const v = x[D] - x[S], was = on; on = v > (on ? 2.2 : 2.6);
      if (!on) { if (was) { hs.forEach(r => r.set(OFF)); ls.forEach(r => r.set(OFF)); last.fill(-1); first = true; if (o.reset) o.reset(); return true; } return false; }
      let ch = first; for (let i = 0; i < I.length; i++) { const u = x[I[i]] - x[S], n = lev[i] === 2 ? (u > .5 * v ? 1 : 0) : lev[i] ? (u < lo * v ? 0 : 1) : (u > hi * v ? 1 : 0); if (n !== lev[i]) { lev[i] = n; ch = true; } }
      if (!ch) return false;
      const r = (o.ron || 3600) / Math.max(v, 3); if (first || Math.abs(r - ron) > ron * .2) { ron = r; last.fill(-1); }
      fn(lev, q, first); first = false; let d = false; race = t - tl < 3e-7 ? race + 1 : 0; tl = t;
      for (let i = 0; i < q.length; i++) if (q[i] !== last[i]) { if (race > 6 && d) { lev.fill(2); break; } last[i] = q[i]; hs[i].set(q[i] === 1 ? ron : OFF); ls[i].set(q[i] === 0 ? ron : OFF); d = true; }
      return d;
    },
  });
}
const quad = (f, o) => (b, p) => { const t = b.p; cmos(b, t[13], t[6], [0, 1, 4, 5, 7, 8, 11, 12].map(i => t[i]), [2, 3, 9, 10].map(i => t[i]), (l, q) => { for (let i = 0; i < 4; i++) q[i] = f(l[2 * i], l[2 * i + 1]); }, o); return {}; };
const hex = o => b => { const t = b.p; cmos(b, t[13], t[6], [0, 2, 4, 8, 10, 12].map(i => t[i]), [1, 3, 5, 7, 9, 11].map(i => t[i]), (l, q) => { for (let i = 0; i < 6; i++) q[i] = 1 - l[i]; }, o); return {}; };

const SEG7 = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
// Beethoven, Fur Elise (public domain): [midi note, eighths]
const TUNE = [[76, 1], [75, 1], [76, 1], [75, 1], [76, 1], [71, 1], [74, 1], [72, 1], [69, 3], [60, 1], [64, 1], [69, 1], [71, 3], [64, 1], [68, 1], [71, 1], [72, 3], [64, 1], [76, 1], [75, 1], [76, 1], [75, 1], [76, 1], [71, 1], [74, 1], [72, 1], [69, 3], [60, 1], [64, 1], [69, 1], [71, 3], [64, 1], [72, 1], [71, 1], [69, 4], [0, 3]];

const DEV = {
  r: (b, p) => { b.R(b.p[0], b.p[1], p.val * p.tol(.01)); return { heat: 'r' }; },
  pot: (b, p) => {
    const T = p.val * p.tol(.05), f = x => p.par.log ? (Math.pow(40, x) - 1) / 39 : x, a = b.R(b.p[0], b.p[1], 1), c = b.R(b.p[1], b.p[2], 1);
    const set = (k, v) => { if (k === 'pos') { const x = f(Math.min(1, Math.max(0, v))); a.set(Math.max(4, T * x)); c.set(Math.max(4, T * (1 - x))); } }; set('pos', p.par.pos ?? .5); return { set, heat: 'r' };
  },
  ldr: (b, p) => { const r = b.R(b.p[0], b.p[1], 1e4), set = (k, v) => { if (k === 'light') r.set(Math.pow(10, 6 - 3.7 * v)); }; set('light', p.par.light ?? .5); return { set }; },
  therm: (b, p) => { const r = b.R(b.p[0], b.p[1], 1e4), set = (k, v) => { if (k === 'temp') r.set(p.val * Math.exp(3950 * (1 / (273.15 + v) - 1 / 298.15))); }; set('temp', p.par.temp ?? 22); return { set }; },
  cap: (b, p) => { b.C(b.p[0], b.p[1], p.val * p.tol(.06)); return {}; },
  ecap: (b, p) => { b.C(b.p[0], b.p[1], p.val * p.tol(.08)); b.R(b.p[0], b.p[1], 25 / p.val); return {}; },
  ind: (b, p) => { const m = b.n(); b.R(b.p[0], m, Math.max(.2, Math.sqrt(p.val) * 60)); b.L(m, b.p[1], p.val); return { heat: 'r' }; },
  xfmr: (b, p) => { const m = b.n(), n = b.n(), t = b.p; b.R(t[0], m, .4); b.R(t[2], n, .4); b.K(m, t[1], n, t[3], p.val, p.val, .985); return {}; },
  d: (b, p) => { b.D(b.p[0], b.p[1], DIODES[p.val]); return { heat: 'd' }; },
  led: (b, p) => { const [v, n] = LEDS[p.val], d = b.D(b.p[0], b.p[1], { is: .015 * Math.exp(-v / n), nvt: n }); return { heat: 'led', ext: 1, sample: a => { a[0] += Math.max(0, d.i); } }; },
  bjt: (b, p) => { const m = BJTS[p.val], o = p.val === 'BC547B' ? [0, 1, 2] : p.val === 'TIP31C' ? [1, 0, 2] : [2, 1, 0]; b.Q(b.p[o[0]], b.p[o[1]], b.p[o[2]], m, p.tol(.18)); return { heat: p.val === 'TIP31C' ? 'pwr' : 'bjt' }; },
  fet: (b, p) => { const m = FETS[p.val], g = p.val === 'IRLZ44N'; b.M(b.p[g ? 1 : 2], b.p[g ? 0 : 1], b.p[g ? 2 : 0], m); return { heat: g ? 'pwr' : 'fet' }; },
  bat: (b, p) => { b.V(b.p[0], b.p[1], p.val, p.val > 6 ? 1.5 : .12 * p.val); return { source: true }; },
  btn: (b, p) => {
    const r = b.R(b.p[0], b.p[2], p.par.on ? .02 : OFF), q = []; let ck = b.ck;
    const h = b.beh({ next: undefined, update(x, t) { let d = false; while (q.length && q[0][0] <= t + 1e-9) { r.set(q.shift()[1] ? .02 : OFF); d = true; } h.next = q.length ? q[0][0] : undefined; return d; } });
    return { set: (k, v) => { if (k !== 'on') return; q.length = 0; const s = hash01(b.id + ck.t.toFixed(5)); let t = ck.t; const n = v ? 3 + Math.floor(s * 4) : 1 + Math.floor(s * 2); for (let i = 0; i < n; i++) { q.push([t, v]); t += 1e-4 * (1 + 5 * hash01(b.id + i + t)); q.push([t, 1 - v]); t += 1e-4 * (1 + 3 * hash01(i + b.id + t)); } q.push([t, v]); h.next = q[0][0]; } };
  },
  sw: (b, p) => { const a = b.R(b.p[0], b.p[1], OFF), c = b.R(b.p[1], b.p[2], OFF), set = (k, v) => { if (k === 'pos') { a.set(v ? OFF : .02); c.set(v ? .02 : OFF); } }; set('pos', p.par.pos ? 1 : 0); return { set }; },
  touch: (b, p) => { const r = b.R(b.p[0], b.p[1], p.par.on ? 6e5 : 1e13); return { set: (k, v) => { if (k === 'on') r.set(v ? 6e5 : 1e13); } }; },
  lamp: (b, p) => {
    const r = b.R(b.p[0], b.p[1], 12); let T = 300; const hot = 150, P0 = .24;
    return { ext: 1, sample: (a, vt, dt) => { const v = vt(b.p[0]) - vt(b.p[1]), P = v * v * r.g; T += (P - P0 * Math.pow(T / 2500, 4) + 1e-4) * dt * 16000; T = Math.min(3600, Math.max(300, T)); r.set(hot * Math.pow(T / 2500, 1.15)); a[0] += Math.pow(T / 2500, 7); if (T > 3400) this_dead(b); } };
  },
  spk: (b, p) => { // voice coil plus the cone's mass, suspension and losses, as their electrical equivalents
    const a = b.n(), m = b.n(); b.R(b.p[0], a, p.val * .92); b.L(a, m, 6e-5); b.R(m, b.p[1], 18); b.L(m, b.p[1], 1.9e-3); const c = b.C(m, b.p[1], 1.5e-4);
    return { heat: 'spk', ext: 1, audio: () => c.i * 5, sample: s => { s[0] += c.v * c.v; } };
  },
  piezo: (b, p) => { const m = b.n(); b.R(b.p[0], m, 150); const c = b.C(m, b.p[1], 1.8e-8); let y = 0, v = 0, lp = 0; b.R(b.p[0], b.p[1], 1e6); return { ext: 1, audio: dt => { const w = 2 * Math.PI * 3400; const dr = c.v - lp; lp += dr * dt * 5000; v += dt * (w * w * (dr - y) - .5 * w * v); y += dt * v; return (dr * .35 + y * .3) * .16; }, sample: s => { s[0] += Math.abs(y) * .01; } }; },
  abuz: (b, p) => { const r = b.R(b.p[0], b.p[1], 450); let on = 0, ph = 0; return { ext: 1, audio: dt => { ph += dt * 2350; ph -= Math.floor(ph); return on * (ph < .5 ? .1 : -.1); }, sample: (s, vt) => { const v = vt(b.p[0]) - vt(b.p[1]); on = v > 2 ? Math.min(1, v / 6) : 0; s[0] += on; void r; } }; },
  motor: (b, p) => {
    const a = b.n(), m = b.n(); b.R(b.p[0], a, 7); b.L(a, m, 2e-3); const fan = b.R(m, b.p[1], 90), c = b.C(m, b.p[1], .02); let last = 90; let ph = 0, ang = 0;
    return { ext: 2, audio: dt => { const w = c.v / .02; ph += w * dt * .6; if (ph > 6.2832) ph -= 6.2832; return Math.min(1, Math.abs(w) / 400) * .03 * (Math.sin(ph) + .5 * Math.sin(3 * ph + 1)); }, sample: (s, vt, dt) => { ang = (ang + c.v / .02 * dt) % 6283.1853; s[0] += c.v / .02; const R = Math.min(400, 125 / Math.max(.05, Math.abs(c.v))); if (Math.abs(R - last) > last * .03) { last = R; fan.set(R); } }, out: s => { s[1] = ang; } };
  },
  relay: (b, p) => {
    const m = b.n(), t = b.p; b.R(t[0], m, 180); const l = b.L(m, t[1], .15), no = b.R(t[2], t[3], OFF), nc = b.R(t[2], t[4], .05); let on = 0, want = 0, click = 0;
    const h = b.beh({ next: undefined, update(x, t) { const i = Math.abs(l.i), w = i > .024 ? 1 : i < .009 ? 0 : on; if (w !== want) { want = w; h.next = w !== on ? t + .0035 : undefined; } if (h.next !== undefined && t >= h.next - 1e-9) { h.next = undefined; on = want; no.set(on ? .05 : OFF); nc.set(on ? OFF : .05); click = 1; return true; } return false; } });
    return { heat: 'relay', ext: 1, audio: () => { if (click < .001) return 0; click *= .9985; return click * (Math.random() - .5) * .5; }, sample: s => { s[0] += on; } };
  },
  mic: (b, p, host) => {
    b.R(b.p[0], b.p[1], 6e4); const i = b.I(b.p[0], b.p[1], 0); let env = 0, lp = 0, vs = 0, P0, P1, n1 = 0;
    b.beh({ bind(P) { P0 = P(b.p[0]); P1 = P(b.p[1]); } });
    b.ck.srcs.push(() => { i.I = 2.4e-4 * vs * (1 + lp); });
    return {
      ext: 1, set: (k, v) => { if (k === 'clap') env = 1; },
      tick: (dt, x) => { const s = env > 1e-4 ? env * (Math.random() - .5) * 1.4 : 0; env *= 1 - dt * 55; n1 += (s - n1) * Math.min(1, dt * 14000); lp = n1 + (host.mic || 0) * .5; const v = x[P0] - x[P1]; vs += (Math.min(1, Math.max(0, v / 1.2)) - vs) * Math.min(1, dt * 200); },
      sample: s => { s[0] += Math.abs(lp); },
    };
  },
  jack: (b, p, host) => { // music player or guitar: a small signal behind a source resistance
    const v = b.V(b.p[0], b.p[1], 0, p.par.src === 'guitar' ? 5000 : 100); let pos = 0, buf = null; const set = (k, x) => { if (k === 'src') { buf = null; p.par.src = x; } if (k === 'level') p.par.level = x; if (k === 'play') p.par.play = x; };
    const amp = () => p.par.src === 'guitar' ? .12 : .35;
    b.ck.srcs.push(t => { if (p.par.src === 'mic') { v.set(p.par.play === 0 ? 0 : amp() * (p.par.level ?? 1) * (host.mic || 0)); return; } buf = buf || host.audioSource(p.par.src || 'tune'); if (!buf || p.par.play === 0) { v.set(0); return; } const q = (t * 48000) % buf.length, k = Math.floor(q), f = q - k; v.set(amp() * (p.par.level ?? 1) * (buf[k] * (1 - f) + buf[(k + 1) % buf.length] * f)); });
    void pos; return { set, source: true };
  },
  fgen: (b, p) => {
    const v = b.V(b.p[0], b.p[1], 0, 50), g = { wave: 'sine', freq: 440, amp: 1, off: 0, ...p.par }; let ph = 0, last = 0, h;
    const w = f => g.wave === 'sine' ? Math.sin(6.283185307 * f) : g.wave === 'square' ? (f < .5 ? 1 : -1) : g.wave === 'triangle' ? (f < .25 ? 4 * f : f < .75 ? 2 - 4 * f : 4 * f - 4) : 2 * f - 1;
    b.ck.srcs.push(t => { let f = ph + (t - last) * g.freq; if (g.wave === 'square' || g.wave === 'saw') f -= 1e-7; f -= Math.floor(f); v.set(g.off + g.amp * w(f)); });
    h = b.beh({ next: undefined, update(x, t) { ph += (t - last) * g.freq; ph -= Math.floor(ph); last = t; if (g.wave === 'square' || g.wave === 'saw') { const e = g.wave === 'square' && ph < .5 - 1e-6 ? .5 : 1; const d = (e - ph) / g.freq; h.next = t + Math.max(d, 1e-9); return ph < 2e-6 || Math.abs(ph - .5) < 2e-6; } h.next = undefined; return false; } });
    return { set: (k, x) => { g[k] = x; }, source: true };
  },
  seg7: b => { const an = [6, 5, 3, 1, 0, 8, 9, 4], n = .062, ds = an.map(i => b.D(b.p[i], b.p[2], { is: .015 * Math.exp(-1.9 / n), nvt: n })); return { ext: 8, heat: 'ic', sample: s => { for (let i = 0; i < 8; i++) s[i] += Math.max(0, ds[i].i); } }; },
  ne555: (b, p) => {
    const [gnd, trg, out, rst, ctl, thr, dis, vcc] = b.p, m = b.n(); b.R(vcc, ctl, 5000); b.R(ctl, m, 5000); b.R(m, gnd, 5000); b.R(rst, vcc, 1e5); b.R(vcc, gnd, 3300);
    const rh = b.R(vcc, out, OFF), rl = b.R(out, gnd, OFF), rd = b.R(dis, gnd, OFF), dr = b.I(out, vcc, 0), GH = 14; let q = 0, on = false, s = -1, G, Tr, Rs, Ct, Th, M, V;
    b.beh({
      bind(P) { G = P(gnd); Tr = P(trg); Rs = P(rst); Ct = P(ctl); Th = P(thr); M = P(m); V = P(vcc); },
      cross(a, x) { if (!on) return 1; return q ? Math.min(rise(a[Th] - a[Ct], x[Th] - x[Ct]), rise(a[G] + .65 - a[Rs], x[G] + .65 - x[Rs])) : rise(a[M] - a[Tr], x[M] - x[Tr]); },
      update(x) { const v = x[V] - x[G]; on = v > (on ? 2.2 : 3); if (!on) q = 0; else if (x[Rs] - x[G] < .65) q = 0; else if (x[Tr] < x[M]) q = 1; else if (x[Th] > x[Ct]) q = 0; const n = on ? q : -1; if (n === s) return false; s = n; rh.set(n === 1 ? GH : OFF); dr.I = n === 1 ? 1.25 / GH : 0; rl.set(n === 0 ? 9 : OFF); rd.set(n === 0 ? 9 : OFF); return true; },
    });
    return { heat: 'ic' };
  },
  opamp: (b, p) => {
    const m = OPAMPS[p.val], t = b.p, vp = t[7], vn = t[3]; b.R(vp, vn, 9000);
    for (const [o, n, i] of [[0, 1, 2], [6, 5, 4]]) { const x = b.n(), C = 1e-9; b.ota(t[i], t[n], x, 2 * Math.PI * m.gbw * C, m.sr * C); b.C(x, vn, C); b.R(x, vn, 1e5 / (2 * Math.PI * m.gbw * C)); b.outst(x, t[o], vp, vn, { go: 1 / 40, isrc: m.src, isnk: m.snk, hi: m.hi, lo: m.lo, gc: m.sr * C * 12 }); }
    return { heat: 'ic' };
  },
  lm386: b => {
    const [g1, im, ip, gnd, out, vs, byp, g8] = b.p, e = b.n(), x = b.n(); b.R(im, gnd, 5e4); b.R(ip, gnd, 5e4); b.R(vs, gnd, 2200);
    b.G(gnd, e, ip, e, .2); b.G(gnd, g1, im, g1, .2); b.R(e, g8, 150); b.R(g8, g1, 1350); b.R(vs, byp, 15000); b.R(byp, gnd, 15000);
    b.R(x, gnd, 1000); b.G(gnd, x, byp, gnd, .001); b.G(gnd, x, e, g8, .2); b.C(x, gnd, 5e-10); b.outst(x, out, vs, gnd, { go: 12, isrc: .9, isnk: .9, hi: 1.1, lo: .7, gc: 0 }); return { heat: 'ic' };
  },
  reg5: b => { const [out, gnd, vin] = b.p, x = b.n(); b.R(x, gnd, 1000); b.I(gnd, x, .005); b.outst(x, out, vin, gnd, { go: 3, isrc: .15, isnk: .004, hi: 1.7, lo: 0, gc: 0 }); b.R(vin, gnd, 3000); return { heat: 'reg' }; },
  cd4011: quad((a, b) => a & b ? 0 : 1), cd4001: quad((a, b) => a | b ? 0 : 1), cd4070: quad((a, b) => a ^ b), cd4081: quad((a, b) => a & b), cd4071: quad((a, b) => a | b),
  cd4093: quad((a, b) => a & b ? 0 : 1, { schmitt: true }), cd40106: hex({ schmitt: true }),
  cd4013: (b, p) => { const t = b.p, S = p.state.q = p.state.q || [0, 0], pc = [0, 0]; cmos(b, t[13], t[6], [2, 3, 4, 5, 10, 9, 8, 7].map(i => t[i]), [0, 1, 12, 11].map(i => t[i]), (l, q, first) => { for (let i = 0; i < 2; i++) { const [c, r, d, s] = [l[4 * i], l[4 * i + 1], l[4 * i + 2], l[4 * i + 3]]; if (c && !pc[i] && !first) S[i] = p.dHold ? p.dHold[i] : d; if (r) S[i] = 0; if (s) S[i] = 1; pc[i] = c; q[2 * i] = r && s ? 1 : S[i]; q[2 * i + 1] = r && s ? 1 : 1 - S[i]; } p.dHold = [l[2], l[6]]; }); return {}; },
  cd4017: (b, p) => { const t = b.p, S = p.state; S.n = S.n || 0; let pc = 0; cmos(b, t[15], t[7], [13, 12, 14].map(i => t[i]), [2, 1, 3, 6, 9, 0, 4, 5, 8, 10, 11].map(i => t[i]), (l, q, first) => { const c = l[0] && !l[1] ? 1 : 0; if (c && !pc && !first) S.n = (S.n + 1) % 10; pc = c; if (l[2]) S.n = 0; for (let i = 0; i < 10; i++) q[i] = i === S.n ? 1 : 0; q[10] = S.n < 5 ? 1 : 0; }); return {}; },
  cd4026: (b, p) => { const t = b.p, S = p.state; S.n = S.n || 0; let pc = 0; cmos(b, t[15], t[7], [0, 1, 14, 2].map(i => t[i]), [9, 11, 12, 8, 10, 5, 6, 4, 13, 3].map(i => t[i]), (l, q, first) => { const c = l[0] && !l[1] ? 1 : 0; if (c && !pc && !first) S.n = (S.n + 1) % 10; pc = c; if (l[2]) S.n = 0; for (let i = 0; i < 7; i++) q[i] = l[3] && SEG7[S.n] >> i & 1 ? 1 : 0; q[7] = S.n < 5 ? 1 : 0; q[8] = S.n === 2 ? 0 : 1; q[9] = l[3]; }, { ron: 4500 }); return {}; },
  cd4040: (b, p) => { const t = b.p, S = p.state; S.n = S.n || 0; let pc = 0; cmos(b, t[15], t[7], [9, 10].map(i => t[i]), [8, 6, 5, 4, 2, 1, 3, 12, 11, 13, 14, 0].map(i => t[i]), (l, q) => { if (!l[0] && pc) S.n = (S.n + 1) & 4095; pc = l[0]; if (l[1]) S.n = 0; for (let i = 0; i < 12; i++) q[i] = S.n >> i & 1; }); return {}; },
  um66: b => {
    const [out, vdd, vss] = b.p, d = drive(b, vdd, vss, out, 900); let k = 0, lv = 0, D, S, on = false, end = 0, half = 1; b.R(vdd, vss, 1e5);
    const h = b.beh({ next: undefined, bind(P) { D = P(vdd); S = P(vss); }, update(x, t) {
      const v = x[D] - x[S]; if (v < 1.3) { if (on) { on = false; h.next = undefined; d(-1); return true; } return false; }
      if (!on) { on = true; k = -1; end = t; h.next = t; }
      if (t < h.next - 1e-9) return false;
      if (t >= end - 1e-9) { k = (k + 1) % TUNE.length; end = t + TUNE[k][1] * .16; half = TUNE[k][0] ? .5 / (440 * Math.pow(2, (TUNE[k][0] - 69) / 12)) : 0; }
      if (!half) { h.next = end; d(0); lv = 0; return true; } lv ^= 1; d(lv); h.next = t + half; return true;
    } }); return {};
  },
  mcu: (b, p, host) => {
    const t = b.p, vcc = t[7], gnd = t[3], map = [4, 5, 6, 1, 2, 0]; b.R(vcc, gnd, 1500); let V, G, X, on = false, vm = null, px = null;
    const io = map.map(i => ({ h: b.R(vcc, t[i], i === 0 ? 4e4 : OFF), l: b.R(t[i], gnd, OFF), m: 0, v: 0, per: 0, duty: 0, end: Infinity, nx: Infinity, st: 0 })); let ch = false;
    const apply = q => { ch = true; const hi = q.m === 1 ? q.st : -1; q.h.set(hi === 1 ? 32 : q.m === 2 || (q.m === 0 && q.v) ? 35000 : OFF); q.l.set(hi === 0 ? 28 : OFF); };
    const ok = i => { if (i < 0 || i > 5) throw new Error(`pin ${i} does not exist. Use 0 to 5`); return io[i]; };
    const V_ = i => px[X[i]] - px[G];
    const api = {
      mode: (i, m) => { const q = ok(i); q.m = m; if (m !== 1) { q.per = 0; q.nx = Infinity; } q.st = q.v; apply(q); }, write: (i, v) => { const q = ok(i); q.v = q.st = v; q.per = 0; q.nx = Infinity; apply(q); },
      read: i => { ok(i); return V_(i) > .5 * (px[V] - px[G]) ? 1 : 0; }, aread: i => { ok(i); return Math.max(0, Math.min(1023, Math.floor(V_(i) / (px[V] - px[G]) * 1024))); },
      pwm: (i, d, t) => { const q = ok(i); if (q.m !== 1) q.m = 1; q.v = d > 127 ? 1 : 0; if (d <= 0 || d >= 255) { q.per = 0; q.nx = Infinity; q.st = d ? 1 : 0; apply(q); return; } q.duty = d / 255; q.end = Infinity; if (!q.per || q.per !== .002) { q.per = .002; q.st = 0; q.nx = t; } },
      tone: (i, f, end, t) => { const q = ok(i); if (f <= 0) { q.per = 0; q.nx = Infinity; q.st = 0; apply(q); return; } if (q.m !== 1) q.m = 1; q.duty = .5; q.end = end; if (!q.per) { q.st = 0; q.nx = t; } q.per = 1 / f; },
      log: s => host.log(b.id, s),
    };
    const load = src => { try { vm = new SketchVM(compileSketch(src), api); host.log(b.id, null); } catch (e) { vm = null; host.log(b.id, null); host.log(b.id, e.message + '\n', true); } on = false; };
    const h = b.beh({
      next: undefined, bind(P) { V = P(vcc); G = P(gnd); X = map.map(i => P(t[i])); },
      update(x, tm) {
        px = x; ch = false; const v = x[V] - x[G];
        if (v < (on ? 1.7 : 2)) { if (on) { on = false; for (const q of io) { q.m = q.v = q.st = q.per = 0; q.nx = Infinity; apply(q); } h.next = undefined; } return ch; }
        if (!on) { on = true; if (vm) vm.reset(tm); }
        if (!vm) return false;
        vm.run(tm); let nx = vm.err ? Infinity : Math.max(vm.wake, tm + 1e-9);
        if (vm.wake <= tm) nx = Infinity;
        for (const q of io) if (q.per) { if (tm >= q.end) { q.per = 0; q.nx = Infinity; q.st = 0; apply(q); continue; } if (q.nx <= tm + 1e-9) { q.st ^= 1; q.nx = Math.max(tm, q.nx) + q.per * (q.st ? q.duty : 1 - q.duty); apply(q); } if (q.nx < nx) nx = q.nx; }
        h.next = nx < Infinity ? nx : undefined; return ch;
      },
    });
    load(p.par.code || ''); return { heat: 'ic', set: (k, v) => { if (k === 'code') load(v); } };
  },
};
const this_dead = b => { b.ck.kill = b.ck.kill || []; if (!b.ck.kill.includes(b.id)) b.ck.kill.push(b.id); };

export { DEV, HEAT, Builder, DIODES, LEDS, BJTS, FETS };
