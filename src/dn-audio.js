// ============================================================================================================
// daynight.js audio: 3D spatial sound on the Web Audio API.
// One AudioContext per page. The listener rides on the camera of the app that draws, so a sound to the right of
// the camera is heard on the right, and it fades and muffles with distance (HRTF panning, inverse distance model).
// Browsers keep audio silent until the person interacts with the page: the context is resumed on the first
// pointer, key or touch input, and one-shot sounds asked for before that are skipped instead of piling up.
// Sources: a URL (decoded once and cached), an AudioBuffer, or a built-in synth preset (no files needed):
//   blip, chime, coin, hit, thud, zap, whoosh, click, laser, powerup, error, hum (loop), engine (loop), wind (loop), drone (loop)
// ============================================================================================================
const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;

// world (left-handed, +Z forward) -> Web Audio (right-handed, -Z forward): flip Z
const toAudio = v => [v[0], v[1], -v[2]];
function setParam(p, v, t) { if (!p) return false; if (t) p.setTargetAtTime(v, t, .03); else p.value = v; return true; }

// ---- synth presets, rendered straight into an AudioBuffer (mono)
const SYNTH = {
  blip: { d: .14, f: (t, d) => Math.sin(2 * Math.PI * (880 + 900 * t / d) * t) * Math.exp(-t * 22) },
  click: { d: .03, f: t => (Math.random() * 2 - 1) * Math.exp(-t * 220) },
  chime: { d: 1.4, f: t => (Math.sin(2 * Math.PI * 660 * t) + .5 * Math.sin(2 * Math.PI * 990 * t) + .25 * Math.sin(2 * Math.PI * 1320 * t) + .12 * Math.sin(2 * Math.PI * 1760 * t)) * Math.exp(-t * 3.2) * .5 * Math.min(1, t * 400) },
  coin: { d: .32, f: t => Math.sign(Math.sin(2 * Math.PI * (t < .07 ? 988 : 1319) * t)) * .35 * Math.exp(-t * 9) },
  hit: { d: .28, f: t => ((Math.random() * 2 - 1) * Math.exp(-t * 30) * .8 + Math.sin(2 * Math.PI * (120 - 160 * t) * t) * Math.exp(-t * 14)) * .8 },
  thud: { d: .35, f: t => Math.sin(2 * Math.PI * (70 - 60 * t) * t) * Math.exp(-t * 12) },
  zap: { d: .3, f: (t, d) => { const f = 1400 - 1200 * (t / d); return ((f * t) % 1 * 2 - 1) * .5 * Math.exp(-t * 7); } },
  laser: { d: .22, f: (t, d) => Math.sin(2 * Math.PI * (1800 * Math.exp(-t * 14) + 200) * t) * Math.exp(-t * 10) * .7 },
  powerup: { d: .6, f: (t, d) => Math.sign(Math.sin(2 * Math.PI * (300 + 900 * t / d) * t)) * .25 * (1 - t / d) },
  error: { d: .4, f: t => Math.sign(Math.sin(2 * Math.PI * (t < .18 ? 220 : 165) * t)) * .3 * Math.exp(-t * 3) },
  whoosh: { d: .7, noise: true, f: (t, d, n, st) => { const k = Math.sin(Math.PI * t / d); st.a += (n - st.a) * (.02 + .25 * k); return st.a * k * 1.4; } },
  hum: { d: 1, loop: true, f: t => (Math.sin(2 * Math.PI * 55 * t) * .6 + Math.sin(2 * Math.PI * 110 * t) * .3 + Math.sin(2 * Math.PI * 165 * t) * .12) * .6 },
  drone: { d: 2, loop: true, f: t => (Math.sin(2 * Math.PI * 73.5 * t) + .6 * Math.sin(2 * Math.PI * 110 * t + Math.sin(2 * Math.PI * .5 * t)) + .3 * Math.sin(2 * Math.PI * 147 * t)) * .3 },
  engine: { d: 1, loop: true, f: t => { const ph = (40 * t) % 1; return (Math.exp(-ph * 6) * 2 - .6) * .35 + Math.sin(2 * Math.PI * 80 * t) * .15; } },
  wind: { d: 3, loop: true, noise: true, f: (t, d, n, st) => { st.a += (n - st.a) * .03; st.b += (st.a - st.b) * .2; return st.b * (.7 + .3 * Math.sin(2 * Math.PI * t / d)) * 2.2; } }
};

