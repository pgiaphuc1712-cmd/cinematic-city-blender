# PROGRESS.md

Branch: `arena/43b05a39-cinematic-city-blender` (from `e507bb439a4e7f8b549265dad5738ed6b8b5b3d0`)
Updated: **2026-12-31**

---

## PHASE 1 — COMPLETE ✅ · **awaiting your approval to start Phase 2**

### Done

**Car analysis**
- Located the "Car Design Studio" material: it is **not** on this filesystem, it lives in
  Google Drive (`Car Design Studio — Project Archives`, id `1eUMU-6Cha8-KhalM_wyTPZ2mrmoVPri6`).
- Downloaded **all 19 files** as read-only working copies (17 car archives ≈ 460 MB,
  `00 - Collection Guide.pdf`, `nine-districts.html`, `regalia_grand_tour.html`) via the
  Drive connector. Reels folder inventoried (10 + 5 MP4s) — not downloaded, listed only.
- Verified integrity: **16/17 archives pass their own `sha256sum -c`**; `Forma-P16-Archive.zip`
  ships no checksum file → passed a full `unzip -t` CRC test instead.
- Unpacked all 17 archives and **all 16 nested `*-Source.zip`** archives.
- **Parsed all 17 `.glb` files** to measure model condition (triangles, meshes, nodes,
  materials, textures, normals/UVs, wheel roots, named lamps, interior nodes, animation
  clips). Results in `CARS.md`.
- Extracted text from all `README.txt`, `metrics.json`, `layout.html` spec panels, blueprint
  SVGs and 17 Studio HTMLs (after stripping embedded data URIs) hunting power/torque/
  redline/gearing/weight. **Found none — see the key finding below.**
- Wrote **`CARS.md`**: 11 profiles × 12 requested fields, with every derived figure tagged
  `[ESTIMATE]` + method, 2 data conflicts flagged, missing fields marked ❓, and 5 open
  questions for you.

**Key finding (the important one)**
- Your 17 archives hold **models, dimensions, aero features, rigs, animations and model
  condition** — but **no power, torque, redline, gear ratios or kerb weight anywhere**.
  Confirmed by exhaustive search: all READMEs, all `metrics.json`, all 17 blueprint PDFs
  (pure vector, zero extractable text), all 17 Studio HTMLs (0 hits for kW/PS/bhp/hp/Nm/
  kerb/redline in visible text), all source `.py`/`.js`.
- The performance spec table **does exist** in **`nine-districts.html`** — your own browser
  racer in `Car Design Studio — Games`, with per-car `vmax/acc/pow/grip/aero/brake/off/
  stiff/travel/gears/snd/assist`, a 120 Hz integrator, 9 procedural districts, weather,
  time, HUD/minimap, 9 events, a per-engine synth audio engine, per-car LOD meshsets and
  9 embedded music tracks. It covers **9 of 11 cars**; **Tidewater 63 and Tamarack 62 have
  no performance data in any file.** Extracted and documented in full.

**Setup / environment**
- Hardware + OS checked before designing anything: Debian 12, **2 vCPU**, **3.8 GB RAM**,
  **no GPU**, no Blender, Node 22.22.3, Python 3.11.2. Network allowlist means
  `*.googleapis.com` / `drive.google.com` are TLS-blocked (hence the connector) and
  blender.org is unreachable. All consequences and mitigations written in `RESEARCH.md §8`.
- **No engine switch** — staying on your specified TypeScript + Three.js WebGPU; recorded
  why Armory isn't better for a browser-first WebGPU target.

**Research** (>10 min of browsing; 25+ sources across 6 pillars)
- NFS Carbon from 7 sources: camera, speed stack, handling exaggeration, drift as a separate
  physics mode, wingman (incl. its documented weaknesses), Speedbreaker economy, canyon
  duels, turf progression. Plus Underground 2's night/wet/neon + cat's-eyes + dynamic weather,
  Forza/GT/AC loop-bank audio, Swink/Nijman game-feel rules.
- Racing AI: Black Rock's **rejection** of rubber-banding in Pure + race-script alternative;
  the 0.9–1.05 speed-only safe parameterisation; 4 humanising behaviours; full-grid profiling.
- Three.js WebGPU reality (r186–r188): `EffectComposer` doesn't work; `RenderPipeline` + TSL
  nodes; `ShaderMaterial`/`onBeforeCompile` are WebGL-only; r188 removed 5 passes; MRT gives
  clean selective bloom **and** the velocity buffer for per-object motion blur.
- Wrote **`RESEARCH.md`** with sources and a per-feature feasibility verdict table
  (native / approximated + method), plus a "what I couldn't access" section.

**Tools & skills**
- Evaluated 15+ candidates **with licences verified via the GitHub API**; adopted / rejected
  each with a reason. Notable: **`blosm` rejected — no licence file detectable**;
  `mcp-for-blender` is GPL-3.0 (dev-tool only, ask first); the AI 3D generators (PartCrafter,
  TripoSG, TRELLIS.2, Kandinsky3D) aren't needed since your cars are already authored.
- Found the **augmentclaude.com Racing Game Power Pack** (11 Apache-2.0 skills, browser
  racing) — best fit of anything on your starting list.
- **Nothing paid.** `CREDITS.md` written.

**Plan**
- `PLAN.md` (6 phases, each ending in a tested build), `CHECKLIST.md` (**116 measurable
  acceptance tests**: 15 for Phase 1 marked WORKING, 93 pre-written for Phases 2–6, 8
  standing gates — each tagged with its verification level `[T]/[B]/[H]/[E]`),
  `CREDITS.md`, `PROGRESS.md`.
- Repo hygiene: `.gitignore` extended so `google_drive/`, `car_extract/`, `car_spec/`,
  `assets_raw/`, `game/node_modules/` never enter git. **No original touched.**

---

## Next step — **blocked on your approval** (your rule: Phase 1 ends by waiting)

Start **Phase 2** once you answer the 5 questions at the end of `CARS.md`. The exact first
task, for a new session or for me right after approval:

1. `npm create vite@latest game -- --template vanilla-ts`, strict `tsconfig`, single
   `three/webgpu` import path (never mix `three` and `three/webgpu` — silent render failure).
2. Write `game/src/physics/spec.ts` containing the 9 extracted car specs **verbatim** + the
   2 missing cars marked `SPEC_SOURCE_MISSING`, with unit tests asserting
   `vmax → km/h` and the gold/silver/bronze threshold formulas reproduce your prototype.
3. Port the integrator from `car_spec/nd/game.js` (saved working copy of your prototype's
   game code) into `game/src/physics/car.ts` as typed code, `vs = 1/120`.
4. Import **Vesper K-04 II** GLB via the new asset CLI; greybox track; 4 cameras; the
   `v8` synth voice.

---

## Known issues / open items

