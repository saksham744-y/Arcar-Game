# Highway Rush

A 3D endless highway driving game built with **Three.js (r128)** and **GSAP 3**. No build step.

## Run it
Open `index.html` in a browser. Three.js and GSAP are bundled in `lib/`, so it works offline
(only the Google Fonts look needs internet; it falls back to system fonts).

## Folder layout
```
index.html      page structure: HUD, menus, garage, settings, pause / game over
css/style.css   all styling
js/game.js      all game code (sections marked with /* ===== */ headers)
lib/            three.min.js, gsap.min.js
```

## Controls
Arrow keys / A D steer, Up / W gas, Down / S brake, Space / Shift nitro, P / Esc pause, M sound.
Touch buttons appear on phones and tablets.

## Easy things to tweak (js/game.js)
- `CARS` and `EXTRA` – car models (side profile, size, price, stats); `TRAFFIC_MODELS` sets which cars NPC traffic uses
- `buildDeciduous`, `buildPine`, `facade()` – tree species and building facade styles
- `PAINTS` – the paint colour list in the garage
- `THEMES` – day / sunset / night colours and lighting
- `DIFF` – easy / normal / hard speed and traffic density
- Road junctions (L, T and + crossroads): `buildJT()` and the `ROAD JUNCTIONS` block in `js/game.js`; how often they appear is the `rnd(1100,1900)` distance in `stepTiles()`. Turn off in Settings → Road Junctions.
- Banner frequency: the `i%5===0` (billboards) and `i%5===2` (gantry signs) lines in `makeTile()`.
- `TRAFFIC_V`, `BAND`, `canPlace()` – traffic speed and the rule that keeps at least one lane open

## Install as an app (PWA)
Host the folder over HTTPS (or run `python3 -m http.server` and open localhost). In Chrome/Edge/Android use the **INSTALL AS APP** button on the main menu (or the browser's install icon); on iPhone use Share -> Add to Home Screen. It then runs fullscreen and works offline (`manifest.webmanifest` + `sw.js`). Bump `V` in `sw.js` when you change files so installed copies update.

## Sound
Everything is synthesized (no audio files): a geared engine with wind noise, plus a looping synthwave soundtrack. Settings has separate SOUND (all audio) and MUSIC toggles.
