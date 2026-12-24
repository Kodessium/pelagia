# PELAGIA: progress log

First-person shark life-sim on a real-data planet ocean. Three.js r188 WebGPU + TSL, WebGL 2 fallback, Vite.

**Resume here:** read this file, run `npm run dev` (port 5188), continue at the first unchecked box.

## Decisions
- World = local tangent frame (metres) anchored at lat/lon; re-anchors after 2.4 km. All noise is evaluated on sphere coordinates so terrain is continuous planet-wide.
- Real data in `public/data` (rebuild with `npm run data`): NOAA relief 5 arc-min global + 137 m/px 44 km patch per region, NOAA OISST monthly SST, NOAA GODAS surface currents. Poly Haven CC0 textures in `public/tex`.
- One custom lighting model (`world/optics.js`) for everything under water, not MeshStandard.
- Animals are procedural meshes built from per-species measurements; drawn with custom instancing.

## Checklist
- [x] Data pipeline, 28 regions, planet math (relief now from NOAA ETOPO1 ice surface, 32 tiles, checked for blanks)
- [x] Terrain generator, streaming, material
- [x] Optics, ocean surface, caustics, sky, post
- [x] Shark, cameras, controls
- [x] Flora
- [x] Fauna: species, schools, AI, symbiosis
- [x] Weather, day/night, currents, ice, debris
- [x] Vessels + passengers
- [x] Missions, survival, HUD, sonar (all ten missions completed under test; travel was skipped by placing the shark, and the orca escape was ended by the test)
- [x] Globe menu
- [x] Audio (`src/audio/audio.js`, levels checked with `hear()`)
- [x] All-region playtest: 28 of 28 run without script errors, 10-16 ms per frame at 1280x800 (`sheet()`)
- [x] Performance tiers (low tier at phone size, ultra at 1280x800 and true 3840x2160: about 15 ms per frame on an RTX 5070 Laptop), render size capped at 4K
- [x] WebGL 2 fallback (`?webgl`), production build (`npm run build`, then `npm run preview`)
- [x] Any-sea dives: species limited by basin, distance and depth (`localFauna` in `src/data/earth.js`)

## Not tested yet
- Real phones, tablets and gamepads (touch was only simulated in a desktop browser)
- Firefox and Safari; GPUs other than the RTX 5070 Laptop
- Sound was measured, not listened to: the mix may need tuning by ear
- Play sessions longer than a few minutes; orca hunts were started by the test, not met naturally

## Notes
- `?r=<regionId>` picks a region, `?tier=ultra|high|medium|low`, `?webgl` forces the WebGL 2 path.
- `?debug` adds console helpers: `go(id,{s,d,h,w})`, `mis(missionId)`, `hunt(sec)`, `breach()`, `hear([...])`, `sheet([...ids])`, `stat()`. Run long ones without await and read `window.RES`/`ROWS`; the page reloads on every source edit.