| # | Item | Status |
|---|---|---|
| 1 | **No power/torque/redline/gearing/weight in your 17 archives** — only in `nine-districts.html` | ⚠️ Reported; needs your answer |
| 2 | **Tidewater 63 & Tamarack 62 have no performance data at all** (absent from your prototype too) | ⚠️ Needs your answer |
| 3 | **Lumen conflict:** model is inline-6 (`I6 head/header`, six needle sweeps) but tagged `snd:"v6"` | ⚠️ Needs your answer |
| 4 | **Forma conflict:** blueprints say **hybrid V6**, game table says `snd:"v8"` | ⚠️ Needs your answer |
| 5 | **Tamarack 62 has no `Wheel_*` nodes** — wheel hierarchy must be resolved before rigging | Open, Phase 5 |
| 6 | **No GPU here** → cannot measure real fps or WebGPU behaviour; 60fps@1080p High unverified until you run the benchmark | ⚠️ Structural |
| 7 | **16 `.blend` files unopened** (no Blender) → subdivision/packed-texture/curve extras not yet inspected; model condition came from the authored GLB, which is authoritative for geometry but not Blender-only content | Open, Phase 2 |
| 8 | Vane, Noctis II/III, Sola I/II, Aeris I, Forma I, Tidewater, Tamarack: **overall W×H not individually transcribed** from their blueprint sheets (only Vesper/Aeris II/Lumen II/Strata II/Forma II/Regalia/Tamarack/Tidewater confirmed in text) | Minor, Phase 2 asset step |
| 9 | `regalia_grand_tour.html` (30.5 MB) only partially dissected — its camera-choreography system is worth mining in Phase 3 | Open, Phase 3 |
| 10 | **No gamepad support exists in your prototype** (0 `getGamepads` calls) — Phase 6 item, not a port | Noted |
| 11 | Audio gap list vs your brief (turbo spool/blow-off, supercharger, limiter tremolo, backfires, shift cuts, nitrous layers, 4 tyre surfaces, doppler, thunder) is real work, not a port | Phase 5 |
| 12 | `blosm` unlicensed → real-OSM map import unavailable; world is authored procedurally instead | Decided |

---

## Files added this phase

`CARS.md` · `RESEARCH.md` · `PLAN.md` · `CHECKLIST.md` · `CREDITS.md` · `PROGRESS.md`
(plus the `.gitignore` additions). Working data on disk, uncommitted by design:
`google_drive/` (19 originals), `car_extract/` (17 archives + 16 source zips unpacked),
`car_spec/` (extracted text, `nd/game.js`, `nd/assets/` with 9 model blobs + 9 MP3s).

---

# Phase 2 (in progress) — the game is running

`game/` is a fresh TypeScript + Vite build (not a port of the prototype HTML). It boots end to
end: `npm run dev` → the WebGPU night renderer, the greybox circuit, and the first car driving.

**Verified here:** `tsc --noEmit` clean · **119 tests passing** across 8 files · `vite build`
succeeds · the dev server serves every module to the preview host. **Not verified here:** the
actual GPU pipeline — this sandbox has no GPU and no WebGPU device, so items 6 and 7 above still
stand. Frame rate, bloom/SSR/motion-blur output and shadow quality can only be judged by you on
your machine.

## What exists

| Module | What it does | Tests |
|---|---|---|
| `core/specTable.ts` · `core/cars.ts` | all 11 cars, every field tagged SOURCED vs ESTIMATE | 21 |
| `core/physics.ts` | fixed-step vehicle sim: 4 tyres, friction circle, gearbox, pitch/roll, nitrous, Time Cut | 37 |
| `core/track.ts` | resampled circuit, walls, kerbs, barriers, gantry | 10 |
| `render/renderer.ts` | WebGPU `RenderPipeline`: MRT, velocity motion blur, SSR, selective bloom, filmic + grade | typechecked |
| `render/quality.ts` | 6 tiers + 19 settings rows, sanitiser | 16 |
| `render/carModel.ts` | GLB load, wheel discovery by name, axle pivots, steer/spin | typechecked |
| `render/weatherFx.ts` | precipitation + tyre spray, pooled neon lights | 11 |
| `game/input.ts` | keyboard + rebinding + gamepad (analogue triggers) | 19 |
| `game/camera.ts` | 5 camera views, speed-reactive framing, Time Cut behaviour | 5 |
| `game/weather.ts` | 8 weather states driving grip, fog, sky, audio and particles | (in 16) |
| `ui/hud.ts` | DOM HUD + full settings screen | — |

## Corrections made to the plan, and why

These are the places where the honest answer differed from what the brief implied. Each one is
also enforced by a test, so it cannot quietly drift back.

1. **"Path tracing" is not in this build.** The settings row is now **"Stochastic Reflections"**,
   because what the code actually does is switch screen-space reflections from a blurred mirror
   trace to stochastic GGX sampling. Calling that path tracing in the UI would have been a lie.
   Photo Mode currently means 1.5× supersampling plus maximum settings, not global illumination.
2. **Volumetric fog is an approximation, and the row says so.** It is a depth-tested distance
   haze plus Three's analytic exponential fog — not a ray-marched volume. The row shows a `≈`
   marker and the note in the tooltip; `SETTING_ROWS` carries `native: false` for exactly the
   rows that are not native.
3. **MSAA is a startup setting.** The WebGPU backend supports only 4 samples and the count is
   fixed when the render target is created, so the row states that changes apply on reload.
4. **Every settings row must be read by code.** One test greps the renderer and `main.ts` for
   each row's field. It found two rows — *Weather Particles* and *Dynamic Lights* — that nothing
   consumed, so those two features were built rather than the test being relaxed. It also found a
   row whose control type contradicted the field type (a slider on a boolean).
5. **Two real bugs the tests caught**, both invisible in code review: the spray system's spawn
   condition required particles to already exist, so spray could never appear at all; and the
   neon light pool ranked signs by `distance² − ahead × 26`, mixing square-metres with metres,
   so it lit a sign 10 m ahead instead of one 6 m to the side.
6. **`Material.anisotropy` is not texture filtering.** The renderer was setting the anisotropic
   BRDF lobe where it meant to set `texture.anisotropy`; that would have changed shading instead
   of sharpening the road. Filtering is now applied at load time from the preset.
7. **Time Cut's camera lag went the wrong way first.** `lag` is a follow *rate*, so raising it
   made the camera snappier — the opposite of a slow cinematic sweep. It is now reduced, and the
   test asserts each intent separately (closer, narrower FOV, slower sweep) instead of one
   muddled distance number.
8. **Top speed comes from the power ceiling, not drag.** The prototype compares its ceiling in
   km/h against velocities in m/s; this build works in m/s throughout and derives per-car drag.

## Still open before "done"

- **Browser verification of the render pipeline** — bloom, SSR, motion blur, shadows, and the
  60 fps @ 1080p High target. Needs your machine.
- **The city.** Today the world is a greybox circuit with neon pylons. `nine_districts_cars.raw.js`
  holds the authored block grid; the world builder is Phase 2's remaining work.
- **Audio.** Specified in `RESEARCH.md` §5, none of it implemented yet.
- **16 `.blend` files unopened** (no Blender in this sandbox) and 17 archives still contain no
  mass/power/torque figures, so those remain our labelled estimates.

### The Nine Districts are in (this session)

