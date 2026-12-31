# PLAN.md — Phase plan for the open-world arcade racing game

Working title: **MIDNIGHT CIRCUIT** (placeholder, original, changeable — not a reference to
any existing product).
Stack: **TypeScript + Three.js WebGPU (`three/webgpu` + TSL, WebGL2 fallback) + Vite**.
Asset pipeline: your authored `.glb` files + `sculta` (MIT, headless) + a Node/TS asset CLI.
City base: `Prithvi-Web/cinematic-city-blender` (**MIT** — licence permits use, as you asked).

---

## What I found in Phase 1 — the short version

1. **11 cars, exactly as you expected**, including **electric and hybrid**: Aeris R-09 II is
   a twin-rear-motor BEV, Forma P-16 II is a hybrid V6 with a front electric drive unit.
2. **Your 17 archives contain models, dimensions, aero features, rigs and model condition —
   but no power, torque, redline, gearing or weight.** I checked every README, every
   `metrics.json`, all 17 blueprint PDFs (they carry no extractable text — pure vector),
   every `layout.html` spec panel, every source `.py`/`.js`, and all 17 embedded Studio
   HTMLs. Zero matches for kW/PS/bhp/hp/Nm/kerb/redline. So I have **not invented**
   numbers for those fields — they are marked ❓ MISSING in `CARS.md`.
3. **The performance data does exist — in your own game.** `Car Design Studio — Games /
   nine-districts.html` is a working browser racer with a complete per-car tuning table
   (`vmax, acc, pow, grip, aero, brake, off, stiff, travel, gears, snd, assist`), a
   120 Hz physics integrator, a procedural 9-district world, weather/time, HUD, minimap,
   9 events, a synthesized per-engine audio engine, and per-car LOD meshsets. It covers
   **9 of the 11 cars**; **Tidewater 63 and Tamarack 62 are absent**, so those two have no
   sourced numbers at all. That's the one genuine gap, and it's question 3 at the end of
   `CARS.md`.
4. **Two conflicts in your own data**, flagged not silently resolved: Lumen is modelled as an
   **inline-6** but tagged `snd:"v6"`; Forma's blueprints say **hybrid V6** but its game tag
   is `snd:"v8"`.
5. **Hardware limits** (full detail in `RESEARCH.md §8`): this sandbox has **2 vCPU, 3.8 GB
   RAM, no GPU, no Blender**, and network access restricted to
   github/codeload/npm/pypi/PythonHosted — **Google's APIs are blocked at TLS**, so all your
   Drive files came through the connector (which works). I **cannot measure real WebGPU
   frame rates here.** I'll build a benchmark + recorder and hand you a test procedure, and
   I'll tell you which claims rest on which evidence.

No original was modified. Everything was downloaded to working copies
(`google_drive/`), unpacked (`car_extract/`), and derived ( `car_spec/`) — all three are
git-ignored so your files never enter the repository. 16/17 archives verified against their
own `SHA256SUMS.txt`; `Forma-P16-Archive.zip` ships none and passed a full CRC test instead.

---

## Phase plan

Each phase ends with a playable, tested build and every `CHECKLIST.md` item for that phase
in one of three states: **working / approximated (with method) / not started**. No
placeholders, no stubs, no "coming soon".

### ✅ Phase 1 — Car analysis, hardware check, research, written plan
Delivered: `CARS.md`, `RESEARCH.md`, `PLAN.md`, `CHECKLIST.md`, `CREDITS.md`, `PROGRESS.md`.
**Gate: your approval + answers to the 5 questions in `CARS.md`.**

### Phase 2 — One car driving well, on a test track, with camera and basic audio
- Project scaffold: strict `tsconfig`, Vite, `three/webgpu` only (single three.js copy —
  the two-hierarchies trap is documented in RESEARCH §4), ESLint, Vitest, Playwright.
- **Port, don't guess:** the 120 Hz fixed-step integrator, the per-car spec table, the
  suspension/tyre/assist model and the collision grid from your prototype, rewritten as
  typed, unit-tested TypeScript modules.
