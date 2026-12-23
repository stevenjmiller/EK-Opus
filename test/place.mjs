import { LESSONS, buildLesson } from '../src/lessons.js'; import { extract, inspect } from '../src/board.js';
let bad = 0; for (const L of LESSONS) { try { const t = performance.now(), p = buildLesson(L), n = extract(p), w = inspect(p, n); console.log('ok  ', L.id.padEnd(12), `${p.length} parts, ${n.n} nets, ${(performance.now() - t).toFixed(0)} ms`, w.length ? '\n      ' + w.map(x => x.text).join('\n      ') : ''); } catch (e) { bad++; console.log('FAIL', e.message); } }
console.log(LESSONS.length, 'lessons,', bad, 'bad');