`game/src/core/world.ts` ports the prototype's **authored** world generator out of
`car_spec/nd/game.js` — the noise stack (`ec`/`nu`/`tu`/`q2`/`Og`), the eight 45° wedges plus the
central arena (`ps`/`bi`), the terrain shape (`K2`), the road-collision broad-phase (`rn`/`Ca`)
and, importantly, the **surface table `ip`**, which carries authored grip and drag:

| surface | grip | drag | | surface | grip | drag |
|---|---|---|---|---|---|---|
| road | 1.00 | 0.00 | | pave | 0.98 | 0.00 |
| grid | 0.95 | 0.00 | | rock | 0.75 | 0.40 |
| salt | 0.88 | 0.04 | | grass | 0.72 | 0.35 |
| sand | 0.62 | 0.62 | | | | |

Those are the closest thing in your archive to a handling spec, so the sim uses them verbatim
instead of my earlier estimates (asserted literal-for-literal by a test).

**Build cost, measured here:** track 33 ms · city 42 ms (1 062 blocks) · terrain 73 ms ·
LOD cull 0.24 ms per pass at 4 Hz. `Detail Distance` (`lodBias`) now really drives that cull.

Three things this session found and fixed by measuring rather than assuming:

1. **A 220 m cliff at the edge of the road.** The authored arena hill rises ~190 m and the
   circuit runs through it, while `K2` only flattens terrain for *its own* road placements. Fixed
   with a documented corridor carve (`CARVE_START`/`CARVE_END`), widened to 160 m and bounded by
   a crossfall limit — the shoulder now differs from the road by 1.1 m at the verge and the
   ground never banks away at more than ~27° within the 60 m run-off. The hill still exists,
   looming outside the circuit, instead of being flattened away.
2. **A building corner inside the keep-out.** Blocks are yawed, and the keep-out test was
   measuring the axis-aligned box rather than the rotated one, so rotated blocks could stand
   with a corner 10 m from the road. Now every *rotated* corner is checked (`buildingCorners`).
3. **"Nothing blocks the racing line" was the wrong assertion.** The greybox circuit doubles back
   on itself, so at a hairpin a probe legitimately meets the other arm's barrier. The property
   that actually matters — the city adds no obstruction the circuit didn't already have — is now
   what's tested, along with a count check so the assertion can't pass vacuously.

Also ported and honest: the district surface list `Y2`, the arena/ring radii, and the collider
grid at the prototype's 16 m cell. **Not recovered:** `K2`'s region-base term (`X2`) lives in a
script block of `nine-districts.html` that wasn't in the extracted `game.js`; it is omitted
(base 0) and recorded here rather than replaced by an invented number.

### Boot-order bugs found from your screenshot

The on-screen failure panel paid for itself immediately: your run reported
`THREE.Renderer: .render() called before the backend is initialized`.

1. **`renderer.init()` is asynchronous and nothing awaited it.** three refuses to draw until it
   resolves, and the refusal surfaces from inside `RenderPipeline.render()` → `QuadMesh.render()`,
   deep in the post chain. The app now exposes `night.ready`, waits for it before starting the
   loop, and `render()` reports whether it actually drew instead of silently no-opping.
2. **A post-processing node your driver rejects no longer costs the game.** The first failed
   `pipeline.render()` now strips the chain to the scene pass and keeps driving, with a warning
   naming the reason and stating that the picture is ungraded — so a shader incompatibility
   degrades the look instead of producing a black screen.

### Steering was mirrored (your report)

`steer = +1` (D / stick-right) turned the car to the **left**. The model runs a left-positive body
frame — forward `(sin yaw, cos yaw)`, lateral `(cos yaw, −sin yaw)` = the driver's left, which is
also exactly what `root.rotateY(yaw)` draws — while input, gamepad axes and the HUD are
right-positive. Nothing bridged them, so:

1. the car turned away from the wheel; and
2. the stability-assist term, which reads `vLat` (model frame), was **fighting the driver's own
   steering** rather than supporting it.

Fixed with a documented one-line frame bridge in `physics.ts`, so `s.steer` stays model-frame and
the drawn front wheels agree with the direction of travel.

**Why 156 tests missed it:** every physics test measured a *magnitude* — grip, drift score,
gearing, top speed. A mirrored wheel changes none of them. There are now five directional tests
(one per car in the roster, plus mesh-vs-travelled heading and a chase-camera-behind-the-car
check), and I confirmed they fail when the fix is reverted.

### Engine audio is in (Phase 2's last line item)

`game/src/game/audio.ts`. The voice table is the prototype's own `cS` spec (pulses per revolution,
fundamental band in Hz, sub level, mechanical-noise level, filter resonance) — recovered, not
invented — driving three detuned oscillators + a sub-octave into a tanh soft-clip and a resonant
lowpass, plus wind / tyre / dirt noise beds and impact, shift and landing one-shots taken from the
physics event queue.

Two things worth knowing:

- **The harmonic stacks are ESTIMATE.** The prototype's `h` arrays were not in the extracted
  script block, so partial amplitudes are derived from cylinder count and labelled as such in the
  source. The `n`/`lo`/`hi`/`sub`/`ns`/`q` values are sourced and asserted test-for-test.
- **The pitch map was wrong in a way the tests found.** Anchoring the map to the rpm implied by
  the authored band floor (`60·lo/n`) puts the i4's floor at 1 740 rpm — above a real idle — so an
  idling four would have sat on its floor for the first thousand revs. The map is anchored to a
  real idle instead, which uses the whole authored band across the real rev range.

**Cannot be verified here:** there is no audio device in this sandbox, so nothing has been
*listened to*. 21 tests cover the parameter layer (levels, monotonicity, NaN guards, the sourced
table); the graph itself needs your ears. Audio arms on the first key press or click — browsers
require a gesture — and the game is fully playable if it never arrives.

### There is a field now — rival AI and race positions

`game/src/game/rivals.ts`. Rivals drive the **same `Vehicle` simulation** as the player, so they
are beatable, not scripted: no catch-up, no rubber-banding, no teleporting.

- **Pace plan** from the circuit's own curvature, `v = sqrt(a_lat / ω)`, then a backward sweep
  using `v² = v₀² + 2ad` so braking is started early enough, twice, so a fast car's braking
  distance propagates through a whole corner complex.
- **Controller** is pure pursuit with a speed-scaled, *capped* look-ahead, a per-rival line bias
  plus an outside-of-corner bias, yaw-rate damping, and handbrake only when it is slow enough to
  survive it. Measured result: mean 30.5 m/s around the greybox circuit with a peak lateral offset
  of 7.07 m on a 14 m wide track — a wheel on the painted edge, not a barrier visit.
- **Grip budget is measured, not assumed.** Probing this simulation gives ~1.0–1.17 g peak lateral
  near 22 m/s, falling with speed, so the plan's budget is deliberately conservative.
- **Self-calibration was built, measured, and removed.** Driving the car and slowing the corners
  where it ran wide cost 110 ms per rival and measured *worse* (peak lateral 7.07 → 9.44 m, mean
  speed 30.5 → 28.6 m/s): a slower plan moves the braking point into the corner, braking eats
  lateral grip through the friction circle, and the car understeers wider. Documented in the source
  so it doesn't come back as an "improvement".
