// ============================================================================================================
// daynight.js API layer: a scene graph, camera, controls, picking, labels, tweens, particles, physics, models
// and saves on top of the Poly3D-GL renderer above (R3GL, with the R3 CPU renderer as a fallback).
//
// World: Y is up, +X is right and +Z points away from a camera at yaw 0 (left-handed, like Unity).
// Angles are radians. Yaw turns right, positive pitch tilts down, roll tips the right side down.
// Colours: '#ff3ea5', '#f3a', 'rgb(255,62,165)', 0xff3ea5, [255,62,165] or a name such as 'pink'.
// ============================================================================================================
const DN = { version: '1.0.0' };

// ---------------------------------------------------------------- small helpers
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
};
const v3 = (v, d) => v === undefined || v === null ? (d || [0, 0, 0]).slice() : typeof v === 'number' ? [v, v, v] : [+v[0] || 0, +v[1] || 0, +v[2] || 0];

const NAMED = {
  white: 0xffffff, black: 0x000000, gray: 0x808080, grey: 0x808080, silver: 0xc0c0c0, red: 0xff3b3b, orange: 0xff7a3d,
  amber: 0xffb02e, gold: 0xf5b73b, yellow: 0xffe14d, lime: 0x9dff3d, green: 0x3dff8a, teal: 0x2ee6c6, cyan: 0x3ff0ff,
  sky: 0x5fb8ff, blue: 0x3d6bff, indigo: 0x5b3dff, violet: 0x8a5cff, purple: 0xa23dff, magenta: 0xff3df0, pink: 0xff3ea5,
  rose: 0xff5d8a, peach: 0xffb89a, brown: 0x8a5a3c, night: 0x0b0618
};
// any colour form -> [r,g,b] 0-255
function color(c, d) {
  if (c === undefined || c === null) return d ? d.slice() : [255, 255, 255];
  if (Array.isArray(c)) return c.length >= 3 && c[0] <= 1 && c[1] <= 1 && c[2] <= 1 && (c[0] % 1 || c[1] % 1 || c[2] % 1)
    ? [c[0] * 255, c[1] * 255, c[2] * 255] : [c[0], c[1], c[2]];
  if (typeof c === 'number') return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  const s = String(c).trim().toLowerCase();
  if (NAMED[s] !== undefined) return color(NAMED[s]);
  if (s[0] === '#') {
    const h = s.slice(1);
    if (h.length === 3 || h.length === 4) return [0, 1, 2].map(i => parseInt(h[i] + h[i], 16));
    return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) || 0);
  }
  const m = s.match(/rgba?\(([^)]+)\)/);
  if (m) return m[1].split(/[\s,\/]+/).slice(0, 3).map(Number);
  return d ? d.slice() : [255, 255, 255];
}
DN.color = color;
DN.V3 = V3;
DN.clamp = clamp;
DN.lerp = lerp;

// seeded random numbers and smooth 2D noise, handy for procedural worlds
DN.random = function (seed) {
  let s = (seed === undefined ? Math.random() * 4294967296 : seed) >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  return r;
};
DN.noise = function (x, y, seed) {
  const h = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7 + (seed || 0) * 74.7) * 43758.5453; return v - Math.floor(v); };
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  return lerp(lerp(h(xi, yi), h(xi + 1, yi), su), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), su), sv);
};

// Catmull-Rom curve through points: curve.at(t) for 0..1, curve.sample(n) for n+1 evenly spaced points, curve.length
DN.curve = function (points, closed) {
  const P = points.map(p => v3(p)), n = P.length;
  const seg = closed ? n : n - 1;
  const get = i => closed ? P[(i % n + n) % n] : P[clamp(i, 0, n - 1)];
  const at = t => {
    t = clamp(t, 0, 1) * seg; const i = Math.min(Math.floor(t), seg - 1), f = t - i;
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2), f2 = f * f, f3 = f2 * f;
    return [0, 1, 2].map(k => .5 * (2 * p1[k] + (-p0[k] + p2[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * f3));
  };
  // arc-length table so that at(t) can also be walked at an even speed with atLength(u)
  const N = Math.max(16, seg * 24), L = [0]; let prev = at(0);
  for (let i = 1; i <= N; i++) { const q = at(i / N); L.push(L[i - 1] + V3.dist(prev, q)); prev = q; }
  const length = L[N];
  const atLength = u => {
    const d = clamp(u, 0, 1) * length; let lo = 0, hi = N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] < d) lo = m; else hi = m; }
    const f = (d - L[lo]) / ((L[hi] - L[lo]) || 1); return at((lo + f) / N);
  };
  const tangent = t => V3.norm(V3.sub(at(Math.min(1, t + 1e-3)), at(Math.max(0, t - 1e-3))));
  const sample = k => { const o = []; for (let i = 0; i <= k; i++) o.push(atLength(i / k)); return o; };
  return { points: P, at, atLength, tangent, sample, length };
};

// ---------------------------------------------------------------- rotation matrices (3 columns: local X, Y, Z axes in world space)
const rY = (v, c, s) => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
const rX = (v, c, s) => [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
const rZ = (v, c, s) => [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]];
function eulerM(p, y, r) {
  const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p), cr = Math.cos(r), sr = Math.sin(r);
  const t = v => rY(rX(rZ(v, cr, sr), cp, sp), cy, sy);
  return [...t([1, 0, 0]), ...t([0, 1, 0]), ...t([0, 0, 1])];
}
const mApply = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
const mMul = (a, b) => [...mApply(a, [b[0], b[1], b[2]]), ...mApply(a, [b[3], b[4], b[5]]), ...mApply(a, [b[6], b[7], b[8]])];
const mT = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
// a rotation whose Y axis points along d (used by from/to shapes)
function alignY(d) {
  const y = V3.norm(d), ref = Math.abs(y[1]) < .95 ? [0, 1, 0] : [1, 0, 0];
  const x = V3.norm(V3.cross(ref, y)), z = V3.cross(x, y);
  return [...x, ...y, ...z];
}
// rotation matrix -> quaternion [x,y,z,w]
function mQuat(m) {
  const t = m[0] + m[4] + m[8];
  let x, y, z, w;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (m[5] - m[7]) / s; y = (m[6] - m[2]) / s; z = (m[1] - m[3]) / s; }
  else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; w = (m[5] - m[7]) / s; x = s / 4; y = (m[3] + m[1]) / s; z = (m[6] + m[2]) / s; }
  else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; w = (m[6] - m[2]) / s; x = (m[3] + m[1]) / s; y = s / 4; z = (m[7] + m[5]) / s; }
  else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; w = (m[1] - m[3]) / s; x = (m[6] + m[2]) / s; y = (m[7] + m[5]) / s; z = s / 4; }
  return [x, y, z, w];
}
// yaw/pitch that make a forward (+Z) axis point along d
const aimAngles = d => { const n = V3.norm(d); return { yaw: Math.atan2(n[0], n[2]), pitch: Math.atan2(-n[1], Math.hypot(n[0], n[2])) }; };
DN.math = { eulerM, mApply, mMul, alignY, mQuat, aimAngles };

// ---------------------------------------------------------------- events
class Emitter {
  constructor() { this._ev = {}; }
  on(type, fn) { (this._ev[type] = this._ev[type] || []).push(fn); return this; }
  once(type, fn) { const w = (...a) => { this.off(type, w); fn.apply(this, a); }; return this.on(type, w); }
  off(type, fn) { const l = this._ev[type]; if (l) this._ev[type] = fn ? l.filter(f => f !== fn) : []; return this; }
  emit(type, ...a) { const l = this._ev[type]; if (!l || !l.length) return false; for (const f of l.slice()) { try { f.apply(this, a); } catch (e) { console.error('[daynight]', type, e); } } return true; }
  has(type) { const l = this._ev[type]; return !!(l && l.length); }
}
DN.Emitter = Emitter;

// ---------------------------------------------------------------- scene graph
let NODE_ID = 0;
class Node extends Emitter {
  constructor(o) {
    super(); o = o || {};
    this.type = 'group';
    this.uid = ++NODE_ID;
    this.name = o.name || '';
    this.position = v3(o.position);
    this.rotation = v3(o.rotation);
    if (o.yaw !== undefined) this.rotation[1] = o.yaw;
    if (o.pitch !== undefined) this.rotation[0] = o.pitch;
    if (o.roll !== undefined) this.rotation[2] = o.roll;
    this.scale = o.scale === undefined ? [1, 1, 1] : v3(o.scale);
    this.visible = o.visible !== false;
    this.pickable = o.pickable !== false;
    this.children = [];
    this.parent = null;
    this.data = o.data || {};
    this.body = null;
    this._wp = this.position.slice(); this._wm = eulerM(0, 0, 0); this._ws = [1, 1, 1];
    if (o.on) for (const k in o.on) this.on(k, o.on[k]);
    if (o.update) this.on('update', o.update);
  }
  get x() { return this.position[0]; } set x(v) { this.position[0] = v; }
  get y() { return this.position[1]; } set y(v) { this.position[1] = v; }
  get z() { return this.position[2]; } set z(v) { this.position[2] = v; }
  get pitch() { return this.rotation[0]; } set pitch(v) { this.rotation[0] = v; }
  get yaw() { return this.rotation[1]; } set yaw(v) { this.rotation[1] = v; }
  get roll() { return this.rotation[2]; } set roll(v) { this.rotation[2] = v; }
  get app() { let n = this; while (n.parent) n = n.parent; return n._app || null; }
  add(...nodes) {
    for (const n of nodes) {
      if (!n || n === this) continue;
      if (n.parent) n.parent.remove(n);
      n.parent = this; this.children.push(n);
      const app = this.app; if (app) n.traverse(c => app._attach(c));
    }
    return nodes[0];
  }
  remove(...nodes) {
    for (const n of nodes) {
      const i = this.children.indexOf(n); if (i < 0) continue;
      const app = this.app; if (app) n.traverse(c => app._detach(c));
      this.children.splice(i, 1); n.parent = null;
    }
    return this;
  }
  destroy() { if (this.parent) this.parent.remove(this); this.emit('destroy'); this._ev = {}; }
  set(o) {
    for (const k in o) {
      const v = o[k];
      if (k === 'position' || k === 'rotation' || k === 'scale') this[k] = v3(v);
      else if (k === 'color' && this.material) this.material.color = color(v);
      else if (this.material && k in this.material && k !== 'color') this.material[k] = v;
      else this[k] = v;
    }
    return this;
  }
  traverse(fn) { fn(this); for (const c of this.children.slice()) c.traverse(fn); return this; }
  find(name) { let r = null; this.traverse(n => { if (!r && n !== this && (n.name === name || n.uid === name)) r = n; }); return r; }
  findAll(test) { const r = []; this.traverse(n => { if (n !== this && (typeof test === 'function' ? test(n) : n.name === test)) r.push(n); }); return r; }
  worldPosition() { return this._wp.slice(); }
  // turn so +Z faces a world point (or another node)
  lookAt(t) { const p = t instanceof Node ? t._wp : t, a = aimAngles(V3.sub(p, this._wp)); this.rotation[1] = a.yaw; this.rotation[0] = a.pitch; return this; }
  forward() { return [this._wm[6], this._wm[7], this._wm[8]]; }
  localToWorld(p) { return V3.add(this._wp, mApply(this._wm, [p[0] * this._ws[0], p[1] * this._ws[1], p[2] * this._ws[2]])); }
  _world(pp, pm, ps) {
    const lp = this.position;
    this._wp = pp ? V3.add(pp, mApply(pm, [lp[0] * ps[0], lp[1] * ps[1], lp[2] * ps[2]])) : lp.slice();
    const lm = eulerM(this.rotation[0], this.rotation[1], this.rotation[2]);
    this._wm = pm ? mMul(pm, lm) : lm;
    this._ws = ps ? [ps[0] * this.scale[0], ps[1] * this.scale[1], ps[2] * this.scale[2]] : this.scale.slice();
  }
}
DN.Node = Node;
DN.group = o => new Node(o);

