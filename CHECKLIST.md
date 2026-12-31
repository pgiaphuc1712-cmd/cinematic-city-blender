# CHECKLIST.md — measurable acceptance tests

Rule (your work rules): tests are written **before** the code for each phase, and a test is
**never weakened or deleted to make it pass**. Statuses:

`WORKING` · `APPROXIMATED` (method + where to see it in game) · `IN PROGRESS` · `NOT STARTED` · `BLOCKED` (reason)

Verification levels, stated honestly for each item:
- **[T]** automated test (Vitest / node assertion)
- **[B]** build + runtime assertion + screenshot in this sandbox
- **[H]** needs real hardware/GPU — measured on your machine, not provable here
- **[E]** ear confirmation needed (no audio device in this sandbox)

---

## PHASE 1 — Car analysis, hardware check, research, plan  → **DONE**

| # | Test | How verified | Status |
|---|---|---|---|
| 1.1 | Every file in `Car Design Studio` inventoried; 0 files failed to open | `unzip -l` on all 17 archives + 2 game HTMLs + guide PDF; `CARS.md` §Files | **WORKING [T]** |
| 1.2 | Originals untouched; all work on copies | `google_drive/`, `car_extract/`, `car_spec/` git-ignored; Drive never written to (download-only calls); `git status` clean of those paths | **WORKING [T]** |
| 1.3 | Archive integrity verified | 16/17 pass their own `sha256sum -c`; `Forma-P16-Archive.zip` has no `SHA256SUMS.txt` → passed full `unzip -t` CRC test | **WORKING [T]** |
| 1.4 | Car count reported (11 expected) | Guide says "Eleven cars"; 11 cars resolved from 17 archives; extra archives shown to be revisions | **WORKING [T]** |
| 1.5 | Electric/hybrid presence reported | Aeris R-09 II = BEV twin rear motors; Forma P-16 II = hybrid V6 + front e-axle — both quoted from files | **WORKING [T]** |
| 1.6 | `CARS.md` has one profile per car with **all 12** requested fields | Drivetrain, power, torque, redline, gearing, weight, dimensions, aero, special features, model condition, handling plan, sound character — present in all 11 profiles | **WORKING [T]** |
| 1.7 | Estimated values labelled; conflicts/missing data flagged | Every derived figure tagged `[ESTIMATE]` with its method; 2 conflicts (Lumen I6-vs-v6, Forma V6-vs-v8) + 14 missing fields + 2 no-spec cars flagged | **WORKING [T]** |
| 1.8 | Model condition measured from files, not asserted | All 17 GLBs parsed: triangles, meshes, nodes, materials, textures, normals/UV, wheel roots, named lamps, interior nodes, animation clips | **WORKING [T]** |
| 1.9 | Hardware/OS checked before design | `RESEARCH.md §8`: Debian 12, 2 vCPU, 3.8 GB, **no GPU**, no Blender, network allowlist, and each consequence stated | **WORKING [T]** |
| 1.10 | Engine choice justified, no silent switch | `RESEARCH.md §4` + `PLAN.md`: staying TypeScript + Three.js WebGPU per brief; Armory rejected with reason; will ask before any switch | **WORKING [T]** |
| 1.11 | ≥10 min browsing; ≥3 racing-game sources per pillar | `RESEARCH.md` cites Carbon (7 sources), Underground 2 (5), design-theory (1), AI (3), Three.js WebGPU (5), audio (5), skills marketplace (2) | **WORKING [T]** |
| 1.12 | Camera, speed, handling, AI, menus, HUD, progression, audio, lighting, post all covered | `RESEARCH.md §1–§6` | **WORKING [T]** |
| 1.13 | Inaccessible material recorded | `RESEARCH.md §10`: no WebGPU/GPU, no video playback, `.blend` unopened, `regalia_grand_tour.html` only partially dissected, blocked hosts named | **WORKING [T]** |
| 1.14 | Tools evaluated **and licensed** before install; paid = ask | `RESEARCH.md §9` + `CREDITS.md`: 15 tools with SPDX licences; `blosm` **rejected for having no licence**; nothing paid | **WORKING [T]** |
| 1.15 | Written plan presented and **approval awaited** | `PLAN.md`; this turn ends at the gate | **WORKING — awaiting you** |

