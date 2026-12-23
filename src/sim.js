// sim.js: talks to the circuit engine (in a worker when possible) and plays what it produces.
class Sim {
  constructor(on) { this.on = on; this.seq = 0; this.q = []; this.ready = false; this.vol = .7; this.next = 0; this.sources = new Set(['tune', 'guitar', 'drums', 'mic']); this.boot(); }
  boot() {
    let done = false; const local = () => { if (done) return; done = true; this.w = null; const r = this.local = new KitEngine.Runner(m => this.recv(m)); this.ready = true; for (const m of this.q) r.msg(m); this.q = []; setInterval(() => r.tick(performance.now()), 12); };
    try {
      const w = this.w = new Worker(URL.createObjectURL(new Blob([document.getElementById('engine').textContent], { type: 'text/javascript' })));
      w.onerror = e => { if (!this.ready) { w.terminate(); local(); } else console.error('engine', e.message, e.lineno); };
      w.onmessage = e => { if (e.data.k === 'ready') { if (done) return; done = true; this.ready = true; for (const m of this.q) w.postMessage(m); this.q = []; } else this.recv(e.data); }; setTimeout(() => { if (!done) { w.terminate(); local(); } }, 4000);
    } catch { local(); }
  }
  send(m, t) { if (!this.ready) this.q.push(m); else if (this.w) this.w.postMessage(m, t || []); else this.local.msg(m); }
  recv(m) { if (m.k === 'f' && m.audio) this.play(m.audio); this.on(m); }
  load(net, probes) { this.send({ k: 'load', seq: ++this.seq, net, probes }); return this.seq; }
  param(id, key, v) { this.send({ k: 'param', id, key, v }); }

  // ---- sound
  wake() { // must be called from a click or key press
    if (!this.ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { this.ac = new C({ sampleRate: 48000, latencyHint: 'interactive' }); } catch { this.ac = new C(); } this.gain = this.ac.createGain(); this.gain.gain.value = this.vol ** 2 * 1.4; this.gain.connect(this.ac.destination); }
    if (this.ac.state === 'suspended') this.ac.resume().catch(() => {});
  }
  volume(v) { this.vol = v; if (this.gain) this.gain.gain.setTargetAtTime(v ** 2 * 1.4, this.ac.currentTime, .02); }
  play(d) {
    const ac = this.ac; if (!ac || ac.state !== 'running' || !d.length) { this.next = 0; return; } const now = ac.currentTime; let lead = this.next - now;
    if (lead < .004) { this.next = now + .07; lead = .07; } else if (lead > .3) return; const b = ac.createBuffer(1, d.length, 48000); b.copyToChannel(d, 0); const s = ac.createBufferSource(); s.buffer = b; s.connect(this.gain); s.start(this.next); this.next += d.length / 48000;
    if ((this.n = (this.n || 0) + 1) % 8 === 0) this.send({ k: 'lead', v: lead });
  }
  pop() { const ac = this.ac; if (!ac || ac.state !== 'running') return; const n = ac.sampleRate * .35, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) { const t = i / ac.sampleRate; d[i] = (Math.random() * 2 - 1) * (Math.exp(-t * 60) + .18 * Math.exp(-t * 9)) * .8; } const s = ac.createBufferSource(); s.buffer = b; s.connect(this.gain); s.start(); }
  click(up) { const ac = this.ac; if (!ac || ac.state !== 'running') return; const n = Math.floor(ac.sampleRate * .02), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) { const t = i / ac.sampleRate; d[i] = Math.sin(2 * Math.PI * (up ? 1500 : 950) * t) * Math.exp(-t * 420) * .12; } const s = ac.createBufferSource(); s.buffer = b; s.connect(this.gain); s.start(); }
  async addFile(name, file) { this.wake(); const a = await this.ac.decodeAudioData(await file.arrayBuffer()), n = Math.min(Math.round(a.duration * 48000), 48000 * 240), o = new OfflineAudioContext(1, n, 48000), s = o.createBufferSource(); s.buffer = a; s.connect(o.destination); s.start(); const d = (await o.startRendering()).getChannelData(0).slice(); let pk = 0; for (const v of d) pk = Math.max(pk, Math.abs(v)); if (pk) for (let i = 0; i < d.length; i++) d[i] /= pk; this.sources.add(name); this.send({ k: 'source', name, data: d }); }
  micAllowed() { try { const p = document.permissionsPolicy || document.featurePolicy; return !!navigator.mediaDevices?.getUserMedia && (!p || p.allowsFeature('microphone')); } catch { return false; } }
  async micOn() { this.wake(); if (this.ms) return; this.ms = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); const s = this.ac.createMediaStreamSource(this.ms), p = this.ac.createScriptProcessor(1024, 1, 1), z = this.ac.createGain(); z.gain.value = 0; p.onaudioprocess = e => this.send({ k: 'feed', data: e.inputBuffer.getChannelData(0).slice() }); s.connect(p); p.connect(z); z.connect(this.ac.destination); this.mp = [s, p, z]; }
  micOff() { if (!this.ms) return; this.ms.getTracks().forEach(t => t.stop()); this.mp.forEach(n => n.disconnect()); this.ms = null; this.send({ k: 'feed', data: new Float32Array(1) }); }
}
export { Sim };
