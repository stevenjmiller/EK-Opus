// runner.js: keeps a Host running in step with the clock. Lives in a Web Worker, or on the page if workers are blocked.
import { Host, FS } from './host.js';

class Runner {
  constructor(post) { this.h = new Host(); this.post = post; this.last = 0; this.owe = 0; this.adj = 0; this.load = 0; this.lag = 1; this.seq = 0; this.chunks = []; this.ft = 0; this.cfg = null; this.st = 0; this.spec = -1; this.calm = 0; }
  msg(m) {
    const h = this.h;
    if (m.k === 'load') { this.seq = m.seq; h.load(m.net); h.probes = m.probes; this.dirty = 2; this.post({ k: 'loaded', seq: m.seq, off: h.extOff }); }
    else if (m.k === 'param') { h.param(m.id, m.key, m.v); this.dirty = 1; }
    else if (m.k === 'replace') { h.replace(m.id); this.dirty = 2; }
    else if (m.k === 'wipe') { h.wipe(); this.dirty = 2; }
    else if (m.k === 'reset') { h.resetPower(); this.dirty = 2; }
    else if (m.k === 'probes') h.probes = m.p; else if (m.k === 'speed') { h.speed = m.v; h.frac = 0; }
    else if (m.k === 'scope') { this.cfg = m.cfg; this.st = 0; } else if (m.k === 'source') h.sources[m.name] = m.data;
    else if (m.k === 'feed') h.feed(m.data);
    else if (m.k === 'lead') this.adj = m.v < 0 ? 0 : Math.max(-.02, Math.min(.02, (.075 - m.v) * .25));
  }
  tick(now) {
    const h = this.h, dt = Math.min(.1, (now - this.last) / 1000); this.last = now; if (!h.ck) return;
    this.owe += dt * FS * (1 + this.adj); let n = Math.floor(this.owe); if (n < 64) return; const cap = FS * .05; if (n > cap) { n = cap; this.owe = cap; } this.owe -= n;
    const out = new Float32Array(n), a = performance.now(); h.run(n, out); const used = (performance.now() - a) / 1000 / (n / FS); this.load += (used - this.load) * .06; this.lag += (Math.min(1, n / FS / Math.max(dt, .001)) - this.lag) * .05;
    if (h.speed === 1) { // trade fine time steps for speed when the computer cannot keep up
      if (this.load > .8 && h.os > 1) { h.setOS(h.os / 2); this.load *= .5; this.calm = 0; } else if (h.os < 4 && this.load < .28) { if (++this.calm > 400) { h.setOS(h.os * 2); this.load *= 2; this.calm = 0; } } else this.calm = 0;
    }
    this.chunks.push(out); this.ft += dt;
    if (now - this.st < 15) return; this.st = now;
    if (h.speed < 1 && !h.nS && !this.dirty) { this.chunks = []; return; }
    const f = h.frame(this.ft); this.ft = 0; if (this.dirty) this.dirty--; let N = 0; for (const c of this.chunks) N += c.length; const audio = new Float32Array(N); N = 0; for (const c of this.chunks) { audio.set(c, N); N += c.length; } this.chunks = [];
    const m = { k: 'f', seq: this.seq, f, audio: h.speed === 1 ? audio : null, load: this.load, os: h.os, lag: this.lag };
    if (f.events.some(e => !e.soft)) m.off = h.extOff;
    if (this.cfg && now - (this.sc || 0) > 30) { this.sc = now; if (this.cfg.spec) m.spec = [0, 1, 2, 3].map(c => h.spectrum(c)); else m.scope = h.scope(this.cfg); }
    this.post(m, [f.v.buffer, f.lo.buffer, f.hi.buffer, f.pins.buffer, f.ext.buffer, f.temp.buffer, f.power.buffer, audio.buffer]);
  }
}
function serve() { const r = new Runner((m, t) => postMessage(m, t || [])); onmessage = e => r.msg(e.data); setInterval(() => r.tick(performance.now()), 8); postMessage({ k: 'ready' }); }
export { Runner, serve };