class Audio3D extends Emitter {
  constructor() {
    super();
    this.ctx = null; this.owner = null; this.muted = false; this.volume = 1; this.unlocked = false;
    this.buffers = {}; this.pending = {}; this._sources = new Set();
    this.autoSuspend = true;
    this._unlock = () => this.unlock();
    if (typeof window !== 'undefined') ['pointerdown', 'keydown', 'touchend', 'mousedown'].forEach(k => window.addEventListener(k, this._unlock, { capture: true, passive: true }));
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
      if (!this.ctx || !this.autoSuspend) return;
      if (document.hidden) this.ctx.suspend().catch(() => { }); else if (this.unlocked) this.ctx.resume().catch(() => { });
    });
  }
  get supported() { return !!AC; }
  get running() { return !!this.ctx && this.ctx.state === 'running'; }
  // the context and the mixing graph: sources -> master -> compressor -> speakers, with a reverb send
  _init() {
    if (this.ctx || !AC) return this.ctx;
    const c = this.ctx = new AC({ latencyHint: 'interactive' });
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : this.volume;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.attack.value = .004; this.comp.release.value = .2;
    this.master.connect(this.comp); this.comp.connect(c.destination);
    this.reverbIn = c.createGain(); this.reverbIn.gain.value = 1;
    this.convolver = c.createConvolver(); this.reverbOut = c.createGain(); this.reverbOut.gain.value = .9;
    this.reverbIn.connect(this.convolver); this.convolver.connect(this.reverbOut); this.reverbOut.connect(this.master);
    this.room(2.2, 2.6);
    c.onstatechange = () => this.emit('state', c.state);
    return c;
  }
  // resume the context (browsers only allow this inside a user gesture; daynight calls it on the first input for you)
  unlock() {
    const c = this._init(); if (!c) return Promise.resolve(false);
    if (c.state === 'running') { this._markUnlocked(); return Promise.resolve(true); }
    return c.resume().then(() => { this._markUnlocked(); return true; }).catch(() => false);
  }
  _markUnlocked() {
    if (this.unlocked) return; this.unlocked = true;
    ['pointerdown', 'keydown', 'touchend', 'mousedown'].forEach(k => window.removeEventListener(k, this._unlock, { capture: true }));
    this.emit('unlock');
  }
  mute(on) { this.muted = on === undefined ? !this.muted : !!on; if (this.master) setParam(this.master.gain, this.muted ? 0 : this.volume, this.ctx.currentTime); this.emit('mute', this.muted); return this.muted; }
  setVolume(v) { this.volume = clamp(v, 0, 2); if (this.master && !this.muted) setParam(this.master.gain, this.volume, this.ctx.currentTime); return this; }
  // a generated room impulse: seconds of tail and how fast it decays
  room(seconds, decay) {
    const c = this._init(); if (!c) return this;
    const len = Math.max(1, Math.floor(c.sampleRate * clamp(seconds || 2, .1, 8))), b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay || 2.5); }
    this.convolver.buffer = b; return this;
  }
  // a synth preset as an AudioBuffer
  synth(name, o) {
    o = o || {}; const c = this._init(); if (!c) return null;
    const key = 'synth:' + name + (o.pitch ? ':' + o.pitch : '');
    if (this.buffers[key]) return this.buffers[key];
    const P = SYNTH[name]; if (!P) throw new Error('daynight audio: no synth preset "' + name + '"');
    const sr = c.sampleRate, d = P.d, n = Math.floor(sr * d), b = c.createBuffer(1, n, sr), out = b.getChannelData(0), st = { a: 0, b: 0 }, pitch = o.pitch || 1;
    for (let i = 0; i < n; i++) { const t = i / sr * pitch; out[i] = P.f(t, d, P.noise ? Math.random() * 2 - 1 : 0, st); }
    if (P.loop) { const fade = Math.min(n >> 3, Math.floor(sr * .05)); for (let i = 0; i < fade; i++) { const k = i / fade; out[i] = out[i] * k + out[n - fade + i] * (1 - k); } b.__loop = n - fade; }
    else { const tail = Math.min(n, Math.floor(sr * .01)); for (let i = 0; i < tail; i++) out[n - 1 - i] *= i / tail; }
    return this.buffers[key] = b;
  }
  // fetch and decode a sound file once
  load(url) {
    const c = this._init(); if (!c) return Promise.reject(new Error('no Web Audio'));
    const u = new URL(url, location.href).href;
    if (this.buffers[u]) return Promise.resolve(this.buffers[u]);
    return this.pending[u] = this.pending[u] || fetch(u).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
      .then(a => new Promise((res, rej) => c.decodeAudioData(a, res, rej))).then(b => this.buffers[u] = b);
  }
  _buffer(src) {
    if (!src) return null;
    if (typeof AudioBuffer !== 'undefined' && src instanceof AudioBuffer) return Promise.resolve(src);
    if (typeof src === 'string' && SYNTH[src]) return Promise.resolve(this.synth(src));
    return this.load(src);
  }
  // fire-and-forget: audio.play('hit', {at:[x,y,z], volume, rate})
  play(src, o) {
    o = o || {}; const c = this._init(); if (!c) return null;
    if (c.state !== 'running' && !o.queue) return null;
    const s = new Sound(src, Object.assign({ autoplay: true, oneShot: true }, o));
    s._standalone = true; this._sources.add(s); s.on('ended', () => this._sources.delete(s));
    return s;
  }
  // called by the drawing app each frame: listener on the camera, sources on their nodes
  _sync(app) {
    if (!this.ctx) return;
    this.owner = this.owner && this.owner.running ? this.owner : app;
    if (this.owner !== app) return;
    const cam = app.camera, L = this.ctx.listener, t = this.ctx.currentTime, p = toAudio(cam.position), f = toAudio(cam.forward()), u = toAudio(cam.up());
    if (L.positionX) { L.positionX.value = p[0]; L.positionY.value = p[1]; L.positionZ.value = p[2]; L.forwardX.value = f[0]; L.forwardY.value = f[1]; L.forwardZ.value = f[2]; L.upX.value = u[0]; L.upY.value = u[1]; L.upZ.value = u[2]; }
    else { L.setPosition(p[0], p[1], p[2]); L.setOrientation(f[0], f[1], f[2], u[0], u[1], u[2]); }
    const dt = Math.max(1e-3, app.dt || 1 / 60);
    const lv = this._lp ? V3.scale(V3.sub(cam.position, this._lp), 1 / dt) : [0, 0, 0]; this._lp = cam.position.slice();
    for (const s of app._sounds) s._update(cam, lv, dt, t);
    for (const s of this._sources) s._update(cam, lv, dt, t);
  }
}

