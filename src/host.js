// host.js: runs a circuit in real time. Used inside a Web Worker by the app and directly by the tests.
import { Circuit, hash01 } from './solver.js';
import { DEV, HEAT, Builder } from './devices.js';

const FS = 48000, RING = 1 << 19, SLOW = 1 << 17;

function demoAudio(name) { // built-in sound sources, synthesised so nothing has to be downloaded
  const S = FS, out = new Float32Array(S * (name === 'drums' ? 4 : 8)); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 1073741823.5 - 1;
  const f = m => 440 * Math.pow(2, (m - 69) / 12);
  if (name === 'guitar') { // plucked strings, Karplus-Strong
    const riff = [[0, 40], [.5, 40], [.75, 43], [1.25, 45], [2, 40], [2.5, 43], [2.75, 46], [3, 45], [4, 40], [4.5, 40], [4.75, 43], [5.25, 45], [5.75, 43], [6, 40], [6.05, 47], [6.1, 52]];
    for (const [t, m] of riff) { const N = Math.round(S / f(m + 12)), b = Float32Array.from({ length: N }, rnd); let k = 0, l = 0; const s = Math.floor(t * S); for (let i = 0; i < S * 1.6 && s + i < out.length; i++) { const v = b[k]; const n = (k + 1) % N; b[k] = .4985 * (v + b[n]); k = n; l += (v - l) * .45; out[s + i] += l * .7; } }
  } else if (name === 'drums') {
    const hit = (t, fn, len) => { const s = Math.floor(t * S); for (let i = 0; i < len * S && s + i < out.length; i++) out[s + i] += fn(i / S); };
    for (let b = 0; b < 8; b++) { const t = b * .5; if (b % 2 === 0 || b === 5) hit(t, x => Math.sin(2 * Math.PI * (50 * x + 9 * (1 - Math.exp(-x * 30)))) * Math.exp(-x * 9), .4); if (b % 4 === 2) hit(t, x => (rnd() * .5 + .4 * Math.sin(1200 * x)) * Math.exp(-x * 18), .3); for (const o of [0, .25]) hit(t + o, x => rnd() * .25 * Math.exp(-x * 70), .08); }
  } else { // a small two-voice tune
    const mel = [[69, 1], [72, 1], [76, 1], [81, 1], [80, 2], [76, 2], [77, 1], [76, 1], [74, 1], [72, 1], [71, 2], [68, 2]], bass = [45, 52, 50, 40]; let t = 0;
    for (const [m, d] of mel) { const s = Math.floor(t * S); for (let i = 0; i < d * .5 * S; i++) { const x = i / S, e = Math.min(1, x * 200) * Math.exp(-x * 3.5); out[s + i] += e * .42 * (Math.sin(6.2832 * f(m) * x) + .35 * Math.sin(12.566 * f(m) * x) + .15 * Math.sin(25.13 * f(m) * x)); } t += d * .5; }
    for (let k = 0; k < 16; k++) { const s = Math.floor(k * .5 * S), m = bass[k >> 2]; for (let i = 0; i < .45 * S && s + i < out.length; i++) { const x = i / S; out[s + i] += .4 * Math.exp(-x * 4) * Math.sin(6.2832 * f(m) * x + 1.5 * Math.exp(-x * 8) * Math.sin(6.2832 * f(m) * x)); } }
  }
  let pk = 0; for (const v of out) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < out.length; i++) out[i] /= pk || 1;
  return out;
}

