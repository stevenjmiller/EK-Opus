// spot-check claims made in the book's "try this" lines
import { Host } from '../src/host.js'; import { LESSONS, buildLesson } from '../src/lessons.js'; import { extract } from '../src/board.js';
const go = (id, f, s = 1) => { const P = buildLesson(LESSONS.find(l => l.id === id)); f?.(P); const n = extract(P), h = new Host(); h.load(n); h.probes = [n.of(LESSONS.find(l => l.id === id).probes[0]), -1, -1, -1]; let dead = []; for (let i = 0; i < s * 50; i++) { h.run(960, null); const q = h.frame(.02); if (q.dead.length) dead = q.dead; } return { ...h.scope({ span: .05, trig: 0, edge: 'rise', cols: 9 }).tr[0], dead }; };
let r = go('sine', P => { P.find(p => p.id === 'R4').val = 1000; }, 1.5); console.log('sine with 1k load, Vpp', (r.hi - r.lo).toFixed(3));
r = go('joule', P => { P.splice(P.findIndex(p => p.id === 'D1'), 1); }, .4); console.log('joule thief without LED peaks at', r.hi.toFixed(1), 'V', r.dead);
r = go('motor', P => { P.splice(P.findIndex(p => p.id === 'D3'), 1); }, 3); console.log('motor without flyback diode peaks at', r.hi.toFixed(1), 'V, dead:', r.dead);
