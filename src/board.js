// board.js: the 830-hole breadboard, the parts catalog, and turning holes into a circuit.

const COLS = 63, ROWS = 'abcdefghij';
const ROWZ = { a: -5.5, b: -4.5, c: -3.5, d: -2.5, e: -1.5, f: 1.5, g: 2.5, h: 3.5, i: 4.5, j: 5.5, 'T+': -9, 'T-': -8, 'B+': 8, 'B-': 9 };
const railOK = c => c >= 3 && c <= 61 && (c - 3) % 6 < 5;
const splitHole = h => h[0] === 'T' || h[0] === 'B' ? [h.slice(0, 2), +h.slice(2)] : [h[0], +h.slice(1)];
const validHole = h => { const [r, c] = splitHole(h); return r in ROWZ && Number.isInteger(c) && (r.length === 2 ? railOK(c) : c >= 1 && c <= COLS); };
const holePos = h => { const [r, c] = splitHole(h); return { x: c - 32, z: ROWZ[r] }; };
const stripOf = h => { const [r, c] = splitHole(h); return r.length === 2 ? r : (r <= 'e' ? 'U' : 'L') + c; };
const stripHoles = s => s.length === 2 && 'TB'.includes(s[0]) ? Array.from({ length: COLS }, (_, i) => i + 1).filter(railOK).map(c => s + c) : [...(s[0] === 'U' ? 'edcba' : 'fghij')].map(r => r + s.slice(1));
const stripName = s => s === 'T+' ? 'top + rail' : s === 'T-' ? 'top − rail' : s === 'B+' ? 'bottom + rail' : s === 'B-' ? 'bottom − rail' : `column ${s.slice(1)}, ${s[0] === 'U' ? 'a to e' : 'f to j'}`;
const allHoles = () => { const o = []; for (let c = 1; c <= COLS; c++) { for (const r of ROWS) o.push(r + c); if (railOK(c)) for (const r of ['T+', 'T-', 'B+', 'B-']) o.push(r + c); } return o; };

const E24 = [1, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2, 2.2, 2.4, 2.7, 3, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];
const nice = x => +x.toPrecision(3);
const RVALS = []; for (let d = 10; d < 1e7; d *= 10) for (const e of E24) RVALS.push(nice(e * d)); RVALS.push(1e7);
const CVALS = [1e-11, 2.2e-11, 4.7e-11, 1e-10, 2.2e-10, 4.7e-10, 1e-9, 2.2e-9, 4.7e-9, 1e-8, 2.2e-8, 4.7e-8, 1e-7, 2.2e-7, 4.7e-7, 1e-6];
const EVALS = [1e-6, 2.2e-6, 4.7e-6, 1e-5, 2.2e-5, 4.7e-5, 1e-4, 2.2e-4, 4.7e-4, 1e-3, 2.2e-3];
const eng = (v, unit, digits = 3) => { if (!(Math.abs(v) >= 5e-13)) return '0 ' + unit; const a = Math.abs(v), k0 = Math.max(-12, Math.min(9, Math.floor((Math.log10(a) + 1e-9) / 3) * 3)) + 0, k = unit === 'F' && k0 === -3 ? -6 : k0, p = { '-12': 'p', '-9': 'n', '-6': 'µ', '-3': 'm', 0: '', 3: 'k', 6: 'M', 9: 'G' }[k]; return +(v / 10 ** k).toPrecision(digits) + ' ' + p + unit; };

