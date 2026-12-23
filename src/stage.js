// stage.js: the 3D bench. Draws parts, overlays and camera; knows nothing about circuits.
import * as THREE from 'three';
import { CATALOG, ROWZ, holePos, validHole, allHoles, stripHoles, defVal } from './board.js';
import { buildModel, disposeModel, buildBoard, MAT_Y, canvasTex, std } from './models.js';

const V3 = THREE.Vector3, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const MAT = { x: 74, z: 45 };
const PROBE = ['#e8452c', '#1d9bf0', '#1fa35a', '#c254d6'];
const PLASMA = [[.05, .12, .62], [.36, .1, .74], [.76, .16, .56], [.96, .42, .27], [1, .82, .16]];
const plasma = t => { t = clamp(t, 0, 1) * 4; const i = Math.min(3, Math.floor(t)), f = t - i; return PLASMA[i].map((c, k) => lerp(c, PLASMA[i + 1][k], f)); };
const lookKey = p => JSON.stringify([p.type, p.val, p.at, p.pos, p.par?.color, p.off, p.par?.key, p.par?.wave, p.type === 'fgen' ? p.par?.freq : 0, p.par?.src]);

// A disabled part turns to flat grey, whatever it is made of
const ashes = new WeakMap(), ash = m => { let c = ashes.get(m); if (!c) { c = m.clone(); c.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(.3, .59, .11))), vec3(.74, .76, .8), .42);'); }; c.customProgramCacheKey = () => 'ash'; ashes.set(m, c); } return c; };