class Host {
  constructor() {
    this.os = 4; this.ck = null; this.parts = []; this.devs = []; this.dead = new Set(); this.speed = 1; this.sources = {}; this.logs = [];
    this.ring = [0, 1, 2, 3].map(() => new Float32Array(RING)); this.slow = [0, 1, 2, 3].map(() => new Float32Array(SLOW)); this.rp = 0; this.sp = 0; this.ringFs = FS * this.os;
    this.probes = [-1, -1, -1, -1]; this.heat = new Map(); this.states = new Map(); this.env = 0; this.frac = 0; this.scopeCfg = null; this.events = []; this.design();
  }
  design() { const n = this.os * 12; this.fir = new Float64Array(n); let s = 0; for (let i = 0; i < n; i++) { const x = i - (n - 1) / 2, fc = .42 / this.os, w = .5 - .5 * Math.cos(2 * Math.PI * (i + .5) / n); this.fir[i] = (Math.abs(x) < 1e-9 ? 2 * fc : Math.sin(2 * Math.PI * fc * x) / (Math.PI * x)) * w; s += this.fir[i]; } for (let i = 0; i < n; i++) this.fir[i] /= s; this.hist = new Float64Array(n); this.hp = 0; }
  feed(d) { // live sound from the computer's microphone, through a short queue
    const q = this.live || (this.live = { b: new Float32Array(32768), w: 0, r: 0 }); for (let i = 0; i < d.length; i++) q.b[q.w++ & 32767] = d[i]; if (q.w - q.r > 7200) q.r = q.w - 2400;
  }
  setOS(n) { this.os = n; this.ringFs = FS * n; this.rp = this.sp = 0; this.design(); }
  audioSource(n) { return this.sources[n] || (this.sources[n] = demoAudio(n)); }
  log(id, s, bad) { this.logs.push([id, s, !!bad]); }

  load(net) { // net: { parts: [{id,type,val,par,nets}], n: highest net number }. Net 0 is ground.
    const old = this.ck, keep = new Map(), volts = new Map();
    if (old) { for (const l of [old.c, old.l, old.k]) for (const e of l) keep.set(e.key, e); this.parts.forEach((p, i) => p.nets.forEach((_, j) => volts.set(p.id + '.' + j, old.vt(this.t0[i] + j)))); }
    const ck = new Circuit(net.n); ck.t = old ? old.t : 0; this.parts = net.parts; this.net = net; this.t0 = []; this.devs = [];
    net.parts.forEach((p, i) => {
      const b = new Builder(ck, i, p); this.t0.push(b.t0);
      if (!this.states.has(p.id + p.type)) this.states.set(p.id + p.type, {}); p.state = this.states.get(p.id + p.type); p.par = p.par || {};
      p.tol = s => net.ideal ? 1 : 1 + s * (2 * hash01(p.id + p.type) - 1);
      const d = this.dead.has(p.id) ? {} : DEV[p.type](b, p, this) || {}; d.b = b; this.devs.push(d);
    });
    ck.finalize();
    for (const l of [ck.c, ck.l]) for (const e of l) { const o = keep.get(e.key); if (o) { e.v = o.v; e.i = o.i; } }
    for (const e of ck.k) { const o = keep.get(e.key); if (o) { e.i1 = o.i1; e.i2 = o.i2; e.v1 = o.v1; e.v2 = o.v2; } }
    net.parts.forEach((p, i) => p.nets.forEach((n, j) => { const v = volts.get(p.id + '.' + j); if (v !== undefined && n) ck.x[ck.perm[n]] = v; }));
    this.ck = ck; this.cur = new Float64Array(ck.terms.length); this.curA = new Float64Array(ck.terms.length); this.pw = new Float64Array(net.parts.length);
    this.vA = new Float64Array(net.n + 1); this.vLo = new Float64Array(net.n + 1); this.vHi = new Float64Array(net.n + 1);
    this.extOff = []; let k = 0; for (const d of this.devs) { this.extOff.push(k); k += d.ext || 0; } this.ext = new Float64Array(k); this.extA = this.devs.map((d, i) => this.ext.subarray(this.extOff[i], this.extOff[i] + (d.ext || 0)));
    this.aud = this.devs.filter(d => d.audio); this.ticks = this.devs.filter(d => d.tick); this.vtf = t => ck.vt(t); this.nS = 0;
    this.index = new Map(net.parts.map((p, i) => [p.id, i]));
    for (const id of this.heat.keys()) if (!this.index.has(id)) this.heat.delete(id);
    for (const id of [...this.dead]) if (!this.index.has(id) && !net.idle?.includes(id)) this.dead.delete(id); // a burned part that is only disabled stays burned
  }
  param(id, k, v) { const i = this.index?.get(id); if (i === undefined) return; this.parts[i].par[k] = typeof v === 'object' ? undefined : v; if (this.devs[i].set) this.devs[i].set(k, v); }
  replace(id) { if (id) this.dead.delete(id); else this.dead.clear(); if (id) this.heat.delete(id); else this.heat.clear(); if (this.net) this.load(this.net); }
  wipe() { for (const r of this.ring) r.fill(0); for (const r of this.slow) r.fill(0); this.rp = this.sp = 0; } // forget the scope's history
  resetPower() { this.ck = null; this.states.clear(); this.heat.clear(); if (this.net) this.load(this.net); }

