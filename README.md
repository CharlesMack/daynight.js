# daynight.js

A free, open-source 3D engine for the web. One script tag gives you a WebGL2 deferred renderer (clustered lights, cascaded shadows, image-based reflections, bloom, ACES tone mapping and a colour grade), a scene graph, orbit and fly controls, click and hover events, tweens, particles, simple physics, glTF models with GPU skinning, 3D spatial audio and self-repairing saves.

It is the engine behind every game on [SayUp Talk Games](https://sayuptalk.com/games/). MIT licensed.

```html
<div id="stage" style="height:480px"></div>
<script src="https://sayuptalk.com/games/daynight.js"></script>
<script>
  const app = DN.create('#stage', { environment: 'neon' });
  app.add(DN.plane({ size: [40, 40], color: '#1b1033', pattern: 'panels' }));
  const orb = app.add(DN.sphere({ position: [0, 1.2, 0], radius: 1, color: 'pink', emissive: .6 }));
  orb.on('click', () => { app.burst('spark', orb, 40); app.play('chime', { at: orb }); });
</script>
```

- Docs, API reference and a live playground: https://sayuptalk.com/games/dn/
- Showcase: Living island, https://sayuptalk.com/games/dn/nature.html
- Showcase: P.O.P.S., https://sayuptalk.com/games/dn/pops.html


## Files

- `daynight.js`: readable build. `daynight.min.js`: minified.
- `src/dn-core.js`: the API layer (scene graph, camera, controls, picking, labels, tweens, physics, models, saves).
- `src/dn-audio.js`: spatial audio on the Web Audio API.
- `build.js`: bundles the engine files the games use (`poly3d.js`, `poly3d-gl.js`, `skin3d.js`, `vault.js`) with the API into one file that defines a single global, `DN`.

Build: `npm i terser && node build.js <out-dir>`.

## Browser support

WebGL2 browsers (current Chrome, Edge, Firefox, Safari 15+). Without WebGL2 the app falls back to the CPU renderer on its own. Audio starts after the first click, tap or key press, as browsers require.

## License

MIT. Copyright (c) 2026 Golden Era Holdings / SayUp Talk.