---

## PHASE 2 — One car driving well, test track, camera, basic audio

> To be built **after approval**. Tests fixed now.

| # | Acceptance test (measurable) | Level | Status |
|---|---|---|---|
| 2.1 | `npm run typecheck` and `npm run build` exit 0 | [T] | NOT STARTED |
| 2.2 | Physics is fixed-timestep 1/120 s, decoupled from render: 30 vs 144 fps produces lap time within 1.0% on the test track | [T][H] | NOT STARTED |
| 2.3 | Ported Vesper spec reproduces original prototype targets: `vmax 88 m/s` → gold/bronze km/h thresholds match the source formula within 1 km/h | [T] | NOT STARTED |
| 2.4 | 0–100 km/h and top-speed measured from the sim differ from the original integrator by <5% (same inputs) | [T] | NOT STARTED |
| 2.5 | Four camera views exist, key-switchable, each with its own FOV/lag profile; none clips through the car | [B] screenshot | NOT STARTED |
| 2.6 | Speed stack: FOV ≥8° rise from 0→vmax; camera lag >0 under throttle; radial blur 0 at standstill and >0 above 80 km/h; each toggle individually reversible with a pixel-diff >5% | [B] | NOT STARTED |
| 2.7 | Audio graph starts after a user gesture; engine pitch tracks rpm monotonically; throttle changes gain; master mute works; no click at gear change | [T] mock + [E] | NOT STARTED |
| 2.8 | Six synth voices (`v8 i4 v12 f6 v6 ev`) produce measurably different spectra (distinct harmonic peak sets); `ev` has no exhaust-band energy | [T][E] | NOT STARTED |
| 2.9 | Vesper GLB imported: triangles ≤2% error vs source, **4 separate wheel roots**, clearcoat paint material, named lamp meshes present, no missing textures | [T] | NOT STARTED |
| 2.10 | Asset CLI emits ≥3 LODs per car; LOD0 within 1% of source silhouette; LOD chain reduces triangles ≥60% by LOD2 | [T] | NOT STARTED |
| 2.11 | Test track: can complete a lap, cannot leave the surface without a deliberate spin, resets within 3 s of leaving | [B] | NOT STARTED |
| 2.12 | ≥3 documented critique rounds on driving feel / car visuals / audio, each with before-after screenshots and what changed | [B] | NOT STARTED |
| 2.13 | No `TODO`/stub/placeholder in any Phase-2 runtime path (grep + a failing build if found) | [T] | NOT STARTED |

---

## PHASE 3 — World, signature look, streaming

| # | Acceptance test | Level | Status |
|---|---|---|---|
| 3.1 | One streaming world containing **urban district + highway + mountain canyon**; a route connects all three without a load screen | [B] | NOT STARTED |
| 3.2 | Per-chunk budget enforced: tris, draw calls, texture MB printed and under target for 95% of chunks | [T][H] | NOT STARTED |
| 3.3 | Zero visible tile holes/pop-in jumps while driving at vmax on the highway (reviewed from a recorded 60 s capture) | [B][H] | NOT STARTED |
| 3.4 | Default state is **perpetual midnight**: sky navy/charcoal, no sun contribution; overriding time slider moves it and returns | [B] | NOT STARTED |
| 3.5 | Neon presence test: ≥1 lit sign per street block in the urban district, hues within cyan/magenta/amber ranges | [T] | NOT STARTED |
| 3.6 | Sodium-vapor lamps are warm (~2000 K hue) and each contributes light + a bloom hotspot | [T][B] | NOT STARTED |
| 3.7 | **Light walls: appear during an event, absent in free roam at the same position/time** — asserted by toggling event state and diffing the frame | [T][B] | NOT STARTED |
| 3.8 | Clearcoat: paint shows a second specular lobe; cubemap reflections update when the environment changes (pixel-diff >5%) | [B][H] | NOT STARTED |
| 3.9 | Semi-reflective wet-capable asphalt reflects lamps/neon; reflection disappears when SSR is off, with the toggle labelled | [B] | NOT STARTED |
| 3.10 | Road studs / cat's-eyes present and visibly brighter under headlights than in shadow | [B] | NOT STARTED |
| 3.11 | Bloom on headlights/taillights via **MRT emissive** — UI panels do not bloom (selectivity asserted) | [B] | NOT STARTED |
| 3.12 | City base: MIT licence retained, attribution in CREDITS.md, no proprietary asset imported | [T] | NOT STARTED |
| 3.13 | ≥3 critique rounds on city visuals with screenshots vs. professional references | [B] | NOT STARTED |