// ---- one sound: a node in the scene graph (so it can ride on another node) or a standalone one-shot
class Sound extends Node {
  constructor(src, o) {
    super(o); o = o || {}; const A = DN.audio;
    this.type = 'sound'; this.pickable = false; this.src = src;
    this.loop = !!o.loop; this._volume = o.volume === undefined ? 1 : o.volume; this._rate = o.rate === undefined ? 1 : o.rate;
    this.spatial = o.spatial !== false; this.doppler = !!o.doppler; this.reverb = o.reverb === undefined ? .18 : o.reverb;
    this.refDistance = o.refDistance || 2; this.maxDistance = o.maxDistance || 120; this.rolloff = o.rolloff === undefined ? 1 : o.rolloff;
    this.occlusion = o.occlusion || 0; this.at = o.at || null; this.oneShot = !!o.oneShot; this.cone = o.cone || null;
    this.playing = false; this._src = null; this._wantPlay = !!o.autoplay; this._prev = null;
    const c = A._init(); if (!c) return;
    this.gain = c.createGain(); this.gain.gain.value = this._volume;
    this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 22000;
    this.send = c.createGain(); this.send.gain.value = this.reverb;
    if (this.spatial) {
      this.panner = c.createPanner(); const pn = this.panner;
      pn.panningModel = o.panning || 'HRTF'; pn.distanceModel = o.distanceModel || 'inverse';
      pn.refDistance = this.refDistance; pn.maxDistance = this.maxDistance; pn.rolloffFactor = this.rolloff;
      if (this.cone) { pn.coneInnerAngle = this.cone[0]; pn.coneOuterAngle = this.cone[1]; pn.coneOuterGain = this.cone[2] === undefined ? .2 : this.cone[2]; }
      this.gain.connect(this.filter); this.filter.connect(pn); pn.connect(A.master); pn.connect(this.send);
    } else { this.gain.connect(this.filter); this.filter.connect(A.master); this.filter.connect(this.send); }
    this.send.connect(A.reverbIn);
    this.ready = A._buffer(src).then(b => { this.buffer = b; if (this._wantPlay) this.play(); return this; }).catch(e => { console.warn('[daynight] sound failed:', src, e && e.message); this.emit('error', e); });
    if (o.at) this._placeNow();
  }
  get volume() { return this._volume; } set volume(v) { this._volume = v; if (this.gain) setParam(this.gain.gain, v, DN.audio.ctx.currentTime); }
  get rate() { return this._rate; } set rate(v) { this._rate = v; if (this._src) this._src.playbackRate.value = v; }
  play(o) {
    o = o || {}; const A = DN.audio, c = A.ctx; if (!c) return this;
    if (!this.buffer) { this._wantPlay = true; return this; }
    if (this.oneShot && c.state !== 'running' && !o.queue) { this.emit('ended'); return this; }
    this.stop(true);
    const s = this._src = c.createBufferSource(); s.buffer = this.buffer; s.loop = this.loop; s.playbackRate.value = this._rate;
    if (this.loop && this.buffer.__loop) { s.loopStart = 0; s.loopEnd = this.buffer.__loop / this.buffer.sampleRate; }
    s.connect(this.gain); s.onended = () => { if (this._src === s) { this.playing = false; this._src = null; this.emit('ended'); if (this.oneShot) this._dispose(); } };
    this._placeNow();
    s.start(c.currentTime + (o.delay || 0), o.offset || 0); this.playing = true; this._wantPlay = false;
    return this;
  }
  stop(quiet) { this._wantPlay = false; if (this._src) { const s = this._src; this._src = null; try { s.onended = null; s.stop(); } catch (e) { } this.playing = false; if (!quiet) this.emit('ended'); } return this; }
  fadeTo(v, sec) { if (this.gain) { const t = DN.audio.ctx.currentTime; this.gain.gain.cancelScheduledValues(t); this.gain.gain.setValueAtTime(this.gain.gain.value, t); this.gain.gain.linearRampToValueAtTime(v, t + (sec || .5)); } this._volume = v; return this; }
  _dispose() { try { this.gain.disconnect(); this.filter.disconnect(); this.send.disconnect(); if (this.panner) this.panner.disconnect(); } catch (e) { } }
  _pos() { return this.at instanceof Node ? this.at._wp : this.at ? v3(this.at) : this._wp; }
  _placeNow() { if (!this.panner) return; const p = toAudio(this._pos()), pn = this.panner; if (pn.positionX) { pn.positionX.value = p[0]; pn.positionY.value = p[1]; pn.positionZ.value = p[2]; } else pn.setPosition(p[0], p[1], p[2]); }
  _update(cam, lv, dt, t) {
    if (!this.panner) return;
    const wp = this._pos(), p = toAudio(wp), pn = this.panner;
    if (pn.positionX) { pn.positionX.value = p[0]; pn.positionY.value = p[1]; pn.positionZ.value = p[2]; } else pn.setPosition(p[0], p[1], p[2]);
    if (this.cone) { const f = toAudio(this.at instanceof Node ? this.at.forward() : this.forward()); if (pn.orientationX) { pn.orientationX.value = f[0]; pn.orientationY.value = f[1]; pn.orientationZ.value = f[2]; } else pn.setOrientation(f[0], f[1], f[2]); }
    // Doppler shift by hand (Web Audio dropped its own): pitch rises while source and listener close in
    if (this.doppler && this._src) {
      const sv = this._prev ? V3.scale(V3.sub(wp, this._prev), 1 / dt) : [0, 0, 0], dir = V3.norm(V3.sub(wp, cam.position));
      const vs = V3.dot(sv, dir), vl = V3.dot(lv, dir), k = clamp((343 + vl) / (343 + vs), .5, 2);
      this._src.playbackRate.setTargetAtTime(this._rate * k, t, .05);
    }
    this._prev = wp.slice();
    // occlusion 0..1 muffles the sound (set it yourself, e.g. when a wall is between)
    const fq = 22000 * Math.pow(1 - clamp(this.occlusion, 0, .98), 2.2) + 300;
    if (Math.abs(this.filter.frequency.value - fq) > 50) this.filter.frequency.setTargetAtTime(fq, t, .05);
  }
}
DN.Sound = Sound;
DN.sound = (src, o) => new Sound(src, o);
DN.synthPresets = Object.keys(SYNTH);
DN.defineSynth = (name, seconds, fn, loop) => { SYNTH[name] = { d: seconds, f: fn, loop: !!loop }; };
Object.defineProperty(DN, 'audio', { get() { return DN._audio || (DN._audio = new Audio3D()); } });
// app.sound(src, {at}) adds a sound to the scene; app.play('hit', {at}) fires one and forgets it
App.prototype.sound = function (src, o) { o = o || {}; const s = new Sound(src, Object.assign({ autoplay: true }, o)); const at = o.at; if (at instanceof Node) { s.at = null; at.add(s); } else this.add(s); DN.audio.owner = DN.audio.owner || this; return s; };
App.prototype.play = function (src, o) { DN.audio.owner = DN.audio.owner || this; return DN.audio.play(src, o); };
Object.defineProperty(App.prototype, 'audio', { get() { DN.audio.owner = DN.audio.owner || this; return DN.audio; } });