// foot: how the part meets the board. flex = two bendable leads, row = pins in a line, dip = straddles the centre gap, off = sits on the bench with flying leads.
const P = (name, group, foot, o) => ({ name, group, foot, ...o });
const CMOS_NOTE = 'Runs from 3 V to 15 V. Tie unused inputs to a rail in a real build.';
const CATALOG = {
  bat: P('Battery', 'Power', { k: 'off', n: 2 }, { vals: [9, 6, 4.5, 3, 1.5], fmt: v => v + ' V', pins: ['+', '−'], label: 'V', about: 'Pushes current out of + and back into −. Has a little internal resistance, like a real one, so its voltage sags under heavy load.' }),
  r: P('Resistor', 'Passives', { k: 'flex', min: 1, max: 22, def: 4 }, { vals: RVALS, dflt: 470, fmt: v => eng(v, 'Ω'), pins: ['1', '2'], label: 'R', about: 'Limits current. Quarter-watt, so too much power will cook it. Fits either way round.' }),
  pot: P('Potentiometer', 'Passives', { k: 'row', n: 3 }, { vals: [1e3, 5e3, 1e4, 5e4, 1e5, 5e5, 1e6], dflt: 1e4, fmt: v => eng(v, 'Ω'), pins: ['1', 'wiper', '3'], label: 'P', par: { pos: .5 }, about: 'A resistor with a sliding contact. Drag the knob to turn it. Turning clockwise raises the resistance between pin 1 and the wiper.' }),
  cap: P('Ceramic capacitor', 'Passives', { k: 'flex', min: 1, max: 5, def: 2 }, { vals: CVALS, dflt: 1e-7, fmt: v => eng(v, 'F'), pins: ['1', '2'], label: 'C', about: 'Stores a small charge. Blocks steady current but passes changing signals. Fits either way round.' }),
  ecap: P('Electrolytic capacitor', 'Passives', { k: 'flex', min: 1, max: 5, def: 2 }, { vals: EVALS, dflt: 1e-4, fmt: v => eng(v, 'F'), pins: ['+', '−'], label: 'C', about: 'Stores much more charge. The striped side is negative, and wiring it backwards makes it burst.' }),
  ind: P('Inductor', 'Passives', { k: 'flex', min: 2, max: 8, def: 4 }, { vals: [1e-4, 4.7e-4, 1e-3, 1e-2, 1e-1], dflt: 1e-2, fmt: v => eng(v, 'H'), pins: ['1', '2'], label: 'L', about: 'A coil. It resists changes in current and kicks back with a high voltage when you interrupt it.' }),
  xfmr: P('Twin-winding coil', 'Passives', { k: 'quad', w: 2 }, { vals: [1e-3, 4.7e-3, 1e-2], dflt: 4.7e-3, fmt: v => eng(v, 'H'), pins: ['A start', 'A end', 'B start', 'B end'], label: 'T', about: 'Two equal windings on one ferrite core. A changing current in one winding drives the other. Both start pins are on the left.' }),
  ldr: P('Light sensor (LDR)', 'Sensors', { k: 'flex', min: 1, max: 4, def: 2 }, { pins: ['1', '2'], label: 'LDR', par: { cover: 0 }, about: 'About 1 MΩ in the dark and a few hundred ohms in bright light. Hold it to cover it with your finger, or use the room light slider.' }),
  therm: P('Thermistor', 'Sensors', { k: 'flex', min: 1, max: 4, def: 2 }, { vals: [1e4, 1e5], dflt: 1e4, fmt: v => eng(v, 'Ω'), pins: ['1', '2'], label: 'TH', par: { cover: 0 }, about: 'Resistance falls as it warms up. The marked value is at 25 °C. Hold it to warm it with your finger.' }),
  mic: P('Microphone', 'Sensors', { k: 'row', n: 2 }, { pins: ['+', '−'], label: 'MIC', about: 'An electret capsule. It needs a resistor from its + pin to the supply. Click it to clap.' }),
  touch: P('Touch pads', 'Sensors', { k: 'off', n: 2 }, { pins: ['1', '2'], label: 'TP', par: { on: 0 }, about: 'Two bare metal pads. Hold them and your skin joins them with about 600 kΩ.' }),
  d: P('Diode', 'Semiconductors', { k: 'flex', min: 2, max: 8, def: 3 }, { vals: ['1N4148', '1N4007', '1N5819', '5V1 zener', '3V3 zener'], pins: ['anode', 'cathode'], label: 'D', about: 'A one-way valve for current. The band marks the cathode, where current leaves. Zeners also conduct backwards at a set voltage.' }),
  led: P('LED', 'Semiconductors', { k: 'flex', min: 1, max: 4, def: 1 }, { vals: ['red', 'orange', 'yellow', 'green', 'blue', 'white'], pins: ['anode', 'cathode'], label: 'LED', about: 'Lights when current flows from anode (long leg) to cathode (short leg, flat side). Always give it a series resistor.' }),
  bjt: P('Transistor (BJT)', 'Semiconductors', { k: 'row', n: 3 }, { vals: ['2N3904', '2N3906', 'PN2222A', 'BC547B', 'TIP31C'], pins: v => v === 'BC547B' ? ['collector', 'base', 'emitter'] : v === 'TIP31C' ? ['base', 'collector', 'emitter'] : ['emitter', 'base', 'collector'], label: 'Q', about: 'A small base current controls a collector current roughly 200 times larger. The 2N3906 is PNP and works upside down. Check the pin order, because it varies by type.' }),
  fet: P('MOSFET', 'Semiconductors', { k: 'row', n: 3 }, { vals: ['2N7000', 'IRLZ44N', 'VP2106'], pins: v => v === 'IRLZ44N' ? ['gate', 'drain', 'source'] : ['source', 'gate', 'drain'], label: 'Q', about: 'A switch controlled by gate voltage, with no steady gate current. The IRLZ44N handles motors. The VP2106 is P-channel.' }),
  ne555: P('555 timer', 'Chips', { k: 'dip', n: 8 }, { vals: ['555'], pins: ['GND', 'TRIG', 'OUT', 'RESET', 'CTRL', 'THR', 'DIS', 'VCC'], label: 'U', about: 'The classic timer. Output goes high when TRIG drops below a third of the supply, and low when THR rises above two thirds. 4.5 V to 16 V.' }),
  opamp: P('Dual op-amp', 'Chips', { k: 'dip', n: 8 }, { vals: ['LM358', 'TL072'], pins: ['OUT A', '−A', '+A', 'V−', '+B', '−B', 'OUT B', 'V+'], label: 'U', about: 'Amplifies the difference between its + and − inputs about 100,000 times. Feedback from output to − tames it.' }),
  lm386: P('Audio amplifier', 'Chips', { k: 'dip', n: 8 }, { vals: ['LM386'], pins: ['GAIN', '−IN', '+IN', 'GND', 'OUT', 'VS', 'BYPASS', 'GAIN'], label: 'U', about: 'Drives a speaker. Gain is 20, or 200 with a 10 µF capacitor from pin 1 to pin 8.' }),
  mcu: P('Programmable chip', 'Chips', { k: 'dip', n: 8 }, { vals: ['ATtiny85'], pins: ['RESET/5', '3/A3', '4/A2', 'GND', '0', '1', '2/A1', 'VCC'], label: 'U', par: { code: 'void setup() {\n  pinMode(1, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(1, HIGH);\n  delay(500);\n  digitalWrite(1, LOW);\n  delay(500);\n}\n' }, about: 'A tiny computer you program in Arduino code. Pins 0 to 4 can read or drive. 2.7 V to 5.5 V only: a 9 V battery kills it.' }),
  cd4017: P('Decade counter', 'Chips', { k: 'dip', n: 16 }, { vals: ['CD4017'], pins: ['Q5', 'Q1', 'Q0', 'Q2', 'Q6', 'Q7', 'Q3', 'VSS', 'Q8', 'Q4', 'Q9', 'CARRY', 'HOLD', 'CLOCK', 'RESET', 'VDD'], label: 'U', about: 'Ten outputs, one high at a time. Each clock pulse moves to the next. ' + CMOS_NOTE }),
  cd4026: P('Counter with digit driver', 'Chips', { k: 'dip', n: 16 }, { vals: ['CD4026'], pins: ['CLOCK', 'HOLD', 'SHOW', 'SHOW OUT', 'CARRY', 'f', 'g', 'VSS', 'd', 'a', 'e', 'b', 'c', 'C2', 'RESET', 'VDD'], label: 'U', about: 'Counts 0 to 9 and drives a seven-segment digit directly. SHOW must be high to light it. ' + CMOS_NOTE }),
  cd4040: P('12-stage divider', 'Chips', { k: 'dip', n: 16 }, { vals: ['CD4040'], pins: ['Q12', 'Q6', 'Q5', 'Q7', 'Q4', 'Q3', 'Q2', 'VSS', 'Q1', 'CLOCK', 'RESET', 'Q9', 'Q8', 'Q10', 'Q11', 'VDD'], label: 'U', about: 'A binary counter. Each output runs at half the speed of the one before, which gives musical octaves. ' + CMOS_NOTE }),
  cd4013: P('Dual flip-flop', 'Chips', { k: 'dip', n: 14 }, { vals: ['CD4013'], pins: ['Q1', '/Q1', 'CLK1', 'RST1', 'D1', 'SET1', 'VSS', 'SET2', 'D2', 'RST2', 'CLK2', '/Q2', 'Q2', 'VDD'], label: 'U', about: 'Two one-bit memories. Join D to /Q and each clock pulse toggles the output. ' + CMOS_NOTE }),
  cd4011: P('Quad NAND', 'Chips', { k: 'dip', n: 14 }, { vals: ['CD4011'], gate: 1, label: 'U', about: 'Four NAND gates: output is low only when both inputs are high. ' + CMOS_NOTE }),
  cd4093: P('Quad Schmitt NAND', 'Chips', { k: 'dip', n: 14 }, { vals: ['CD4093'], gate: 1, label: 'U', about: 'NAND gates with snap-action inputs, so one resistor and one capacitor make an oscillator you can switch on and off. ' + CMOS_NOTE }),
  cd4001: P('Quad NOR', 'Chips', { k: 'dip', n: 14 }, { vals: ['CD4001'], gate: 1, label: 'U', about: 'Four NOR gates: output is high only when both inputs are low. ' + CMOS_NOTE }),
  cd4081: P('Quad AND', 'Chips', { k: 'dip', n: 14 }, { vals: ['CD4081'], gate: 1, label: 'U', about: 'Four AND gates: output is high only when both inputs are high. ' + CMOS_NOTE }),
  cd4071: P('Quad OR', 'Chips', { k: 'dip', n: 14 }, { vals: ['CD4071'], gate: 1, label: 'U', about: 'Four OR gates: output is high when either input is high. ' + CMOS_NOTE }),
  cd4070: P('Quad XOR', 'Chips', { k: 'dip', n: 14 }, { vals: ['CD4070'], gate: 1, label: 'U', about: 'Four exclusive-OR gates: output is high when the inputs differ. ' + CMOS_NOTE }),
  cd40106: P('Hex Schmitt inverter', 'Chips', { k: 'dip', n: 14 }, { vals: ['CD40106'], pins: ['1A', '1Y', '2A', '2Y', '3A', '3Y', 'VSS', '4Y', '4A', '5Y', '5A', '6Y', '6A', 'VDD'], label: 'U', about: 'Six inverters with snap-action inputs. Each one makes an oscillator with a single resistor and capacitor. ' + CMOS_NOTE }),
  reg5: P('5 V regulator', 'Power', { k: 'row', n: 3 }, { vals: ['78L05'], pins: ['out', 'ground', 'in'], label: 'U', about: 'Turns 7 V to 20 V into a steady 5 V at up to 100 mA. Handy for running the programmable chip from a 9 V battery.' }),
  um66: P('Melody chip', 'Chips', { k: 'row', n: 3 }, { vals: ['UM66T'], pins: ['out', '+', '−'], label: 'U', about: 'The chip from singing greeting cards. Give it 1.5 V to 4.5 V and it plays.' }),
  btn: P('Push button', 'Controls', { k: 'quad', w: 2 }, { pins: ['A', 'A', 'B', 'B'], join: [[0, 1], [2, 3]], label: 'SW', par: { on: 0 }, about: 'Joins its left and right sides while you hold it. Like real switches, it bounces for a few milliseconds.' }),
  sw: P('Slide switch', 'Controls', { k: 'row', n: 3 }, { pins: ['left', 'common', 'right'], label: 'SW', par: { pos: 0 }, about: 'Joins the middle pin to the left or right pin. Click to flip it.' }),
  spk: P('Speaker', 'Outputs', { k: 'off', n: 2 }, { vals: [8], fmt: () => '8 Ω', pins: ['+', '−'], label: 'LS', about: 'Current through the coil moves the cone and makes sound. You hear exactly what the circuit does to it.' }),
  piezo: P('Piezo disc', 'Outputs', { k: 'row', n: 2, gap: 3 }, { pins: ['+', '−'], label: 'BZ', about: 'A crystal disc that bends with voltage. Quiet and tinny, but needs almost no current.' }),
  abuz: P('Buzzer', 'Outputs', { k: 'row', n: 2, gap: 3 }, { pins: ['+', '−'], label: 'BZ', about: 'Has its own oscillator inside. Give it 3 V to 12 V and it beeps.' }),
  lamp: P('Light bulb', 'Outputs', { k: 'flex', min: 2, max: 5, def: 3 }, { vals: ['6 V'], pins: ['1', '2'], label: 'LA', about: 'A glowing filament. It draws far more current when cold than when hot.' }),
  motor: P('Motor with fan', 'Outputs', { k: 'off', n: 2 }, { pins: ['+', '−'], label: 'M', about: 'Spins one way or the other depending on polarity. Draws a big gulp of current when starting.' }),
  relay: P('Relay', 'Outputs', { k: 'relay' }, { vals: ['9 V'], pins: ['coil', 'coil', 'common', 'open', 'closed'], label: 'K', about: 'An electromagnet that flips a switch. Common touches "closed" at rest and "open" when the coil is powered.' }),
  seg7: P('Seven-segment digit', 'Outputs', { k: 'seg7' }, { vals: ['red'], pins: ['e', 'd', '−', 'c', 'dot', 'b', 'a', '−', 'f', 'g'], join: [[2, 7]], label: 'DS', about: 'Eight LEDs sharing a common cathode, the two − pins.' }),
  jack: P('Music player', 'Signals', { k: 'off', n: 2 }, { pins: ['signal', 'ground'], label: 'IN', par: { src: 'tune', level: 1, play: 1 }, about: 'A small audio signal, like a headphone socket or a guitar. Pick what it plays in the inspector, or load your own file.' }),
  fgen: P('Signal generator', 'Signals', { k: 'off', n: 2 }, { pins: ['signal', 'ground'], label: 'G', par: { wave: 'sine', freq: 440, amp: 1, off: 0 }, about: 'A bench instrument that makes sine, square, triangle or sawtooth waves.' }),
  wire: P('Jumper wire', 'Wires', { k: 'flex', min: 1, max: 80, def: 5 }, { pins: ['1', '2'], label: 'W', about: 'Joins two strips. That is all, and you will need a lot of them.' }),
};
for (const c of Object.values(CATALOG)) if (c.gate) c.pins = ['1A', '1B', '1Y', '2Y', '2A', '2B', 'VSS', '3A', '3B', '3Y', '4Y', '4A', '4B', 'VDD'];
const pinNames = p => { const c = CATALOG[p.type].pins; return typeof c === 'function' ? c(p.val) : c; };
const valText = p => { const c = CATALOG[p.type]; return p.val === undefined || p.val === '' ? '' : c.fmt ? c.fmt(p.val) : String(p.val); };
const defVal = t => { const c = CATALOG[t]; return c.dflt ?? c.vals?.[0]; };

