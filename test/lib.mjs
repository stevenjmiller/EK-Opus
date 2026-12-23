import { Host, FS } from '../src/host.js';
export { FS };
// rig([['V1','bat',9,'vcc','0'], ...]) -> helper around Host with named nets
export function rig(list, o = {}) {
  const names = new Map([['0', 0]]); const N = s => { if (!names.has(s)) names.set(s, names.size); return names.get(s); };
  const parts = list.map(([id, type, val, ...rest]) => { const par = typeof rest.at(-1) === 'object' ? rest.pop() : {}; return { id, type, val, par, nets: rest.map(r => N(String(r))) }; });
  const h = new Host(); h.load({ parts, n: names.size - 1, ideal: o.ideal ?? true });
  const api = {
    h, run(sec, out) { const n = Math.round(sec * FS); let left = n, last = null; while (left > 0) { const k = Math.min(800, left); const buf = new Float32Array(k); h.run(k, buf); if (out) out.push(buf); last = h.frame(k / FS); left -= k; if (last.dead.length) api.dead = last.dead; } api.last = last; return last; },
    v: (n) => h.ck.x[h.ck.perm[N(n)]], avg: n => api.last.v[N(n)], lo: n => api.last.lo[N(n)], hi: n => api.last.hi[N(n)],
    probe(...ns) { h.probes = [0, 1, 2, 3].map(i => ns[i] ? N(ns[i]) : -1); }, meas(span = .2) { return h.scope({ span, trig: 0, edge: 'rise', cols: 100 }).tr; },
    cur(id, pin = 0) { const i = h.index.get(id); let k = 0; for (let j = 0; j < i; j++) k += h.parts[j].nets.length; return api.last.pins[k + pin]; }, ext(id, j = 0) { return api.last.ext[h.extOff[h.index.get(id)] + j]; },
  };
  return api;
}
let fails = 0; export const near = (name, got, want, tol) => { const ok = Math.abs(got - want) <= Math.abs(want) * tol + 1e-9; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${(+got).toPrecision(5)} (expected ${(+want).toPrecision(5)} within ${tol * 100}%)`); };
export const yes = (name, c, info = '') => { if (!c) fails++; console.log(`${c ? 'ok  ' : 'FAIL'} ${name} ${info}`); };
export const done = () => { console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0); };