---

## PHASE 4 — Weather, time, rendering feature list

Each feature needs (a) a named in-game location where it is visible, (b) a toggle that
changes the rendered image measurably, (c) status WORKING or APPROXIMATED-with-method.

| # | Acceptance test | Level | Status |
|---|---|---|---|
| 4.1 | 8 weather states selectable: clear, cloudy, light rain, heavy storm (with thunder **and** a visible lightning flash), snow, blizzard, fog, wind | [B] | NOT STARTED |
| 4.2 | Transitions are smooth (no >1-frame discontinuity in sky luminance) and change **visuals + audio + grip together**; wet grip < dry grip measured | [T][B] | NOT STARTED |
| 4.3 | Wet roads, puddles with ripple response to driving through them, spray, **droplets on the camera** | [B] | NOT STARTED |
| 4.4 | Snow buildup visible on the body after sustained driving in snow; clearing on drying | [B] | NOT STARTED |
| 4.5 | Per-cell spatial weather: it can rain in one district and not an adjacent one | [T] | NOT STARTED |
| 4.6 | Time: midnight/dawn/day/golden hour/dusk presets + smooth slider; sun, sky, IBL, fog and lamp state all derive from it | [B] | NOT STARTED |
| 4.7 | Graphics presets Low/Medium/High/Ultra/Custom; Custom exposes per-effect toggles; **live preview updates without reload** | [B][T] | NOT STARTED |
| 4.8 | Procedural modelling | [B] | NOT STARTED |
| 4.9 | Displacement visible (close-up body/terrain relief changing with view angle) | [B] | NOT STARTED |
| 4.10 | GPU instancing — instance count printed; >5,000 props in one draw group | [T][H] | NOT STARTED |
| 4.11 | Adaptive tessellation — APPROXIMATED via distance-keyed LOD + tess factor; method documented | [B] | NOT STARTED |
| 4.12 | Virtualized geometry — meshlet LOD + GPU culling, APPROXIMATED in a compute pass; culling reduces submitted clusters measurably | [T][H] | NOT STARTED |
| 4.13 | PBR + clearcoat + **parallax occlusion mapping** (visible at grazing angle) + **leaf translucency** in the canyon | [B] | NOT STARTED |
| 4.14 | Cascaded shadows — APPROXIMATED 2–3 cascade node-material shadow; no peter-panning at 300 m | [B][H] | NOT STARTED |
| 4.15 | Image-based lighting from a real-time captured cubemap (garage + city) | [B] | NOT STARTED |
| 4.16 | Volumetric light shafts from headlights in fog/storm | [B] | NOT STARTED |
| 4.17 | Ambient occlusion toggle with pixel-diff >5% | [B] | NOT STARTED |
| 4.18 | **Path tracing** progressive, converges in Photo Mode/garage; documented as **not** used while driving (hybrid pipeline) | [B][H] | NOT STARTED |
| 4.19 | Raymarching (clouds/smoke/shafts) visible and toggleable | [B] | NOT STARTED |
| 4.20 | Atmospheric scattering — sky hue changes correctly across the time slider | [B] | NOT STARTED |
| 4.21 | Volumetric clouds + volumetric smoke (drift smoke, tyre smoke, exhaust) | [B] | NOT STARTED |
| 4.22 | Ripple simulation (GPU heightfield) reacting to tyres in puddles | [B] | NOT STARTED |
| 4.23 | Gerstner wave shader on water (≥4 bands, real crest sharpening) | [B] | NOT STARTED |
| 4.24 | Erosion noise baked into terrain; visible drainage features in the canyon | [B] | NOT STARTED |
| 4.25 | Heat haze over exhaust/asphalt in suitable conditions | [B] | NOT STARTED |
| 4.26 | Per-object motion blur via **MRT velocity** (WebGPU); WebGL2 fallback degrades to radial and **labels itself** | [B][H] | NOT STARTED |
| 4.27 | Colour grading: LUT/ASC-CDL with A/B preview | [B] | NOT STARTED |
| 4.28 | DOF with **shaped** bokeh (hex/anamorphic) — APPROXIMATED method documented | [B][H] | NOT STARTED |
| 4.29 | Chromatic aberration present **during Nitrous only** (asserted absent otherwise) | [T][B] | NOT STARTED |
| 4.30 | Every APPROXIMATED row names what is missing vs a native implementation | [doc] | NOT STARTED |