- **TIME CUT now has something to slow down**: the field is stepped on the world clock, so rivals,
  rain and camera ease out while your car keeps answering at full rate — which is what the ability
  was always meant to be.
- **Positions** sort by lap then progress, shown as `P2` plus a gap to the leader.

One more instrumentation lesson: my first "did the rival stay on the road?" measurement used
`track.progress()`, which reports the **nearest** centreline point — at a hairpin the other arm of
the circuit is genuinely nearer, and it reported a phantom 9.4 m excursion for a car sitting on the
tarmac. Lateral error and lap progress now come from a monotonic `followIndex()` search with a
tight ±4-point window (a loose ±14 window is ±56 m, wide enough to switch arms — which is how the
same bug first appeared). The player's lap counter uses it too, so a hairpin can't fire a false lap.

### It is a race now: contact, session, minimap

Three additions between Phase 2 and Phase 5, all of them the kind of thing that makes "driving
around a track" into something you can win or lose.

**Car-to-car contact** (`game/src/game/contacts.ts`). Each car is an oriented rectangle from its own
sourced length and width; the impulse is equal and opposite so nudging a rival nudges you back, and
rotation comes from how far off the struck car's centreline the hit landed — a dead-centre shunt
does not spin you, a quarter hit does.

The geometry was rebuilt twice and the reason is worth recording:
- first attempt, corner/nearest-face MTV: for two **same-width cars aligned nose to tail** (the
  commonest racing contact) a corner sits exactly on the side faces at depth 0, so the "nearest face"
  was a graze that vetoed the real penetration, and when it did answer it sometimes pushed one car
  *through* the other. Seven tests failed at once.
- second attempt, support projection along the centre offset: exact depths, no wrong-direction
  pushes — and identically **zero torque**, because the normal runs along the line joining the
  centres, so any contact point derived from it is collinear with the impulse.
- final: centre-offset normal for the separation, off-centre distance for the spin. Documented in the
  file, with tests for the aligned case, the mirrored case and the mass case.

**Race session** (`game/src/game/race.ts`). 3-2-1 lights, then laps, lap times, best lap, positions,
gaps and a results table. The countdown holds **everyone** — the player's input is neutralised *and*
the rivals are told to sit still, because a rival that creeps off during the countdown loses you the
race before it starts. Lap timing stays in real time (not TIME CUT-scaled) so a lap is a lap whether
or not you burned the ability.

**Minimap** (`game/src/ui/minimap.ts`) with the aspect ratio preserved and world −z up, so the map
orientation matches what the chase camera shows. Rivals a lap down draw hollow — the point of a
minimap is not navigation, it is knowing who is where.

Two bugs found on the way that had nothing to do with the features:
- **`id="hud-lap"` was used twice** (a container and the `<b>` inside it), so `getElementById` returned
  the container and `lapEl.textContent = …` deleted the whole lap block every frame, including the
  spans updated right after it. There is now a test that fails on *any* duplicate id in the HUD, and I
  confirmed it fails by introducing one.
- **The grid started behind the line**, so every rival crossed it about a second after the lights and
  was credited a full lap out of nothing. The field now starts ahead of you and you chase.

### The garage, the pause menu, and one key that never existed

Until now **every** option lived in the URL: `?car=noctis&weather=fog&laps=5&q=ultra`. The features
were built and unreachable — nobody edits an address bar to change a car.

**Garage** (`game/src/ui/menu.ts`, shown on a first visit; a URL that already names a car goes
straight to the race). Eleven car cards, and the spec panel shows the **real data from `cars.ts`**,
with an `≈` next to every figure that is our estimate rather than something read from your files.
That marker is driven by the actual `provenance` map, not decoration — there is a test asserting the
garage marks exactly Kerb mass / Power / Torque / Redline and does *not* mark Top speed or Wheelbase.
Changing a car reloads deliberately: model loading, colliders and the audio voice all key off the
car, and an in-place swap has five ways to leak.

**Pause menu** on `Esc`: resume, restart race, change car — and it states your lap, position and
best lap at the moment you paused.

Three bugs this surfaced, all worth recording:

1. **Pausing did not pause.** The loop ran the simulation with idle input while the pause flag was
   set, so your car coasted, the rivals drove past, and **the lap clock kept ticking**. There is now
   one `dtSim = app.paused ? 0 : dt` switch feeding physics, the field, the race clock and the
   weather, while the camera and HUD keep real `dt` so a paused screen still responds.
2. **The countdown could run behind the garage** — you would open the game and lose the race before
   seeing it. `startRace` now refuses while the garage is visible.
3. **I advertised a `Tab` key that did not exist.** The pause card said "Tab: graphics rail"; there
   was no such binding, the rail was permanently on screen. Rather than delete the sentence I
   implemented the binding — and it deliberately does *not* swallow Tab while a select or input has
   focus, because that would make the rail unreachable by keyboard. A new test asserts every key the
   UI promises is actually bound in `input.ts`/`main.ts`.

Also found while writing a test: a bare `+` inside a regex (`/acc += dtSim/`) is a **quantifier on
the preceding space**, not a plus sign — the guard I had just written could never match. Escaped, and
the same file had a second instance of the class: spreading two strings with `[...hud, ...menu]`
yields an array of single characters, so the duplicate-id scan saw broken text, found zero ids, and
was about to pass by measuring nothing. It now asserts it found ids.

---

## Rival personalities and traffic awareness

*Archetypes and their numbers are our design; none of this is sourced.*

### Four characters, not four parameter jitters
Before this, a rival's "personality" was a skill number, a line offset, and a per-car
skill scalar — every rival braked to the same budget and drove the same width of line,
so a field of four was a field of one with noise on top. An `ARCHETYPES` table now
gives each one five independent dials (skill, nerve, aggression, consistency, line),
and the roster assigns one archetype per slot, so a race contains a driver who is
precise, one who is brave, one who is sloppy and fast, and one who is learning.

Where each dial actually reaches into the model, which is the part worth writing down:

| dial | what it changes |
|---|---|
| `skill` | corner-entry braking budget |
| `nerve` | how much lateral load is allowed through the corner, clamped to 0.6…1.3 — brave cars carry speed, cautious ones lift and re-apply |
| `consistency` | how often the brake budget is misjudged |
| `line` | preferred track offset, held per corner |
| `aggression` | how small a gap is enough to commit to a pass |

`nerve` was the one that mattered. Speed profiles previously had a single `brakeBudget`
for the whole field, so "aggressive" was a label attached to a car that drove exactly
like the other ones.

### What the rivals can now see
`rivalRoster` had been given a `specs.paint` argument it never read, and the minimap
drew every rival in the same colour as the player. Each rival now gets a hex derived
from its own car's paint swatch (luminance lifted so dark liveries stay readable as a
2-D dot) and the minimap uses it. Four rivals now read as four rivals.