// Holes a fixed-shape part occupies when its first pin sits at `anchor`. Returns null if it does not fit.
function footprint(type, anchor, rot = 0) {
  const f = CATALOG[type].foot, [r, c] = splitHole(anchor); let h = [];
  if (r.length === 2 && f.k !== 'flex' && f.k !== 'off') return null;
  if (f.k === 'row') { const g = f.gap || 1; for (let i = 0; i < f.n; i++) h.push(r + (c + i * g)); if (rot) h.reverse(); }
  else if (f.k === 'dip') { const n = f.n / 2; for (let i = 0; i < n; i++) h.push('f' + (c + i)); for (let i = n - 1; i >= 0; i--) h.push('e' + (c + i)); if (rot) h = [...h.slice(n), ...h.slice(0, n)]; }
  else if (f.k === 'quad') h = type === 'btn' ? ['e' + c, 'f' + c, 'e' + (c + 2), 'f' + (c + 2)] : ['e' + c, 'e' + (c + 2), 'f' + c, 'f' + (c + 2)];
  else if (f.k === 'relay') h = ['f' + c, 'e' + c, 'f' + (c + 2), 'f' + (c + 4), 'e' + (c + 4)];
  else if (f.k === 'seg7') h = [...[0, 1, 2, 3, 4].map(i => 'g' + (c + i)), ...[4, 3, 2, 1, 0].map(i => 'c' + (c + i))].map((x, i) => i < 5 ? x : x);
  else return null;
  return h.every(validHole) ? h : null;
}
// Holes hidden under a part's body, where no lead can go
function covered(p) {
  const f = CATALOG[p.type].foot, a = p.at.map(splitHole); if (p.type === 'wire' || f.k === 'off') return [];
  const lo = Math.min(...a.map(x => x[1])), hi = Math.max(...a.map(x => x[1])), o = [], add = (rows, c0, c1) => { for (const r of rows) for (let c = c0; c <= c1; c++) if (validHole(r + c)) o.push(r + c); };
  if (p.type === 'pot') { const r = a[0][0], i = ROWS.indexOf(r); add([...ROWS].filter((_, k) => Math.abs(k - i) <= 2 && (k < 5) === (i < 5)), lo - 1, hi + 1); }
  else if (f.k === 'dip' || f.k === 'quad' || f.k === 'relay') add('ef', lo, hi); else if (f.k === 'seg7') add('cdefg', lo - 0, hi);
  else if (p.type === 'piezo' || p.type === 'abuz') { const i = ROWS.indexOf(a[0][0]); add([...ROWS].filter((_, k) => Math.abs(k - i) <= 2 && (k < 5) === (i < 5)), lo - 1, hi + 1); }
  else if (p.type === 'mic') { const i = ROWS.indexOf(a[0][0]); add([...ROWS].filter((_, k) => Math.abs(k - i) <= 1 && (k < 5) === (i < 5)), lo - 1, hi + 1); }
  else if (f.k === 'row') add([a[0][0]], lo, hi);
  return o.filter(h => !p.at.includes(h));
}