  // Produce n audio samples, advancing n/FS seconds of circuit time (scaled by speed)
  run(n, out) {
    const ck = this.ck, os = this.os, H = 1 / (FS * os), fir = this.fir, L = fir.length, hist = this.hist;
    if (!ck) { if (out) out.fill(0); return; }
    if (this.fresh) { this.curA.fill(0); this.pw.fill(0); this.vA.fill(0); this.ext.fill(0); this.vLo.fill(1e9); this.vHi.fill(-1e9); this.nS = 0; this.fresh = false; }
    const every = this.speed < 1 ? Math.max(1, Math.round(os * 8 * this.speed)) : os * 8; const pr = this.probes.map(p => p >= 0 && p <= this.net.n ? ck.perm[p] : -1), r = this.ring, sl = this.slow;
    const lq = this.live;
    for (let i = 0; i < n; i++) {
      if (lq) this.mic = lq.r < lq.w ? lq.b[lq.r++ & 32767] : this.mic * .99;
      let steps = os; if (this.speed < 1) { this.frac += os * this.speed; steps = Math.floor(this.frac); this.frac -= steps; }
      for (let s = 0; s < steps; s++) {
        for (const d of this.ticks) d.tick(H, ck.x);
        ck.advance(H);
        const k = this.rp & (RING - 1); for (let c = 0; c < 4; c++) if (pr[c] >= 0) r[c][k] = ck.x[pr[c]];
        if ((this.rp & 15) === 0) { const j = this.sp & (SLOW - 1); for (let c = 0; c < 4; c++) if (pr[c] >= 0) sl[c][j] = ck.x[pr[c]]; this.sp++; }
        this.rp++;
        let a = 0; for (const d of this.aud) a += d.audio(H); hist[this.hp] = a; this.hp = (this.hp + 1) % L;
        if (this.rp % every === 0) this.sample(H * every);
      }
      if (out) {
        if (this.speed < 1) { out[i] = 0; continue; }
        let y = 0, q = this.hp; for (let j = 0; j < L; j++) { y += fir[j] * hist[q]; if (++q === L) q = 0; }
        if (!(Math.abs(y) < 50)) y = 0;
        const e = Math.abs(y); this.env += (e - this.env) * (e > this.env ? .01 : .00006); // gentle levelling so quiet circuits stay audible
        y *= .42 / Math.pow(this.env + .012, .5); this.dc = (this.dc || 0) + (y - (this.dc || 0)) * .002; y -= this.dc;
        out[i] = Math.tanh(y * .8);
      }
    }
  }
  sample(dt) {
    const ck = this.ck, cur = this.cur, x = ck.x, perm = ck.perm; cur.fill(0); ck.currents(cur); this.nS++;
    for (let i = 0; i < cur.length; i++) { const c = cur[i]; if (c === c) { this.curA[i] += c; const p = ck.partOf[i]; if (i - this.t0[p] < this.parts[p].nets.length) this.pw[p] += c * x[perm[ck.terms[i]]]; } }
    for (let n = 1; n < this.vA.length; n++) { const v = x[perm[n]]; this.vA[n] += v; if (v < this.vLo[n]) this.vLo[n] = v; if (v > this.vHi[n]) this.vHi[n] = v; }
    this.devs.forEach((d, i) => { if (d.sample) d.sample(this.extA[i], this.vtf, dt); });
  }

