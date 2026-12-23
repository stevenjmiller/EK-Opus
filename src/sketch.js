// sketch.js: compiles a useful subset of Arduino C++ to bytecode and runs it in simulated time,
// so the kit's programmable chip works without eval and can be paused at any delay().

const KW = new Set(['if', 'else', 'while', 'for', 'do', 'return', 'break', 'continue', 'switch', 'case', 'default', 'const', 'static', 'unsigned', 'volatile']);
const TYPES = new Set(['int', 'long', 'float', 'double', 'bool', 'boolean', 'byte', 'char', 'void', 'word', 'uint8_t', 'int8_t', 'uint16_t', 'int16_t', 'uint32_t', 'int32_t', 'unsigned', 'const', 'static', 'volatile', 'short']);
const COERCE = {
  i16: v => (v << 16) >> 16, u16: v => v & 0xffff, u8: v => v & 255, i8: v => (v << 24) >> 24, i32: v => v | 0, u32: v => v >>> 0, f: v => Math.fround(v), b: v => v ? 1 : 0,
};
// name: [argument count (min), returns float?]
const NATIVE = {
  pinMode: [2], digitalWrite: [2], digitalRead: [1], analogRead: [1], analogWrite: [2], delay: [1], delayMicroseconds: [1], millis: [0], micros: [0],
  tone: [2], noTone: [1], random: [1], randomSeed: [1], map: [5], constrain: [3], min: [2], max: [2], abs: [1], sin: [1, 1], cos: [1, 1], pow: [2, 1], sqrt: [1, 1],
  bitRead: [2], print: [1], println: [0], begin: [1],
};
const CONSTS = { HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, true: 1, false: 0, A1: 2, A2: 4, A3: 3, PB0: 0, PB1: 1, PB2: 2, PB3: 3, PB4: 4, LED_BUILTIN: 1 };

function lexSketch(src) {
  const defs = {}, toks = [];
  let line = 1, i = 0; const n = src.length;
  const err = m => { throw new Error(`Line ${line}: ${m}`); };
  const re = /(\d+\.\d*f?|\.\d+f?|0x[0-9a-fA-F]+|0b[01]+|\d+)[uUlL]*|([A-Za-z_]\w*)|"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\]|\\.))'|(<<=|>>=|\+\+|--|&&|\|\||==|!=|<=|>=|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|<<|>>|[-+*\/%=<>!&|^~?:;,.(){}\[\]])/y;
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i); if (e < 0) err('comment never closed'); line += src.slice(i, e).split('\n').length - 1; i = e + 2; continue; }
    if (c === '#') {
      let e = src.indexOf('\n', i); if (e < 0) e = n;
      const m = /^#define\s+(\w+)\s+(.+?)\s*(\/\/.*)?$/.exec(src.slice(i, e).trim()); if (m) defs[m[1]] = lexSketch(m[2]).slice(0, -1);
      i = e; continue;
    }
    re.lastIndex = i; const m = re.exec(src); if (!m) err(`unexpected character "${c}"`);
    i = re.lastIndex;
    if (m[1] !== undefined) toks.push({ k: 'n', v: Number(m[1].replace(/f$/, m[1].startsWith('0x') ? 'f' : '')), f: /[.]/.test(m[1]), line });
    else if (m[2] !== undefined) { if (defs[m[2]]) for (const d of defs[m[2]]) toks.push({ ...d, line }); else toks.push({ k: 'id', v: m[2], line }); }
    else if (m[3] !== undefined) toks.push({ k: 's', v: m[3].replace(/\\n/g, '\n').replace(/\\(.)/g, '$1'), line });
    else if (m[4] !== undefined) toks.push({ k: 'n', v: (m[4] === '\\n' ? '\n' : m[4].slice(-1)).charCodeAt(0), line });
    else toks.push({ k: 'p', v: m[5], line });
  }
  toks.push({ k: 'eof', v: 'end of sketch', line });
  return toks;
}

