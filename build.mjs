// build.mjs: packs everything into one self-contained HTML file. Usage: node build.mjs
import fs from 'node:fs';
const rd = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const names = s => s.split(',').map(x => x.trim()).filter(Boolean).map(x => { const m = x.split(/\s+as\s+/); return [m[0], m[1] || m[0]]; });
const safe = s => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

function three() {
  let core = rd('vendor/three.core.min.js'), mod = rd('vendor/three.module.min.js'); const ret = list => '{' + list.map(([l, x]) => `${x}:${l}`).join(',') + '}';
  core = core.replace(/export\{([^}]*)\};?\s*$/, (_, l) => `return${ret(names(l))}`);
  mod = mod.replace(/import\{([^}]*)\}from"\.\/three\.core\.min\.js";?/g, (_, l) => `const{${names(l).map(([a, b]) => `${a}:${b}`).join(",")}}=__core;`).replace(/export\{([^}]*)\}from"\.\/three\.core\.min\.js";?/g, '').replace(/export\{([^}]*)\};?\s*$/, (_, l) => `return Object.assign({},__core,${ret(names(l))})`);
  if (/\bexport\s*\{|\bimport\s*\{/.test(core + mod)) throw new Error('three.js transform missed an import or export');
  return `const THREE=(()=>{const __core=(()=>{${core}})();${mod}})();`;
}
// Wrap a source module in a function and hand its exports over by name
function wrap(file) {
  let s = rd('src/' + file), out = []; const id = f => 'M_' + f.replace(/\W/g, '_');
  s = s.replace(/^import \* as THREE from 'three';\n/m, '').replace(/^import \{([^}]*)\} from '\.\/([\w.]+)';.*\n/gm, (_, l, f) => `const { ${names(l).map(([a, b]) => a === b ? a : `${a}: ${b}`).join(', ')} } = ${id(f)};\n`);
  s = s.replace(/^export \{([^}]*)\};?\s*$/gm, (_, l) => { out = names(l); return ''; }); if (/^(import|export) /m.test(s)) throw new Error('unhandled import/export in ' + file);
  return `const ${id(file)} = (() => {\n${s}\nreturn { ${out.map(([a, b]) => a === b ? a : `${b}: ${a}`).join(', ')} };\n})();\n`;
}
const engine = `var KitEngine=(()=>{'use strict';\n${['solver.js', 'sketch.js', 'devices.js', 'host.js', 'runner.js'].map(wrap).join('')}return{...M_runner_js,...M_host_js,...M_sketch_js};})();if(typeof document==='undefined')KitEngine.serve();`;
const app = `(()=>{'use strict';\n${['board.js', 'lessons.js', 'models.js', 'stage.js', 'sim.js', 'diagrams.js', 'schematic.js', 'scope.js', 'app.js'].map(wrap).join('')}})();`;
let html = rd('src/index.html'); const put = (k, v) => { if (!html.includes(k)) throw new Error('template is missing ' + k); html = html.replace(k, () => v); };
put('/*STYLE*/', rd('src/style.css')); put('/*ENGINE*/', safe(engine)); put('/*THREE*/', safe(three())); put('/*APP*/', safe(app));
fs.writeFileSync(new URL('electronics-kit.html', import.meta.url), html); console.log(`electronics-kit.html ${(html.length / 1024).toFixed(0)} KB`);