class Stage {
  constructor(canvas, wrap) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); this.canvas = canvas; this.wrap = wrap;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NeutralToneMapping; this.pr = Math.min(2, devicePixelRatio || 1); r.setPixelRatio(this.pr);
    const s = this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1, 2, 900); this.items = new Map(); this.parts = new THREE.Group(); s.add(this.parts);
    this.view = { x: 0, z: 0, az: 0, po: .5, d: 100 }; this.goal = { ...this.view }; this.mode = 'normal'; this.net = null; this.smoke = []; this.time = 0; this.reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; this.slow = 0;
    this.env(); this.lights(); this.bench(); s.add(this.board = buildBoard(allHoles())); this.overlays(); this.room(.65); new ResizeObserver(() => this.size()).observe(wrap); this.size();
  }
  env() { // a plain studio with soft boxes, for reflections
    const e = new THREE.Scene(), add = (w, h, d, x, y, z, c, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); e.add(m); };
    add(40, 24, 40, 0, 10, 0, '#aab2c0', .5); add(14, .2, 8, -6, 21, -4, '#fff', 9); add(.2, 9, 16, 19, 10, 2, '#e4ecff', 3.5); add(18, 7, .2, 0, 11, -19, '#fff6e8', 3); add(40, .2, 40, 0, -1.8, 0, '#5b6684', .5);
    const g = new THREE.PMREMGenerator(this.r); this.scene.environment = g.fromScene(e, .035).texture; g.dispose();
  }
  lights() {
    const k = this.key = new THREE.DirectionalLight('#fff4e4', 2); k.position.set(-34, 78, 26); k.castShadow = true; k.shadow.mapSize.set(4096, 4096); const c = k.shadow.camera; c.left = -74; c.right = 74; c.top = 52; c.bottom = -52; c.near = 10; c.far = 180; k.shadow.bias = -.0006; k.shadow.normalBias = .06; k.shadow.radius = 5; this.scene.add(k, k.target);
    this.fill = new THREE.HemisphereLight('#e8efff', '#7c86a8', .5); this.scene.add(this.fill); this.pool = Array.from({ length: 5 }, () => { const l = new THREE.PointLight('#fff', 0, 34, 1.7); this.scene.add(l); return l; });
  }
  bench() {
    const N = 640, t = canvasTex(N, N, g => { g.fillStyle = '#1d4fd7'; g.fillRect(0, 0, N, N); g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 2; for (let i = 0; i <= 10; i++) { const p = i * N / 10; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, N); g.moveTo(0, p); g.lineTo(N, p); g.stroke(); } g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = 4; g.strokeRect(0, 0, N, N); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(.1, .1); t.anisotropy = 16;
    const rr = (x, z, r) => { const s = new THREE.Shape(); s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.absarc(x - r, -z + r, r, -Math.PI / 2, 0); s.lineTo(x, z - r); s.absarc(x - r, z - r, r, 0, Math.PI / 2); s.lineTo(-x + r, z); s.absarc(-x + r, z - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -z + r); s.absarc(-x + r, -z + r, r, Math.PI, Math.PI * 1.5); return s; };
    const g = new THREE.ExtrudeGeometry(rr(MAT.x, MAT.z, 3), { depth: .5, bevelEnabled: false, curveSegments: 8 }); g.rotateX(-Math.PI / 2); const mat = new THREE.Mesh(g, [new THREE.MeshStandardMaterial({ map: t, roughness: .82 }), std('#143a9f', .8)]); mat.position.y = MAT_Y - .5; mat.receiveShadow = true; this.scene.add(mat);
    const tb = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshStandardMaterial({ color: '#d9dce3', roughness: .9 })); tb.rotation.x = -Math.PI / 2; tb.position.y = MAT_Y - .52; tb.receiveShadow = true; this.scene.add(tb);
  }
  overlays() {
    const inst = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.count = 0; o.frustumCulled = false; o.renderOrder = 3; this.scene.add(o); return o; }, sq = new THREE.PlaneGeometry(.86, .86); sq.rotateX(-Math.PI / 2); const ring = new THREE.RingGeometry(.42, .62, 28); ring.rotateX(-Math.PI / 2);
    this.hl = inst(sq, new THREE.MeshBasicMaterial({ color: '#ff5a3c', transparent: true, opacity: .42, depthWrite: false }), 260); this.tg = inst(ring, new THREE.MeshBasicMaterial({ color: '#e8301a', transparent: true, depthWrite: false, depthTest: false }), 260); this.tg.renderOrder = 9;
    this.volt = inst(sq.clone(), new THREE.MeshBasicMaterial({ transparent: true, opacity: .82, depthWrite: false }), 830); this.dots = inst(new THREE.SphereGeometry(.24, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffe95c' }), 1600); this.dots.renderOrder = 4;
    this.pins = PROBE.map(c => { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.CylinderGeometry(.09, .06, 3.4, 10), std('#cfd2d6', .3, 1)), b = new THREE.Mesh(new THREE.CylinderGeometry(.42, .2, 2.2, 16), std(c, .45)), t = new THREE.Mesh(new THREE.SphereGeometry(.42, 16, 10), std(c, .45)); a.position.y = 1.2; b.position.y = 3.6; t.position.y = 4.7; g.add(a, b, t); g.rotation.set(.2, 0, -.22); g.visible = false; this.scene.add(g); return g; });
    this.hands = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(new THREE.TorusGeometry(.62, .13, 8, 26), new THREE.MeshBasicMaterial({ color: '#e8301a', depthTest: false, transparent: true })); m.rotation.x = Math.PI / 2; m.renderOrder = 10; m.visible = false; this.scene.add(m); return m; });
    this.hullMat = new THREE.MeshBasicMaterial({ color: '#ff3d1f', side: THREE.BackSide }); this.hullMat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal + vec3(1e-5)) * .13;'); }; this.hull = new THREE.Group(); this.scene.add(this.hull);
    this.puffT = canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.5, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }); this.M = new THREE.Matrix4();
  }
  size() { const w = Math.max(1, this.wrap.clientWidth), h = Math.max(1, this.wrap.clientHeight); if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.framed) this.frame(...this.framed); }
  room(v) { const L = Math.pow(v, 1.35); this.lv = v; this.key.intensity = .02 + 3.1 * L; this.fill.intensity = .04 + .7 * L; this.scene.environmentIntensity = .035 + .75 * L; this.r.toneMappingExposure = 1.05 + .25 * (1 - v); this.wall(); }
  wall() { const q = getComputedStyle(this.wrap).backgroundColor; if (q === this.wq && this.wv === this.lv) return; this.wq = q; this.wv = this.lv; this.scene.background = new THREE.Color(q.startsWith('rgb(') ? q : '#d9dce3').multiplyScalar(.02 + .85 * Math.pow(this.lv, 1.35)); } // backdrop follows the page's theme

  // ---- parts
  sync(parts) {
    const seen = new Set(); let ch = false;
    for (const p of parts) {
      seen.add(p.id); const k = lookKey(p); let it = this.items.get(p.id);
      if (!it || it.key !== k) { const drop = it ? 0 : 1, was = it?.dead; if (it) this.remove(it); const g = buildModel(p); g.traverse(o => { o.userData.pid = p.id; }); this.parts.add(g); it = { p, g, key: k, drop: this.reduce ? 0 : drop, dead: false, was, flow: 0, amp: 0 }; if (p.off) this.cross(it); if (it.drop) g.position.y = 4; this.items.set(p.id, it); this.pathOf(it); ch = true; if (this.mode === 'volt') this.tintWire(it, true); }
      it.p = p; const u = it.g.userData; if (u.setPos) u.setPos(p.par.pos ?? .5); if (u.setOn) u.setOn(p.par.on);
    }
    for (const [id, it] of this.items) if (!seen.has(id)) { this.remove(it); this.items.delete(id); ch = true; }
    if (ch) { this.dirty = 14; this.select(this.sel); }
  }
  cross(it) { // disabled: grey, with a red X that always faces you and is never hidden
    it.g.traverse(o => { if (o.isSprite) o.visible = false; else if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(ash) : ash(o.material); });
    const m = this.xm || (this.xm = new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true, toneMapped: false, map: canvasTex(192, 192, g => { g.lineCap = 'round'; for (const [c, w] of [['#fff', 44], ['#e0220f', 27]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(30, 30); g.lineTo(162, 162); g.moveTo(162, 30); g.lineTo(30, 162); g.stroke(); } }) }));
    const x = new THREE.Sprite(m), b = this.boxOf(it), z = b.getSize(new V3()), P = it.g.userData.path; if (it.p.type === 'wire' && P) x.position.copy(P[P.length >> 1]); else b.getCenter(x.position); x.scale.setScalar(clamp(1.2 * Math.sqrt(z.x * Math.max(z.z, z.y)), 2.7, 13)); x.renderOrder = 12; x.raycast = () => {}; x.userData.pid = it.p.id; it.g.add(x);
  }
  remove(it) { this.parts.remove(it.g); disposeModel(it.g); }
  pathOf(it) { const P = it.g.userData.path; if (!P) return; const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + (i === it.g.userData.pathBreak ? 0 : P[i].distanceTo(P[i - 1]))); it.L = L; }
  burn(id) { const it = this.items.get(id); if (!it || it.dead) return; it.dead = true; const ch = std('#1d1714', .96), m = this.middle(id); it.g.traverse(o => { if (o.isMesh && o.material.metalness !== 1) o.material = Array.isArray(o.material) ? o.material.map(() => ch) : ch; if (o.isSprite) o.visible = false; }); if (it.g.userData.light) it.g.userData.light.lum = 0; if (!it.was) for (let i = 0; i < 16; i++) this.puff(m, 1.6); }
  revive(ids) { for (const [id, it] of this.items) if (it.dead && !ids.includes(id)) { it.key = ''; it.dead = false; } }
  puff(m, big = 1) { if (this.smoke.length > 70) return; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.puffT, color: '#8f8d8a', transparent: true, opacity: .5, depthWrite: false })); s.position.copy(m).add(new V3((Math.random() - .5) * 1.6, .5 + Math.random(), (Math.random() - .5) * 1.6)); s.scale.setScalar(1); s.raycast = () => {}; s.userData = { t: 0, v: new V3((Math.random() - .5) * 2, 4 + Math.random() * 5, (Math.random() - .5) * 2), big }; this.scene.add(s); this.smoke.push(s); }
  middle(id) { const it = this.items.get(id), v = new V3(); if (!it) return v; const b = this.boxOf(it); b.getCenter(v); return v; }
  boxOf(it) { return this.solid(CATALOG[it.p.type].foot.k === 'off' ? it.g.children[0] : it.g); }
  solid(o) { const b = new THREE.Box3(), t = new THREE.Box3(); o.updateWorldMatrix(true, true); o.traverse(m => { if (m.isMesh) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); b.union(t.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); } }); return b; }

  // ---- camera
  frame(pts, pad = 1.08) { // fit a list of points
    this.framed = [pts, pad]; const g = this.goal, c = this.cam, b = new THREE.Box3().setFromPoints(pts), m = b.getCenter(new V3()); g.x = m.x; g.z = m.z + (b.max.y - 0) * .1; let lo = 20, hi = 420; const keep = { ...this.view };
    for (let i = 0; i < 18; i++) { const d = (lo + hi) / 2; Object.assign(this.view, g, { d }); this.place(); let ok = true; for (const p of pts) { const q = p.clone().project(c); if (Math.abs(q.x) * pad > .97 || Math.abs(q.y) * pad > .94) { ok = false; break; } } if (ok) hi = d; else lo = d; } g.d = hi;
    let y0 = 9, y1 = -9; g.d = hi; Object.assign(this.view, g); this.place(); for (const p of pts) { const q = p.clone().project(c); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); } g.z -= (y0 + y1) / 2 * hi * Math.tan(c.fov * Math.PI / 360) / Math.max(.4, Math.cos(g.po)); Object.assign(this.view, this.reduce || !this.shown ? g : keep); this.place(); this.shown = true;
  }
  frameParts() { const pts = [], bx = b => { for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) pts.push(new V3(x, y, z)); }; let any = false; const B = new THREE.Box3(); for (const it of this.items.values()) { any = true; const y = it.g.position.y; it.g.position.y = 0; it.g.updateMatrixWorld(true); B.union(this.boxOf(it)); it.g.position.y = y; } if (any) { B.min.x = Math.min(B.min.x, -20); B.max.x = Math.max(B.max.x, 12); B.min.z = Math.min(B.min.z, -11); B.max.z = Math.max(B.max.z, 11); bx(B); } else bx(new THREE.Box3(new V3(-35, -3, -12), new V3(35, 2, 12))); this.frame(pts); }
  place() { const v = this.view, c = this.cam, r = v.d * Math.sin(v.po); c.position.set(v.x + r * Math.sin(v.az), v.d * Math.cos(v.po), v.z + r * Math.cos(v.az)); c.lookAt(v.x, 0, v.z); c.updateMatrixWorld(); }
  orbit(dx, dy) { this.framed = null; this.goal.az -= dx * .005; this.goal.po = clamp(this.goal.po - dy * .005, .04, 1.42); }
  pan(dx, dy) { this.framed = null; const g = this.goal, k = g.d * Math.tan(this.cam.fov * Math.PI / 360) * 2 / this.h, c = Math.cos(g.az), s = Math.sin(g.az), u = dx * k, v = dy * k / Math.max(.35, Math.cos(g.po)); g.x = clamp(g.x - u * c - v * s, -MAT.x, MAT.x); g.z = clamp(g.z + u * s - v * c, -MAT.z, MAT.z); }
  zoom(f, sx, sy) { this.framed = null; const g = this.goal, d = clamp(g.d * f, 16, 420), a = sx === undefined ? null : this.ground(sx, sy, 0); if (a) { const k = 1 - d / g.d; g.x = clamp(g.x + (a.x - g.x) * k, -MAT.x, MAT.x); g.z = clamp(g.z + (a.z - g.z) * k, -MAT.z, MAT.z); } g.d = d; }
  look(name) { const g = this.goal; g.az = 0; g.po = name === 'top' ? .04 : name === 'low' ? 1.12 : .5; if (name === 'low') g.az = -.45; this.frameParts(); }

  // ---- picking
  ray(sx, sy) { const r = this.rc || (this.rc = new THREE.Raycaster()); r.setFromCamera(new THREE.Vector2(sx / this.w * 2 - 1, 1 - sy / this.h * 2), this.cam); return r; }
  ground(sx, sy, y = 0) { const r = this.ray(sx, sy).ray, t = (y - r.origin.y) / r.direction.y; return t > 0 ? r.at(t, new V3()) : null; }
  hole(sx, sy, slack = .85) { const p = this.ground(sx, sy, 0); if (!p) return null; const c = Math.round(p.x + 32); let best = null, bd = slack; for (const r in ROWZ) for (const cc of [c, c - 1, c + 1]) { const h = r + cc; if (!validHole(h)) continue; const d = Math.hypot(p.x - (cc - 32), p.z - ROWZ[r]); if (d < bd) { bd = d; best = h; } } return best; }
  pick(sx, sy) {
    const hit = this.ray(sx, sy).intersectObjects(this.parts.children, true).find(h => h.object.isMesh && h.object.material.opacity !== 0); if (hit) return { id: hit.object.userData.pid, point: hit.point };
    let best = null, bd = 9; const v = new V3(); for (const it of this.items.values()) if (it.p.type === 'wire') for (const q of it.g.userData.path) { v.copy(q); const s = this.screen(v), d = Math.hypot(s.x - sx, s.y - sy); if (d < bd) { bd = d; best = it.p.id; } } return best ? { id: best } : null;
  }
  screen(v) { const q = v.clone().project(this.cam); return { x: (q.x + 1) / 2 * this.w, y: (1 - q.y) / 2 * this.h, z: q.z }; }
  holeScreen(h) { const p = holePos(h); return this.screen(new V3(p.x, 0, p.z)); }

  // ---- overlays
  dress(m, holes) { let i = 0; for (const h of holes) { const p = holePos(h); m.setMatrixAt(i++, this.M.makeTranslation(p.x, .025, p.z)); } m.count = i; m.instanceMatrix.needsUpdate = true; }
  highlight(holes) { const k = holes.join(); if (k === this.hlk) return; this.hlk = k; this.dress(this.hl, holes); }
  targets(holes) { const k = holes.join(); if (k === this.tgk) return; this.tgk = k; this.dress(this.tg, holes); }
  handles(holes) { this.hands.forEach((m, i) => { const h = holes[i]; m.visible = !!h; if (h) { const p = holePos(h); m.position.set(p.x, .12, p.z); } }); }
  probes(list) { this.pins.forEach((g, i) => { g.visible = !!list[i]; if (list[i]) { const p = holePos(list[i]); g.position.set(p.x, 0, p.z); } }); this.dirty = Math.max(this.dirty || 0, 2); }
  select(id) { this.sel = id; this.hull.clear(); const it = this.items.get(id); if (!it) return; it.g.updateMatrixWorld(true); it.g.traverse(o => { if (o.isMesh && o.geometry.type !== 'PlaneGeometry' && o.material.opacity !== 0) { const m = new THREE.Mesh(o.geometry, this.hullMat); m.matrixAutoUpdate = false; m.userData.src = o; m.raycast = () => {}; this.hull.add(m); } }); }
  ghost(slot, p, bad) { // see-through preview: slot 'tool' follows the pointer, 'guide' shows the next step
    this.gh = this.gh || {}; const k = p ? lookKey(p) + !!bad : ''; const old = this.gh[slot]; if (old?.k === k) return; if (old?.g) { this.scene.remove(old.g); old.g.traverse(o => { if (o.userData.gm) [].concat(o.material).forEach(m => m.dispose()); }); disposeModel(old.g); }
    if (!p) { this.gh[slot] = null; return; } const g = buildModel(p); g.traverse(o => { if (o.isSprite) { o.visible = false; return; } if (!o.isMesh) return; o.castShadow = false; const f = m => { const c = m.clone(); c.transparent = true; c.opacity = Math.min(.62, c.opacity); if (bad && c.color) c.color.set('#e8301a'); return c; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); o.userData.gm = true; }); g.position.y = .05; this.scene.add(g); this.gh[slot] = { k, g };
  }

  // ---- views
  setMode(m) { if (m === this.mode) return; this.mode = m; for (const it of this.items.values()) this.tintWire(it, m === 'volt'); if (m !== 'volt') this.volt.count = 0; if (m !== 'flow') this.dots.count = 0; }
  tintWire(it, on) { if (it.p.type !== 'wire' || it.p.off) return; const w = it.g.children[0]; if (on && !it.wm) { it.wo = w.material; it.wm = new THREE.MeshStandardMaterial({ roughness: .5 }); w.material = it.wm; } else if (!on && it.wm) { w.material = it.wo; it.wm.dispose(); it.wm = null; } }
  paintVolts(strips, vmin, vmax) { // strips: [[name, volts]]
    let i = 0; const c = new THREE.Color(), k = vmax - vmin || 1; for (const [s, v] of strips) { const q = plasma((v - vmin) / k); c.setRGB(q[0], q[1], q[2], THREE.SRGBColorSpace); for (const h of stripHoles(s)) { if (i >= 830) break; const p = holePos(h); this.volt.setMatrixAt(i, this.M.makeTranslation(p.x, .016, p.z)); this.volt.setColorAt(i, c); i++; } }
    this.volt.count = i; this.volt.instanceMatrix.needsUpdate = true; if (this.volt.instanceColor) this.volt.instanceColor.needsUpdate = true; for (const it of this.items.values()) if (it.wm) { const s = this.stripV?.get(it.p.id); if (s !== undefined) { const q = plasma((s - vmin) / k); it.wm.color.setRGB(q[0], q[1], q[2], THREE.SRGBColorSpace); } }
  }
  flowDots(dt) {
    let n = 0; const gap = 1.7, M = this.M, v = new V3(); for (const it of this.items.values()) { if (!it.L) continue; const I = it.amp, a = Math.abs(I); if (a < 2e-6) continue; const s = clamp(Math.log10(a / 1e-6) / 5, 0, 1); it.flow += Math.sign(I) * (1 + 17 * s * s) * dt; const P = it.g.userData.path, L = it.L, T = L.at(-1); let o = ((it.flow % gap) + gap) % gap, j = 1; const z = .45 + .85 * s; for (; o < T && n < 1600; o += gap) { while (j < L.length - 1 && L[j] < o) j++; const f = (o - L[j - 1]) / (L[j] - L[j - 1] || 1); v.lerpVectors(P[j - 1], P[j], f); M.makeScale(z, z, z).setPosition(v.x, v.y + (it.p.type === 'wire' ? .26 : .2), v.z); this.dots.setMatrixAt(n++, M); } } this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true;
  }

  // ---- one picture
  render(dt, ext) { // ext(id) -> Float32Array of live outputs, or null
    const v = this.view, g = this.goal, k = 1 - Math.exp(-dt * 13); let mv = 0; for (const a in g) { const d = g[a] - v[a]; mv += Math.abs(d); v[a] += d * k; } this.place(); this.time += dt;
    const lit = []; for (const it of this.items.values()) { if (it.drop) { it.drop = Math.max(0, it.drop - dt * 5.5); it.g.position.y = 4 * it.drop * it.drop; this.dirty = Math.max(this.dirty || 0, 2); } const u = it.g.userData; if (it.dead) continue; const e = ext(it.p.id); if (e && u.anim && e.length) u.anim(e, dt); if (u.light && u.light.lum > .04) lit.push(u.light); }
    lit.sort((a, b) => b.lum - a.lum); this.pool.forEach((l, i) => { const s = lit[i]; l.intensity = s ? s.lum * (95 - 55 * this.lv) : 0; if (s) { l.position.copy(s.pos); l.color.set(s.color); } });
    for (let i = this.smoke.length - 1; i >= 0; i--) { const s = this.smoke[i], u = s.userData; u.t += dt; const f = u.t / 2.4; if (f >= 1) { this.scene.remove(s); s.material.dispose(); this.smoke.splice(i, 1); continue; } s.position.addScaledVector(u.v, dt * (1 - f * .6)); s.scale.setScalar((1.2 + f * 6) * u.big); s.material.opacity = .5 * (1 - f) * Math.min(1, f * 12); }
    const pu = this.reduce ? 1 : .55 + .45 * Math.sin(this.time * 5); this.tg.material.opacity = .35 + .6 * pu; if (this.gh?.guide) this.gh.guide.g.traverse(o => { if (o.userData.gm) for (const m of [].concat(o.material)) m.opacity = .25 + .35 * pu; });
    if (this.mode === 'flow') this.flowDots(dt); for (const m of this.hull.children) { m.matrix.copy(m.userData.src.matrixWorld); }
    if (this.dirty) { this.r.shadowMap.needsUpdate = true; this.dirty--; } this.r.render(this.scene, this.cam);
    if (dt > .024 && dt < .2) { if (++this.slow > 90 && this.pr > 1) { this.pr = Math.max(1, this.pr - .5); this.r.setPixelRatio(this.pr); this.r.setSize(this.w, this.h, false); this.slow = 0; } } else this.slow = Math.max(0, this.slow - 1);
  }

  // Pictures for the parts drawer, drawn with the same models
  thumb(type, out, val) {
    const T = this.ts || (this.ts = (() => { const s = new THREE.Scene(); s.environment = this.scene.environment; s.environmentIntensity = .9; const l = new THREE.DirectionalLight('#fff4e4', 2.4); l.position.set(-6, 14, 9); s.add(l); return { s, c: new THREE.PerspectiveCamera(24, 1, .5, 400) }; })()), f = CATALOG[type].foot, w = out.width, h = out.height;
    const at = f.k === 'flex' ? ['e30', 'e' + (30 + (type === 'wire' ? 6 : f.def))] : f.k === 'off' ? ['e30', 'e32'] : f.k === 'row' ? Array.from({ length: f.n }, (_, i) => 'e' + (30 + i * (f.gap || 1))) : f.k === 'dip' ? [...Array.from({ length: f.n / 2 }, (_, i) => 'f' + (30 + i)), ...Array.from({ length: f.n / 2 }, (_, i) => 'e' + (29 + f.n / 2 - i))] : f.k === 'quad' ? ['e30', 'f30', 'e32', 'f32'] : f.k === 'relay' ? ['f30', 'e30', 'f32', 'f34', 'e34'] : [...[0, 1, 2, 3, 4].map(i => 'g' + (30 + i)), ...[4, 3, 2, 1, 0].map(i => 'c' + (30 + i))];
    const p = { id: 'P1', type, val: val ?? defVal(type), at, par: { ...CATALOG[type].par }, pos: [0, 0] }, g = buildModel(p); if (f.k === 'off') while (g.children.length > 1) { const c = g.children[1]; g.remove(c); if (c.userData.own) c.geometry.dispose(); } T.s.add(g);
    const b = this.solid(g), m = b.getCenter(new V3()), R = b.getSize(new V3()).length() / 2, c = T.c, az = f.k === 'dip' || type === 'seg7' ? -.35 : -.5, po = f.k === 'off' && type !== 'motor' ? .75 : 1; c.aspect = w / h; c.updateProjectionMatrix(); const d = R / Math.sin(12 * Math.PI / 180) * (type === 'wire' || type === 'r' ? .86 : .94); c.position.set(m.x + d * Math.sin(po) * Math.sin(az), m.y + d * Math.cos(po), m.z + d * Math.sin(po) * Math.cos(az)); c.lookAt(m);
    const r = this.r, pr = r.getPixelRatio(), vw = w / pr, vh = h / pr, ex = r.toneMappingExposure; r.toneMappingExposure = 1.05; r.setViewport(0, 0, vw, vh); r.setScissor(0, 0, vw, vh); r.setScissorTest(true); r.setClearColor(0, 0); r.clear(); const sm = r.shadowMap.enabled; r.render(T.s, c); r.shadowMap.enabled = sm; const cv = r.domElement; out.getContext('2d').drawImage(cv, 0, cv.height - h, w, h, 0, 0, w, h); r.setScissorTest(false); r.setViewport(0, 0, this.w, this.h); r.toneMappingExposure = ex; T.s.remove(g); disposeModel(g);
  }
}
export { Stage, PROBE, plasma, MAT };