// Follow strips and wires to number the electrical nets. Disabled parts are left out; `all` keeps them (not wires) so a diagram can show them crossed out
function extract(parts, all) {
  parts = parts.filter(p => !p.off || (all && p.type !== 'wire'));
  const up = new Map(), find = a => { while (up.get(a) !== a) { up.set(a, up.get(up.get(a))); a = up.get(a); } return a; }, add = a => { if (!up.has(a)) up.set(a, a); return a; }, join = (a, b) => { a = find(add(a)); b = find(add(b)); if (a !== b) up.set(a, b); };
  for (const p of parts) { for (const h of p.at) add(stripOf(h)); if (p.type === 'wire') join(stripOf(p.at[0]), stripOf(p.at[1])); for (const [a, b] of CATALOG[p.type].join || []) join(stripOf(p.at[a]), stripOf(p.at[b])); }
  const src = parts.filter(p => p.type === 'bat').sort((a, b) => b.val - a.val)[0] || parts.find(p => p.type === 'fgen' || p.type === 'jack'), net = new Map(); let n = 0;
  const cnt = new Map(); if (!src) for (const p of parts) if (p.type !== 'wire') for (const h of p.at) { const r = find(stripOf(h)); cnt.set(r, (cnt.get(r) || 0) + 1); }
  const g = src ? find(stripOf(src.at[1])) : [...cnt].sort((a, b) => b[1] - a[1])[0]?.[0]; if (g !== undefined) net.set(g, 0);
  const of = s => { if (!up.has(s)) return -1; const r = find(s); if (!net.has(r)) net.set(r, ++n); return net.get(r); };
  const list = parts.filter(p => p.type !== 'wire').map(p => ({ id: p.id, type: p.type, val: p.val, par: { ...p.par }, nets: p.at.map(h => of(stripOf(h))) }));
  return { parts: list, n, of, strips: [...up.keys()], src };
}

