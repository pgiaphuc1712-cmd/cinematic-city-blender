# CREDITS.md — Sources, licences, attribution

Checked 2026-12-31 via the GitHub REST API (`license.spdx_id`) unless noted. Licences
**of dependencies actually shipped in the game** are reproduced in full at build time under
`game/THIRD-PARTY-NOTICES.txt`; this file is the human-readable index.

Nothing here costs money. Nothing marked **study-only** may be linked, vendored or
translated into game code.

---

## 1. The user's own material — **not third-party, not redistributable**

| Item | Location | Rights |
|---|---|---|
| 11 car designs, 17 archives (`.glb`, `.blend`, blueprints, studios, sources) | Google Drive → `Car Design Studio — Project Archives` | **Owned by the user.** Downloaded as read-only working copies; never modified, never re-uploaded, never committed |
| `00 - Collection Guide.pdf` | same folder | user's |
| `nine-districts.html` (browser racer; per-car spec table, physics, world, audio engine, per-car LOD meshsets, 9 embedded models + 9 music tracks) | `Car Design Studio — Games` | **user's** |
| `regalia_grand_tour.html` (7.7 km cinematic auto-drive, photo mode) | `Car Design Studio — Games` | **user's** |
| 10 promotional reels + 5 Regalia reels (`.mp4`) | `Car Design Studio — Reels` | user's — inspected for car presentation, not used as in-game assets |

**Rule enforced:** originals live only in `google_drive/` (git-ignored). Derived working
copies live in `car_extract/` and `car_spec/` (git-ignored). Game-consumed assets will be
copied into `game/assets/cars/` — a copy, leaving the archive untouched.