- Asset CLI: `.glb` → validated, LOD'd, wheel-root-separated, material-mapped game asset.
  **Vesper K-04 II** first (it's the most neutral handling baseline).
- Four camera views with a speed-keyed FOV/lag profile; the **speed stack** (FOV ramp,
  camera lag, radial blur, roadside reference density, audio pitch) all individually
  toggleable so each contribution to "fast" is measurable.
- Basic audio: the 6 synth voices ported, rpm/load/gear-reactive, plus tyre and wind.
- **Acceptance:** spec-table values reproduce the original's km/h and lap-time targets
  within tolerance; Vesper is drivable and fun on a greybox track; ≥3 critique rounds each
  on driving feel, car visuals and audio (per your work rules).

### Phase 3 — The world, signature look, streaming
- Three regions — **urban district, highway, mountain canyon** — as one streaming world with
  chunked tiles, pre-warmed neighbours, per-chunk triangle/draw-call/texture budgets.
- Midnight default: navy/charcoal sky, high-contrast artificial light, **cyan/magenta/amber
  neon**, sodium-vapor streetlamps, **bright white/red directional light walls** that close
  non-route streets **during events only** (and visibly do nothing in free roam).
- **Clear-coat PBR paint with real-time cubemap reflections** on every car; semi-reflective
  dark asphalt; **road studs / cat's-eyes** as both wet-road shine and navigation cue
  (the single highest-leverage trick from the Underground 2 material).
- Streaming, LOD/meshlet pipeline, and the camera-choreography system mined from
  `regalia_grand_tour.html`.
- **Acceptance:** a measured, documented 6-car field in the heaviest district; zero visible
  tile holes; light walls provably appear only during events.

### Phase 4 — Weather, time, and the rendering feature list
- Weather: clear, cloudy, light rain, **heavy storm with thunder/lightning**, snow, blizzard,
  fog, wind + extras (puddle fields, wetness accumulation/drying, spray, camera droplets,
  snow buildup, per-cell spatial weather so it can rain in one district and not another).
- Smooth transitions that change **visuals, audio and grip together** — one weather state
  machine, three consumers, all three asserted in tests.
- Time: midnight/dawn/day/golden hour/dusk + a smooth slider, driving sun, sky, IBL, fog,
  lamp state and audio bed from one parameter.
- Graphics presets **Low / Medium / High / Ultra / Custom** with per-effect toggles and a
  live preview.
- The `RESEARCH.md §4` feasibility table made real: displacement, instancing, tessellation,
  meshlet LOD + GPU culling, clearcoat, POM, leaf translucency, CSM, IBL, volumetric light,
  AO, **path tracing in Photo Mode/garage with a hybrid pipeline while driving**,
  raymarching, scattering, volumetric clouds/smoke, ripples, Gerstner waves, erosion noise,
  heat haze, MRT velocity → per-object motion blur, colour grading, shaped bokeh.
  **Every 🟡 row ships labelled as an approximation, with the method stated.**
- **Acceptance:** each feature has a named, repeatable in-game place where it is visible and
  a toggle that demonstrably changes the rendered image (pixel-diff > threshold).

### Phase 5 — All 11 cars, full audio, AI, events, progression
- All 11 cars into the garage (including **Tidewater 63 / Tamarack 62**, unblocked by your
  answers to `CARS.md` questions 3–4; Tamarack also needs its wheel hierarchy resolved).
- Full audio pass: turbo spool + blow-off, supercharger whine, EV whine, rev limiter with
  skipped firings, backfires on lift-off, shift cuts, nitrous activation/sustain/release,
  tyre roll/screech/drift on **dry/wet/snow/gravel**, wind, collisions, scraping, guardrail
  breaks, tunnel reverb, doppler, rain, thunder, UI sounds, original music, separate sliders.
- AI: 4 rival archetypes, speed-only banding 0.94–1.04, race-script beats, recovery, full-grid
  profiling.
- Events: circuit, sprint, checkpoint/time, speed trap, drift (separate handling mode),
  airtime, and **Canyon Duel** with two-stage proximity scoring and **no nitrous / no time
  cut** in it — Carbon's best idea, honestly implemented.
- Wingman: Blocker / Scout / Drafter with an **audible-first** design (radio chatter +
  visible cooldown), plus **turf capture** progression and fast travel to unlocked events.
- Scoring/progression, and the original slow-motion ability named and themed (`TIME CUT`
  proposed).
- **Acceptance:** every car drivable with its own documented character; each event type
  completable end-to-end; banding measurable and capped; handling re-verified at 30/60/144
  fps.

### Phase 6 — UI, settings, performance, polish
- All screens: intro, title, main menu, mode select, map, car select with **cinematic 3D
  showroom**, garage, wingman select, settings (graphics/audio/controls/accessibility),
  loading, pause, HUD, results, credits — consistent, animated, same design language.
- **Keyboard + gamepad with rebinding** (your prototype has *zero* gamepad code — real work).
  Named actions, deadzones, buffered presses, conflict detection, glyph swap on connect.
- Accessibility: colour-blind route/neon palettes, reduced motion (honouring the precedent in
  your own Lumen II build), text scale, remapping, audio-cue visualisation.
- Performance: the tradeoff ladder (shadow res → SSR → volumetrics → meshlet density → render
  scale), benchmark scene, frame-time recorder, on-screen frametime HUD.
- ≥3 polish rounds on menus and city visuals against professional racing games, with
  screenshots and written critique each round.

---

## The performance target, up front

**60 fps at 1080p High is achievable on a modern discrete GPU but not something I can prove
from a 2-vCPU, GPU-less sandbox.** I will optimise against real numbers from your machine.
If we can't hold it, the honest options are, in cost order:
1. Render scale 0.9 with temporal upscaling (cheapest visual cost).
2. Shadow map 2048 → 1024 and cascade count 3 → 2.
3. SSR half-res or off beyond ~120 m.
4. Volumetric shafts/clouds step count down; smoke to sprites.
5. Meshlet cluster size up (fewer, coarser draws).
6. Per-object motion blur → radial-only; shaped bokeh → circular.

I will propose the tradeoff and let you choose rather than quietly dropping a feature.

---

## What I need from you to start Phase 2

Answers to the **5 questions at the end of `CARS.md`** — chiefly:
**(a)** kerb weights (or permission to keep labelled estimates), **(b)** how to handle
Tidewater/Tamarack's missing specs, **(c)** whether `nine-districts.html` is a *baseline to
extend* or only a *data source*, and **(d)** which way to resolve the Lumen/Forma
engine-voice conflicts.

**Approving the plan is the gate — I'm waiting for it.** If you'd rather I proceed on my
stated defaults (weights = labelled estimates; oval cars = labelled archetypes; prototype =
data source + reference implementation, never overwritten; engines = as modelled in the
blueprints), say "go with your defaults" and I'll start Phase 2 immediately.