// ---------------------------------------------------------------- materials
// pattern names for the GPU texture atlas; numbers 1-8 are the classic world-space patterns
const PATTERNS = { blocks: 10, speckle: 11, stone: 12, waves: 13, diamond: 14, stripes: 15, tiles: 16, weave: 17, rock: 18, sand: 19, panels: 20, planks: 21, plaster: 22, shingles: 23, bricks: 24 };
DN.patterns = PATTERNS;
class Material {
  constructor(o) {
    o = o || {};
    this.color = color(o.color, [220, 220, 230]);
    this.emissive = +o.emissive || 0;
    this.metalness = o.metalness === undefined ? 0 : +o.metalness;
    this.roughness = o.roughness === undefined ? .6 : +o.roughness;
    this.specular = o.specular === undefined ? .35 : +o.specular;
    this.clearcoat = !!o.clearcoat;
    this.pattern = o.pattern === undefined ? 0 : o.pattern;
    this.outline = o.outline !== false;
  }
  tx() { const p = this.pattern; return typeof p === 'number' ? p : PATTERNS[p] || 0; }
}
DN.Material = Material;

// ---------------------------------------------------------------- shapes
const SHAPES = ['box', 'sphere', 'ellipsoid', 'capsule', 'cylinder', 'cone', 'tube', 'plane', 'mesh', 'model'];
class Mesh extends Node {
  constructor(kind, o) {
    super(o); o = o || {};
    this.type = kind;
    this.material = o.material instanceof Material ? o.material : new Material(o);
    this.size = v3(o.size, [1, 1, 1]);
    if (o.width !== undefined) this.size[0] = o.width;
    if (o.height !== undefined) this.size[1] = o.height;
    if (o.depth !== undefined) this.size[2] = o.depth;
    this.radius = o.radius === undefined ? (kind === 'tube' ? .3 : .5) : o.radius;
    this.radius2 = o.radius2 === undefined ? this.radius : o.radius2;
    this.height = o.height === undefined ? 1 : o.height;
    this.segments = o.segments || 20;
    this.points = o.points ? o.points.map(p => v3(p)) : null;
    this.faces = o.faces || null;
    this.from = o.from ? v3(o.from) : null;
    this.to = o.to ? v3(o.to) : null;
    this.castShadow = o.castShadow !== false;
    if (kind === 'plane' && o.size && o.size.length === 2) this.size = [o.size[0], 0, o.size[1]];
  }
  get color() { return this.material.color; } set color(c) { this.material.color = color(c); }
  get emissive() { return this.material.emissive; } set emissive(v) { this.material.emissive = v; }
  // rough bounding radius in world units, for culling and picking
  bound() {
    const s = Math.max(Math.abs(this._ws[0]), Math.abs(this._ws[1]), Math.abs(this._ws[2]));
    switch (this.type) {
      case 'sphere': return this.radius * s;
      case 'capsule': case 'cylinder': case 'cone':
        if (this.from && this.to) return V3.dist(this.from, this.to) / 2 * s + Math.max(this.radius, this.radius2) * s;
        return Math.hypot(this.height / 2 + (this.type === 'capsule' ? this.radius : 0), this.radius) * s;
      case 'tube': { if (!this.points) return 0; let r = 0; const c = this._center(); for (const p of this.points) r = Math.max(r, V3.dist(p, c)); return (r + this.radius) * s; }
      case 'mesh': { if (!this.faces) return 0; let r = 0; for (const f of this.faces) for (const p of f) r = Math.max(r, V3.len(p)); return r * s; }
      case 'model': return (this._modelR || 1) * s;
      default: return Math.hypot(this.size[0] * this._ws[0], this.size[1] * this._ws[1], this.size[2] * this._ws[2]) / 2;
    }
  }
  _center() { if (!this.points) return [0, 0, 0]; const c = [0, 0, 0]; for (const p of this.points) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; } return V3.scale(c, 1 / this.points.length); }
}
DN.Mesh = Mesh;
SHAPES.forEach(k => { if (k !== 'model') DN[k] = o => new Mesh(k, o); });

// ---------------------------------------------------------------- lights, emitters, labels
class Light extends Node {
  constructor(o) { super(o); o = o || {}; this.type = 'light'; this.color = color(o.color, [255, 240, 220]); this.intensity = o.intensity === undefined ? 1.5 : o.intensity; this.range = o.range || 10; this.pickable = false; }
}
DN.Light = Light;
DN.light = o => new Light(o);

class ParticleEmitter extends Node {
  constructor(o) {
    super(o); o = o || {}; this.type = 'emitter'; this.pickable = false;
    this.kind = o.kind || 'spark'; this.rate = o.rate === undefined ? 30 : o.rate; this.active = o.active !== false;
    this.direction = o.direction ? v3(o.direction) : null; this.speed = o.speed; this.size = o.size; this.spread = o.spread; this.tint = o.color ? color(o.color) : null;
    this._acc = 0;
  }
  burst(n) { const a = this.app; if (a) a.burst(this.kind, this._wp, n || 20, this._opts()); return this; }
  _opts() {
    const o = {};
    if (this.direction) o.d = mApply(this._wm, this.direction);
    if (this.speed !== undefined) o.sp = this.speed;
    if (this.size !== undefined) o.sz = this.size;
    if (this.spread !== undefined) o.r = this.spread;
    if (this.tint) o.c = [this.tint[0] / 255, this.tint[1] / 255, this.tint[2] / 255, 1];
    return o;
  }
}
DN.ParticleEmitter = ParticleEmitter;
DN.emitter = o => new ParticleEmitter(o);

class Label extends Node {
  constructor(o) {
    super(typeof o === 'string' ? { text: o } : o); o = typeof o === 'string' ? { text: o } : (o || {});
    this.type = 'label'; this.pickable = false;
    this.el = document.createElement('div');
    this.el.className = 'dn-label' + (o.className ? ' ' + o.className : '');
    if (o.html !== undefined) this.el.innerHTML = o.html; else this.el.textContent = o.text === undefined ? '' : o.text;
    if (o.onClick) { this.el.style.pointerEvents = 'auto'; this.el.style.cursor = 'pointer'; this.el.addEventListener('click', e => o.onClick(e, this)); }
    if (o.style) Object.assign(this.el.style, o.style);
    this.offset = v3(o.offset, [0, 0, 0]);
    this.anchor = o.anchor || 'bottom'; // bottom: the label sits above the point; center: on it
    this.fade = o.fade || null;          // [near, far] distance fade
    this.maxDistance = o.maxDistance || Infinity;
    this.screen = null;
  }
  get text() { return this.el.textContent; } set text(t) { if (this.el.textContent !== String(t)) this.el.textContent = t; }
  set html(h) { this.el.innerHTML = h; }
}
DN.Label = Label;
DN.label = o => new Label(o);

// ---------------------------------------------------------------- glTF models (through skin3d / K3 and GPU skinning)
const modelCache = {};
class Model extends Mesh {
  constructor(src, o) {
    super('model', o); o = o || {};
    this.src = src; this.animation = o.animation === undefined ? 0 : o.animation; this.speed = o.speed === undefined ? 1 : o.speed;
    this.time = 0; this.playing = o.autoplay !== false; this.tint = o.tint ? color(o.tint) : null; this.loadScale = o.scale && typeof o.scale === 'number' ? o.scale : 1;
    this.scale = [1, 1, 1]; this.parts = null; this._modelR = 1;
    this.ready = this._load(src, o).catch(e => { console.error('[daynight] model failed to load:', src, e); this.emit('error', e); throw e; });
    this.ready.catch(() => { });
  }
  async _load(src, o) {
    let buf, base = location.href;
    if (src instanceof ArrayBuffer) buf = src;
    else { base = new URL(src, location.href).href; const key = base; buf = await (modelCache[key] = modelCache[key] || fetch(base).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })); }
    const head = new Uint32Array(buf, 0, 1)[0];
    let D;
    if (head === 0x46546C67) D = K3.glb(buf);
    else {
      const J = JSON.parse(new TextDecoder().decode(buf));
      const bufs = await Promise.all((J.buffers || []).map(b => b.uri && b.uri.startsWith('data:') ? fetch(b.uri).then(r => r.arrayBuffer()) : fetch(new URL(b.uri, base)).then(r => r.arrayBuffer())));
      D = K3.gltf(J, bufs);
    }
    this.gltf = D;
    const k = this.loadScale, parts = [], nodes = D.J.nodes || [];
    // world matrix of every node, so static meshes land where the file puts them
    const W = new Array(nodes.length);
    const walk = (i, M) => { const n = nodes[i]; const L = n.matrix ? n.matrix : K3.trs(n.translation || [0, 0, 0], n.rotation || [0, 0, 0, 1], n.scale || [1, 1, 1]); W[i] = K3.m4(M, L); (n.children || []).forEach(c => walk(c, W[i])); };
    const roots = (D.J.scenes && D.J.scenes[D.J.scene || 0] ? D.J.scenes[D.J.scene || 0].nodes : nodes.map((n, i) => i));
    const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    roots.forEach(i => walk(i, ID));
    let rmax = 0;
    for (let ni = 0; ni < nodes.length; ni++) {
      const n = nodes[ni]; if (n.mesh === undefined) continue;
      const skinned = n.skin !== undefined;
      for (const m of K3.gltfParts(D, n.mesh, { id: 0 })) {
        const M = W[ni] || ID;
        for (let i = 0; i < m.P.length; i += 3) {
          let x = m.P[i], y = m.P[i + 1], z = m.P[i + 2];
          if (!skinned) { const nx = M[0] * x + M[4] * y + M[8] * z + M[12], ny = M[1] * x + M[5] * y + M[9] * z + M[13], nz = M[2] * x + M[6] * y + M[10] * z + M[14]; x = nx; y = ny; z = nz;
            const a = m.N[i], b = m.N[i + 1], c = m.N[i + 2], nn = [M[0] * a + M[4] * b + M[8] * c, M[1] * a + M[5] * b + M[9] * c, M[2] * a + M[6] * b + M[10] * c], l = Math.hypot(...nn) || 1; m.N[i] = nn[0] / l; m.N[i + 1] = nn[1] / l; m.N[i + 2] = nn[2] / l; }
          // glTF is right-handed with +Z toward the viewer: flip Z into daynight's left-handed world
          m.P[i] = x * k; m.P[i + 1] = y * k; m.P[i + 2] = -z * k; m.N[i + 2] = -m.N[i + 2];
          rmax = Math.max(rmax, Math.hypot(m.P[i], m.P[i + 1], m.P[i + 2]));
        }
        // flipping Z mirrors the triangles: swap two vertices of each to keep them facing out
        const st = { P: 3, N: 3, C: 3, A: 4, J: 4, W: 4, U: 2 };
        for (const key in st) { const arr = m[key]; if (!arr) continue; const s = st[key]; for (let t = 0; t < arr.length; t += 3 * s) for (let c = 0; c < s; c++) { const a = arr[t + s + c]; arr[t + s + c] = arr[t + 2 * s + c]; arr[t + 2 * s + c] = a; } }
        const key = 'dnm' + this.uid + '_' + parts.length;
        let tex = null;
        if (m.image !== null && m.image !== undefined && m.U) { try { tex = { key: key + 't', src: await K3.gltfImage(D, m.image, base) }; m.tex = tex.key; } catch (e) { console.warn('[daynight] texture skipped', e); } }
        parts.push({ key, mesh: m, skin: skinned ? n.skin : -1, tex, dq: new Float32Array(Math.max(1, m.nb) * 8) });
      }
    }
    this._modelR = rmax || 1;
    this.parts = parts;
    this.animations = (D.J.animations || []).map((a, i) => a.name || 'animation ' + i);
    const app = this.app; if (app) app._uploadModel(this);
    this.emit('load', this);
    return this;
  }
  play(i) { if (i !== undefined) { this.animation = typeof i === 'string' ? Math.max(0, this.animations.indexOf(i)) : i; this.time = 0; } this.playing = true; return this; }
  stop() { this.playing = false; return this; }
}
DN.Model = Model;
DN.model = (src, o) => new Model(src, o);