// Plain-language checks for the mistakes everybody makes
function inspect(parts, net) {
  const out = [], pins = new Map(); for (const p of net.parts) p.nets.forEach((n, i) => { if (!pins.has(n)) pins.set(n, []); pins.get(n).push([p, i]); });
  const alone = n => (pins.get(n) || []).length < 2, say = (id, level, text) => out.push({ id, level, text }), by = new Map(parts.map(p => [p.id, p]));
  const idle = parts.filter(p => p.off), src = p => ['bat', 'fgen', 'jack'].includes(p.type), lone = !net.parts.some(src) && idle.find(src);
  if (idle.length > 3) say(null, 'warn', `${idle.length} parts are disabled, so the circuit runs as if they were not there.`); else for (const p of idle) if (p !== lone) say(p.id, 'warn', `${p.id} is disabled, so the circuit runs as if it were not there.`);
  if (lone) say(lone.id, 'warn', `${lone.id} is disabled, so there is no power and nothing can happen.`);
  if (!net.parts.length) return out;
  if (!lone && !net.parts.some(src)) say(null, 'warn', 'There is no battery yet, so nothing can happen.');
  for (const p of net.parts) {
    const c = CATALOG[p.type], nm = pinNames(by.get(p.id));
    if (p.nets.length === 2) {
      if (p.nets[0] === p.nets[1]) { say(p.id, 'bad', p.type === 'bat' ? `${p.id} is shorted: + and − are joined together.` : `${p.id} has both legs on the same strip, so no current goes through it.`); continue; }
      p.nets.forEach((n, i) => { if (alone(n)) say(p.id, 'warn', `${p.id}: the ${/^[12]$/.test(nm[i]) ? 'leg in ' + by.get(p.id).at[i] : nm[i] + ' side'} is not connected to anything.`); });
    }
    if (c.foot.k === 'dip' || p.type === 'reg5' || p.type === 'um66') {
      nm.forEach((x, i) => { if (/^(VCC|VDD|VSS|GND|V\+|V−|VS|ground|\+|−|in)$/.test(x) && alone(p.nets[i])) say(p.id, 'bad', `${p.id} has no power: pin ${i + 1} (${x}) is not connected.`); });
      const inp = { cd4017: [12, 13, 14], cd4026: [0, 1, 2, 14], cd4040: [9, 10] }[p.type] || []; for (const i of inp) if (alone(p.nets[i])) say(p.id, 'warn', `${p.id} pin ${i + 1} (${nm[i]}) is floating. Tie it to a rail.`);
      if (c.gate) for (const [a, b, y] of [[0, 1, 2], [4, 5, 3], [7, 8, 9], [11, 12, 10]]) if (!alone(p.nets[y])) for (const i of [a, b]) if (alone(p.nets[i])) say(p.id, 'warn', `${p.id} pin ${i + 1} (${nm[i]}) is floating. Tie it to something.`);
      if (p.type === 'cd4013') for (const [o, k] of [[[0, 1], [2, 3, 4, 5]], [[11, 12], [7, 8, 9, 10]]]) if (o.some(i => !alone(p.nets[i]))) for (const i of k) if (alone(p.nets[i])) say(p.id, 'warn', `${p.id} pin ${i + 1} (${nm[i]}) is floating. Tie it to a rail.`);
    }
    if (p.type === 'bjt' || p.type === 'fet') p.nets.forEach((n, i) => { if (alone(n)) say(p.id, 'warn', `${p.id}: the ${nm[i]} is not connected.`); });
  }
  return out;
}