### Traffic: the honest version
Every rival's step takes the positions of every other car in the race. From those, in
the pursuer's own frame (`relativeOf`: `ahead` along the heading, `across` positive to
the driver's left), it picks the nearest car in a 3.4 m corridor and decides to lift,
and to commit to a side, using a time-to-collision on the closing rate. Commitment is
gated by aggression — a cautious driver needs the gap to be open much longer before
diving. A `lineMistake` term moves a low-consistency rival off the apex for the whole
duration of a corner (held per corner, not per frame) so it reads as a driver who
overshoots, not as a car with a wobble.

**Two wrong claims I wrote down, then measured and threw away.**

1. *"A blind rival never completes a pass."* It does. Passing is decided by raw pace;
   a rival with the traffic argument omitted passed the same backmarker in 13.9 s
   anyway. The assertion would have been a lie that still went green.
2. *"The pass-side decision works."* It was dead code: the aim point was computed
   earlier in the step, so `lastSide` was written and never read. A sighted and a blind
   rival passed at the same 3.5 s with the same contact count, and only the lift signal
   had ever been live.

Fixing that exposed a third bug, caught only because contact was measured instead of
assumed. `relativeOf`'s `across` is positive to the car's **left**, but a centreline
point's `n` is the track's **right** (the same reason the corner bias is `-sign(w)`).
The first working version therefore swung the chaser *into* the car it was passing:
**752 frames of hull overlap, worse than the blind rival's 445**, and no pass at all.
With the sign corrected, and with the chosen side held for a 2.5 s pass window instead
of being recomputed every frame (the per-frame version dithered: lift → gap opens →
decision clears → dive, and the car sat one grid index behind for 20 s), a sighted
rival now makes **301 overlap frames against 445** and passes in **12.6 s against
13.9 s**. That is the committed test.

A 150 s four-rival simulation now shows 265 running-order changes and 17 lead changes
across two different cars on the front — the previous version of this file recorded
177 order changes before traffic awareness, and the field was less predictable rather
than more, which is what rivals with different characters should do.

`test/personality.spec.ts` adds 14 tests, including the sighted/blind comparison run
through the same contact solver the race uses. Suite: **276**.

---

## Personal-best records

`src/game/records.ts` + the HUD row and the wiring in `main.ts`.

**Storage is injected, never reached for.** The test environment is `node` with no DOM, and
`localStorage` *throws on access* in private mode and in some embedded contexts. A module that
touched `window.localStorage` from inside a lap-completion callback could therefore take the
whole session down over a bookkeeping feature. So `createRecords(store)` takes a `Store`
(`getItem`/`setItem`), `browserStore()` wraps `localStorage` in a `try` and returns `null` when
there is none, and a failed write still leaves the in-memory cache updated — the player keeps
the record for the run even if it never reaches disk.

**Everything read back is validated, because stored text is untrusted input.** Corrupt JSON, a
future schema, an HTML error page cached under the key, a lap of 0.01 s from a desynced timer, a
weather id that no longer exists: all of it is dropped rather than surfaced as a "best lap".
Parsing keeps the good entries that sit next to the malformed ones.

**A bug the typechecker caught in my own code.** The first version listed the valid conditions
by hand as five ids. `WeatherId` has eight, so records set in `overcast`, `drizzle`, `downpour`,
`blizzard` or `nightRain` would have been silently discarded as malformed — a data-loss bug that
only appeared in half the weathers. It is derived from `WEATHER_IDS` now, the same lesson already
written down for `cars.ts`: never restate a table's contents next to the table. A test loops over
every id in `WEATHER_IDS` so this cannot regress quietly.

**What a lap has to earn its way through.** A record is only submitted for a lap that started at
the line — the first crossing of a fresh boot only starts the clock, otherwise the seconds spent
loading the scene become a "lap" that can never be beaten. And a lap stops counting as *clean*
the moment the car touches something or runs off the road for more than 0.4 s (scraping a kerb is
part of a fast lap; driving the grass is not), with the flag cleared at every lap end, at the
lights, and on a restart.

**HUD.** A `PB` row in the timing panel, dim by default, flashing once when it is beaten, with
the conditions the record was set in beside it — chasing a number is meaningless if you cannot
tell whether it was set on a wet line. While a lap runs, the live lap readout carries the running
gap (`+0.42` / `-0.31`, green when up on it), which is the only way to know a record is coming
before you cross the line.

`test/records.spec.ts` adds 17 tests. Both source guards were falsified on purpose (dropping the
restart reset and the live delta) and both went red, so they are measuring the wiring and not
their own regexes. Suite: **293**.

---

## Look pass: three measurable colour and lighting bugs

The first visual feedback from a human was "it draws but looks wrong", which is not a diagnosis, so
the picture was audited for things that can be *measured* here rather than guessed at. Three real
bugs came out of it, all in the same family.

**1. Every authored colour was too bright, and the worst cases by 12×.** The car table stores paint
as design-space sRGB triplets (`[0.09, 0.02, 0.45]`), and `new THREE.Color(r, g, b)` does not assume
that — it writes the numbers straight into the renderer's *linear* working space. Measured on r188:

| | linear red |
|---|---|
| `new Color(0.5, 0.5, 0.5)` | 0.50000 |
| `setRGB(0.5, 0.5, 0.5, SRGBColorSpace)` | 0.21404 |

At the dark end the error is much worse: `0.09` linear instead of `0.0075` — **12×**. That is the
washed, chalky paint. It was also self-contradicting: the garage swatches are CSS, which *is* sRGB,
so the car you picked and the car you drove were literally different colours. `src/render/color.ts`
now owns the conversion and a test asserts the two agree for all 11 cars × 5 liveries. Hex literals
(`new Color(0x1b2a44)`) were already converted by three, so only the numeric triplets — paint, the
underbar, the roadside neon palette, and the pooled light colours — needed it.

**2. The cars were black silhouettes because nothing was reflecting.** Paint is `metalness: 0.7` and
glass is `0.9`, and a metal in three is nothing but a reflection: `envMap`/`scene.environment`
appeared *nowhere* in the codebase. No light can fix that — hemisphere and directional terms
contribute almost nothing to a metal. So there is now a procedural night sky
(`src/render/env.ts`): a 128×64 equirectangular float buffer, near-black at the zenith (the Carbon
look needs a dark sky so emissive neon reads as light), a thin bright band at the horizon, and hot
coloured streaks peaking above 1.0 linear so polished panels catch distinct highlights instead of
one grey smear. It is prefilted through the WebGPU renderer's own `getPMREMGenerator()` — which
exists in r188's `renderers/common/extras` — and installed as `scene.environment`. The buffer is a
pure function, so its shape is asserted without a GPU: byte-identical across runs, the brightest row
*is* the horizon row, the sky above stays under 0.05, and both hue families are present. Failure on
a driver degrades to a diagnostic line, not a failed boot.

**3. The neon signs were contributing about a quarter of the light they need.** Point lights are
candela since r155, so this is arithmetic, not taste: the pooled signs ran at `intensity 9` with
`decay 1.7`, which at 8 m is 9/8^1.7 = **0.26 against a hemisphere ambient of 0.55** — the neon was
never what lit the wet tarmac. `neonPoolIntensity` now derives candela from two stated targets (~3×
ambient at 6 m, ~0.3× at 20 m) and the test checks both with `candelaToIlluminance`. The end of the
range is left to the light's own window instead of being cut to zero at 26 m, which would pop as you
drive past a sign.