---

## PHASE 5 — All cars, audio, AI, events, progression

| # | Acceptance test | Level | Status |
|---|---|---|---|
| 5.1 | **All 11 cars drivable**, including Tidewater 63 and Tamarack 62; no car uses another car's spec | [T][B] | NOT STARTED |
| 5.2 | Tidewater/Tamarack spec source is recorded as **yours** or labelled `[ESTIMATE]` in-game — never silently invented | [T] | NOT STARTED |
| 5.3 | Each car's handling promise from `CARS.md` holds: measured ranking on grip / top speed / off-road retention / acceleration matches the spec table ordering | [T] | NOT STARTED |
| 5.4 | Tamarack 62 wheel hierarchy resolved and 4 wheels steer/roll independently | [B] | NOT STARTED |
| 5.5 | Turbo spool + blow-off audible on boosted cars; supercharger whine where specified; EV whine on Aeris | [E][B] | NOT STARTED |
| 5.6 | Rev limiter: tremolo + skipped firings at t≥0.98; backfires on lift-off; shift cuts tied to the shift timer | [T][E] | NOT STARTED |
| 5.7 | Nitrous activation / sustain / release are three distinct sounds | [E] | NOT STARTED |
| 5.8 | Tyres: roll + screech + drift on **dry / wet / snow / gravel** — 4 surfaces × 3 layers verified | [T][E] | NOT STARTED |
| 5.9 | Wind, collisions (scaled by impact), scraping, guardrail breaks, **tunnel reverb**, **doppler**, rain, thunder all present | [B][E] | NOT STARTED |
| 5.10 | Separate volume sliders: master, music, engine, effects, UI, voice — each demonstrably changes its bus gain | [T] | NOT STARTED |
| 5.11 | AI uses the **same physics integrator** as the player; only inputs differ | [T] | NOT STARTED |
| 5.12 | 4 rival archetypes distinguishable in a timed lap (different mean lap + error rate) | [T] | NOT STARTED |
| 5.13 | Rubber-banding **speed-only**, clamped 0.94–1.04, grip/steering provably unchanged; off when player finished | [T] | NOT STARTED |
| 5.14 | 6-car field runs at the frame-rate target (no single-car-only profiling) | [H] | NOT STARTED |
| 5.15 | Event types completable end-to-end: circuit, sprint, time/checkpoint, speed trap, drift, airtime | [B] | NOT STARTED |
| 5.16 | Drift events use a **distinct handling mode**; wall contact breaks the multiplier chain; score rewards linked corners | [T][B] | NOT STARTED |
| 5.17 | **Canyon Duel**: two-stage proximity scoring, role swap, 10 s instant-win/lose, guardrail/cliff ends the run, **nitrous and time-cut disabled** | [T][B] | NOT STARTED |
| 5.18 | Wingman: 3 roles; Drafter slipstream physically modelled and measurable as a speed gain; Scout shortcut marked on minimap with speed-scaled lead time; radio chatter plays on cooldowns | [T][B][E] | NOT STARTED |
| 5.19 | Slow-motion ability (working name `TIME CUT`): original name, recharges by driving skill, budget too small to use everywhere, visibly alters time/audio/aberration | [T][B] | NOT STARTED |
| 5.20 | Scoring + progression: turf capture works; winning events flips zones; **fast travel** to any unlocked event | [T][B] | NOT STARTED |
| 5.21 | Every music track loops seamlessly (no gap/click at the loop point) | [E][B] | NOT STARTED |

