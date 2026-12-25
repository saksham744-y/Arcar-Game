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