Several car archives note that some studio artwork (Forma's circuit environments, Sola's
Riviera plate, Vane's garage plate) is **AI-generated background plates** — i.e. the user's
own material, but background-only and non-navigable; not to be treated as 3D world content.

---

## 2. Engine & libraries (shipped)

| Project | Licence | Use |
|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) (r186+, `three/webgpu`) | **MIT** | Renderer, TSL node materials, `RenderPipeline` post-processing, PMREM/IBL, loaders |
| [Rapier](https://github.com/dimforge/rapier.js) | **Apache-2.0** | Optional: prop/destruction bodies only. Not the car model — our arcade integrator is proven |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | **MIT** | BVH raycasting for occlusion, proximity, raymarch helpers |
| [esbuild / Vite / Rollup](https://github.com/vitejs/vite) | MIT | Build & dev server |
| [TypeScript](https://github.com/microsoft/TypeScript) | Apache-2.0 | Language |
| [Vitest](https://github.com/vitest-dev/vitest) / Playwright | MIT / Apache-2.0 | Tests, screenshot/CI checks |

**Licence watch-out:** three.js WebGPU post-processing r188 removed `GTAOPass`, `SAOPass`,
`SSAOPass`, `SSRPass`, `TAARenderPass` — imports of these now fail. We use TSL effect nodes.
The popular `postprocessing` package (pmndrs, 6.39.6) targets `WebGLRenderer` and lists
three.js `<0.188`, so it is **not** used on the WebGPU path.

---

## 3. City / world base

| Project | Licence | Use |
|---|---|---|
| [`Prithvi-Web/cinematic-city-blender`](https://github.com/Prithvi-Web/cinematic-city-blender) | **MIT** (verified in `LICENSE`, © 2026 the Cinematic City Blender contributors) | **City map base, as you specified.** Procedural building/material/fx code + docs. Its MIT notice is retained. Note: stated output is ~7.5 M-tri offline Cycles geometry, so Phase 3 adds a decimation/LOD/retexuring pass before anything enters the browser budget |
| [`wrong-nebula/sculta`](https://github.com/wrong-nebula/sculta) | **MIT** | Headless 1.2 MB Rust B-rep modelling engine + MCP/CLI. Already used to generate your Tidewater/Tamarack blueprints, so it matches your pipeline. Replaces Blender here (no Blender, and blender.org is not reachable from this sandbox) |
| [`princeton-vl/infinigen`](https://github.com/princeton-vl/infinigen) | **BSD-3-Clause** | **Ideas only** for procedural canyon vegetation/terrain distribution. No scene assets, no generated geometry — your cars are authoritative and must not be surrounded by AI-invented content |

---

## 4. Audio

| Project | Licence | Use |
|---|---|---|
| [`rawcommit-dev/engine-sound-synth`](https://github.com/rawcommit-dev/engine-sound-synth) | **MIT** | Techniques: firing-order pulse synthesis, real firing orders (e.g. cross-plane V8 1-8-4-3-6-5-7-2), exhaust **waveguide** per bank, AudioWorklet audio-clock scheduling with sub-sample offsets, rev-limiter tremolo, backfire/blow-off one-shots, seamless loop export. We implement these in TypeScript rather than importing the tool, since we need live in-engine synthesis |
| Engine Sound Generator (waveguide intake/exhaust/block modelling, JS AudioWorklet + WASM variants) | per-project (index page) | Reference architecture for waveguide lengths, reflection factors, Doppler via DelayNodes |
| web.dev — "The Sounds of Racer" | CC BY 4.0 (Google developer docs) | Documented Web Audio lessons: precise looping, schedule-ahead of the audio clock, clock-drift re-sync, combining buffers to cut requests, why crossfading a handful of loops sounds synthetic |
| **Your `nine-districts.html` `cS` voice table** | **user's own** | **Primary source** of every per-car engine voice: pulses/rev, fundamental ranges, harmonic stacks, sub/noise/Q, `ev` flag, plus the wind/tyre/dirt filter chains and convolver impulse construction |

**Music:** 9 MP3 loops already embedded in your prototype with explicit loop points (`mp`
table) are **the user's own** and may be reused with your approval. Any additional music
will be **original, generated/composed for this project, or a permissively-licensed source
recorded here with its licence** — never a commercial track. Nothing paid will be used
without asking.

**Statement required in-game and here:** our engine audio is **procedural synthesis**
modelled on each car's real cylinder count, firing order and (where sourced) bore/stroke/
crank data — it is **not** a recording of a real vehicle, because no recordings exist for
these fictional cars.

---

## 5. Skills and reference material

| Source | Licence | Use |
|---|---|---|
| [augmentclaude.com](https://augmentclaude.com/) — **Racing Game Power Pack** (11 skills) & **Game Dev Power Pack** (10) | **Apache-2.0** (per-skill pages; `gamedev-skills` authors credited individually) | Browser racing: road/town/trees/water/smoke/light, car + paint, physics & camera tuning, gamepad, boost feel, menus + speedometer, engine voice, loading your own car model; game feel, HUD/menus, audio mix / adaptive music / SFX |
| [`obra/superpowers`](https://github.com/obra/superpowers) | **MIT** | Working methodology (TDD, plan-writing, systematic debugging) — dev process only, ships nothing |
| [`seehiong/blender-mcp-bridge`](https://github.com/seehiong/blender-mcp-bridge), [`djeada/blender-mcp-server`](https://github.com/djeada/blender-mcp-server) | **MIT** | MIT alternatives to GPL `mcp-for-blender`, if a Blender MCP session is ever needed on your machine |
| `pgiaphuc1712-cmd/agent-skills`, `open-3d-skills`, `motion-design-skill`, `blender-skills`, `automotive-skills-suite` (in the user's GitHub org) | per-repo, to be recorded on install | Evaluated in Phase 6 for UI/motion polish; **open-3d-skills** (three.js-from-code, 60 fps recording, browser checks) is the most relevant |

### Rejected, and why (recorded so we don't re-litigate)

| Project | Licence | Reason |
|---|---|---|
| [`vvoovv/blosm`](https://github.com/vvoovv/blosm) | **No licence file detectable** via GitHub API (source lives on the `release` branch) | **Unlicensed ≠ free.** Cannot verify redistribution rights → **not installed.** Map-shaped world content will be authored procedurally by our own generator instead |
| [`ahujasid/mcp-for-blender`](https://github.com/ahujasid/mcp-for-blender) | **GPL-3.0** | Copyleft. Safe only as a separate-process developer tool that never links into game code — and Blender isn't installed here anyway. MIT bridges above preferred; will ask before installing |
| [`armory3d/armory`](https://github.com/armory3d/armory) | **NOASSERTION** (mixed) | Different target (native/Krom/Kha bundles) rather than browser-first WebGPU; adopting it would be an engine switch requiring your approval |
| [`wgsxm/PartCrafter`](https://github.com/wgsxm/PartCrafter) (MIT), [`TripoSG`](https://github.com/VAST-AI-Research/TripoSG) (MIT), [`TRELLIS.2`](https://github.com/microsoft/TRELLIS.2) (MIT), [`Kandinsky3D`](https://github.com/ai-forever/Kandinsky3D) (Apache-2.0) | permissive | AI 3D generation. **Not needed and against your brief**: your 11 cars are already authored and authoritative. Also all need multi-GB GPU inference; this sandbox has 3.8 GB RAM and **no GPU** |
| [`j0braun/overbright`](https://github.com/j0braun/overbright) | **GPL-3.0** | **Study-only.** Excellent modern spec for the night/wet/neon look (lamp-lit shadows, SSR + RT reflections of neon on wet roads, volumetric fog/rain, high-precision post, per-option toggles). GPL, and it requires an owned copy of the original game — **no code or asset may be reused** |

---

## 6. Research sources (writing, cited for ideas, not code)

**NFS Carbon:** [Wikipedia](https://en.wikipedia.org/wiki/Need_for_Speed:_Carbon) (CC
BY-SA 4.0) · [IGN review](https://www.ign.com/articles/2006-10-28/need-for-speed-carbon-review-5)
· [GameSpot review](https://www.gamespot.com/reviews/need-for-speed-carbon-review/1900-6161048/)
· [IGN Basics part 2](https://www.ign.com/wikis/need-for-speed-carbon/Basics_part_2)
· [RetroMag retrospective](https://retromag.org/retrospective-review/game/need-for-speed-carbon)
· [Trusted Reviews](https://www.trustedreviews.com/reviews/need-for-speed-carbon)
· [r/needforspeed 2021 retrospective](https://www.reddit.com/r/needforspeed/comments/q4yim5/need_for_speed_carbon_2021_casual_review/)

**Underground 2 / night look:** [IGN review](https://www.ign.com/articles/2004-11-13/need-for-speed-underground-2-6)
· [IGN first look](https://www.ign.com/articles/2004-06-17/need-for-speed-underground-2-first-look-2)
· [GameSpot hands-on](https://www.gamespot.com/articles/need-for-speed-underground-2-hands-on/1100-6102715/)
· [Z1G retrospective](https://zero1.gg/reviews/need-for-speed-underground-2-still-captures-the-street-racing-atmosphere)

**Design theory:** [GameDesign.gg — "Speed, Weight, and the Feel of the Road"](https://gamedesign.gg/articles/racing-game-design/)
(cites Steve Swink's *Game Feel* and Jan Willem Nijman's *The Art of Screenshake* by name)
· [Algosyntax — racing games in UE](https://store.algosyntax.com/blog/how-to-make-a-racing-game-in-unreal-engine/)
· [gamedeveloper.com — "The Pure Advantage: Advanced Racing Game AI" (Black Rock / Eduardo Jimenez)](https://gamedeveloper.com/pc/feature-the-pure-advantage-advanced-racing-game-ai-)
· [Meshy — Toy Kart Rally build notes](https://www.meshy.ai/tutorials/make-a-racing-game-with-ai)

**Three.js WebGPU:** [threejsresources.com — WebGPU post-processing](https://threejsresources.com/webgpu/post-processing)
· [post-processing incl. r188 removals](https://threejsresources.com/guides/post-processing)
· [WebGL→WebGPU migration](https://threejsresources.com/webgpu/migration)
· [garden-eight — TSL/NodeMaterial notes](https://patio.garden-eight.com/en/notes/tsl-nodematerial/)
· [TresJS November 2026 recap](https://tresjs.org/blog/whats-new-november-2026)

**Audio:** [ae3d issue #1262 — loop banks & granular practice](https://github.com/aether-lang-dev/ae3d/issues/1262)
· [gameaudiotools.dev — Engine Sound Generator](https://gameaudiotools.dev/tools/engine-sound-generator/)
· public PR review notes on per-frame vs per-substep audio updates ([imtiyaz-kazuha/boardgame-project#10](https://github.com/imtiyaz-kazuha/boardgame-project/pull/10))

**Rendering feature reference:** [`pasquelin/Render-Tech-Lab`](https://github.com/pasquelin/Render-Tech-Lab)
(**MIT**) — WebGPU + TSL modules for GPU-driven rendering, meshlets, virtual shadow maps,
dynamic GI, temporal upscaling, virtual textures and a render graph, each judged by a
reproducible benchmark curve. Methodology we mirror; any code borrowed stays MIT-attributed.

---

## 7. Fonts / UI

Not selected yet. Car studios embed DejaVu (rebuild tooling) and web fonts (Manrope, etc.)
inside your own HTML — those are **your** files and we will not redistribute their embedded
fonts into the game. Game UI fonts will be chosen from **SIL Open Font License** families and
recorded here with the exact family, weight set and licence before first use.

## 8. Third-party content in the game world

Original content only: no NFS/Palmont/Bayview names, logos, track layouts, art or code; no
real-brand liveries. Car names, codes and liveries used in-game (**Vesper K-04 II, Vane 02 II
KAIRO, Aeris R-09 II Solar 09, Noctis G-12 III Oxblood, Sola S-06 II Verde Marina, Lumen
C-05 II, Strata X-03 II Dune 07, Forma P-16 II, Regalia L-08, Tidewater 63, Tamarack 62**) are
**the user's own designs**, used with permission by this brief.

## 9. To be added before release

Every runtime dependency's full licence text, version pin, and the specific files touched;
any generated music's provenance; the final font set with OFL notices; and a rebuild report
confirming `LICENSE` files ship alongside the bundle.

## Engine audio — procedural, not recorded

Every engine voice in Midnight Circuit is **synthesised at runtime** (Web Audio oscillators,
waveshaper soft-clip, resonant lowpass, noise beds). Your archive contains no car audio and there
is no licensed source for the sounds of eleven fictional engines, so nothing here is a recording
and nothing here imitates a specific real car's exhaust note.

The synthesis is *modelled on real engine geometry*: firing pulses per revolution equal
cylinders ÷ 2 for a four-stroke (V8 → 4, I4 → 2, V12 → 6, V6/f6 → 3; the EV is a single whine
partial, not a firing pulse). The voice parameters — pulse count, fundamental band, sub-oscillator
level, mechanical-noise level and filter resonance — are taken from the `cS` table in
`nine-districts.html`, which is your own prototype's audio spec. The harmonic amplitude stacks are
derived from cylinder count and are labelled ESTIMATE in `game/src/game/audio.ts`.

**Approximation, stated plainly:** the pitch is mapped across the authored band by rev fraction
rather than by literal firing frequency at the top of the tacho, which is standard practice for
real-time engine synthesis and keeps a V8 sounding like a V8 at 8 000 rpm.
