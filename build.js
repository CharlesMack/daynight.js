// Builds daynight.js (one file) from the engine sources the games use, plus the API layer.
// node build.js [out-dir]   -> out-dir/daynight.js and out-dir/daynight.min.js (default: ../v4)
const fs = require('fs'), path = require('path');
const ENGINE = path.join(__dirname, '../v4'), SRC = path.join(__dirname, 'src'), OUT = path.resolve(process.argv[2] || ENGINE);
const read = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');
const pkg = { version: '1.0.0' };

function must(s, a, b, what) { if (!s.includes(a)) throw new Error('build: cannot find ' + what); return s.split(a).join(b); }

let poly = read(ENGINE, 'poly3d.js'), gl = read(ENGINE, 'poly3d-gl.js'), skin = read(ENGINE, 'skin3d.js'), vault = read(ENGINE, 'vault.js');
// keep the bundle to one global: the engine's own globals become locals of the bundle
skin = must(skin, 'window.K3={', 'K3={', 'skin3d export');
vault = must(vault, "if(typeof window!=='undefined')window.VAULT=api;if(typeof self!=='undefined')self.VAULT=api;if(typeof module!=='undefined')module.exports=api;", 'VAULT=api;', 'vault export');
// the site's quality picker reads ?gfx= and localStorage; inside the library the app chooses, so start from defaults
gl = must(gl, "try{GFX.worker=/[?&]worker/.test(location.search)||localStorage.getItem('sut_gfxw')==='1'}catch(e){}", '', 'worker opt-in');

const core = read(SRC, 'dn-core.js'), audio = read(SRC, 'dn-audio.js'), license = read(__dirname, 'LICENSE');
const banner = `/*! daynight.js v${pkg.version} | 3D for the web: a WebGL2 deferred renderer, scene graph, controls, picking, spatial audio,
 *  physics, glTF models and self-repairing saves in one script. https://sayuptalk.com/games/dn/
 *  MIT License | Copyright (c) 2026 Golden Era Holdings / SayUp Talk
 */`;
const body = `${banner}
(function (root) {
var K3, VAULT;
// ======================================================================= Poly3D (CPU renderer, shared particles)
${poly}
// ======================================================================= Poly3D-GL (WebGL2 deferred renderer)
${gl}
// ======================================================================= skin3d (GPU skinning, glTF)
${skin}
// ======================================================================= vault (sealed saves)
${vault}
// ======================================================================= API
${core}
${audio}
DN.license = 'MIT';
if (typeof module !== 'undefined' && module.exports) module.exports = DN;
root.DN = root.daynight = DN;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : this);
`;
fs.writeFileSync(path.join(OUT, 'daynight.js'), body);
let min = null;
try {
  const { minify } = require('terser');
  minify(body, { compress: { passes: 2 }, mangle: true, format: { comments: /^!/ } }).then(r => {
    fs.writeFileSync(path.join(OUT, 'daynight.min.js'), r.code);
    console.log('daynight.js', (body.length / 1024).toFixed(1) + ' KB; daynight.min.js', (r.code.length / 1024).toFixed(1) + ' KB');
  }).catch(e => { console.error('minify failed', e); process.exit(1); });
} catch (e) { console.log('daynight.js', (body.length / 1024).toFixed(1) + ' KB (terser not installed, no .min.js)'); }