One thing checked and found **not** broken, worth recording because it looked suspicious: the
settings screen's Exposure slider writes `renderer.toneMappingExposure`, which seemed wrong given
`renderer.toneMapping = NoToneMapping`. It is fine — three's `toneMappingExposure` is a
`RendererReferenceNode`, read from the renderer rather than gated by the mapping, so the slider is
live.

`test/look.spec.ts` adds 17 tests. Suite: **310**. Unverifiable from here, and only the player can
say: whether the result is actually the look that was wanted — sky brightness, how hot the neon is,
whether reflections now read as wet paint.

---

## Manhattan, from the repository's own numbers

Asked why the game does not use the Manhattan this repository models — a fair question, since this
repo *is* `cinematic-city-blender`, and the answer needed investigating rather than asserting.

**What is actually here:** Midtown is generated by `source/assets/*.py` inside Blender (`blockout`,
`backdrop`, `r1`, `tower`, `street`, `signs`…). There is **no Manhattan geometry in the repository** —
no `.blend`, `.glb` or `.obj` of the city (only the car archives, which the game already loads) — and
Blender/bpy are not available here, so the meshes cannot be produced in this environment. The set is
also a film set rather than a city: the brief bounds the visible ground at x −60..40, y −90..175, and
says "nothing beyond y=230 is ever seen", "no sky is ever seen". You cannot drive a lap around a
200 m slice built for one aerial move.

**What does port: the data.** `docs/appendix-the-brief.md` lists every building's x/y/z extents in
metres, and `source/lib/mats/base.py` holds the real material tables. `game/src/core/manhattan.ts`
turns those into a drivable city, and the provenance is the point:

| used | value | from |
|---|---|---|
| avenue roadway | 22 m | brief: "avenue roadway x -12..10" |
| cross street | 10 m | brief: "Cross street A roadway y -10.6..-0.6" |
| TOWER slab | 126.5 m | brief / `blockout.py LAY` |
| R1 art-deco | 95.5 m, terraces at 84.5 and 75 | brief |
| STEP masonry | 80 m, setbacks 80/70/60 | brief |
| DARK curtain walls | 170 m | brief |
| MID retail / KIOSK | 9 m / 8 m | brief |
| BB1 billboard | 13 m screen, z 10..38 | brief |
| brick ramps ×4 + mortar + soot | 5 stops each | `base.py BRICKS` |
| limestone / terracotta | 4-stop ramps, roughness .72 / .5 | `base.py stone()` |
| asphalt ramp, road paint | 4 stops; white `.60,.595,.57`, yellow `.55,.33,.045` | `base.py asphalts(), paints` |
| lit windows | 2.2 % | `backdrop.py P_LIT` — the floor for a night game, not the answer |
| street/avenue pitch | 61 m / 183 m, lots 76 m | **real-world Midtown**, labelled as such: the brief never states a spacing because it only models one avenue |

Marking which numbers are sourced and which are real-world and which are mine is the whole point: a
constant that quietly drifts away from its source is worse than an invented one, because it looks
sourced. So `test/manhattan.spec.ts` **re-reads the brief and `base.py`** and fails if the two
disagree — including parsing the Python ramps out of the file and comparing them stop by stop.

That test caught two things immediately. First, my first version searched `base.py` for the first
`g.ramp(tone,` — which is **limestone's**, so the "asphalt" test had been comparing a road against a
wall and passing. Second, the capture group put the dot *outside* the number, turning `.085` into 85,
which is how a test can compare stops of 18 and 420 and still be green.

**Two real bugs in the first pass:**
- The block lattice was walked with `bx += pitch` starting from `-radius`, which parked every avenue
  at `-radius mod pitch` instead of on a multiple of the pitch. It looks fine and breaks every grid
  assertion; block *indices* are used now, so avenues land exactly on the lattice.
- Billboards were clamped to 40 m, above the brief's own 38 m screen top.

**Setback massing is emitted as stacked boxes** rather than a new building shape: the renderer already
draws buildings as instanced boxes, so art-deco terracing costs extra instances and no render changes.
That immediately exposed a genuine collision bug — the collider had been registered to the lot's full
parapet while the drawn box topped out lower, which would stop a car in mid-air over a setback. Colliders
are per tier now, matching each drawn top, and the roof test says so explicitly (a billboard is
deliberately excluded: above the board really is the tower behind it).

**Every building was one flat colour.** The shell was a single `InstancedMesh` with material colour
`0x161b26` — 1,500 identical blue-grey prisms. It now takes a per-instance colour from the brick/limestone
ramps keyed by archetype, and because those source values are *linear scene-referred* they go in through
`setRGB(..., LinearSRGBColorSpace)` rather than the sRGB path fixed earlier — the two conversions are
opposite and mixing them would brighten every facade.

With the real circuit as the keep-out: 2,294 boxes in 51 ms, 188 of them above 100 m, **zero buildings
touching the track**. Suite: **332**.

---

## Lit windows, and a feature that had been silently dead

`game/src/render/windows.ts` + the band rewrite in `cityView.ts`.

**The city had one glowing rim per building.** `source/assets/backdrop.py` lights 2.2 % of its
windows (`P_LIT = .022`) — correct for the film, which is a daytime shot at sun elevation 27°, and
wrong for a game set at midnight. Buildings now get up to five **lit floors** placed on a real floor
pitch (3.7 m, real-world; the brief models per-floor window units but never states the height) and
capped per building, which keeps the field at 6,008 instances instead of the ~45,000 that lighting
every storey would need. Each band is 0.7 m proud of the facade and two thirds of a floor tall —
flush it z-fights, full height and it reads as a lit box rather than a storey of windows. The band
carries a procedurally generated **window strip** as its emissive map, so a band reads as a row of
panes with mullions and a sill instead of one bright stripe.

**The bug that mattered first:** the previous commit wired per-building masonry into the shell — and
a *second* `setColorAt` lower in the same function was painting a district tint over every one of
them. The feature was completely dead, and my guard test stayed green because it asked "is a facade
colour set anywhere?" instead of "is the shell coloured in exactly one place?". The two writes are
merged into one now (masonry × a faint district cast), and the test asserts
`shell.setColorAt(` appears **once**. This is the same failure as the rival pass-side decision: a
feature is not shipped until something observes its effect.

Two more defects the tests caught in code I had just written:

- **The PRNG was badly distributed for the inputs actually used.** An LCG fed `c * 7 + seed` for
  c = 0..23 lit only **4 cells of 24 when asked for 34 %** — the strip would have come out patchy and
  the occupancy simply wrong. Replaced with murmur3's finalizer, which lands within a couple of
  percent of the requested fraction across seeds and cell counts.
- `litFloors` would happily light a 10 m shed with five storeys. The minimum-height rule now lives in
  the function itself, not only in its caller, so it cannot hand nonsense to the next caller.

The lit-fraction test is also honest about statistics now: 24 samples have a standard deviation of
about 0.1, so a tolerance that is fair for a large sample fails on luck alone. It aggregates 480
cells across five seeds instead.