// ---------------------------------------------------------------- tweens
const EASE = {
  linear: t => t,
  inQuad: t => t * t, outQuad: t => t * (2 - t), inOutQuad: t => t < .5 ? 2 * t * t : -1 + (4 - 2 * t) * t,
  inCubic: t => t * t * t, outCubic: t => (--t) * t * t + 1, inOutCubic: t => t < .5 ? 4 * t * t * t : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1,
  outQuint: t => 1 + (--t) * t * t * t * t, inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  outElastic: t => t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI) / 3) + 1,
  outBounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; }
};
DN.ease = EASE;
class Tween {
  constructor(target, to, o) {
    o = typeof o === 'number' ? { duration: o } : (o || {});
    this.target = target; this.duration = Math.max(1e-4, o.duration === undefined ? .6 : o.duration); this.delay = o.delay || 0;
    this.ease = typeof o.ease === 'function' ? o.ease : EASE[o.ease || 'outCubic'] || EASE.outCubic;
    this.loop = o.loop || 0; this.yoyo = !!o.yoyo; this.onUpdate = o.onUpdate; this.onComplete = o.onComplete;
    this.t = 0; this.done = false; this.to = to; this.from = null;
    this.promise = new Promise(r => this._resolve = r);
  }
  _start() {
    const cp = v => Array.isArray(v) ? v.slice() : v;
    this.from = {};
    for (const k in this.to) {
      let cur = k === 'color' && this.target.material ? this.target.material.color : this.target[k];
      this.from[k] = cp(cur);
      if (k === 'color') this.to[k] = color(this.to[k]);
    }
  }
  _step(dt) {
    if (this.done) return true;
    if (this.delay > 0) { this.delay -= dt; return false; }
    if (!this.from) this._start();
    this.t += dt; let p = Math.min(1, this.t / this.duration), e = this.ease(p);
    for (const k in this.to) {
      const a = this.from[k], b = this.to[k];
      let v;
      if (Array.isArray(b)) v = b.map((bv, i) => lerp(a[i], bv, e)); else if (typeof b === 'number') v = lerp(a, b, e); else continue;
      if (k === 'color' && this.target.material) this.target.material.color = v; else if (Array.isArray(v) && Array.isArray(this.target[k])) { for (let i = 0; i < v.length; i++) this.target[k][i] = v[i]; } else this.target[k] = v;
    }
    if (this.onUpdate) this.onUpdate(e, this.target);
    if (p >= 1) {
      if (this.loop === true || this.loop > 0) {
        if (this.loop !== true) this.loop--;
        this.t = 0; if (this.yoyo) { const f = this.from; this.from = {}; for (const k in this.to) { this.from[k] = Array.isArray(this.to[k]) ? this.to[k].slice() : this.to[k]; } this.to = f; }
        return false;
      }
      this.done = true; if (this.onComplete) this.onComplete(this.target); this._resolve(this.target); return true;
    }
    return false;
  }
  stop() { this.done = true; this._resolve(this.target); return this; }
  then(a, b) { return this.promise.then(a, b); }
}
DN.Tween = Tween;

// ---------------------------------------------------------------- physics: spheres and boxes with gravity, bounces and friction
class Physics {
  constructor(o) { o = o || {}; this.gravity = v3(o.gravity, [0, -9.8, 0]); this.ground = o.ground === undefined ? 0 : o.ground; this.bodies = []; this.iterations = o.iterations || 2; }
  // node.body = {mass, velocity, restitution, friction, shape:'sphere'|'box', radius, size, static}
  add(node, o) {
    o = o || {};
    const isBox = o.shape ? o.shape === 'box' : (node.type === 'box' || node.type === 'plane');
    const s = node._ws || node.scale;
    node.body = {
      shape: isBox ? 'box' : 'sphere',
      mass: o.static ? 0 : (o.mass === undefined ? 1 : o.mass),
      velocity: v3(o.velocity), restitution: o.restitution === undefined ? .45 : o.restitution, friction: o.friction === undefined ? .4 : o.friction,
      radius: o.radius || (node.radius !== undefined && node.type === 'sphere' ? node.radius * Math.max(s[0], s[1], s[2]) : .5),
      half: o.size ? V3.scale(v3(o.size), .5) : node.size ? [node.size[0] * s[0] / 2, Math.max(.01, node.size[1] * s[1]) / 2, node.size[2] * s[2] / 2] : [.5, .5, .5],
      sleeping: false, still: 0, onGround: false
    };
    if (!this.bodies.includes(node)) this.bodies.push(node);
    return node;
  }
  remove(node) { this.bodies = this.bodies.filter(b => b !== node); node.body = null; }
  impulse(node, v) { const b = node.body; if (!b || !b.mass) return; b.velocity = V3.add(b.velocity, V3.scale(v3(v), 1 / b.mass)); b.sleeping = false; b.still = 0; }
  step(dt) {
    const B = this.bodies.filter(n => n.body && n.parent);
    for (const n of B) {
      const b = n.body; if (!b.mass || b.sleeping) continue;
      b.velocity = V3.add(b.velocity, V3.scale(this.gravity, dt));
      n.position = V3.add(n.position, V3.scale(b.velocity, dt));
      b.onGround = false;
      if (this.ground !== null) {
        const ext = b.shape === 'sphere' ? b.radius : b.half[1];
        if (n.position[1] - ext < this.ground) {
          n.position[1] = this.ground + ext; b.onGround = true;
          if (b.velocity[1] < 0) b.velocity[1] = Math.abs(b.velocity[1]) < 1 ? 0 : -b.velocity[1] * b.restitution;
          const f = Math.max(0, 1 - b.friction * 6 * dt); b.velocity[0] *= f; b.velocity[2] *= f;
        }
      }
    }
    for (let it = 0; it < this.iterations; it++)
      for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) this._pair(B[i], B[j]);
    for (const n of B) {
      const b = n.body; if (!b.mass) continue;
      if (V3.len(b.velocity) < .05 && b.onGround) { if (++b.still > 30) { b.sleeping = true; b.velocity = [0, 0, 0]; } } else b.still = 0;
    }
  }
  _pair(A, C) {
    const a = A.body, c = C.body; if (!a.mass && !c.mass) return; if (a.sleeping && c.sleeping) return;
    let nrm = null, depth = 0;
    const pa = A.position, pc = C.position;
    if (a.shape === 'sphere' && c.shape === 'sphere') {
      const d = V3.sub(pc, pa), l = V3.len(d), r = a.radius + c.radius; if (l >= r || l < 1e-6) return; nrm = V3.scale(d, 1 / l); depth = r - l;
    } else if (a.shape === 'box' && c.shape === 'box') {
      const d = V3.sub(pc, pa), o = [0, 1, 2].map(k => a.half[k] + c.half[k] - Math.abs(d[k]));
      if (o[0] <= 0 || o[1] <= 0 || o[2] <= 0) return; const k = o[0] < o[1] ? (o[0] < o[2] ? 0 : 2) : (o[1] < o[2] ? 1 : 2);
      nrm = [0, 0, 0]; nrm[k] = Math.sign(d[k]) || 1; depth = o[k];
    } else {
      const sph = a.shape === 'sphere' ? A : C, box = sph === A ? C : A, sb = sph.body, bb = box.body;
      const q = [0, 1, 2].map(k => clamp(sph.position[k], box.position[k] - bb.half[k], box.position[k] + bb.half[k]));
      const d = V3.sub(sph.position, q), l = V3.len(d); if (l >= sb.radius) return;
      let n1 = l > 1e-6 ? V3.scale(d, 1 / l) : [0, 1, 0]; depth = sb.radius - l;
      nrm = sph === A ? V3.scale(n1, -1) : n1;
    }
    const ia = a.mass ? 1 / a.mass : 0, ic = c.mass ? 1 / c.mass : 0, s = ia + ic; if (!s) return;
    A.position = V3.sub(pa, V3.scale(nrm, depth * ia / s)); C.position = V3.add(pc, V3.scale(nrm, depth * ic / s));
    const rv = V3.dot(V3.sub(c.velocity, a.velocity), nrm); if (rv > 0) return;
    const e = Math.min(a.restitution, c.restitution), j = -(1 + e) * rv / s;
    a.velocity = V3.sub(a.velocity, V3.scale(nrm, j * ia)); c.velocity = V3.add(c.velocity, V3.scale(nrm, j * ic));
    if (nrm[1] < -.5 && a.mass) a.onGround = true; if (nrm[1] > .5 && c.mass) c.onGround = true;
    a.sleeping = c.sleeping = false; a.still = c.still = 0;
  }
}
DN.Physics = Physics;