  frame(dt) { // summary for the interface since the last frame
    const ck = this.ck; if (!ck) return null; const n = Math.max(1, this.nS), v = new Float32Array(this.net.n + 1), lo = new Float32Array(v.length), hi = new Float32Array(v.length); this.events = [];
    if (this.nS) for (let i = 1; i < v.length; i++) { v[i] = this.vA[i] / n; lo[i] = this.vLo[i]; hi[i] = this.vHi[i]; } else for (let i = 1; i < v.length; i++) v[i] = lo[i] = hi[i] = ck.x[ck.perm[i]];
    const pins = [], temp = new Float32Array(this.parts.length), power = new Float32Array(this.parts.length); let bad = false;
    this.parts.forEach((p, i) => {
      for (let j = 0; j < p.nets.length; j++) pins.push(this.curA[this.t0[i] + j] / n);
      const d = this.devs[i], P = this.pw[i] / n; power[i] = P; if (this.dead.has(p.id) || !this.nS) return;
      const kill = why => { this.dead.add(p.id); this.events.push({ id: p.id, why }); bad = true; }, vv = v[p.nets[0]] - v[p.nets[1]] || 0, H = HEAT[d.heat]; let T = this.heat.get(p.id) || 0;
      if (H) { const tgt = Math.max(0, P) * H[0], sdt = dt * Math.min(1, this.speed); T += (tgt - T) * (1 - Math.exp(-sdt / H[2])); this.heat.set(p.id, T); temp[i] = T / H[1]; if (T > H[1]) return kill(p.type === 'led' ? 'Too much current. An LED needs a resistor in series.' : `Overheated at ${P.toFixed(1)} W.`); }
      if (p.type === 'ecap') { const max = p.val >= 4.6e-4 ? 16 : 25; let c = this.heat.get(p.id) || 0; c += vv < -1.2 ? dt : vv > max * 1.25 ? dt : -dt; c = Math.max(0, c); this.heat.set(p.id, c); temp[i] = c / 1.2; if (c > 1.2) return kill(vv < 0 ? 'Electrolytic capacitor connected backwards.' : 'Voltage above the capacitor rating.'); }
      const sup = SUPPLY[p.type]; if (sup) { const s = v[p.nets[sup[0]]] - v[p.nets[sup[1]]]; if (s > sup[2]) return kill(`Supply voltage too high: ${s.toFixed(1)} V, and this chip's limit is ${sup[2]} V.`); if (s < -1.5) return kill('Power pins connected backwards.'); }
      if (p.type === 'bat' && -pins[pins.length - p.nets.length] > 1.5) this.events.push({ id: p.id, why: 'short', soft: true });
    });
    for (const id of ck.kill || []) if (!this.dead.has(id)) { this.dead.add(id); this.events.push({ id, why: 'The filament burned out.' }); bad = true; }
    const ext = new Float32Array(this.ext.length); this.devs.forEach((d, i) => { const e = this.extA[i]; for (let j = 0; j < e.length; j++) ext[this.extOff[i] + j] = e[j] / n; if (d.out) { const o = {}; d.out(o); for (const j in o) ext[this.extOff[i] + +j] = o[j]; } });
    this.fresh = true; const f = { v, lo, hi, pins: Float32Array.from(pins), ext, temp, power, dead: [...this.dead], events: this.events, t: ck.t, logs: this.logs }; this.logs = [];
    if (bad) this.load(this.net);
    return f;
  }