---

## PHASE 6 — UI, settings, performance, polish

| # | Acceptance test | Level | Status |
|---|---|---|---|
| 6.1 | All screens present, no stubs: intro, title, main menu, mode select, map, car select, garage, wingman select, settings ×4, loading, pause, HUD, results, credits | [B] | NOT STARTED |
| 6.2 | Car select shows a **cinematic 3D showroom**: auto-orbit, per-car lighting, path-traced or labelled-approximate garage render | [B][H] | NOT STARTED |
| 6.3 | HUD carries: speed, RPM, gear, nitrous, slow-mo, minimap, scores, wingman cooldown — all live and all hideable for Photo Mode | [B] | NOT STARTED |
| 6.4 | HUD discipline check: speed+gear in the lower 25% of the screen; nothing requires a focused read during driving | [B] | NOT STARTED |
| 6.5 | Screens animated with a consistent motion language; menu transitions have no frame drops | [B][H] | NOT STARTED |
| 6.6 | **Gamepad works** (your prototype has none): named actions, deadzones, buffered presses, hot plug with glyph swap | [T][B] | NOT STARTED |
| 6.7 | Full rebinding for keyboard and gamepad, with conflict detection and persistence | [T] | NOT STARTED |
| 6.8 | Accessibility: colour-blind palettes, reduced motion (instant transitions), text scale, audio-cue visualisation | [B][T] | NOT STARTED |
| 6.9 | Settings apply live with **no reload** and persist across restarts | [T] | NOT STARTED |
| 6.10 | **60 fps @ 1080p High** sustained in the benchmark scene (6 cars, heaviest district, midnight storm) — measured on your machine | [H] | NOT STARTED |
| 6.11 | Frame-time recorder + on-screen frametime HUD available | [T][B] | NOT STARTED |
| 6.12 | If 6.10 fails: tradeoff ladder presented with measured gains per step, and the choice left to you | [H] | NOT STARTED |
| 6.13 | Console clean: 0 errors, 0 unhandled rejections, 0 missing-asset warnings in a full play session | [B] | NOT STARTED |
| 6.14 | WebGL2 fallback runs the same content, with WebGPU-only features **labelled in the UI** | [B][H] | NOT STARTED |
| 6.15 | ≥3 critique rounds on menus against professional racing games, with screenshots | [B] | NOT STARTED |
| 6.16 | `PROGRESS.md`, `CHECKLIST.md`, `CREDITS.md` accurate at release; no uncredited third-party work | [T] | NOT STARTED |

---

## Standing gates (all phases)

| # | Test | Status |
|---|---|---|
| G.1 | Never overwrite a car original — any change is to a copy under `car_extract/`/`game/assets/cars/` | **WORKING** (git-ignored; Drive read-only) |
| G.2 | No invented cars, no car swaps, no redesigns | **WORKING** (11 cars exactly as authored) |
| G.3 | Paid tool/asset ⇒ stop and ask | **WORKING** (nothing paid identified) |
| G.4 | Engine change ⇒ stop and ask | **WORKING** (no change proposed) |
| G.5 | Infeasible feature ⇒ say so + closest alternative | **WORKING** (`RESEARCH.md §4` table) |
| G.6 | No placeholder boxes / stubs / "coming soon" as "done" | **WORKING** (2.13 enforces by grep) |
| G.7 | Blocked task recorded, work continues elsewhere | **WORKING** (`PROGRESS.md` blockers) |
| G.8 | Check `CHECKLIST.md` before ending any turn | **WORKING** (routine) |
