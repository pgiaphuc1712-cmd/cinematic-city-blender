# RESEARCH.md — What makes an arcade racer feel professional

Research window: 2026-12-31. Public material only (reviews, retrospectives, developer
talks, graphics breakdowns, engine docs, open-source repos). **No code, assets, names or
logos were copied from any commercial game.** Where a page was a content farm or had no
identifiable author I treated it as low-confidence and said so.

---

## 0. Executive summary — the ten decisions that matter most

1. **Perceived speed and actual speed are separate budgets, and the perceived one wins.**
   Everything downstream (FOV ramp, camera lag, blur, reference geometry density, audio
   pitch) exists to manufacture the rush on top of a modest real velocity.
2. **Pick the arcade/sim position first, then make every system serve it.** We are
   arcade: stick until you tell it to slide, forgiving momentum, drifting is the *fast*
   line rather than a mistake.
3. **Chase camera by default, low and lagging on a spring.** Widest situational awareness
   and the best read of body weight — the genre standard.
4. **NFS Carbon's look is not "neon", it is contrast.** Pitch-black ambient, hard
   artificial sources, wet asphalt as a mirror, headlights as the primary key light.
5. **Carbon's Speedbreaker works because the *map* makes it necessary** — tight corners
   you must judge, and a meter too small to use everywhere. Scarcity is the design.
6. **Wingmen deliver atmosphere more than advantage.** Reviewers consistently call the
   radio chatter the payoff and the on-track effect unreliable. Design for chatter first.
7. **Rubber-banding must change only speed, never grip or steering, and must be gentle
   enough that players read it as close racing rather than cheating.** Black Rock *rejected*
   it outright in Pure in favour of a race script.
8. **HUD discipline is subtraction.** At 300 km/h a glance is a fraction of a second;
   speed/gear go low and peripheral, position/lap anchor a corner, the minimap previews
   the corner sequence so geometry never ambushes you.
9. **Every engine sound in a shipping racer is loop-bank or granular from recordings;
   ours is synthesised.** That is a deliberate trade — we get exact RPM/load response and
   zero licensing risk, and we must be honest that it is an approximation of a real engine.
10. **Three.js WebGPU is production-usable in late 2026 with conditions**, and its
    post-processing model is *better* suited to our effect list than WebGL's was.

---

## 1. NFS Carbon — the primary reference