  scope(c) { // c: { span seconds, trig channel, edge, cols, mode }
    const fast = c.span < 1.2, buf = fast ? this.ring : this.slow, size = fast ? RING : SLOW, fs = fast ? FS * this.os : FS * this.os / 16, head = fast ? this.rp : this.sp;
    const N = Math.max(8, Math.floor(c.span * fs)), look = Math.min(size - 2, Math.floor(N * (fast ? 2.2 : 1)) + (fast ? Math.floor(fs * .06) : 0)), at = i => (head - look + i) & (size - 1), avail = Math.min(head, look), first = look - avail;
    let start = look - N, trigd = false, level = 0; const tb = buf[c.trig]; const st = [];
    for (let ch = 0; ch < 4; ch++) { if (this.probes[ch] < 0) { st.push(null); continue; } let lo = 1e9, hi = -1e9; const b = buf[ch], a = Math.max(first, look - Math.max(N, Math.floor(look * .8))); for (let i = a; i < look; i++) { const v = b[at(i)]; if (v < lo) lo = v; if (v > hi) hi = v; } st.push({ lo, hi }); }
    const s = st[c.trig]; if (s && s.hi - s.lo > .004) { level = (s.hi + s.lo) / 2; const hy = (s.hi - s.lo) * .08; let armed = false; const e = c.edge === 'fall' ? -1 : 1; if (fast) for (let i = look - N; i > first + 1; i--) { const v = e * (tb[at(i)] - level), u = e * (tb[at(i - 1)] - level); if (armed && v >= 0 && u < 0) { let ok = false; for (let k = i - 1; k > Math.max(first, i - N); k--) { const w = e * (tb[at(k)] - level); if (w < -hy) { ok = true; break; } if (w > 0) break; } if (ok) { start = i; trigd = true; break; } } if (!armed) armed = true; } }
    if (!trigd) start = look - N;
    const cols = c.cols || 480, tr = [];
    for (let ch = 0; ch < 4; ch++) {
      const S = st[ch]; if (!S) { tr.push(null); continue; } const b = buf[ch], y = new Float32Array(cols * 2);
      for (let k = 0; k < cols; k++) { const a = start + k * N / cols, z = start + (k + 1) * N / cols; let lo = 1e9, hi = -1e9; if (z - a < 1) { const i = Math.floor(a), f = a - i, v = i < first ? 0 : b[at(i)] * (1 - f) + b[at(Math.min(look - 1, i + 1))] * f; lo = hi = v; } else for (let i = Math.floor(a); i < z; i++) { const v = i < first ? 0 : b[at(i)]; if (v < lo) lo = v; if (v > hi) hi = v; } y[2 * k] = lo; y[2 * k + 1] = hi; }
      // frequency from hysteresis crossings over everything we have
      let ma = 0, md = 0; for (let i = first; i < look; i++) ma += b[at(i)]; ma /= avail || 1; for (let i = first; i < look; i++) md += Math.abs(b[at(i)] - ma); md /= avail || 1; const mid = ma, hy = Math.min(md * .5, (S.hi - S.lo) * .15); let n = 0, t0 = 0, t1 = 0, stt = 0, sum = 0, sq = 0, cnt = 0, up = 0;
      for (let i = first; i < look; i++) { const v = b[at(i)]; if (i >= start && i < start + N) { sum += v; sq += v * v; cnt++; if (v > (S.lo + S.hi) / 2) up++; } if (stt <= 0 && v > mid + hy) { if (stt < 0) { if (!n) t0 = i; t1 = i; n++; } stt = 1; } else if (stt >= 0 && v < mid - hy) stt = -1; }
      S.freq = n > 1 && S.hi - S.lo > .004 ? (n - 1) * fs / (t1 - t0) : 0; S.mean = cnt ? sum / cnt : 0; S.rms = cnt ? Math.sqrt(sq / cnt) : 0; S.duty = cnt ? up / cnt : 0; tr.push({ y, ...S });
    }
    return { tr, trigd, level, span: c.span };
  }
  spectrum(ch) { const N = 4096, o = new Float32Array(N), d = this.os; if (this.probes[ch] < 0 || this.rp < N * d) return null; for (let i = 0; i < N; i++) { let s = 0; for (let k = 0; k < d; k++) s += this.ring[ch][(this.rp - (N - i) * d + k) & (RING - 1)]; o[i] = s / d; } return o; }
}
// supply pin, ground pin, absolute maximum
const SUPPLY = { ne555: [7, 0, 18], opamp: [7, 3, 32], lm386: [5, 3, 15], mcu: [7, 3, 6], um66: [1, 2, 5], reg5: [2, 1, 35], ...Object.fromEntries(['cd4011', 'cd4001', 'cd4070', 'cd4081', 'cd4071', 'cd4093', 'cd40106', 'cd4013'].map(k => [k, [13, 6, 18]])), ...Object.fromEntries(['cd4017', 'cd4026', 'cd4040'].map(k => [k, [15, 7, 18]])) };

export { Host, FS, demoAudio };