Costs, measured: 2,294 building instances, 1,371 of them with lit floors, **6,008 band instances**,
one InstancedMesh, culled with their own building (`visible[bands[j].bi]`, so no floating band with
its block culled). Only each building's **crown** band seeds a pooled light — every floor would put
thousands of anchors into the nearest-sign search and pull the street pools onto windows instead of
signage. The cull itself was already throttled to 4 Hz, so the extra bands cost ~1.5 MB/s of buffer
upload, not per-frame. Suite: **345**.

---

## Water tanks: the thing that makes a Manhattan roofline

The brief mentions rooftop tanks twice — P1 is "stained white stucco, **2 wooden tanks**", P2 is a
tall neighbour with a "**tank + cooling unit** on roof" — and the game drew a flat slab. `game/src/render/rooftops.ts`
now places up to two tanks and sometimes a cooling box on every roof with room: 1,131 tanks and 347
coolers over 2,294 buildings, in two instanced meshes, culled with their own building.

Sizes are **real-world, not sourced** — the tanks are off-camera in the film's shot, so the brief says
they exist and never dimensions them; typical rooftop tanks are ~3 m across on a short cradle. The
colours **are** sourced, from `base.py woods()` (`wood_tank` ramp, roughness `.80 + d*.1`) and
`simple()` (`rubber_black` at `.62`), and the test parses those numbers back out of the Python so the
constants cannot drift.

Two habits this section is really about:

- **The pure/impure split pays.** `roofDetails(hx, hz, seed)` returns placements, not meshes, so the
  properties that would otherwise need eyes get asserted: no piece may overhang its own parapet
  (`|offset| + half-extent ≤ half-roof`) across 40 seeds × 5 roof sizes; the cap holds; a roof too
  small for a tank gets nothing; the cooler is always the same box (`new Set(shapes).size === 1`).
- **Delete an API nothing calls.** `roofPieceBudget()` was written to size an instance buffer, then the
  renderer sized its buffers from the placements it actually generated and the helper was left with no
  caller. A dead sizing API is the same smell as an advertised control that does nothing, so it went,
  and a test asserts it stays gone.

Suite: **355**; one falsification note for honesty — my first "varies per building" test compared three
seeds, all three of which happened to return no pieces, so it was asserting nothing until it failed.
It now samples 30 seeds and requires several distinct shapes plus at least one non-empty roof.

## 2026-12-31 — the Blender bridge: real buildings, and the LOD that carries them

First, a correction to something I asserted twice: **`bpy` does run here.** The PyPI wheel matches this
interpreter (cp311) and installs in a venv; it only fails to import because the container lacks libXrender,
libXfixes, libxkbcommon, libXi, libSM, libICE and libGL — and none of them is ever *called* in background
mode. `source/tools/make_xstub.py` compiles empty exports for the ~17 `glX*`/`_X*` symbols, copies the object under
each missing library name, and loops until `import bpy` succeeds. Seven libraries and seventeen symbols,
then `BLENDER 5.0.1`. I had concluded "no Blender here" from a missing binary on PATH and stopped looking.

With that open, `source/assets/*.py` can be *executed* instead of read for numbers:

```
LD_LIBRARY_PATH=/tmp/xstub ~/blendenv/bin/python source/tools/export_manhattan.py --budget 40000
shopfront: 52,664 tris  41.7 x 63.7 x 15.3 m  3.9 MB  82 materials
brickblock: 54,706 tris 37.5 x 55.0 x 74.4 m  4.3 MB  53 materials
tower:      5,268 tris  51.4 x 112.1 x 127.9 m 0.3 MB  13 materials
```

The tower comes out 127.9 m against the brief's 126.5 m parapet, which is the check that the pipeline is
honest rather than merely running.

**Three bugs the export found, not the tests.** (1) 16 MB of the 20 MB in one block was embedded 4K ad
plates — Blender 5's exporter has no texture-size option, so images are resized in the file and re-encoded
JPEG. (2) Blender refuses to apply a modifier to multi-user data: the asset modules place *linked
duplicates* (one mesh, many objects) to hold 7.5 M triangles, so every object needs its own copy first.
(3) Running a factory reset between collections broke the next one — `kit_roof` caches meshes across
modules and purging orphans frees structs the cache still holds (`StructRNA of type Mesh has been removed`).

**The one that mattered:** at a uniform 40 k budget, glazing survived as **0.3 %** of triangles. Decimation
eats precisely the thing that made these assets worth loading — a facade is thousands of tiny window quads,
and a chiller bank is not. So `decimate()` now weights by object name: roof plant (`KR_*`, `rtu`,
`condenser`, `tank_*`) is cut ~3× harder than the shells, which took the pane share to 2 % of *baked*
triangles (the manifest's 28 % counts faces-per-slot and overestimates — measured the difference with
`bakeAsset` on the real files). Conclusion recorded where it belongs: **real geometry buys massing and roof
plant, not windows**, so modelled lots keep the game's own lit-floor bands, re-sized to the asset's plan.

On the game side, three modules:

- `core/materials.ts` — the film's material *names* to albedo+roughness+draw lane, so an instanced mesh can
  carry 80 materials' worth of art direction in two. Every row is a literal from `source/lib/mats/` and the
  test parses them back out of the Python; it caught me inventing `paint_blue`'s roughness as 0.4 (it is .38).
- `core/realModels.ts` — pure placement: which lot hosts which block, how far it may stretch (plan ±25–35 %,
  height 0.6–1.9×), and a free quarter turn when the block is long and the lot is not.
- `render/cityModels.ts` — GLB → two `BufferGeometry`s with vertex colours, plus a gate texture so per-pane
  emission can vary: three's standard material multiplies `emissive` by `emissiveMap` but *not* by vertex
  colour, so per-window variety has to be a UV into a small texture. Bloom stays gated to the MRT `emissive`
  channel, so a `MeshBasicMaterial` shortcut would not have lit anything.

`buildCityView(city, scene, models, { modelRadius })` is the LOD: inside `REAL_MODEL_RADIUS_M` (460 m) a lot
draws its exported block and *none* of its procedural parts; outside, the shell, bands, tanks and coolers
return. Coverage is measured, not hoped at: **96 of 1,814 lots** (brickblock 82, shopfront 14, tower 0,
r1 2) because the film's blocks are 56 × 87 m and the generated lots are ~52 m square. `r1` is skipped at
load — 4.7 MB for two buildings is not a boot-time trade — and the README says how to fix the real cause
(export single buildings, not whole collections).

Two more failure modes worth naming, both found by tests that were *nearly* right:

- `selectRealModels` returned `{ bi: i }` — the candidate loop index — instead of `cand.bi`. Callers group by
  lot first, so `i` is a lot number and `bi` a building number: every asset landed on the wrong box. The LOD
  test only disagreed with itself once a second lot was added, which is why the fixture has three buildings
  in two lots and not one of each.
- `drawReal` was computed *after* the shell pass read it, so nothing was hidden and every modelled block drew
  its real geometry **and** its procedural box. `cull()` now decides the LOD in its own first pass.