// ---------------------------------------------------------------- environments (sky, sun, ambient, fog, post effects)
const ENV = {
  neon: { sky: [[12, 5, 30], [104, 30, 100]], sun: [-.35, .55, .6], sunColor: [1.05, .55, .85], ambient: .5, diffuse: .85, ambSky: [.42, .32, .85], ambGround: [.36, .14, .3],
    fog: 140, fogD: .007, fogColor: [.26, .08, .3], outline: [14, 4, 28], fx: { bloom: .7, thr: .78, vig: .45, grain: .02, sat: 1.15, con: 1.1, exp: 1.35, outline: .25, lift: [.015, 0, .035], gain: [1.05, .96, 1.05] } },
  sunset: { sky: [[40, 50, 110], [255, 150, 90]], sun: [-.9, .18, .35], sunColor: [1.6, .85, .45], ambient: .45, diffuse: 1.1, ambSky: [.5, .55, .8], ambGround: [.55, .4, .3],
    fog: 200, fogD: .006, outline: [10, 6, 30], fx: { clouds: .6, bloom: .6, rays: 1, vig: .4, grain: .03, sat: 1.1, con: 1.06, outline: .4, lift: [.03, .015, 0], gain: [1.05, 1, .9] } },
  day: { sky: [[70, 130, 230], [200, 225, 250]], sun: [.4, .85, .3], sunColor: [1.45, 1.35, 1.2], ambient: .5, diffuse: 1, ambSky: [.6, .7, .9], ambGround: [.45, .4, .35],
    fog: 260, fogD: .004, outline: [20, 24, 40], fx: { clouds: .5, bloom: .35, vig: .25, grain: .015, sat: 1.05, con: 1.04, outline: .35 } },
  noir: { sky: [[8, 8, 12], [60, 62, 70]], sun: [.5, .7, -.4], sunColor: [1.1, 1.1, 1.15], ambient: .35, diffuse: 1, ambSky: [.35, .35, .4], ambGround: [.2, .2, .22],
    fog: 90, fogD: .02, outline: [0, 0, 0], fx: { bloom: .4, vig: .55, grain: .05, sat: .2, con: 1.2, outline: .5 } },
  studio: { sky: [[34, 34, 44], [90, 88, 100]], sun: [.5, .8, -.6], sunColor: [1.3, 1.25, 1.2], ambient: .6, diffuse: 1, ambSky: [.7, .7, .75], ambGround: [.4, .38, .36],
    fog: 400, fogD: .002, outline: [10, 10, 16], fx: { bloom: .3, vig: .3, grain: .01, sat: 1, con: 1.02, outline: .3 } },
  space: { sky: [[2, 2, 10], [16, 10, 40]], sun: [.6, .4, .7], sunColor: [1.5, 1.4, 1.3], ambient: .25, diffuse: 1.2, ambSky: [.3, .3, .5], ambGround: [.1, .1, .15],
    fog: 900, fogD: .0005, outline: [0, 0, 6], fx: { stars: 1, bloom: .7, vig: .35, grain: .02, sat: 1.1, con: 1.1, outline: .2 } }
};
DN.environments = ENV;

// ---------------------------------------------------------------- styles for the overlay, injected once per page
let STYLED = false;
function injectStyle() {
  if (STYLED || typeof document === 'undefined') return; STYLED = true;
  const s = document.createElement('style');
  s.textContent = `.dn-stage{position:relative;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none;background:#0b0618}
.dn-stage>canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block;outline:none}
.dn-overlay{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.dn-label{position:absolute;left:0;top:0;will-change:transform;white-space:nowrap;font:600 12px/1.25 system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff;
 background:rgba(18,8,38,.62);border:1px solid rgba(255,255,255,.16);padding:4px 9px;border-radius:999px;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);
 box-shadow:0 4px 18px rgba(0,0,0,.35);text-shadow:0 1px 2px rgba(0,0,0,.5)}
.dn-label.dn-plain{background:none;border:0;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none;padding:0}
.dn-fallback{position:absolute;inset:0;display:grid;place-items:center;color:#cfc6ff;font:14px system-ui;text-align:center;padding:1rem}`;
  document.head.appendChild(s);
}

// ---------------------------------------------------------------- GPU resource tracking, so a resize can rebuild the renderer without leaking
function trackGL(gl) {
  if (gl.__dn) return gl.__dn;
  const T = { gen: [] };
  const wrap = (make, del) => { const f = gl[make].bind(gl); gl[make] = function () { const o = f.apply(null, arguments); if (o) T.gen.push([del, o]); return o; }; };
  [['createTexture', 'deleteTexture'], ['createBuffer', 'deleteBuffer'], ['createFramebuffer', 'deleteFramebuffer'], ['createRenderbuffer', 'deleteRenderbuffer'],
   ['createVertexArray', 'deleteVertexArray'], ['createProgram', 'deleteProgram'], ['createShader', 'deleteShader']].forEach(([a, b]) => { if (gl[a]) wrap(a, b); });
  T.free = () => { for (const [del, o] of T.gen) { try { gl[del](o); } catch (e) { } } T.gen = []; };
  gl.__dn = T; return T;
}

// ---------------------------------------------------------------- the app
const QUALITY = { low: .6, medium: .85, high: 1, ultra: 1.5 };
class App extends Emitter {
  constructor(target, o) {
    super(); o = o || {}; injectStyle();
    this.options = o;
    // the stage: a positioned element that holds the canvas and the label overlay
    let el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) { el = document.createElement('div'); el.style.cssText = 'position:fixed;inset:0'; document.body.appendChild(el); }
    if (el.tagName === 'CANVAS') { const wrap = document.createElement('div'); wrap.style.cssText = `width:${el.clientWidth || el.width}px;height:${el.clientHeight || el.height}px`; el.replaceWith(wrap); wrap.appendChild(el); this.canvas = el; el = wrap; }
    this.el = el; el.classList.add('dn-stage');
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    if (!el.clientHeight && !o.height) el.style.height = (o.height || Math.round((el.clientWidth || 640) * 9 / 16)) + 'px';
    if (!this.canvas) { this.canvas = document.createElement('canvas'); el.appendChild(this.canvas); }
    this.canvas.tabIndex = 0; this.canvas.setAttribute('aria-label', o.label || '3D scene');
    if (o.role !== false) this.canvas.setAttribute('role', 'img');
    this.overlay = document.createElement('div'); this.overlay.className = 'dn-overlay'; el.appendChild(this.overlay);