// Pick real holes for parts written as strips ("U12", "L30", "T+"), keeping rows straight and avoiding collisions
function layout(spec) {
  const used = new Set(), hid = new Set(), segs = [], out = []; const cross = (p, q, r, s) => { const d = (a, b, c) => Math.sign((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)); return d(p, q, r) !== d(p, q, s) && d(r, s, p) !== d(r, s, q); };
  const claim = p => { for (const h of p.at) { if (used.has(h)) throw new Error(`${p.id}: hole ${h} is already used`); if (hid.has(h)) throw new Error(`${p.id}: hole ${h} is under another part`); } p.at.forEach(h => used.add(h)); for (const h of covered(p)) { if (used.has(h)) throw new Error(`${p.id}: covers hole ${h}, which is in use`); hid.add(h); } };
  const isHole = h => /^([a-j]|[TB][+-])\d+$/.test(h), fixed = [], loose = [];
  spec.forEach((p, i) => (p.at.every(isHole) ? fixed : loose).push([p, i]));
  for (const [p, i] of fixed) { p.at.forEach(h => { if (!validHole(h)) throw new Error(`${p.id}: no hole ${h}`); }); claim(p); out[i] = p; if (p.at.length === 2) segs.push([holePos(p.at[0]), holePos(p.at[1]), p.type]); }
  loose.sort((a, b) => (a[0].type === 'wire') - (b[0].type === 'wire'));
  for (const [p, i] of loose) {
    const cand = p.at.map(s => (isHole(s) ? [s] : stripHoles(s)).filter(h => validHole(h) && !used.has(h) && !hid.has(h))); let best = null, bc = 1e9; const w = p.type === 'wire', off = CATALOG[p.type].foot.k === 'off', f = CATALOG[p.type].foot;
    for (const a of cand[0]) for (const b of cand[1]) {
      if (a === b) continue; const A = holePos(a), B = holePos(b), dx = Math.abs(A.x - B.x), dz = Math.abs(A.z - B.z), len = Math.hypot(dx, dz); let c = len * (w ? .5 : .3) + (dx && dz ? Math.min(dx, dz) * (w ? .6 : 1.6) : 0);
      if (!w && !off) { if (len > f.max) continue; if (len < f.min) continue; if (p.type === 'r' && len < 3) c += 2; if ((p.type === 'led' || p.type === 'cap' || p.type === 'ecap') && len > 3.2) c += 2; }
      if (!off) for (const [P1, Q1, t] of segs) if (cross(A, B, P1, Q1)) c += t === 'wire' && w ? 2 : 4; else if (dz === 0 && P1.z === Q1.z && P1.z === A.z && Math.min(A.x, B.x) <= Math.max(P1.x, Q1.x) && Math.max(A.x, B.x) >= Math.min(P1.x, Q1.x)) c += 8;
      if (!off) for (const h of used) { const H = holePos(h); if (H.z === A.z && A.z === B.z && H.x > Math.min(A.x, B.x) && H.x < Math.max(A.x, B.x)) c += w ? 1 : 2.5; }
      if (w && Math.abs(A.z) < 2) c += .4; if (w && Math.abs(B.z) < 2) c += .4;
      if (c < bc) { bc = c; best = [a, b]; }
    }
    if (!best) throw new Error(`${p.id}: no room between ${p.at.join(' and ')}`); p.at = best; claim(p); out[i] = p; if (!off) segs.push([holePos(best[0]), holePos(best[1]), p.type]);
  }
  return out;
}

export { COLS, ROWS, ROWZ, CATALOG, RVALS, splitHole, validHole, holePos, stripOf, stripHoles, stripName, allHoles, railOK, footprint, covered, extract, inspect, layout, eng, pinNames, valText, defVal };