Sources: [Wikipedia](https://en.wikipedia.org/wiki/Need_for_Speed:_Carbon),
[IGN review](https://www.ign.com/articles/2006-10-28/need-for-speed-carbon-review-5),
[GameSpot review](https://www.gamespot.com/reviews/need-for-speed-carbon-review/1900-6161048/),
[IGN Basics guide](https://www.ign.com/wikis/need-for-speed-carbon/Basics_part_2),
[RetroMag retrospective](https://retromag.org/retrospective-review/game/need-for-speed-carbon),
[Trusted Reviews](https://www.trustedreviews.com/reviews/need-for-speed-carbon),
player retrospectives on [r/needforspeed](https://www.reddit.com/r/needforspeed/comments/q4yim5/need_for_speed_carbon_2021_casual_review/).

### Camera
Four perspectives: two in-car, two over-the-shoulder. The over-the-shoulder chase view is
the one the community associates with the game's feel.
**Decision:** four views (`Chase`, `Bumper`, `Cockpit`, `Cinematic`), `Chase` default, bound
to a key and to gamepad, with a per-view FOV and lag profile.

### Sense of speed — the specific mechanisms
Reviewers describe the same toolkit: *"streams trail off cars to enhance the visual sense
of speed"*, *"blur effects are always working"*, road surface *"dirty, uneven and cracked
on close inspection"* so it reads as flying past, *"scenery whizzes past with some very
impressive motion blur"*, *"sparks fly during collisions, dust clouds swirl on canyon
roads, and neon signs blur into streaks"*. Camera shake and particle effects are named
alongside blur, not as extras.
**Decision — the speed stack, in priority order, each verifiable in-game:**
1. FOV widens with speed (periphery stretches and rushes).
2. Camera sits low, lags on a spring so acceleration shoves the view.
3. Radial motion blur, strength keyed to speed and to Nitrous, zero when stopped.
4. Road detail normal/relief at close range — cracked, uneven asphalt.
5. Dense roadside reference geometry (posts, barriers, cat's-eyes, low walls) whipping past.
6. Speed trails/streams off the car body.
7. Layered audio: rising pitch, wind, doppler whip past barriers.
8. Bloom streaking on neon and headlights at speed.

### Handling model
*"Lands somewhere between arcade and something more deliberate — not a simulation, but
with enough feedback that staying fast actually requires attention."* Carbon deliberately
**exaggerates** class differences: tuners = best cornering, worst top speed, easiest;
muscle = ridiculous acceleration, poor handling, *"like driving a rally car on 100%
pavement — you have to start early and slide into each turn"*; exotics = high top speed,
inertia, punish mistakes.
**Decision:** our 11 cars get the same *legible* exaggeration, and your spec table already
does this — `strata` (`off 0.94`, `grip 1.22`) vs `forma` (`grip 1.62`, `off 0.04`) is a
tuner/muscle split in all but name. Each car must be identifiable blind: one sentence per
car in `CARS.md` becomes a handling promise we then test.

### Drift
Carbon uses a **separate physics setup** for drift events — *"these events throw physics
to the wind... a completely different engine"*, and reviewers noticed the handling change
immediately. Scoring rewards: sustained angle, **linked corners**, staying near the wall
("in the yellow paint"), higher speed = more points, multiplier chains, touching a wall
ends the drift.
**Decision:** drift is a *mode*, not a by-product. Dedicated grip/handbrake profile per
drift event, a live multiplier with a decay timer, a distance-in-arc angle meter, and wall
contact breaking the chain. Carbon's canyon drift is "less forgiving because the road is
narrow and the edges are exposed" — geometry, not numbers, creates the tension.

### Wingman (crew)
Three roles — Blocker (interferes with rivals), Scout (reveals shortcuts), Drafter
(slipstream for a boost) — plus specialties (Fixer, Mechanic, Fabricator) giving passive
bonuses. Recruit over the campaign, take one into races.
**The honest finding, from three independent sources:** *"the Blocker's work happens mostly
off-screen, the Scout tends to get in your way at inconvenient moments, and the Drafter
requires precise positioning that the AI doesn't always make easy"*. But: *"What the crew
system does deliver consistently is atmosphere — the radio chatter from your teammate
during a race genuinely adds energy to events that would otherwise feel isolated."*
**Decision — this is a direct instruction for our build:** the wingman must be **audible
before it is visible**. (a) A real, on-screen drafting car whose slipstream is physically
modelled so the reward is *felt*; (b) a blocker that produces a visible, attributable
spin-out; (c) a scout who paints the shortcut on the minimap *with a lead-in long enough to
act on* — Carbon's named failure was tracers that didn't scale with speed. Plus per-role
radio lines on cooldowns, and a visible cooldown ring on the HUD. One of your three
specialties should be a pure passive stat bonus so it cannot fail on-track.

### Speedbreaker (our slow-motion ability — needs an original name)
Returns from Most Wanted; *"both Nitrous Oxide and Speedbreaker... recharge over time"*.
Reviewers agree Carbon's implementation is **the best of the three games that had it**, and
give the reason: *"The curvier map makes it so much more interesting to use, corners that
would be difficult to judge are everywhere, and you don't really have enough speedbreaker
to just use it at every tight corner."* Its failure modes are equally instructive — when a
car is too capable (*"tuners are so good they barely ever need speedbreaker"*) or when a
crew member grants `+50% NOS and speedbreaker`, the mechanic dies.
**Decisions:**
- Budget is the design. Small meter, slow recharge, **recharge boosted by drifting**
  (ties two systems together, as Carbon's NOS economy ties to drift/against-traffic/close
  passes).
- Must be *necessary* in at least one district (our mountain canyon = Carbon's Silverton).
- Original name proposal: **`SLIPSTREAM`** is taken by the wingman; recommend **`OVERDRIVE`**
  or **`TIME CUT`**. Leading candidate **`TIME CUT`** — short, legible on a HUD ring, no
  trademark collision. Final name is a Phase 2 decision I will present with a logo/wordmark
  treatment.
- Effects on activation: time dilation on *physics and animation only* (rendering keeps
  frame rate), subtle chromatic aberration and desaturation at the edges, a pitched-down
  audio formant shift, and a per-object motion-blur boost.

### Progression & structure
Career = territory control. Palmont divided into 4 districts held by rival crews; a zone
flips to you after winning the majority of its events; a district boss challenges you to a
circuit race then a **Canyon Duel**. You pick a class at the start and keep it — this is
widely criticised as too short and as making the class balance irrelevant.
**Decision:** keep **turf capture** (it is the single most-praised structural idea) but
**reject forced class lock-in** — with 11 of our own cars, free car choice per event is
better and is what your `CARS.md` roster enables. Our three world regions (urban district /
highway / mountain canyon) map naturally onto Carbon's district → canyon escalation, and
the canyon is where mastery is tested.

### Canyon Duel — the best idea in the game
Two-stage toge race: stage 1 you chase the boss and **score by proximity** without contact;
stage 2 roles reverse and the opponent's proximity drains your score. Instant win by
holding a gap for 10 s; **falling off the road ends the attempt outright**. Nitrous and
Speedbreaker are **disabled** — *"Braking, throttle control and restraint become decisive."*
**Decision: implement this as our signature late-game event type**, with the exact same
honest constraints: no boost, no time cut, guardrails that break, cliffs that end the run.
Proximity scoring is cheap to build on top of our existing track-progress metric and gives
us an event type no browser racer has.

### Police / pursuit
Carbon **marginalised** pursuits relative to Most Wanted and reviewers called it a loss.
**Decision:** keep a light heat system as free-roam texture (it makes highways interesting)
but do not make it a pillar. Your brief does not require it; I flag it as an optional
extra rather than silently dropping it.

---

## 2. Other arcade and sim-cade racers

### NFS Underground 2 — the night-world reference
Sources: [IGN review](https://www.ign.com/articles/2004-11-13/need-for-speed-underground-2-6),
[IGN first look](https://www.ign.com/articles/2004-06-17/need-for-speed-underground-2-first-look-2),
[GameSpot hands-on](https://www.gamespot.com/articles/need-for-speed-underground-2-hands-on/1100-6102715/),
[Z1G retrospective](https://zero1.gg/reviews/need-for-speed-underground-2-still-captures-the-street-racing-atmosphere),
and **`j0braun/overbright`** — an MIT-status-from-README reimplementation of NFSU2 in Rust
and wgpu, whose graphics-options page is effectively a modern spec sheet for this look.

The most useful finding for our signature look: **U2's night is a *relighting* problem, not
a darkening problem.**
- *"the patented dark wet streets"*, and the fix that made it work: **cat's-eyes / road
  studs** that *"shine as your headlights hit them"*, also on guard rails — explicitly
  *"create a much better navigational sensibility"*. Reflectivity doubles as guidance.
- *"cars all show realtime reflections off windows and exteriors"*.
- Weather is **spatially varied and dynamic**: *"the city might be raining in one section,
  while remaining dry in another"*, rain visible only in patches open to the sky when under
  an underpass, and *"you'll hear thunder and then it starts pouring, which affects your
  handling"*.
- Time is *within* the night — dusk → pitch black → pre-dawn — exactly your "perpetual
  midnight with a time changer to override it".
- Nitrous **recharges by driving well**: drifting, driving against traffic, narrowly
  passing cars. Not by waiting.
- The open world is criticised for *meaningless travel*: *"it too often makes you travel
  through the same streets without a meaningful purpose"* and the missing
  travel-directly-to-event option.
**Decisions:** road studs + reflective cat's-eyes as a required world feature (cheap,
high-impact, and it solves navigation *and* wet-road look in one); per-cell weather so rain
regions are spatial; **fast travel to unlocked events** — the single clearest lesson from
20 years of criticism; nitrous recharge rewarded by skill, matching Carbon.

`overbright`'s option list (street lamps that actually light the world and cast shadows,
ambient occlusion, screen-space *or* ray-traced reflections showing *"textured scenery,
neon signs and the street lamps' and cars' light glows on wet roads"*, volumetric fog and
rain, high-precision post) is a **feature checklist we can be measured against**, and
notably each option is off until enabled with a "Restore Native" step — good argument for
our per-effect toggles in Custom graphics mode.

### Forza / Gran Turismo / Assetto Corsa (sim-cade boundary)
- Forza's **coloured racing-line ribbon that turns red under braking** is the model for
  optional driving assists: teaches the line, switchable off. **Decision:** adopt, off by
  default in Custom, on by default in Low/Accessibility presets.
- Shipping loop-bank audio (Forza/GT/AC via FMOD/Wwise) records a dyno ladder every 500–1000
  rpm on-load and off-load, crossfades two nearest loops by rpm, pitches by rpm ratio,
  blends on/off sets by throttle, keeps exhaust/intake/engine-bay separate so the mix
  changes with camera, and handles limiter/shifts/backfires as authored one-shots.
  **Decision:** our synthesised engine replicates this *structure* — harmonic stack ×
  rpm × load × camera — and we state plainly it is synthesis, not recordings.
- Sim advice repeated across sources: *"if one corner isn't fun a hundred times in a grey
  box, art won't fix it"* and *"test handling at the frame rate you'll ship at — physics
  that feels right at 120 fps can feel different at 30."* **Decision:** fixed-timestep
  physics (your prototype already runs `vs = 1/120`) decoupled from render rate, and a
  handling-verification pass at 30/60/144 fps.

### Game-feel theory behind all of it
Steve Swink's *game feel* framing and Jan Willem Nijman's *juice* argument, as applied to
racing in [GameDesign.gg](https://gamedesign.gg/articles/racing-game-design/): *"the number
in the physics engine is control, and everything wrapped around it is the polish that sells
the sensation"*. Two corollaries we adopt verbatim as rules:
- **Reference points close to the car sell velocity far better than empty space.** Our
  world art must be *dense at the roadside*, not just wide.
- **Never ship sliders that pretend to matter when the underlying model cannot tell the
  difference.** This constrains our settings UI honestly: we expose only parameters that
  demonstrably change behaviour, and where a control is visual-only (e.g. Forma's glass
  tint, which your own README flags as *"a visual control, not a measured light transmission
  value"*) the UI says so.

---

## 3. AI opponents

Sources: [Algosyntax Unreal racing guide](https://store.algosyntax.com/blog/how-to-make-a-racing-game-in-unreal-engine/),
[Black Rock "The Pure Advantage" (gamedeveloper.com)](https://gamedeveloper.com/pc/feature-the-pure-advantage-advanced-racing-game-ai-),
[Toy Kart Rally workflow](https://www.meshy.ai/tutorials/make-a-racing-game-with-ai).

**Consensus driving model:** follow a racing-line spline, steer toward a lookahead point,
brake when above the section's target speed, move off the line to pass or avoid, recover
after a mistake. *"Where you can, give AI cars the same physics as the player. AI that
ignores physics looks wrong the first time it touches a wall."*

**Four behaviours that make AI read as human** (Toy Kart Rally, consistent with my own
reading of Carbon): cut to the inside of the coming bend; **look less far ahead in bends**
(long lookahead aims you straight across the corner); make room for a car ahead instead of
pushing through; back off and drop a slide that has run wide. Then: per-rival personality —
different top speed, reaction delay, willingness to drift, whether it takes the shortcut.
*"All rivals are slower than a perfect player on purpose. The steering noise and the
reaction delay are what make a rival miss the inside of a bend now and then, which is where
an attentive player passes."*

**Rubber-banding — the important part is the restraint.** Black Rock **rejected** it:
*"usually rubber band methods rely predominately on speed changes, and so are often
criticized because it's obvious when AI riders are going superhumanly fast or brain dead
slow... it's not fair, and that unfairness is easy to spot. No matter how well a player
does during the first 75% of the race, everything is decided by how they perform at the
end."* Their alternative was a **race script**: plan where the player should be at each
stage of the race given their skill, and let the field behave around that plan as a
guideline, not a straitjacket.
Where gentle banding is used, the safe parameterisation is:
- speed multiplier bounded **0.9 – 1.05**, driven by distance gap, ramping **slowly**;
- **never** touch grip or steering;
- never let a banded rival exceed the player's un-boosted top speed;
- **disable banding once the player has finished** so final standings are honest.

**Decision — our AI spec (all measurable in CHECKLIST.md):**
1. Same physics integrator as the player, driven by an input-only AI controller.
2. Racing-line spline per route with a per-section target speed; speed-scaled lookahead.
3. Four rival archetypes by name: `Clean`, `Aggressive`, `Erratic`, `Consistent` — differing
   in aggression, error rate, line choice, shortcut use, reaction delay.
4. Rubber-banding = **script + very gentle speed-only band (0.94–1.04)**, off on the final
   straight if the player is >3 s clear, and fully off when the player has finished.
5. Overtaking and giving-room logic; stuck/wrong-way recovery after a few seconds.
6. Trigger-based checkpoints for lap validity, splits, and position by
   (laps, checkpoints, distance along spline).
7. **Profile with a full grid, not the player alone** — from the Unreal guide; a 6-car
   field is our benchmark scene.

---

## 4. Rendering — Three.js WebGPU reality check (as of r186–r188, Dec 2026)

Sources: [three.js WebGPU post-processing](https://threejsresources.com/webgpu/post-processing),
[Post-processing guide incl. r188 removals](https://threejsresources.com/guides/post-processing),
[WebGL→WebGPU migration guide](https://threejsresources.com/webgpu/migration),
[TSL/NodeMaterial notes](https://patio.garden-eight.com/en/notes/tsl-nodematerial/),
[TresJS November 2026 recap](https://tresjs.org/blog/whats-new-november-2026).

**Hard constraints I must design around:**
- `EffectComposer` and its passes **do not run on `WebGPURenderer`**. Post-processing is a
  **node graph**: `RenderPipeline` (renamed from `PostProcessing` in r183), `pass(scene,
  camera)`, effect nodes from `three/addons/tsl/display/`, assigned to
  `pipeline.outputNode`.
- **`ShaderMaterial` / `RawShaderMaterial` / `onBeforeCompile` are WebGL-only.** Every
  custom effect must be written in **TSL** as a node material, which compiles to WGSL on
  WebGPU *and* GLSL on the WebGL2 fallback.
- **r188 (Dec 2026) removed `GTAOPass`, `SAOPass`, `SSAOpass`, `SSRPass`, `TAARenderPass`.**
  Screen-space reflections exist **only** in the WebGPU pipeline. AO via node `ao()` or
  N8AO; AA via `SSAARenderPass`/`SMAAPass`/TAA nodes.
- **Selective bloom is now clean via MRT**: `scenePass.setMRT(mrt({ output, emissive }))`
  and bloom only the emissive texture — **one scene render instead of two.** This is exactly
  the "bloom on headlights and taillights" requirement, and it is *better* than the WebGL
  approach.
- Velocity/normal/material data can be written from the same scene pass through MRT, which
  is what makes SSR, AO, TAA and **per-object motion blur** affordable. Per-object motion
  blur needs velocity output — available on WebGPU, awkward-to-impossible on WebGL.
- `WebGPURenderer` **falls back to WebGL2 automatically**, and TSL compiles for both — so
  one code path serves both. But: *"verify the WebGL2 path with `forceWebGL: true` on real
  devices, not only the WebGPU path"*, and *"available features and performance differ
  between WebGPU and WebGL 2"*.
- **Keep exactly one copy of three.js in the bundle** — mixing `three` and `three/webgpu`
  imports creates two class hierarchies and *"objects stop rendering silently"*.
- Pixel read-back is **async** on WebGPU (matters for our Photo Mode and frame-diff tests).
- `bloom()` needs HDR values >1.0 and half-float buffers; `dof()` focus distance is in
  **world units** on the TSL node (unlike the normalized WebGL version).

**Confidence:** *"WebGPURenderer and NodeMaterial are at a stage where they can be used in
production on new projects under conditions"* — three still marks it experimental.
**Decision: stay on the brief's TypeScript + Three.js WebGPU stack, with the WebGL2
fallback as a first-class, tested target.** No engine switch is warranted: Armory targets
native/WASM bundles rather than a browser-first WebGPU page, and our whole asset chain is
glTF + Blender + JS. I will report to you **only if** I hit a hard blocker on the WebGPU
path, and I will not switch engines without asking.

### Per-feature feasibility verdict (brief §6) — full honesty table

| Required feature | Verdict on web/WebGPU | How we get it |
|---|---|---|
| Procedural modelling | ✅ **Native** | City already procedural (MIT repo); car parts from your `.glb` |
| Displacement | ✅ | Tessellation + displacement node on bodywork/terrain |
| GPU instancing | ✅ | `InstancedNodeMesh`/Draw-Multi-Indirect for props, lamps, signage |
| Adaptive tessellation | 🟡 **Approximated** | Distance-keyed LOD + tess factor uniform (no true HW patch tessellation) |
| Virtualized geometry (meshlets, GPU culling) | 🟡 **Approximated** | Compute-shader cluster build + hierarchical culling in a compute pass; WGSL has no mesh shaders. Your prototype's per-car `hi` LOD meshsets are the starting dataset |
| PBR, clearcoat | ✅ | `MeshPhysicalNodeMaterial` supports clearcoat natively — this *is* your "high-gloss clear-coat paint" |
| Parallax occlusion mapping | ✅ | TSL height-offset node on decals/brick/leather |
| Leaf translucency | ✅ | Thin-film/translucent term in a node material on the canyon vegetation |
| Cascaded shadow maps | 🟡 **Approximated** | three's `PCFSoftShadowMap` has no CSM; implement a 2–3 cascade node-material shadow, or a distant clipped cascade pass |
| Image-based lighting | ✅ | PMREM env from a captured **real-time cubemap** — your prototype already builds `PMREMGenerator.fromScene` environments |
| Volumetric lighting | 🟡 **Approximated** | Raymarched light shafts against depth (headlight cones in fog) |
| Ambient occlusion | ✅ | `ao()` GTAO node / N8AO |
| **Path tracing** | 🟡 **Two-tier, as you asked** | **Photo Mode + garage:** offline-style progressive WebGPU compute path tracer. **Driving:** hybrid raster + SSR + IBL + volumetrics. Stated plainly as an approximation at 60 fps |
| Raymarching | ✅ | Compute/fragment raymarch for clouds, smoke, shafts |
| Atmospheric scattering | ✅ | Preetham/Hosek-style analytic sky node + LUT |
| Volumetric clouds & smoke | 🟡 **Approximated** | Raymarched 3D-noise cloud layer; FBM sprites + raymarch for smoke |
| Ripple simulation | ✅ | GPU ping-pong heightfield for puddles + compute ripples on water |
| Wave shader | ✅ | Gerstner sum (4–6 bands) on the canyon/river water |
| Erosion noise | ✅ | Hydraulic-erosion pre-pass baked into terrain height/normal + detail relief |
| Heat haze | ✅ | Screen-space distortion pass driven by velocity/temperature mask |
| Per-object motion blur | 🟡→✅ | **MRT velocity buffer** (WebGPU) — real per-object blur; WebGL2 fallback degrades to radial-only, and says so |
| Colour grading | ✅ | LUT/ASC-CDL node in the pipeline |
| DOF with **shaped** bokeh | 🟡 **Approximated** | `dof()` for the circle + a separate hex/anamorphic gather-and-split bokeh pass. True physically-shaped bokeh is costly; we cap it in Ultra |

**Anything landing in the 🟡 column will be marked "approximated — and here is what we
did" in `CHECKLIST.md`, never presented as native.**

---

## 5. Audio

Sources: [rawcommit-dev/engine-sound-synth (MIT)](https://github.com/rawcommit-dev/engine-sound-synth),
[Engine Sound Generator — gameaudiotools.dev](https://gameaudiotools.dev/tools/engine-sound-generator/),
[web.dev "The Sounds of Racer"](https://web.dev/racer-sound/),
[ae3d issue #1262 on loop banks/granular](https://github.com/aether-lang-dev/ae3d/issues/1262),
plus the WebAudio engine already inside your `nine-districts.html`.

**Established practice (loop bank / granular):** firing frequency = `rpm/60 × cylinders/2`
for a 4-stroke; crossfade the two nearest rpm loops by rpm, pitch by rpm ratio, blend
on-load/off-load sets by throttle; separate exhaust/intake/bay mixes that rebalance when the
camera moves into the cockpit; limiter cut, shift cut, backfires and crackle authored as
one-shots; distance filtering for air absorption of highs; doppler on pass-bys.

**Why we synthesise:** you told me your files contain **no car sounds**, and there is no
clean licensed source for *your eleven fictional cars'* engines. Synthesis is also the only
route to exact RPM/load/gear/surface reaction in a browser without multi-hundred-MB banks.
**I will state in-game and in CREDITS.md that every engine voice is procedural synthesis
modelled on the real firing order and cylinder count — an approximation, not a recording.**

**Your prototype already contains a working, car-specific synthesis model, which I will
port and extend rather than reinvent.** The `cS` voice table is effectively an audio spec
sheet per engine family (`n` = pulses per revolution, `lo`/`hi` = fundamental range in Hz,
`h` = harmonic amplitudes, `sub`, `ns` = noise, `q`, `ev` = electric flag):

| Voice | `n` | lo→hi Hz | sub | noise | Q | cars using it |
|---|---|---|---|---|---|---|
| `v8` | 4 | 46 → 228 | .55 | .20 | 1.1 | Vesper, Forma* |
| `i4` | 2 | 58 → 290 | .30 | .24 | 1.4 | Vane |
| `v12` | 6 | 62 → 392 | .35 | .14 | 1.2 | Noctis, Regalia |
| `f6` | 3 | 52 → 300 | .45 | .22 | 1.5 | Sola |
| `v6` | 3 | 50 → 270 | .45 | .24 | 1.2 | Lumen, Strata |
| `ev` | 1 | 70 → **1250** | .15 | .05 | 0.8 | Aeris |

Existing graph: dual `PeriodicWave` oscillators detuned 9 cents + a third oscillator
(saw, or sine when `ev`) → per-voice gain → **waveshaper soft-clip** (tanh, softer curve for
`ev`) → lowpass (700 Hz, per-voice Q) → engine gain → master; plus a looping white-noise
buffer through a 900 Hz bandpass for mechanical noise; separate `wind` (lowpass 500), `tyre`
(bandpass 1050 Q7), `tyre2` (bandpass 1620 Q9) and `dirt` (lowpass 420) noise chains; a
**convolver reverb** built from a synthesized 1.7 s decaying-noise impulse for tunnel
spaces; one-shots `hit()`, `pop()`, `whoosh()`, `beep()`, `chime()`; a `DynamicsCompressor`
(threshold −14, ratio 5) on the master; separate music gain bus; and 9 embedded MP3 music
tracks with explicit loop points (`mp` table).
**Gaps vs. your brief, to close in Phases 4–5:** turbo spool/blow-off, supercharger whine,
rev-limiter tremolo with skipped firings, backfires on lift-off, gear-shift clunks tied to
the shift timer, nitrous activation/sustain/release, tyre screech split by
dry/wet/snow/gravel, doppler for pass-bys, thunder, rain as a continuous bed. The
`engine-sound-synth` approach (audio-clock scheduling in an **AudioWorklet**, sub-sample
event offsets, exhaust **waveguide** per bank from pipe length/diameter, 4× oversampled
tanh distortion, real firing orders such as cross-plane V8 1-8-4-3-6-5-7-2) is the upgrade
path, and it is MIT-licensed.

**Also proven by your prototype:** `AudioContext` must be resumed on a user gesture; the
master gain must gate to silence in menus and when the engine is off; the audio tick should
run once per render frame, **not inside the physics substep** (a lesson recorded explicitly
in a public PR review).

---

## 6. Screens, HUD and controls

**HUD rule from the design literature:** *"The discipline of racing HUD design is
subtraction: at 200 units per second the player has a fraction of a second to glance, so
each element must earn its place in the periphery and nothing may demand a focused read the
driver cannot afford to give."* Speed and current gear sit **low and peripheral**; position
and lap count anchor a **corner**; a minimap previews the corner sequence so *"the player is
never ambushed by geometry"*.
**Decision — our HUD layout:** bottom-centre speed + gear (largest numerals, lowest
informational priority but highest glance frequency); bottom-left minimap with route preview
and next-corner cue; bottom-right nitrous + `TIME CUT` rings; top-centre position/lap;
top-right event objective + score/multiplier; wingman cooldown as a ring on the minimap
edge. Everything except objective + position is hideable for Photo Mode.

**Your prototype's minimap is a good baseline** and already implements: clipped circular
map, road network stroke, active route highlighted in the car's colour, uncollected pickups
as small dots, rival cars as white dots, rival events as larger dots, a heading arrow, and a
compass tick that tracks yaw. It is drawn to a 2D canvas from a pre-rendered terrain image —
cheap and readable. Keep the approach; add corner-preview cues and a distance-to-next-marker.

**Menus:** Carbon's structure (title → career map → zone list → event briefing → pre-race
car/wingman loadout → countdown → results) is the model for our screen flow. The strongest
criticism of the era's open-world menu design is **travel friction**, so every unlocked
event must be selectable-and-launchable from the map, not only reachable by driving.

**Controls:** keyboard + gamepad with rebinding. **Your prototype has no gamepad support at
all** (`getGamepads` appears zero times) — this is a real Phase 6 gap, not a formality. The
established input-system checklist (named actions rather than raw keys, **stick deadzones**,
input buffering for timed presses, rebinding UI with conflict detection, a device-agnostic
action layer, and on-screen glyph swapping when a controller connects/disconnects) is what
we will implement; the `gamedev-skills` "Game Input Systems" skill (Apache-2.0) covers the
same list.

**Accessibility:** Carbon's four camera views are themselves an accessibility feature
(cockpit for motion sensitivity, chase for awareness). Our settings need colour-blind
palettes for the route/neon, reduced-motion (your archives already use
`prefers-reduced-motion` — Lumen II: *"In reduced motion mode transitions are instant and
continuous engine redraw is suppressed"* — good precedent to honour), subtitle/text-size
scale, full remapping, and audio-cue visualisation.

---

## 7. World and streaming

- Your `nine-districts` prototype already generates a **procedural 9-district world**: a
  road network of splines with per-road `kind` (grass/salt/sand/rock/grid/pave), a
  1025×1025 height field with per-district noise, a signed-distance "distance-to-road"
  buffer used for both surface detection and placement, ramps/jumps, banked oval turns,
  guard-rail/terrain colliders, and a **grid index (`Fs = 16`) broad-phase** for collisions.
  Terrain colour is sampled per-district with slope shading and a central-fade.
- The city-map base repo (`Prithvi-Web/cinematic-city-blender`, **MIT**) is a Blender city
  generator (Manhattan, ~7.5 M tris, Cycles) — right licence, and a source of procedural
  building/material code, but **not** a real-time asset store: its output is offline film
  geometry, so Phase 3 must add a decimation/LOD/texturing pipeline before any city block
  enters the browser budget.
- Instructive on scope: NFSU2 shipped *"200 km of cityscape"* vs NFSU's 40 km **using
  streaming** — but with documented *"streaming snags"* and frame-rate drops in the
  pre-alpha. Streaming pop-in is the genre's classic browser failure. **Decision:** chunked
  tile streaming with pre-warmed neighbours along the AI/predicted route, and a hard budget
  per chunk (tris, draw calls, texture MB) verified by measurement, not hope.

---

## 8. Performance target vs. this machine — stated plainly

You asked for 60 fps at 1080p High. **I must flag a hardware reality now, at Phase 1, not
after we've built the game.** What I found when I checked the environment I'm working in:

| Item | Found |
|---|---|
| OS | Debian GNU/Linux 12 (bookworm), x86_64, inside a KVM VM |
| CPU | **2 vCPU** (1 core / 2 threads, Intel Xeon @ 2.60 GHz) |
| RAM | **3.8 GiB**, no swap |
| GPU | **none exposed** — no `/dev/dri`, no VGA/3D device in `lspci` |
| Node / Python | v22.22.3 / 3.11.2 (fine) |
| Blender | **not installed** |
| Network | Only `github.com`, `codeload.github.com`, `api.github.com`, `registry.npmjs.org`, `pypi.org`, `files.pythonhosted.org` reachable. **`googleapis.com`, `www.googleapis.com`, `content.googleapis.com` and `drive.google.com` are all blocked at the TLS layer.** `raw.githubusercontent.com` is blocked (`codeload` works). |

**Consequences, and what I will do about each:**
1. **I cannot measure real frame rates or WebGPU behaviour here.** There is no GPU, and
   headless-Chrome WebGPU is not available on this box. So "verified" for rendering means:
   *typecheck + build + DOM/state assertions + frame-time instrumentation of the CPU side +
   screenshots from the WebGL2 fallback where I can get one*, and I will say exactly which
   of those a given claim rests on.
2. **The 60 fps @ 1080p High figure must be validated on your machine.** I will build a
   benchmark scene (6-car field, heaviest district, midnight + storm) and a frame-time
   recorder, hand you a URL and a one-page test procedure, and report real numbers. If your
   GPU can't hold it, the tradeoff ladder is already written: shadow resolution →
   SSR → volumetrics → meshlet density → render scale, in that order, because that order
   costs the least visual identity per frame.
3. **Blender is absent and its install is not possible from the allowed hosts** (blender.org
   is not reachable; PyPI's `bpy` wheels need a matching interpreter and would still need
   ~4 GB). **Your own archives give the better path anyway:** every car ships an authored
   `.glb`, and each archive carries a full Python/bpy build system (`aeris.py`, `gt.py`,
   `forma.py`, `strata.py`, `lumen.py`, `sola.py`, `vane/pit.py`, `k04.py`...) plus a
   **5.2 MB headless model-prep engine (`wrong-nebula/sculta`, MIT)** used by your Tidewater
   and Tamarack blueprints. Phase 2 pipeline work therefore runs on **glTF + sculta + a
   Node/TypeScript asset CLI**, and I only need Blender for steps you can run locally.
   `mcp-for-blender` is **GPL-3.0** — usable as a separate-process dev tool with no
   effect on the game's licence, but I'll confirm before installing it.
4. **Google Drive is reachable only through the connector**, and the connector *can*
   download files into the workspace — that's how all 19 files got here. Nothing needed
   from you.
5. Two of your files are large enough that they must never enter git (`nine-districts.html`
   15.8 MB, `regalia_grand_tour.html` 30.5 MB); all of `google_drive/`, `car_extract/` and
   `car_spec/` are now in `.gitignore` so originals and unpacked copies stay out of the
   repository while remaining on disk for analysis.

---

## 9. Skills and tools evaluated

Full detail with licences in `CREDITS.md`. Summary verdicts:

| Tool | Licence | Verdict |
|---|---|---|
| **augmentclaude.com — Racing Game Power Pack** (11 skills) | Apache-2.0 | **Adopt.** Explicitly browser racing: graphics, car/paint, physics/camera tuning, gamepad, boost feel, menus/speedometer, engine sound, loading your own car model. Free. |
| augmentclaude.com — Game Dev Power Pack (10) | Apache-2.0 | Adopt selectively (game feel, HUD/menus across screens+controller, audio mix/adaptive music, SFX creation) |
| `mrdoob/three.js` (r186–r188) | MIT | **Core** |
| `dimforge/rapier.js` | Apache-2.0 | **Optional.** Our arcade model is better served by the proven custom integrator; keep Rapier for props/destruction if needed |
| `gkjohnson/three-mesh-bvh` | MIT | **Adopt** — fast raycasts for raymarching/occlusion/proximity tests |
| `Prithvi-Web/cinematic-city-blender` | **MIT** | **Adopt as city-map base**, as you specified. License permits it |
| `wrong-nebula/sculta` | MIT | **Adopt** — 1.2 MB pure-Rust headless 3D modelling + MCP; already used by your own blueprint generators |
| `pasquelin/Render-Tech-Lab` | MIT | **Study/borrow reference** — WebGPU+TSL modules for GPU-driven rendering, meshlets, virtual shadow maps, dynamic GI, temporal upscaling, virtual textures, render graph, each with benchmark curves |
| `rawcommit-dev/engine-sound-synth` | MIT | **Adopt the techniques** (firing-order pulses, waveguide exhaust, AudioWorklet clock, limiter/backfire/blow-off, loop export) |
| `j0braun/overbright` | see CREDITS | **Study** — modern reimplementation spec for exactly the night-wet-neon look; no assets/code reuse (original game data required) |
| `ahujasid/mcp-for-blender` | **GPL-3.0** | Dev tool only; confirm with you before install |
| `armory3d/armory` | NOASSERTION (mixed) | **Not adopted** — different platform target |
| `vvoovv/blosm` | **No licence file found via GitHub API** | **Cannot verify → do not install.** Alternative for real map data: OSM-derived spline layout in our own generator (also avoids its Blender-dependency problem here) |
| `wgsxm/PartCrafter`, `VAST-AI-Research/TripoSG`, `microsoft/TRELLIS.2`, `ai-forever/Kandinsky3D`, `princeton-vl/infinigen` | MIT / MIT / MIT / Apache-2.0 / BSD-3 | **Not needed.** These are AI 3D generators / scene generators. Your 11 cars are already authored and authoritative; generating replacement geometry would violate "don't redesign my cars". Infinigen's procedural-nature ideas may inform canyon vegetation only |
| `pgiaphuc1712-cmd/agent-skills`, `open-3d-skills`, `motion-design-skill` | see CREDITS | Available in your account — evaluate for the UI/motion polish pass in Phase 6 |

**Nothing on this list costs money, so there is nothing to ask you about yet.** If a paid
tool or asset licence ever becomes the best route I will stop and ask first, per your rules.

---

## 10. What I could not access

- **No video/gameplay capture.** No browser with WebGPU and no display here, so I studied
  Carbon/U2 through text reviews, retrospectives, guides and the `overbright` graphics
  documentation rather than by watching footage. Visual conclusions are therefore
  descriptive, not frame-analysed. I will re-verify against real footage in Phase 3 on a
  machine with video playback, or from your screenshots.
- **YouTube/Bilibili footage and any dev-talk slides** were not reachable (domain allowlist).
- **NFS Carbon itself**: not installed, not downloaded, and I will not obtain a copy. All
  knowledge here is from public writing *about* it. No assets, names, logos, track layouts
  or code are taken from it.
- **The 17 `.blend` files**: present and checksum-verified, but unopened — no Blender on
  this machine (see §8). Model condition was measured from the authored `.glb` exports
  instead, which is authoritative for triangles/materials/nodes/animations but **not** for
  Blender-only content the READMEs mention (native subdivision surfaces, packed textures,
  studio lighting collections, curve detailing). Flagged as a Phase 2 dependency.
- **`regalia_grand_tour.html`** (30.5 MB) downloaded but not yet dissected beyond its UI
  text: *"You are being driven. Press a driving control to take the wheel."*, a 7.7 km
  seaside tour, photo mode, comfort/brake assist. It is a **cinematic auto-drive** mode,
  i.e. evidence you already have a camera-choreography system worth mining in Phase 3.
- **Performance figures on your hardware**: unknown to me. §8 states what I need from you.