`test/windows.spec.ts` lost its two source-regex guards and gained two buffer reads: it draws a city in
node, walks `city.neon`'s instance matrices and asserts each band sits on the floor pitch (`(y / 3.7) % 1 ≈
0.5`) and that the pooled lights count buildings, not storeys. The regexes had already broken once, on
wording, while the behaviour they were meant to protect was fine.

Suite: **392** across 24 files (was 355). Assets are gitignored, as every large binary in this repo is;
`source/tools/README-blender.md` is the recipe.

One more, for the record: `--only tower` rewrote `manifest.json` with a single entry, which the game reads
as "the city is baked — with one building in it". The material-coverage test failed on the tower's 13
materials against its own `> 20` floor, so the tool now merges into an existing manifest and only a full run
is authoritative. It also cost me the tracked/untracked mistake: the scripts first landed in `tools/`, which
this repository gitignores, and `git add -A` silently kept the bridge out of the commit. `git status` after
staging is not optional.

---

## 2027-01-01 · The user's map is in the game

**"pls use my map. i uploaded in my drive. cinematic city visual"** — the Drive file
`enhance-cinematic-city-visuals.zip` (242 KB) is not a drawing. It is a **complete second reconstruction of
the same shot**, a React/three app called *Midtown*, whose own footer credits *"Cinematic City" by Abrar
Ahmed* and names this repository as the layout source. Every building is placed by hand, in metres, Z-up.
Copied verbatim to `source/reference/midtown/` (tracked; the download folder `/google_drive/` is gitignored)
and transcribed into **`game/src/core/districtMap.ts`**.

### What the map changed

- **21 authored parcels** now stand inside `AUTHORED_RECT` and the generator stands down there
  (`inAuthored` / `inVoid`). The hero slab, R1, R2, the theatre podium, BB1/BB2, TRIPLE, three curtain
  towers, the plaza (kept empty — the generator happily fills it).
- **Assets are placed by name, not probability.** A `Building` carries `asset`, `selectRealModels` honours it
  before the roll, and the fit gates widen to `AUTHORED_*` because the two sources only need reconciling,
  not adjudicating. Verified end to end: `tower@HERO` at −74.8,−75.9, `r1@R1` at 47.7,−136.0,
  `brickblock@R2` at 38.4,−69.5 — the map's own parcel centres.
- **`r1` is no longer skipped.** `SKIP_ASSETS` existed because 2 of 1,814 generated lots could host a
  56 × 87 m block. The map says the film's R1 parcel *is* 48.6 × 78 m at 95.5 m, so 4.7 MB now earns its
  place. The set is empty again; it stays as the escape hatch.
- Recorded but not yet wired: the three graded looks (`FILM_LOOKS` — sun direction, fog, exposure, bloom,
  saturation, all nine numbers), the camera **solved from the footage** (`FILM_CAMERA`, three keyframes,
  lens tan 18/31.881), nine steam sources (`FILM_STEAM` — the game still has no steam), and the two
  keep-open rules (`contextHeightCap`), which are the only reason the reference's skyline reads as a shot
  instead of a field of boxes: *"keep the camera side and the sun side open so the shot keeps its light"*.

### Two things the map proved about our own assets

1. **They agree.** The map's hero parcel is 50.5 × 112.1 m at 126.3 m; `tower.glb` reports 51.41 × 112.14 m
   at 127.9 m. Two reconstructions, different people, same footage, under 2 % apart. `test/districtMap.spec.ts`
   pins that, so a future re-export that drifts from the set fails a test instead of quietly looking wrong.
2. **They do not always agree.** The map's TRIPLE is 32 × 20 m; our `brickblock` (the Blender collection
   named "triple") is 37.5 × 55 m. The map's theatre podium is 8.4 m; our `shopfront` is 15.3 m. Same names,
   different buildings. Both hints were removed rather than forced — a 0.36 plan squash or a 0.55 height
   squash is worse than a procedural box.

### Bugs the map earned

- **A stepped block lit the street once per tier.** `cityView` pushed a `NeonAnchor` per crown band, and the
  old test only caught it because small procedural blocks have setback tiers that round to the same metre.
  The map's 112 m hero parcel puts its tiers metres apart and the count went to 500 anchors for 497
  positions. Anchors are now keyed by lot, tallest tier wins. Real: a three-tier block was glowing three
  times as hard on the pavement as a flat-roofed one.
- **The test premise, not just the numbers.** `windows.spec.ts` compared anchors against distinct *positions*
  and `world.spec.ts` asserted every block fits in a 90 m cell. Both were proxies for "the generator's
  blocks are small", and both became false the moment a real parcel arrived. They now assert lots, and the
  cell rule is scoped to generated blocks with a separate one for the authored set.

### Also learned the hard way

Node is not a browser: `GLTFLoader` needs `ProgressEvent`, `self`, `Image` and a blob `URL` to get through a
GLB with embedded JPEGs, so a `vite-node` probe silently loads **tower and r1 only** (no textures baked) and
skips `shopfront`/`brickblock` — which reads exactly like a renderer regression. The probe carried the
shims; the probe is deleted, so it is written down here.

Suite: **404 across 25 files** (was 392/24), `tsc` clean, `vite build` 6.0 s.

### Correction, same day: the map was in the file, not in the game

Asked directly whether the map was *used*, I checked the real build path instead of the test rig — and it
wasn't. **2 of 21 authored parcels stood.** The circuit in `core/track.ts` spans x −217..229, z −235..240;
the film's block spans x −104..120, z −180..302. Same ground. Every parcel whose corners fell inside the
racing corridor was dropped, which was the hero tower, R1, R2 and everything else on the avenue frontage.
Every test above passed, because every test passed `clearance: () => 0`.

That is the specific failure mode of testing a city against an idealized input: the assertion that
protects the layout was measuring a world the game never builds.

- Searched `MAP_OFFSET` on a 25 m grid against the **real** clearance function. `x 0, z -325` keeps all 21
  parcels: avenue centreline 42 m from the nearest point of the circuit, 272 of ~410 passing track points
  aligned to one of the block's street axes, hero tower 166 m off the line — visible down a straight, never
  in it. x stays 0 so every easting still matches the reference build.
- `inAuthored` / `inVoid` had their own copy of the offset (zero) while `authoredLots` applied `MAP_OFFSET`
  separately: setting a non-zero offset would have moved the buildings and left their keep-out rectangle
  behind, so the generator would fill the old position with boxes next to the real ones. One `mapToGame()`
  is now the only place the shift is expressed.
- New guard: **"survives the REAL circuit, not just an idealised keep-out"** — builds the city from
  `buildTestTrack()` + `createWorldSurface()` and requires all 21 parcels, the three named assets and all
  five authored screens. It is the only district test that does not invent its own terrain.

Verified through the shipped pipeline (real track clearance, real GLBs, real `buildCityView`): at the film's
own keyframe the hero tower, R1 and R2 stand on their map parcels wearing exported geometry, with
`brickblock` ×5 and `shopfront` ×3 instanced around them from the probabilistic path.

Suite: **406 across 25 files** (was 404).