    this.scene = new Node({ name: 'scene' }); this.scene._app = this;
    this.camera = new Camera(this, o.camera);
    this.time = 0; this.frame = 0; this.timeScale = 1; this.running = false; this.paused = false;
    this.quality = o.quality || 'auto';
    this.look = o.look || (o.cinematic === false ? 'classic' : 'cinematic');
    this.env = {}; this.environment(o.environment || 'neon');
    if (o.sky) this.sky(o.sky[0], o.sky[1]);
    if (o.fog !== undefined) this.env.fog = o.fog;
    if (o.fx) Object.assign(this.env.fx, o.fx);
    this.shadows = o.shadows !== false; this.shadowRadius = o.shadowRadius || 0;
    this.ao = o.ao === undefined ? .3 : o.ao;
    this.physics = o.physics ? new Physics(o.physics === true ? {} : o.physics) : null;
    this.textures = {}; this._models = new Set(); this._labels = new Set(); this._sounds = new Set(); this._tweens = [];
    this._hover = null; this._pointer = null; this._down = null; this._fixedAcc = 0; this._fps = 60; this._fpsT = 0; this._fpsN = 0;
    this.controls = null;
    this._build();
    this._bindInput();
    // keep the drawing buffer matched to the element
    if (typeof ResizeObserver !== 'undefined') { this._ro = new ResizeObserver(() => this._queueResize()); this._ro.observe(el); }
    else window.addEventListener('resize', this._onWinResize = () => this._queueResize());
    // stop drawing while the stage is scrolled out of view
    if (typeof IntersectionObserver !== 'undefined') { this._io = new IntersectionObserver(es => { this._offscreen = !es[0].isIntersecting; }); this._io.observe(el); }
    if (o.controls !== false && o.controls !== 'none') this.controls = o.controls === 'fly' ? new FlyControls(this, o.controlsOptions) : new OrbitControls(this, Object.assign({}, o.orbit || {}, o.controlsOptions || {}));
    if (o.autoStart !== false) this.start();
  }

  // ---------- renderer
  _size() {
    const r = this.el.getBoundingClientRect();
    return [Math.max(2, Math.round(this.options.width || r.width || this.el.clientWidth || 640)), Math.max(2, Math.round(this.options.height || r.height || this.el.clientHeight || 360))];
  }
  _scale(W, H) {
    const q = this.quality, dpr = Math.min(window.devicePixelRatio || 1, 2), coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches;
    let s = q === 'auto' ? Math.min(dpr, coarse ? 1.25 : 1.5) * (coarse ? .8 : 1) : typeof q === 'number' ? q : (QUALITY[q] || 1) * Math.min(dpr, 1.5);
    const maxPix = this.options.maxPixels || 2560 * 1440;
    if (W * H * s * s > maxPix) s = Math.sqrt(maxPix / (W * H));
    return Math.max(.25, s);
  }
  _build() {
    const [W, H] = this._size(); this.W = W; this.H = H;
    this.R = null; this.gpu = false;
    const wantGL = this.quality !== 'retro' && GFX.ok;
    if (wantGL) {
      try {
        const gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
        if (!gl) throw new Error('no WebGL2');
        this._track = trackGL(gl); this._track.free();
        const keep = [GFX.scale, GFX.down, GFX.hd];
        GFX.scale = this._scale(W, H); GFX.down = 1; GFX.hd = true;
        try { this.R = R3GL(null, W, H, { canvas: this.canvas }); } finally { GFX.scale = keep[0]; GFX.down = keep[1]; GFX.hd = keep[2]; }
        this.gpu = true; this.gl = gl;
        if (!this._glEv) {
          this._glEv = true;
          this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this._lost = true; this.emit('contextlost'); });
          this.canvas.addEventListener('webglcontextrestored', () => { this._lost = false; this.gl.__dn = null; this._build(); this.emit('contextrestored'); });
        }
      } catch (e) {
        console.warn('[daynight] WebGL2 renderer unavailable, using the CPU renderer:', e && e.message);
        this.R = null;
        if (this.gl) { const fresh = document.createElement('canvas'); fresh.tabIndex = 0; this.canvas.replaceWith(fresh); this.canvas = fresh; this.gl = null; if (this._unbind) this._bindInput(); }
      }
    }
    if (!this.R) {
      const g = this.canvas.getContext('2d');
      this.canvas.width = W; this.canvas.height = H;
      if (!g) { this._fail('This browser cannot draw 3D here.'); return; }
      this.R = R3(g, W, H, 320, Math.max(90, Math.round(320 * H / W)));
      this.gpu = false;
    }
    // re-upload textures and models after a rebuild
    for (const k in this.textures) this._uploadTexture(k);
    for (const m of this._models) this._uploadModel(m);
    this.emit('rebuild', this.R);
  }
  _fail(msg) { const d = document.createElement('div'); d.className = 'dn-fallback'; d.textContent = msg; this.el.appendChild(d); }
  _queueResize() {
    clearTimeout(this._rz);
    this._rz = setTimeout(() => {
      const [W, H] = this._size();
      if (Math.abs(W - this.W) < 2 && Math.abs(H - this.H) < 2) return;
      if (this.gl && this.gl.isContextLost && this.gl.isContextLost()) return;
      this._build(); this.emit('resize', W, H); if (!this.running) this.render();
    }, this.options.resizeDelay === undefined ? 120 : this.options.resizeDelay);
  }

  // ---------- scene shortcuts
  add(...n) { return this.scene.add(...n); }
  remove(...n) { this.scene.remove(...n); return this; }
  find(name) { return this.scene.find(name); }
  _attach(n) {
    if (n instanceof Model) { this._models.add(n); this._uploadModel(n); }
    if (n instanceof Label) { this._labels.add(n); this.overlay.appendChild(n.el); }
    if (n.type === 'sound') this._sounds.add(n);
    if (n.body && this.physics && !this.physics.bodies.includes(n)) this.physics.bodies.push(n);
    n.emit('added', this);
  }
  _detach(n) {
    if (n instanceof Model) this._models.delete(n);
    if (n instanceof Label) { this._labels.delete(n); n.el.remove(); }
    if (n.type === 'sound') { this._sounds.delete(n); n.stop && n.stop(); }
    if (this.physics && n.body) this.physics.bodies = this.physics.bodies.filter(b => b !== n);
    if (this._hover === n) this._hover = null;
    n.emit('removed', this);
  }
  label(text, o) { o = Object.assign({}, typeof text === 'object' && !(text instanceof Node) ? text : { text }, o || {}); const at = o.at; delete o.at; const L = new Label(o); if (at instanceof Node) at.add(L); else { if (at) L.position = v3(at); this.add(L); } return L; }
  texture(key, src) { this.textures[key] = src; this._uploadTexture(key); return key; }
  _uploadTexture(k) { if (this.R && this.R.texture) try { this.R.texture(k, this.textures[k]); } catch (e) { console.warn('[daynight] texture', k, e); } }
  _uploadModel(m) {
    if (!m.parts || !this.R || !this.R.skinMesh) return;
    for (const p of m.parts) { if (p.tex) this.R.texture(p.tex.key, p.tex.src); this.R.skinMesh(p.key, p.mesh); }
  }

  // ---------- environment
  environment(name) {
    const e = typeof name === 'string' ? ENV[name] : name;
    if (!e) { console.warn('[daynight] unknown environment', name); return this; }
    const base = ENV.neon;
    this.env = {
      name: typeof name === 'string' ? name : 'custom',
      sky: (e.sky || base.sky).map(c => color(c)), sun: v3(e.sun || base.sun), sunColor: (e.sunColor || base.sunColor).slice(),
      ambient: e.ambient === undefined ? base.ambient : e.ambient, diffuse: e.diffuse === undefined ? base.diffuse : e.diffuse,
      ambSky: (e.ambSky || base.ambSky).slice(), ambGround: (e.ambGround || base.ambGround).slice(),
      fog: e.fog === undefined ? base.fog : e.fog, fogD: e.fogD === undefined ? base.fogD : e.fogD, fogColor: e.fogColor || null,
      outline: color(e.outline || base.outline), fx: Object.assign({}, e.fx || {})
    };
    return this;
  }
  sky(top, bottom) { this.env.sky = [color(top), color(bottom === undefined ? top : bottom)]; return this; }
  sun(dir, col, intensity) { if (dir) this.env.sun = v3(dir); if (col !== undefined) { const c = color(col), k = intensity === undefined ? 1.4 : intensity; this.env.sunColor = c.map(v => v / 255 * k); } return this; }
  ambient(k, skyCol, groundCol) { if (k !== undefined) this.env.ambient = k; if (skyCol) this.env.ambSky = color(skyCol).map(v => v / 255); if (groundCol) this.env.ambGround = color(groundCol).map(v => v / 255); return this; }
  fog(distance, density, col) { this.env.fog = distance; if (density !== undefined) this.env.fogD = density; if (col) this.env.fogColor = color(col).map(v => v / 255); return this; }
  fx(o) { if (o === null) this.look = 'classic'; else { this.look = 'cinematic'; Object.assign(this.env.fx, o); } return this; }
  reflections(at, box) { if (this.R && this.R.probe) this.R.probe(v3(at), box || null); this._ibl = true; return this; }

  // ---------- particles and effects
  // one burst of particles: app.burst('spark', [x,y,z] or node, count, {d:[dx,dy,dz], sp, sz, r, c:[r,g,b,a]})
  burst(kind, at, n, o) { const p = at instanceof Node ? at._wp : v3(at); if (this.R) this.R.emit(kind, p[0], p[1], p[2], n || 20, o); return this; }
  shatter(node, o) {
    o = o || {}; if (!this.R) return this;
    const p = node._wp, s = node.size ? [node.size[0] * node._ws[0], node.size[1] * node._ws[1], node.size[2] * node._ws[2]] : [1, 1, 1];
    this.R.shatter(p[0], p[1] - s[1] / 2, p[2], s[0], s[1], s[2], node.material ? node.material.color : [200, 200, 200], o.pieces || 12, o.power || 1);
    if (o.hide !== false) node.visible = false; return this;
  }
  tween(target, to, o) { const t = new Tween(target, to, o); this._tweens.push(t); return t; }
  wait(sec) { return this.tween({ v: 0 }, { v: 1 }, { duration: sec, ease: 'linear' }).promise; }
  defineParticle(name, preset) { P3P[name] = preset; return this; }
  enablePhysics(o) { if (!this.physics) this.physics = new Physics(o); return this.physics; }

  // ---------- picking: what is under a point on the stage?
  pick(x, y, o) {
    o = o || {};
    const ray = this.camera.ray(x, y); let best = null;
    this.scene.traverse(n => {
      if (!(n instanceof Mesh) || !n._shown || !n.pickable) return;
      if (o.filter && !o.filter(n)) return;
      const d = hitTest(n, ray.origin, ray.dir);
      if (d !== null && d > 0 && (!best || d < best.distance)) best = { object: n, distance: d, point: V3.add(ray.origin, V3.scale(ray.dir, d)) };
    });
    return best;
  }

  // ---------- loop
  start() { if (this.running) return this; this.running = true; this._last = performance.now(); const tick = now => { if (!this.running) return; this._raf = requestAnimationFrame(tick); this._tick(now); }; this._raf = requestAnimationFrame(tick); return this; }
  stop() { this.running = false; cancelAnimationFrame(this._raf); return this; }
  pause(on) { this.paused = on === undefined ? !this.paused : !!on; return this; }
  _tick(now) {
    let dt = Math.min(.1, Math.max(0, (now - this._last) / 1000)); this._last = now;
    this._fpsN++; this._fpsT += dt; if (this._fpsT >= .5) { this._fps = this._fpsN / this._fpsT; this._fpsN = 0; this._fpsT = 0; }
    if (this._offscreen && !this.options.alwaysRender) return;
    this.step(this.paused ? 0 : dt * this.timeScale, dt);
    if (!this._lost) this.render();
  }
  // advance the world by dt seconds (called for you by the loop; call it yourself after stop() for offline rendering)
  step(dt, realDt) {
    this.dt = dt; this.time += dt; this.frame++;
    if (this.controls) this.controls.update(realDt === undefined ? dt : realDt);
    this.emit('update', dt, this.time);
    if (dt > 0) {
      this._fixedAcc += dt; const F = 1 / 60; let k = 0;
      while (this._fixedAcc >= F && k < 5) { this._fixedAcc -= F; k++; if (this.physics) this.physics.step(F); this.emit('fixed', F); }
      if (k === 5) this._fixedAcc = 0;
    }
    if (this._tweens.length) this._tweens = this._tweens.filter(t => !t._step(dt));
    this.scene.traverse(n => { if (n !== this.scene && n._ev.update && n._ev.update.length) n.emit('update', dt, this.time); });
    return this;
  }
  render() {
    const R = this.R; if (!R) return this;
    const e = this.env, cam = this.camera;
    // world transforms
    const walk = (n, pp, pm, ps, vis) => { n._world(pp, pm, ps); n._shown = vis && n.visible; for (const c of n.children) walk(c, n._wp, n._wm, n._ws, n._shown); };
    for (const c of this.scene.children) walk(c, null, null, null, true);
    // renderer state
    R.t = this.time * 60; R.ts = clamp(this.dt * 60 || 0, 0, 3);
    R.A = e.ambient; R.D = e.diffuse; R.fog = e.fog; R.ao = this.ao; R.shadow = this.shadows ? 1 : 0; R.sun = e.sun.slice(); R.zoom = cam.zoom;
    if (this.shadowRadius) R.shadowR = this.shadowRadius;
    if (this.gpu && this.look === 'cinematic') {
      const fx = Object.assign({ sunC: e.sunColor, ambS: e.ambSky, ambG: e.ambGround, fogD: e.fogD, taa: 0, csm: 1, ibl: this._ibl ? .8 : 0 }, e.fx);
      if (e.fogColor) fx.fogC = e.fogColor;
      R.fx = fx;
    } else R.fx = null;
    R.sky(e.sky[0], e.sky[1]);
    R.cam(cam.position[0], cam.position[1], cam.position[2], cam.yaw, cam.pitch);
    R.clear();
    this.emit('beforedraw', R);
    // lights first, then everything else
    this.scene.traverse(n => { if (n instanceof Light && n._shown) R.light(n._wp[0], n._wp[1], n._wp[2], n.color[0] / 255, n.color[1] / 255, n.color[2] / 255, n.range, n.intensity); });
    let id = 0;
    this.scene.traverse(n => {
      if (!n._shown) return;
      if (n instanceof Mesh) { id = id % 250 + 1; drawMesh(this, R, n, n.material.outline ? id : 255); }
      else if (n instanceof ParticleEmitter && n.active && n.rate > 0) { n._acc += n.rate * this.dt; const k = Math.floor(n._acc); if (k > 0) { n._acc -= k; R.emit(n.kind, n._wp[0], n._wp[1], n._wp[2], k, n._opts()); } }
    });
    if (R.drawShards) R.drawShards();
    this.emit('draw', R);
    R.flush(e.outline);
    if (R.spec !== undefined) R.spec = 0;
    // labels follow their points
    this._placeLabels();
    this._hoverCheck();
    // spatial audio follows the camera
    if (this._sounds.size || (DN._audio && DN._audio.owner === this)) DN.audio._sync(this);
    this.emit('render', this.dt);
    return this;
  }
  _placeLabels() {
    if (!this._labels.size) return;
    const cp = this.camera.position;
    for (const L of this._labels) {
      if (!L._shown) { if (L.el.style.display !== 'none') L.el.style.display = 'none'; continue; }
      const p = V3.add(L._wp, L.offset), s = this.R.proj(p), d = V3.dist(p, cp);
      if (!s || d > L.maxDistance || s[0] < -200 || s[1] < -200 || s[0] > this.W + 200 || s[1] > this.H + 200) { if (L.el.style.display !== 'none') L.el.style.display = 'none'; L.screen = null; continue; }
      if (L.el.style.display === 'none') L.el.style.display = '';
      const ty = L.anchor === 'center' ? '-50%' : L.anchor === 'top' ? '0' : '-100%';
      L.el.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,${ty})`;
      L.el.style.zIndex = String(100000 - Math.round(s[2] * 10));
      if (L.fade) L.el.style.opacity = String(clamp(1 - (d - L.fade[0]) / Math.max(1e-3, L.fade[1] - L.fade[0]), 0, 1));
      L.screen = s;
    }
  }

  // ---------- input: hover and click events on objects
  _bindInput() {
    const c = this.canvas;
    if (this._unbind) this._unbind();
    const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const move = e => { this._pointer = pos(e); this._pointerEvent = e; this._hoverDirty = true; };
    const leave = () => { this._pointer = null; this._setHover(null, null); };
    const down = e => { this._down = { p: pos(e), t: performance.now(), id: e.pointerId }; const hit = this._pickAt(pos(e)); if (hit) this._dispatch(hit.object, 'pointerdown', hit, e); };
    const up = e => {
      const d = this._down; this._down = null; if (!d) return; const p = pos(e);
      const hit = this._pickAt(p); if (hit) this._dispatch(hit.object, 'pointerup', hit, e);
      if (Math.hypot(p[0] - d.p[0], p[1] - d.p[1]) < 6 && performance.now() - d.t < 600) {
        if (hit) this._dispatch(hit.object, 'click', hit, e);
        this.emit('click', hit ? Object.assign({ x: p[0], y: p[1], originalEvent: e }, hit) : { object: null, x: p[0], y: p[1], originalEvent: e });
      }
    };
    const dbl = e => { const p = pos(e), hit = this._pickAt(p); if (hit) this._dispatch(hit.object, 'dblclick', hit, e); this.emit('dblclick', hit || { object: null, x: p[0], y: p[1] }); };
    c.addEventListener('pointermove', move); c.addEventListener('pointerleave', leave); c.addEventListener('pointerdown', down); c.addEventListener('pointerup', up); c.addEventListener('dblclick', dbl);
    this._unbind = () => { c.removeEventListener('pointermove', move); c.removeEventListener('pointerleave', leave); c.removeEventListener('pointerdown', down); c.removeEventListener('pointerup', up); c.removeEventListener('dblclick', dbl); };
  }
  _hoverCheck() { if (this._hoverDirty && this._pointer && !(this._down && this.controls && this.controls.dragging)) { this._hoverDirty = false; const h = this._pickAt(this._pointer); this._setHover(h ? h.object : null, h); } }
  _pickAt(p) { return this.pick(p[0], p[1], { filter: n => { for (let q = n; q; q = q.parent) if (q.has('click') || q.has('pointerdown') || q.has('pointerup') || q.has('pointerenter') || q.has('pointerleave') || q.has('dblclick') || q.cursor) return true; return this.has('click') || this.has('dblclick'); } }); }
  _dispatch(node, type, hit, e) {
    let stopped = false; const ev = Object.assign({ type, target: node, originalEvent: e, x: this._pointer ? this._pointer[0] : 0, y: this._pointer ? this._pointer[1] : 0, stopPropagation() { stopped = true; } }, hit);
    for (let n = node; n && !stopped; n = n.parent) { ev.currentTarget = n; n.emit(type, ev); }
  }
  _setHover(n, hit) {
    if (n === this._hover) return;
    const old = this._hover; this._hover = n;
    if (old) for (let q = old; q; q = q.parent) { if (n && isAncestor(q, n)) break; q.emit('pointerleave', { type: 'pointerleave', target: old }); }
    if (n) for (let q = n; q; q = q.parent) { if (old && isAncestor(q, old)) break; q.emit('pointerenter', Object.assign({ type: 'pointerenter', target: n }, hit)); }
    let cur = '';
    for (let q = n; q; q = q.parent) if (q.cursor || q.has('click')) { cur = q.cursor || 'pointer'; break; }
    this.canvas.style.cursor = cur || (this.controls && this.controls.cursor) || '';
  }

  // ---------- saves, sealed by the vault (checksums + Reed-Solomon repair, two copies)
  save(key, data) {
    const s = VAULT.seal(JSON.stringify(data));
    try { localStorage.setItem('dn:' + key, s); localStorage.setItem('dn:' + key + ':b', s); } catch (e) { return false; }
    return true;
  }
  load(key, fallback) {
    let a = null, b = null; try { a = localStorage.getItem('dn:' + key); b = localStorage.getItem('dn:' + key + ':b'); } catch (e) { }
    const copies = [[a, 'main'], [b, 'backup']].filter(x => x[0]).map(([data, from]) => ({ data, from }));
    if (!copies.length) return fallback;
    const r = VAULT.load(copies);
    if (r.value === null || r.value === undefined) return fallback;
    if (r.fixed || r.from === 'backup') this.save(key, r.value); // heal the damaged copy
    return r.value;
  }

  // ---------- utilities
  snapshot(type, quality) { this.render(); return this.canvas.toDataURL(type || 'image/png', quality); }
  get fps() { return this._fps; }
  stats() { return Object.assign({ fps: Math.round(this._fps), gpu: this.gpu, width: this.W, height: this.H, objects: this._count() }, this.R && this.R.stats || {}); }
  _count() { let n = 0; this.scene.traverse(() => n++); return n - 1; }
  destroy() {
    this.stop(); if (this._ro) this._ro.disconnect(); if (this._io) this._io.disconnect(); if (this._onWinResize) window.removeEventListener('resize', this._onWinResize);
    if (this._unbind) this._unbind(); if (this.controls) this.controls.dispose();
    for (const s of this._sounds) s.stop && s.stop();
    if (this._track) this._track.free();
    if (this.gl) { const x = this.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    this.overlay.remove(); this.canvas.remove(); this.el.classList.remove('dn-stage'); this.emit('destroy'); this._ev = {};
  }
}
DN.App = App;
DN.create = (target, o) => new App(target, o);
const isAncestor = (a, n) => { for (let q = n; q; q = q.parent) if (q === a) return true; return false; };

// ---------------------------------------------------------------- drawing one mesh
const yawOnly = m => Math.abs(m[4] - 1) < 1e-4;
const yawOf = m => Math.atan2(m[6], m[8]);
const BOX_F = [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [3, 2, 6, 7], [0, 3, 7, 4], [1, 5, 6, 2]];
function setMat(R, mt) {
  if (R.pbr) R.pbr(mt.specular, mt.roughness, mt.metalness, mt.clearcoat); else R.spec = mt.specular;
}
function ring(n, r, y) { const o = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; o.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return o; }
function drawMesh(app, R, n, id) {
  const mt = n.material, col = mt.color, em = mt.emissive, tx = mt.tx(), p = n._wp, m = n._wm, s = n._ws;
  // skip what the camera cannot see
  if (n.type !== 'plane' && n.type !== 'tube' && R.vis) {
    const b = n.bound(); if (b < 50 && !app.camera.sees(p, b)) return;
  }
  setMat(R, mt);
  const W = q => [p[0] + m[0] * q[0] * s[0] + m[3] * q[1] * s[1] + m[6] * q[2] * s[2], p[1] + m[1] * q[0] * s[0] + m[4] * q[1] * s[1] + m[7] * q[2] * s[2], p[2] + m[2] * q[0] * s[0] + m[5] * q[1] * s[1] + m[8] * q[2] * s[2]];
  switch (n.type) {
    case 'box': {
      const sx = n.size[0] * s[0], sy = n.size[1] * s[1], sz = n.size[2] * s[2];
      if (yawOnly(m)) { R.boxY(p[0], p[1] - sy / 2, p[2], sx, sy, sz, -yawOf(m), col, id, em, tx); break; }
      const h = V3.scale(n.size, .5), C = [[-h[0], -h[1], -h[2]], [h[0], -h[1], -h[2]], [h[0], h[1], -h[2]], [-h[0], h[1], -h[2]], [-h[0], -h[1], h[2]], [h[0], -h[1], h[2]], [h[0], h[1], h[2]], [-h[0], h[1], h[2]]].map(W);
      for (const f of BOX_F) R.poly(f.map(i => C[i]), col, id, p, em, tx);
      break;
    }
    case 'plane': {
      const h = [n.size[0] / 2, 0, n.size[2] / 2], C = [[-h[0], 0, -h[2]], [h[0], 0, -h[2]], [h[0], 0, h[2]], [-h[0], 0, h[2]]].map(W);
      R.poly(C, col, id, W([0, -1, 0]), em, tx); break;
    }
    case 'sphere': R.ball(p[0], p[1], p[2], n.radius * Math.max(s[0], s[1], s[2]), col, id, em, tx); break;
    case 'ellipsoid': { const sx = n.size[0] * s[0], sy = n.size[1] * s[1], sz = n.size[2] * s[2]; R.ell(p[0], p[1] - sy / 2, p[2], sx, sy, sz, -yawOf(m), col, id, em, tx); break; }
    case 'capsule': {
      const k = Math.max(s[0], s[2]); let a, b;
      if (n.from && n.to) { a = W(n.from); b = W(n.to); } else { a = W([0, -n.height / 2, 0]); b = W([0, n.height / 2, 0]); }
      R.cap(a, b, n.radius * k, n.radius2 * k, col, id, em, tx); break;
    }
    case 'cylinder': case 'cone': {
      let mm = m, pp = p, hh = n.height * s[1];
      if (n.from && n.to) { const a = W(n.from), b = W(n.to); pp = V3.lerp(a, b, .5); hh = V3.dist(a, b); mm = alignY(V3.sub(b, a)); }
      const r = n.radius * Math.max(s[0], s[2]), seg = n.segments;
      if (yawOnly(mm) && !em) { if (n.type === 'cone') R.cone(pp[0], pp[1] - hh / 2, pp[2], r, hh, seg, col, id, tx); else R.cyl(pp[0], pp[1] - hh / 2, pp[2], r, hh, seg, col, id, tx); break; }
      const Wm = q => V3.add(pp, mApply(mm, q));
      const lo = ring(seg, r, -hh / 2).map(Wm), N = ring(seg, 1, 0).map(q => mApply(mm, q));
      if (n.type === 'cone') {
        const tip = Wm([0, hh / 2, 0]);
        for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; R.poly([lo[i], lo[j], tip], col, id, pp, em, tx); }
      } else {
        const hi = ring(seg, r, hh / 2).map(Wm);
        for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; R.poly([lo[i], lo[j], hi[j], hi[i]], col, id, pp, em, tx, [N[i], N[j], N[j], N[i]]); }
        R.poly(hi, col, id, pp, em, tx);
      }
      R.poly(lo, col, id, pp, em, tx);
      break;
    }
    case 'tube': {
      if (!n.points || n.points.length < 2) break;
      const P = n.points.map(W), k = Math.max(s[0], s[1], s[2]);
      const rs = Array.isArray(n.radius) ? n.radius.map(r => r * k) : P.map(() => n.radius * k);
      R.chain(P, rs, col, id, em, tx); break;
    }
    case 'mesh': {
      if (!n.faces) break;
      for (const f of n.faces) R.poly(f.map(W), col, id, n.closed === false ? undefined : p, em, tx);
      break;
    }
    case 'model': {
      if (!n.parts || !R.skinDraw) break;
      const D = n.gltf;
      if (n.playing && D.J.animations && D.J.animations.length) n.time += app.dt * n.speed;
      const q = mQuat(m), tint = n.tint ? n.tint.map(v => v / 255) : [1, 1, 1];
      for (const part of n.parts) {
        const dq = part.dq;
        if (part.skin >= 0) {
          // pose in the file's own space, then carry the whole skeleton by this node's transform (with the Z flip)
          K3.gltfPose(D, part.skin, D.J.animations && D.J.animations.length ? Math.min(n.animation, D.J.animations.length - 1) : -1, n.time, dq);
          for (let b = 0; b < dq.length / 8; b++) {
            const o = b * 8, r = [-dq[o], -dq[o + 1], dq[o + 2], dq[o + 3]], d = [-dq[o + 4], -dq[o + 5], dq[o + 6], dq[o + 7]];
            // mirror the bone into daynight's world (quaternion x,y negate); its translation is -2 * d' * conj(r'); then apply the node transform
            const rc = [-r[0], -r[1], -r[2], r[3]], t2 = K3.qMul(d, rc), t = [-t2[0] * 2 * n.loadScale, -t2[1] * 2 * n.loadScale, -t2[2] * 2 * n.loadScale];
            const R2 = K3.qMul(q, r), T2 = V3.add(p, K3.qRot(q, t)), D2 = K3.qMul([T2[0], T2[1], T2[2], 0], R2);
            dq[o] = R2[0]; dq[o + 1] = R2[1]; dq[o + 2] = R2[2]; dq[o + 3] = R2[3]; dq[o + 4] = D2[0] * .5; dq[o + 5] = D2[1] * .5; dq[o + 6] = D2[2] * .5; dq[o + 7] = D2[3] * .5;
          }
        } else {
          const D2 = K3.qMul([p[0], p[1], p[2], 0], q);
          dq[0] = q[0]; dq[1] = q[1]; dq[2] = q[2]; dq[3] = q[3]; dq[4] = D2[0] * .5; dq[5] = D2[1] * .5; dq[6] = D2[2] * .5; dq[7] = D2[3] * .5;
        }
        R.skinDraw(part.key, dq, { tint, em });
      }
      break;
    }
  }
}

// ---------------------------------------------------------------- ray tests for picking
function hitTest(n, o, d) {
  const b = n.bound(), c = n._wp;
  const oc = V3.sub(o, c), bb = V3.dot(oc, d), cc = V3.dot(oc, oc) - b * b, disc = bb * bb - cc;
  if (disc < 0) return null; // misses the bounding sphere
  const m = n._wm, s = n._ws;
  if (n.type === 'box' || n.type === 'plane') {
    // ray against an oriented box in its local frame
    const h = [n.size[0] * s[0] / 2, Math.max(.02, n.size[1] * s[1] / 2), n.size[2] * s[2] / 2];
    const mi = mT(m), lo = mApply(mi, oc), ld = mApply(mi, d);
    let t0 = -Infinity, t1 = Infinity;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(ld[k]) < 1e-9) { if (Math.abs(lo[k]) > h[k]) return null; continue; }
      let a = (-h[k] - lo[k]) / ld[k], e = (h[k] - lo[k]) / ld[k]; if (a > e) [a, e] = [e, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, e); if (t0 > t1) return null;
    }
    return t0 > 0 ? t0 : t1 > 0 ? t1 : null;
  }
  if (n.type === 'sphere') { const t = -bb - Math.sqrt(disc); return t > 0 ? t : -bb + Math.sqrt(disc); }
  if (n.type === 'ellipsoid') {
    const r = [n.size[0] * s[0] / 2, n.size[1] * s[1] / 2, n.size[2] * s[2] / 2], mi = mT(m), lo = mApply(mi, oc), ld = mApply(mi, d);
    const so = [lo[0] / r[0], lo[1] / r[1], lo[2] / r[2]], sd = [ld[0] / r[0], ld[1] / r[1], ld[2] / r[2]];
    const A = V3.dot(sd, sd), B = V3.dot(so, sd), C = V3.dot(so, so) - 1, q = B * B - A * C; if (q < 0) return null; return (-B - Math.sqrt(q)) / A;
  }
  if (n.type === 'tube' && n.points) {
    // nearest approach to each segment of the path
    const P = n.points.map(q => n.localToWorld(q)); let best = null; const rr = (Array.isArray(n.radius) ? Math.max(...n.radius) : n.radius) * Math.max(s[0], s[1], s[2]);
    for (let i = 0; i < P.length - 1; i++) { const t = raySeg(o, d, P[i], P[i + 1], rr); if (t !== null && (best === null || t < best)) best = t; }
    return best;
  }
  if ((n.type === 'capsule' || n.type === 'cylinder' || n.type === 'cone')) {
    let a, e; if (n.from && n.to) { a = n.localToWorld(n.from); e = n.localToWorld(n.to); } else { a = n.localToWorld([0, -n.height / 2, 0]); e = n.localToWorld([0, n.height / 2, 0]); }
    return raySeg(o, d, a, e, Math.max(n.radius, n.radius2) * Math.max(s[0], s[2]));
  }
  return -bb - Math.sqrt(disc);
}
// distance along the ray to the first point within r of segment ab (approximate, good for picking)
function raySeg(o, d, a, b, r) {
  const u = V3.sub(b, a), w = V3.sub(o, a), A = V3.dot(d, d), B = V3.dot(d, u), C = V3.dot(u, u), Dd = V3.dot(d, w), E = V3.dot(u, w), den = A * C - B * B;
  let sc = den > 1e-9 ? (B * E - C * Dd) / den : 0, tc = den > 1e-9 ? (A * E - B * Dd) / den : E / C;
  tc = clamp(tc, 0, 1); sc = Math.max(0, (V3.dot(d, V3.sub(V3.add(a, V3.scale(u, tc)), o))) / A);
  const pr = V3.add(o, V3.scale(d, sc)), qs = V3.add(a, V3.scale(u, tc)), dist = V3.dist(pr, qs);
  if (dist > r) return null; return Math.max(0, sc - Math.sqrt(Math.max(0, r * r - dist * dist)));
}

// ---------------------------------------------------------------- camera
class Camera {
  constructor(app, o) {
    o = o || {}; this.app = app;
    this.position = v3(o.position, [0, 4, -12]); this.yaw = o.yaw || 0; this.pitch = o.pitch === undefined ? .25 : o.pitch; this.zoom = 1;
    if (o.fov) this.fov = o.fov;
    if (o.target) this.lookAt(o.target);
  }
  get fov() { return 2 * Math.atan(.5 / (.95 * this.zoom)) * 180 / Math.PI; }
  set fov(deg) { this.zoom = .5 / (.95 * Math.tan(clamp(deg, 5, 150) * Math.PI / 360)); }
  lookAt(t) { const p = t instanceof Node ? t._wp : v3(t), a = aimAngles(V3.sub(p, this.position)); this.yaw = a.yaw; this.pitch = a.pitch; return this; }
  forward() { const cp = Math.cos(this.pitch); return [cp * Math.sin(this.yaw), -Math.sin(this.pitch), cp * Math.cos(this.yaw)]; }
  right() { return [Math.cos(this.yaw), 0, -Math.sin(this.yaw)]; }
  up() { const sp = Math.sin(this.pitch); return [sp * Math.sin(this.yaw), Math.cos(this.pitch), sp * Math.cos(this.yaw)]; }
  // a world-space ray through a point on the stage (CSS pixels from its top-left corner)
  ray(x, y) {
    const app = this.app, F = .95 * app.H * this.zoom, a = (x - app.W / 2) / F, b = (app.H / 2 - y) / F;
    const z1 = b * Math.sin(this.pitch) + Math.cos(this.pitch), wy = b * Math.cos(this.pitch) - Math.sin(this.pitch);
    const wx = a * Math.cos(this.yaw) + z1 * Math.sin(this.yaw), wz = -a * Math.sin(this.yaw) + z1 * Math.cos(this.yaw);
    return { origin: this.position.slice(), dir: V3.norm([wx, wy, wz]) };
  }
  // a world point -> {x, y, depth} on the stage, or null when it is behind the camera
  project(p) {
    p = p instanceof Node ? p._wp : p; const app = this.app, F = .95 * app.H * this.zoom;
    const x = p[0] - this.position[0], y = p[1] - this.position[1], z = p[2] - this.position[2], cw = Math.cos(this.yaw), sw = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const x1 = x * cw - z * sw, z1 = x * sw + z * cw, y1 = y * cp + z1 * sp, z2 = -y * sp + z1 * cp;
    if (z2 < .1) return null; return { x: app.W / 2 + x1 / z2 * F, y: app.H / 2 - y1 / z2 * F, depth: z2 };
  }
  sees(p, r) {
    const app = this.app, F = .95 * app.H * this.zoom, x = p[0] - this.position[0], y = p[1] - this.position[1], z = p[2] - this.position[2], cw = Math.cos(this.yaw), sw = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const x1 = x * cw - z * sw, z1 = x * sw + z * cw, y1 = y * cp + z1 * sp, z2 = -y * sp + z1 * cp;
    if (z2 < -r) return false; const zz = Math.max(.1, z2), m = r * 1.2;
    return !(Math.abs(x1) - m > (zz + m) * app.W / 2 / F || Math.abs(y1) - m > (zz + m) * app.H / 2 / F);
  }
  // glide somewhere: camera.flyTo({position, target, duration})
  flyTo(o) {
    const app = this.app, c = app.controls;
    if (c && c.focus && o.target) return c.focus(o.target, o.distance, o);
    const to = {}; if (o.position) to.position = v3(o.position);
    const tw = app.tween(this, to, { duration: o.duration || 1, ease: o.ease || 'inOutCubic', onUpdate: () => { if (o.target) this.lookAt(o.target); } });
    return tw;
  }
}
DN.Camera = Camera;

// ---------------------------------------------------------------- orbit controls (mouse, touch, pen, wheel and keys)
class OrbitControls {
  constructor(app, o) {
    o = o || {}; this.app = app; const cam = app.camera;
    this.target = v3(o.target, [0, 0, 0]);
    this.distance = o.distance || V3.dist(cam.position, this.target) || 12;
    this.yaw = o.yaw === undefined ? cam.yaw : o.yaw; this.pitch = o.pitch === undefined ? Math.max(.1, cam.pitch) : o.pitch;
    if (!o.yaw && !o.pitch && app.options.camera && app.options.camera.position) { const a = aimAngles(V3.sub(this.target, cam.position)); this.yaw = a.yaw; this.pitch = a.pitch; }
    this.minDistance = o.minDistance || 1.5; this.maxDistance = o.maxDistance || 400; this.minPitch = o.minPitch === undefined ? -.2 : o.minPitch; this.maxPitch = o.maxPitch === undefined ? 1.45 : o.maxPitch;
    this.damping = o.damping === undefined ? .14 : o.damping; this.rotateSpeed = o.rotateSpeed || 1; this.zoomSpeed = o.zoomSpeed || 1; this.panSpeed = o.panSpeed || 1;
    this.enableRotate = o.rotate !== false; this.enableZoom = o.zoom !== false; this.enablePan = o.pan !== false; this.keys = o.keys !== false;
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.autoRotate = reduce ? 0 : (o.autoRotate === true ? .12 : o.autoRotate || 0); this.autoRotateDelay = o.autoRotateDelay === undefined ? 4 : o.autoRotateDelay;
    this.v = [0, 0, 0]; this.pv = [0, 0]; this.idle = 99; this.dragging = false; this.cursor = 'grab'; this.wantDistance = this.distance;
    this._ptrs = new Map(); this._bind(); this.update(0);
  }
  _bind() {
    const c = this.app.canvas, P = this._ptrs;
    const pos = e => [e.clientX, e.clientY];
    this._h = {
      down: e => { if (e.button === 1) return; P.set(e.pointerId, pos(e)); this._mode = (e.button === 2 || e.shiftKey || e.ctrlKey || e.metaKey) ? 'pan' : 'rotate'; this.idle = 0; this.dragging = false; try { c.setPointerCapture(e.pointerId); } catch (x) { } c.style.cursor = 'grabbing'; },
      move: e => {
        if (!P.has(e.pointerId)) return; const prev = P.get(e.pointerId), cur = pos(e); P.set(e.pointerId, cur); this.idle = 0;
        const dx = cur[0] - prev[0], dy = cur[1] - prev[1]; if (Math.abs(dx) + Math.abs(dy) > 1) this.dragging = true;
        if (P.size === 2) {
          const [a, b] = [...P.values()], other = a === cur ? b : a, d1 = Math.hypot(cur[0] - other[0], cur[1] - other[1]), d0 = Math.hypot(prev[0] - other[0], prev[1] - other[1]);
          if (this.enableZoom && d0 > 0) this.wantDistance = clamp(this.wantDistance * d0 / Math.max(1, d1), this.minDistance, this.maxDistance);
          if (this.enablePan) this._pan(dx / 2, dy / 2);
          return;
        }
        if (this._mode === 'pan') { if (this.enablePan) this._pan(dx, dy); }
        else if (this.enableRotate) { const k = 2.6 * this.rotateSpeed / Math.max(300, this.app.H); this.v[0] += dx * k; this.v[1] += dy * k; }
      },
      up: e => { P.delete(e.pointerId); if (!P.size) { c.style.cursor = this.cursor; setTimeout(() => this.dragging = false, 0); } },
      wheel: e => { if (!this.enableZoom) return; e.preventDefault(); this.idle = 0; const k = Math.exp(clamp(e.deltaY, -120, 120) * .0012 * this.zoomSpeed); this.wantDistance = clamp(this.wantDistance * k, this.minDistance, this.maxDistance); },
      menu: e => { if (this.enablePan) e.preventDefault(); },
      key: e => {
        if (!this.keys || e.target !== c) return; const s = .06; this.idle = 0;
        if (e.key === 'ArrowLeft') this.v[0] -= s; else if (e.key === 'ArrowRight') this.v[0] += s; else if (e.key === 'ArrowUp') this.v[1] -= s; else if (e.key === 'ArrowDown') this.v[1] += s;
        else if (e.key === '+' || e.key === '=') this.wantDistance = Math.max(this.minDistance, this.wantDistance * .85); else if (e.key === '-') this.wantDistance = Math.min(this.maxDistance, this.wantDistance / .85); else return;
        e.preventDefault();
      }
    };
    c.addEventListener('pointerdown', this._h.down); c.addEventListener('pointermove', this._h.move); c.addEventListener('pointerup', this._h.up); c.addEventListener('pointercancel', this._h.up);
    c.addEventListener('wheel', this._h.wheel, { passive: false }); c.addEventListener('contextmenu', this._h.menu); c.addEventListener('keydown', this._h.key);
    c.style.cursor = this.cursor;
  }
  _pan(dx, dy) {
    const cam = this.app.camera, k = this.distance * this.panSpeed / Math.max(300, this.app.H) * 1.1, r = cam.right(), u = cam.up();
    this.target = V3.add(this.target, V3.add(V3.scale(r, -dx * k), V3.scale(u, dy * k)));
  }
  dispose() { const c = this.app.canvas, h = this._h; c.removeEventListener('pointerdown', h.down); c.removeEventListener('pointermove', h.move); c.removeEventListener('pointerup', h.up); c.removeEventListener('pointercancel', h.up); c.removeEventListener('wheel', h.wheel); c.removeEventListener('contextmenu', h.menu); c.removeEventListener('keydown', h.key); }
  set(o) { if (o.target) this.target = v3(o.target); if (o.distance) this.distance = this.wantDistance = o.distance; if (o.yaw !== undefined) this.yaw = o.yaw; if (o.pitch !== undefined) this.pitch = o.pitch; this.update(0); return this; }
  // glide the orbit to look at a new point
  focus(target, distance, o) {
    o = o || {}; const app = this.app; const t = target instanceof Node ? target.worldPosition() : v3(target);
    const st = { target: this.target.slice(), d: this.distance, yaw: this.yaw, pitch: this.pitch };
    const end = { target: t, d: distance || this.distance, yaw: o.yaw === undefined ? this.yaw : o.yaw, pitch: o.pitch === undefined ? this.pitch : o.pitch };
    let dy = end.yaw - st.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); end.yaw = st.yaw + dy;
    this.idle = 0;
    return app.tween({ k: 0 }, { k: 1 }, { duration: o.duration || .9, ease: o.ease || 'inOutCubic', onUpdate: e => { this.target = V3.lerp(st.target, end.target, e); this.distance = this.wantDistance = lerp(st.d, end.d, e); this.yaw = lerp(st.yaw, end.yaw, e); this.pitch = lerp(st.pitch, end.pitch, e); this.idle = 0; } });
  }
  update(dt) {
    const f = Math.pow(1 - this.damping, (dt || 1 / 60) * 60);
    this.yaw += this.v[0]; this.pitch = clamp(this.pitch + this.v[1], this.minPitch, this.maxPitch);
    this.v[0] *= f; this.v[1] *= f; if (Math.abs(this.v[0]) < 1e-5) this.v[0] = 0; if (Math.abs(this.v[1]) < 1e-5) this.v[1] = 0;
    this.distance += (this.wantDistance - this.distance) * (1 - Math.pow(.8, (dt || 1 / 60) * 60));
    this.idle += dt || 0;
    if (this.autoRotate && this.idle > this.autoRotateDelay && !this._ptrs.size) this.yaw += this.autoRotate * (dt || 0);
    const cam = this.app.camera; cam.yaw = this.yaw; cam.pitch = this.pitch;
    const fw = cam.forward(); cam.position = V3.sub(this.target, V3.scale(fw, this.distance));
  }
}
DN.OrbitControls = OrbitControls;

// ---------------------------------------------------------------- fly controls (WASD + drag to look, Q/E down/up, Shift faster)
class FlyControls {
  constructor(app, o) {
    o = o || {}; this.app = app; this.speed = o.speed || 8; this.lookSpeed = o.lookSpeed || 1; this.keys = {}; this.cursor = 'crosshair'; this.dragging = false;
    const c = app.canvas; this._p = null;
    this._h = {
      kd: e => { if (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; this.keys[e.code] = true; if (/^(Arrow|Space)/.test(e.code) && e.target === c) e.preventDefault(); },
      ku: e => { this.keys[e.code] = false; },
      down: e => { this._p = [e.clientX, e.clientY]; this.dragging = false; try { c.setPointerCapture(e.pointerId); } catch (x) { } c.focus({ preventScroll: true }); },
      move: e => { if (!this._p) return; const dx = e.clientX - this._p[0], dy = e.clientY - this._p[1]; this._p = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1) this.dragging = true; const k = 2.4 * this.lookSpeed / Math.max(300, app.H); app.camera.yaw += dx * k; app.camera.pitch = clamp(app.camera.pitch + dy * k, -1.5, 1.5); },
      up: () => { this._p = null; setTimeout(() => this.dragging = false, 0); }
    };
    window.addEventListener('keydown', this._h.kd); window.addEventListener('keyup', this._h.ku); c.addEventListener('pointerdown', this._h.down); c.addEventListener('pointermove', this._h.move); c.addEventListener('pointerup', this._h.up);
    c.style.cursor = this.cursor;
  }
  update(dt) {
    const k = this.keys, cam = this.app.camera, sp = this.speed * (k.ShiftLeft || k.ShiftRight ? 3 : 1) * dt, f = cam.forward(), r = cam.right();
    let mv = [0, 0, 0];
    if (k.KeyW || k.ArrowUp) mv = V3.add(mv, f); if (k.KeyS || k.ArrowDown) mv = V3.sub(mv, f);
    if (k.KeyD || k.ArrowRight) mv = V3.add(mv, r); if (k.KeyA || k.ArrowLeft) mv = V3.sub(mv, r);
    if (k.KeyE || k.Space) mv[1] += 1; if (k.KeyQ) mv[1] -= 1;
    if (V3.len(mv) > 0) cam.position = V3.add(cam.position, V3.scale(V3.norm(mv), sp));
  }
  dispose() { const c = this.app.canvas, h = this._h; window.removeEventListener('keydown', h.kd); window.removeEventListener('keyup', h.ku); c.removeEventListener('pointerdown', h.down); c.removeEventListener('pointermove', h.move); c.removeEventListener('pointerup', h.up); }
}
DN.FlyControls = FlyControls;

// ---------------------------------------------------------------- engine access for power users
DN.engine = { GFX, R3, R3GL: typeof R3GL === 'function' ? R3GL : null, K3: () => K3, particles: P3P };
DN.vault = VAULT;
DN.supported = () => ({ webgl2: GFX.ok, audio: typeof (window.AudioContext || window.webkitAudioContext) === 'function' });