// Bytecode: flat array of ops; each op is a small integer followed by operands.
const OP = { PUSH: 0, LG: 1, SG: 2, LL: 3, SL: 4, BIN: 5, JMP: 6, JZ: 7, CALL: 8, RET: 9, NAT: 10, POP: 11, DUP: 12, AL: 13, AS: 14, NEG: 15, NOT: 16, INV: 17, JZK: 18, JNZK: 19, NEWA: 20, DUP2: 21, HALT: 22 };
const BINOPS = ['+', '-', '*', '/', '%', '<', '>', '<=', '>=', '==', '!=', '&', '|', '^', '<<', '>>', '/i'];
const PREC = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10 };

function compileSketch(src) {
  const T = lexSketch(src); let p = 0;
  const code = [], strs = [], globals = new Map(), funcs = new Map(), fix = [];
  let locals = null, nLoc = 0, maxLoc = 0, brk = null, cont = null;
  const tk = () => T[p], is = v => T[p].v === v && T[p].k !== 's' && T[p].k !== 'n';
  const err = (m, t = tk()) => { throw new Error(`Line ${t.line}: ${m}`); };
  const eat = v => { if (!is(v)) err(`expected "${v}" but found "${tk().v}"`); return T[p++]; };
  const opt = v => is(v) ? (p++, true) : false;
  const emit = (...a) => { code.push(...a); return code.length - 1; };
  const coerce = ['i16', 'u16', 'u8', 'i8', 'i32', 'u32', 'f', 'b'];
  let stat = false; // the type just read said static
  const type = () => {
    let u = false, base = null; stat = false;
    while (tk().k === 'id' && TYPES.has(tk().v)) { const v = T[p++].v; if (v === 'static') stat = true; if (v === 'unsigned') u = true; else if (!['const', 'static', 'volatile'].includes(v)) base = base === 'long' ? 'long' : v; }
    if (!base) base = 'int';
    const m = { int: 'i16', short: 'i16', int16_t: 'i16', long: 'i32', int32_t: 'i32', float: 'f', double: 'f', bool: 'b', boolean: 'b', byte: 'u8', uint8_t: 'u8', char: 'i8', int8_t: 'i8', word: 'u16', uint16_t: 'u16', uint32_t: 'u32', void: 'void' }[base];
    return u ? { i16: 'u16', i32: 'u32', i8: 'u8' }[m] || m : m;
  };
  const isType = () => tk().k === 'id' && TYPES.has(tk().v);
  const find = name => { if (locals) for (let i = locals.length - 1; i >= 0; i--) if (locals[i].name === name) return locals[i]; return globals.get(name); };
  const load = v => emit(v.local ? OP.LL : OP.LG, v.i);
  const store = v => emit(v.local ? OP.SL : OP.SG, v.i, coerce.indexOf(v.t)); // leaves value on stack
  const bin = (op, a, b) => { const f = a === 'f' || b === 'f'; emit(OP.BIN, BINOPS.indexOf(op === '/' && !f ? '/i' : op)); return '<><=>===!='.includes(op) && op !== '=' ? 'i' : f ? 'f' : 'i'; };

  function primary() {
    const t = T[p++];
    if (t.k === 'n') { emit(OP.PUSH, t.v); return t.f ? 'f' : 'i'; }
    if (t.k === 's') { strs.push(t.v); emit(OP.PUSH, { s: strs.length - 1 }); return 's'; }
    if (t.v === '(') {
      if (isType()) { const ty = type(); eat(')'); const a = unary(); if (a === 'f' && ty !== 'f') { emit(OP.PUSH, 0, OP.BIN, BINOPS.indexOf('|')); } return ty === 'f' ? 'f' : 'i'; }
      const r = expr(); eat(')'); return r;
    }
    if (t.k !== 'id' || KW.has(t.v)) err(`did not expect "${t.v}" here`, t);
    let name = t.v;
    if (TYPES.has(name) && is('(')) { eat('('); expr(); eat(')'); return name === 'float' ? 'f' : (emit(OP.PUSH, 0, OP.BIN, BINOPS.indexOf('|')), 'i'); }
    if (name === 'Serial') { eat('.'); name = T[p++].v; }
    if (is('(')) {
      p++; let n = 0; const ts = []; while (!is(')')) { ts.push(assign()); n++; if (!opt(',')) break; } eat(')');
      if (NATIVE[name]) {
        if (n < NATIVE[name][0]) err(`${name}() needs ${NATIVE[name][0]} value${NATIVE[name][0] > 1 ? 's' : ''}`, t);
        emit(OP.NAT, name, n); return NATIVE[name][1] || (['min', 'max', 'abs', 'constrain'].includes(name) && ts.includes('f')) ? 'f' : 'i';
      }
      fix.push({ at: emit(OP.CALL, -1, n) - 1, name, n, t }); const f = funcs.get(name); return f && f.t === 'f' ? 'f' : 'i';
    }
    const v = find(name);
    if (!v) { if (name in CONSTS) { emit(OP.PUSH, CONSTS[name]); return 'i'; } err(`"${name}" has not been declared`, t); }
    if (is('[')) {
      if (!v.arr) err(`"${name}" is not an array`, t);
      p++; load(v); expr(); eat(']');
      if (is('++') || is('--')) { const o = T[p++].v[0]; emit(OP.DUP2, OP.AL, OP.PUSH, 1); bin(o, 'i', 'i'); emit(OP.AS, coerce.indexOf(v.t)); emit(OP.PUSH, 1); bin(o === '+' ? '-' : '+', 'i', 'i'); return 'i'; }
      const a = asgn(); if (a) { if (a !== '=') { emit(OP.DUP2, OP.AL); } const r = assign(); if (a !== '=') bin(a.slice(0, -1), v.t === 'f' ? 'f' : 'i', r); emit(OP.AS, coerce.indexOf(v.t)); }
      else emit(OP.AL);
      return v.t === 'f' ? 'f' : 'i';
    }
    if (v.arr) err(`array "${name}" needs an index, like ${name}[0]`, t);
    if (is('++') || is('--')) { const o = T[p++].v[0]; load(v); emit(OP.DUP, OP.PUSH, 1); bin(o, 'i', 'i'); store(v); emit(OP.POP); return v.t === 'f' ? 'f' : 'i'; }
    const a = asgn();
    if (a) { if (a !== '=') load(v); const r = assign(); if (a !== '=') bin(a.slice(0, -1), v.t === 'f' ? 'f' : 'i', r); store(v); } else load(v);
    return v.t === 'f' ? 'f' : 'i';
  }
  const asgn = () => { const v = tk().v; if (tk().k === 'p' && ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='].includes(v)) { p++; return v; } return null; };
  function unary() {
    if (opt('-')) { const r = unary(); emit(OP.NEG); return r; }
    if (opt('+')) return unary();
    if (opt('!')) { unary(); emit(OP.NOT); return 'i'; }
    if (opt('~')) { unary(); emit(OP.INV); return 'i'; }
    if (is('++') || is('--')) { const o = T[p++].v[0], t = T[p++], v = find(t.v); if (!v || v.arr) err('can only ++ or -- a plain variable here', t); load(v); emit(OP.PUSH, 1); bin(o, 'i', 'i'); store(v); return 'i'; }
    return primary();
  }
  function binary(min) {
    let l = unary();
    for (;;) {
      const o = tk().v, pr = tk().k === 'p' ? PREC[o] : 0; if (!pr || pr < min) return l;
      p++;
      if (o === '&&' || o === '||') { const j = emit(o === '&&' ? OP.JZK : OP.JNZK, 0); binary(pr + 1); emit(OP.NOT, OP.NOT); code[j] = code.length; l = 'i'; }
      else { const r = binary(pr + 1); l = bin(o, l, r); }
    }
  }
  function assign() {
    const l = binary(1);
    if (opt('?')) { const j = emit(OP.JZ, 0), a = assign(); eat(':'); const e = emit(OP.JMP, 0); code[j] = code.length; const b = assign(); code[e] = code.length; return a === 'f' || b === 'f' ? 'f' : 'i'; }
    return l;
  }
  function expr() { let t = assign(); while (opt(',')) { emit(OP.POP); t = assign(); } return t; }

  function decl(t, global) {
    const keep = stat && !global; // a static inside a function: one global slot, set up on the first pass only
    do {
      const nt = T[p++]; if (nt.k !== 'id') err(`expected a name but found "${nt.v}"`, nt);
      const v = { name: nt.v, t, local: !global, i: 0, arr: false };
      if (global) { v.i = globals.size; globals.set(nt.v, v); } else if (keep) { v.local = false; v.i = globals.size; globals.set('#' + v.i, v); locals.push(v); } else { v.i = nLoc++; maxLoc = Math.max(maxLoc, nLoc); locals.push(v); }
      let gate = -1, skip = 0; if (keep) { gate = globals.size; globals.set('#' + gate, { t: 'u8' }); emit(OP.LG, gate, OP.NOT); skip = emit(OP.JZ, 0); }
      if (opt('[')) {
        v.arr = true; let size = -1; if (!is(']')) { const s = T[p++]; if (s.k !== 'n') { const c = find(s.v); if (!c || c.k === undefined) err('array size must be a number', s); size = c.k; } else size = s.v; } eat(']');
        let n = 0; if (opt('=')) { if (tk().k === 's') { for (const ch of T[p++].v) { emit(OP.PUSH, ch.charCodeAt(0)); n++; } } else { eat('{'); while (!is('}')) { assign(); n++; if (!opt(',')) break; } eat('}'); } }
        if (size < 0) size = n; v.len = size; emit(OP.NEWA, n, size, coerce.indexOf(t)); emit(v.local ? OP.SL : OP.SG, v.i, -1, OP.POP);
      } else if (opt('=')) { const at = tk(); assign(); if (at.k === 'n' && T[p].v !== ',' ? true : at.k === 'n') v.k = at.v; store(v); emit(OP.POP); }
      else { emit(OP.PUSH, 0); store(v); emit(OP.POP); }
      if (keep) { emit(OP.PUSH, 1, OP.SG, gate, -1, OP.POP); code[skip] = code.length; }
    } while (opt(','));
    eat(';');
  }
  const loopCtx = body => { const b = brk, c = cont; brk = []; cont = []; body(); const r = { b: brk, c: cont }; brk = b; cont = c; return r; };
  function stmt() {
    const t = tk();
    if (opt('{')) { const n = locals.length, k = nLoc; while (!is('}')) { if (tk().k === 'eof') err('a { is never closed', t); stmt(); } p++; locals.length = n; nLoc = k; return; }
    if (opt(';')) return;
    if (isType()) return decl(type(), false);
    if (opt('if')) { eat('('); expr(); eat(')'); const j = emit(OP.JZ, 0); stmt(); if (opt('else')) { const e = emit(OP.JMP, 0); code[j] = code.length; stmt(); code[e] = code.length; } else code[j] = code.length; return; }
    if (opt('while')) { const s = code.length; eat('('); expr(); eat(')'); const j = emit(OP.JZ, 0); const r = loopCtx(stmt); emit(OP.JMP, s); code[j] = code.length; r.b.forEach(a => code[a] = code.length); r.c.forEach(a => code[a] = s); return; }
    if (opt('do')) { const s = code.length; const r = loopCtx(stmt); const c = code.length; eat('while'); eat('('); expr(); eat(')'); eat(';'); const j = emit(OP.JZ, 0); emit(OP.JMP, s); code[j] = code.length; r.b.forEach(a => code[a] = code.length); r.c.forEach(a => code[a] = c); return; }
    if (opt('for')) {
      const n = locals.length, k = nLoc; eat('('); if (isType()) decl(type(), false); else { if (!is(';')) { expr(); emit(OP.POP); } eat(';'); }
      const s = code.length; let j = -1; if (!is(';')) { expr(); j = emit(OP.JZ, 0); } eat(';');
      const over = emit(OP.JMP, 0), step = code.length; if (!is(')')) { expr(); emit(OP.POP); } eat(')'); emit(OP.JMP, s); code[over] = code.length;
      const r = loopCtx(stmt); emit(OP.JMP, step); if (j >= 0) code[j] = code.length; r.b.forEach(a => code[a] = code.length); r.c.forEach(a => code[a] = step); locals.length = n; nLoc = k; return;
    }
    if (opt('switch')) {
      eat('('); expr(); eat(')'); eat('{'); const v = { name: '', t: 'i32', local: true, i: nLoc++, arr: false }; maxLoc = Math.max(maxLoc, nLoc); store(v); emit(OP.POP);
      let next = -1, fall = -1; const b = brk; brk = []; let def = -1;
      while (!is('}')) {
        if (opt('case') || is('default')) {
          const d = opt('default'); if (next >= 0 || fall >= 0) fall = emit(OP.JMP, 0); if (next >= 0) code[next] = code.length;
          if (d) { next = -1; def = code.length; } else { load(v); assign(); bin('==', 'i', 'i'); next = emit(OP.JZ, 0); } eat(':'); if (fall >= 0) code[fall] = code.length; fall = 0;
        } else stmt();
      }
      p++; if (next >= 0) code[next] = code.length; brk.forEach(a => code[a] = code.length); brk = b; return;
    }
    if (opt('break')) { if (!brk) err('break outside a loop', t); brk.push(emit(OP.JMP, 0)); eat(';'); return; }
    if (opt('continue')) { if (!cont) err('continue outside a loop', t); cont.push(emit(OP.JMP, 0)); eat(';'); return; }
    if (opt('return')) { if (is(';')) emit(OP.PUSH, 0); else expr(); eat(';'); emit(OP.RET); return; }
    expr(); emit(OP.POP); eat(';');
  }
  // pass over the file: globals run first, functions are jumped over
  const inits = [];
  while (tk().k !== 'eof') {
    if (!isType()) err(`did not expect "${tk().v}" here. Code belongs inside setup() or loop()`);
    const start = p, t = type(), nt = tk();
    if (T[p + 1].v === '(') {
      p += 2; const f = { name: nt.v, t, n: 0, at: 0, loc: 0 }; funcs.set(nt.v, f);
      const over = emit(OP.JMP, 0); f.at = code.length; locals = []; nLoc = 0; maxLoc = 0;
      while (!is(')')) { const pt = type(); if (is(')')) break; const a = T[p++]; let arr = false; if (opt('[')) { eat(']'); arr = true; } locals.push({ name: a.v, t: pt, local: true, i: nLoc++, arr }); f.n++; if (!opt(',')) break; }
      eat(')'); maxLoc = nLoc;
      if (opt(';')) { code[over] = code.length; locals = null; continue; }
      if (!is('{')) err('expected { to start the function'); stmt(); emit(OP.PUSH, 0, OP.RET); f.loc = maxLoc; code[over] = code.length; locals = null;
    } else { void start; void inits; if (t === 'void') err('a variable cannot be void'); decl(t, true); }
  }
  emit(OP.HALT);
  for (const f of fix) { const g = funcs.get(f.name); if (!g) err(`there is no function called ${f.name}()`, f.t); if (g.n !== f.n) err(`${f.name}() takes ${g.n} value${g.n === 1 ? '' : 's'}, not ${f.n}`, f.t); code[f.at] = g; }
  if (!funcs.has('setup')) err('the sketch needs a setup() function'); if (!funcs.has('loop')) err('the sketch needs a loop() function');
  return { code, strs, nGlob: globals.size, setup: funcs.get('setup'), loop: funcs.get('loop') };
}

class SketchVM {
  constructor(prog, io) { this.pr = prog; this.io = io; this.reset(0); }
  reset(t) { this.g = new Array(this.pr.nGlob).fill(0); this.st = []; this.fr = []; this.loc = null; this.pc = 0; this.phase = 0; this.wake = t; this.t0 = t; this.clock = t; this.err = null; this.seed = 1; }
  enter(f, n) { const loc = new Array(Math.max(f.loc, n, 1)).fill(0); for (let i = n - 1; i >= 0; i--) loc[i] = this.st.pop(); this.fr.push({ pc: this.pc, loc: this.loc }); this.loc = loc; this.pc = f.at; }
  // Run until simulated time t. Each instruction costs about half a microsecond, like an 8 MHz AVR.
  run(t) {
    if (this.err || t < this.wake) return;
    if (this.wake > this.clock) this.clock = this.wake;
    const { code, strs } = this.pr, st = this.st; let guard = 4000;
    try {
      while (this.clock < t && guard-- > 0) {
        this.clock += 4e-7;
        const op = code[this.pc++];
        switch (op) {
          case 0: { const v = code[this.pc++]; st.push(typeof v === 'object' ? strs[v.s] : v); break; }
          case 1: st.push(this.g[code[this.pc++]]); break;
          case 2: case 4: { const i = code[this.pc++], c = code[this.pc++]; let v = st[st.length - 1]; if (c >= 0) st[st.length - 1] = v = CO[c](v); if (op === 2) this.g[i] = v; else this.loc[i] = v; break; }
          case 3: st.push(this.loc[code[this.pc++]]); break;
          case 5: {
            const b = st.pop(), a = st.pop(); let r;
            switch (code[this.pc++]) {
              case 0: r = a + b; break; case 1: r = a - b; break; case 2: r = a * b; break; case 3: r = a / b; break; case 4: r = b ? a % b : 0; break;
              case 5: r = a < b ? 1 : 0; break; case 6: r = a > b ? 1 : 0; break; case 7: r = a <= b ? 1 : 0; break; case 8: r = a >= b ? 1 : 0; break; case 9: r = a === b ? 1 : 0; break; case 10: r = a !== b ? 1 : 0; break;
              case 11: r = a & b; break; case 12: r = a | b; break; case 13: r = a ^ b; break; case 14: r = a << b; break; case 15: r = a >> b; break; default: r = b ? Math.trunc(a / b) : 0;
            } st.push(r); break;
          }
          case 6: this.pc = code[this.pc]; break;
          case 7: { const j = code[this.pc++]; if (!st.pop()) this.pc = j; break; }
          case 8: { const f = code[this.pc], n = code[this.pc + 1]; this.pc += 2; if (this.fr.length > 60) throw new Error('functions call each other too deeply'); this.enter(f, n); break; }
          case 9: { const v = st.pop(), f = this.fr.pop(); this.loc = f.loc; this.pc = f.pc; st.push(v); if (this.pc === -1) { st.length = 0; this.enter2(); } break; }
          case 10: { const name = code[this.pc], n = code[this.pc + 1]; this.pc += 2; const a = st.splice(st.length - n, n); const r = this.native(name, a); st.push(r === undefined ? 0 : r); if (this.wake > this.clock) { this.clock = this.wake; if (this.clock >= t) return; } break; }
          case 11: st.pop(); break;
          case 12: st.push(st[st.length - 1]); break;
          case 13: { const i = st.pop(), a = st.pop(); if (!Array.isArray(a) || i < 0 || i >= a.length) throw new Error(`array index ${i} is out of range`); st.push(a[i]); break; }
          case 14: { const v = CO[code[this.pc++]](st.pop()), i = st.pop(), a = st.pop(); if (!Array.isArray(a) || i < 0 || i >= a.length) throw new Error(`array index ${i} is out of range`); a[i] = v; st.push(v); break; }
          case 15: st.push(-st.pop()); break;
          case 16: st.push(st.pop() ? 0 : 1); break;
          case 17: st.push(~st.pop()); break;
          case 18: { const j = code[this.pc++]; if (!st[st.length - 1]) this.pc = j; else st.pop(); break; }
          case 19: { const j = code[this.pc++]; if (st[st.length - 1]) this.pc = j; else st.pop(); break; }
          case 20: { const n = code[this.pc], size = code[this.pc + 1], c = CO[code[this.pc + 2]]; this.pc += 3; const a = st.splice(st.length - n, n).map(c); while (a.length < size) a.push(0); st.push(a); break; }
          case 21: st.push(st[st.length - 2], st[st.length - 1]); break;
          case 22: this.pc = -1; this.enter(this.pr.setup, 0); this.phase = 1; break;
        }
      }
    } catch (e) { this.err = e.message; this.io.log('Stopped: ' + e.message + '\n'); }
  }
  enter2() { this.pc = -1; this.enter(this.pr.loop, 0); }
  native(name, a) {
    const io = this.io, ms = (this.clock - this.t0);
    switch (name) {
      case 'pinMode': return io.mode(a[0], a[1]);
      case 'digitalWrite': this.clock += 2e-6; return io.write(a[0], a[1] ? 1 : 0);
      case 'digitalRead': this.clock += 2e-6; return io.read(a[0]);
      case 'analogRead': this.clock += 1e-4; return io.aread(a[0]);
      case 'analogWrite': this.clock += 2e-6; return io.pwm(a[0], Math.max(0, Math.min(255, a[1] | 0)), this.clock);
      case 'delay': this.wake = this.clock + Math.max(0, a[0]) / 1000; return;
      case 'delayMicroseconds': this.wake = this.clock + Math.max(0, a[0]) / 1e6; return;
      case 'millis': return Math.floor(ms * 1000) >>> 0;
      case 'micros': return Math.floor(ms * 1e6) >>> 0;
      case 'tone': return io.tone(a[0], a[1], a[2] ? this.clock + a[2] / 1000 : Infinity, this.clock);
      case 'noTone': return io.tone(a[0], 0, 0, this.clock);
      case 'random': { this.seed = (Math.imul(this.seed, 1103515245) + 12345) & 0x7fffffff; const lo = a.length > 1 ? a[0] : 0, hi = a.length > 1 ? a[1] : a[0]; return hi <= lo ? lo : lo + (this.seed >>> 8) % (hi - lo); }
      case 'randomSeed': this.seed = (a[0] | 0) * 7919 + 1; return;
      case 'map': return Math.trunc((a[0] - a[1]) * (a[4] - a[3]) / ((a[2] - a[1]) || 1)) + a[3];
      case 'constrain': return Math.min(a[2], Math.max(a[1], a[0]));
      case 'min': return Math.min(a[0], a[1]); case 'max': return Math.max(a[0], a[1]); case 'abs': return Math.abs(a[0]);
      case 'sin': return Math.sin(a[0]); case 'cos': return Math.cos(a[0]); case 'pow': return Math.pow(a[0], a[1]); case 'sqrt': return Math.sqrt(a[0]);
      case 'bitRead': return (a[0] >> a[1]) & 1;
      case 'print': return void io.log(fmtSketch(a[0]));
      case 'println': return void io.log((a.length ? fmtSketch(a[0]) : '') + '\n');
    }
  }
}
const CO = [COERCE.i16, COERCE.u16, COERCE.u8, COERCE.i8, COERCE.i32, COERCE.u32, COERCE.f, COERCE.b];
const fmtSketch = v => typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : String(v);

export { compileSketch, SketchVM };
