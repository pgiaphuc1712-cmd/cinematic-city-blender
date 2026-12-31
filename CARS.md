# CARS.md — Car Design Studio, Collection 01–11

Source of truth: **Google Drive → `Car Design Studio — Project Archives`** (folder id
`1eUMU-6Cha8-KhalM_wyTPZ2mrmoVPri6`) and its subfolder **`Car Design Studio — Games`**
(id `1hTuUpsaCp1QUGQSG5brBoFl-bcNKz7vJ`).

All 17 archives + `00 - Collection Guide.pdf` + both game files were **downloaded to
working copies** (`google_drive/`, unpacked to `car_extract/`). **No original was
modified.** 16/17 archives verified byte-for-byte against their own `SHA256SUMS.txt`;
`Forma-P16-Archive.zip` ships no checksums, so it was verified with a full `unzip -t`
CRC test (passed, no errors).

---

## ⚠️ Data availability — read this first

**Your files contain 11 cars, and they do contain electric and hybrid cars — that part
matches your expectation exactly.**

But there is an important gap you should know about before approving the plan:

| You asked for | Present in the files? | Where it came from |
|---|---|---|
| Model (geometry, materials, rig) | ✅ Yes | `.glb` + `.blend` in each archive |
| Dimensions (L × W × H, wheelbase, track, tyre size) | ✅ Yes | `blueprint/metrics.json`, blueprint sheets, `README.txt` |
| Aero **features** (wing travel, ride heights, ducts) | ✅ Yes | `README.txt` / studio notes |
| Model condition (polys, materials, wheels, lights, interior) | ✅ Yes | measured directly from the `.glb` files |
| **Power (kW/PS/hp)** | ❌ **Not in any of the 17 archives** | — |
| **Torque (Nm)** | ❌ **Not in any of the 17 archives** | — |
| **Redline / rev limit (rpm)** | ❌ **Not in any of the 17 archives** | — |
| **Gearing ratios** | ❌ **Not in any of the 17 archives** | — |
| **Weight / kerb mass** | ❌ **Not in any of the 17 archives** | — |
| Drivetrain (engine type, cyl. count, layout) | 🟡 Partial | prose in `README.txt` + sound-voice tags |

I did not stop here, because your own **`Car Design Studio — Games /
nine-districts.html`** is an earlier browser driving game of yours that contains a
complete, per-car tuning table. That is the only place in your files with numeric
performance data, so I used it as the spec backbone. It covers **9 of the 11 cars** —
`Tidewater 63` and `Tamarack 62` are absent (they are the two ARCHIVE-only oval
racers).

### Fields in the nine-districts spec table, and what they mean

Verbatim from your code (minified `de = { vesper: {...spec: {...} } }`):

```
spec:{L, W, vmax, flat:[a,b], acc, pow, grip, aero, brake, off, stiff, travel, gears, snd, assist}
```

Reading them against the physics integrator in the same file:

| Field | Units / meaning as used by your code | Confidence |
|---|---|---|
| `L`, `W` | m — collision length / width | High (matches blueprints) |
| `vmax` | m/s — aerodynamic speed ceiling (`e.vmax*3.6` used for km/h targets) | High |
| `acc` | m/s² — low-speed acceleration cap (`Math.min(e.acc, ...)`) | High |
| `pow` | W/kg — constant-power regime (`e.pow/v` becomes the limiter above ~`pow/acc` m/s) | **Medium — inferred** |
| `flat` | two speed thresholds as fractions of `vmax` used for gold/silver/bronze targets | High |
| `grip` | tyre grip multiplier | High |
| `aero` | downforce growth with speed (`1 + aero·min(1,(v/70)²)`) | High |
| `brake` | m/s² braking capability | High |
| `off` | grip retained off-road (0–1); `strata` = **0.94** vs others ≈0.1 | High |
| `stiff` | suspension spring rate; `travel` = m of wheel travel | High |
| `gears` | gear count (`aeris` = 1, i.e. single-speed EV) | High |
| `snd` | engine voice family: `v8 v6 i4 f6 v12 ev` | High |
| `assist` | countersteer / stability assist strength | High |

**Because `pow` is specific power, converting it to horsepower requires a mass — and
mass is nowhere in your files.** Every power, torque and weight figure below is
therefore marked **[ESTIMATE]** and derived, not sourced. See *Open questions* at the
end; a single number from you per car (kerb weight) would turn every one of them into
real data.

---

## Legend

- **SOURCED** — straight from your files.
- **[ESTIMATE]** — derived by me from sourced data. Method shown inline.
- **⚠️ CONFLICT** — your files disagree.
- **❓ MISSING** — not in your files; needs your input.

---

## 1. Vesper K-04 II — *RIFT*
`01` in the Collection Guide · Archive `Vesper-K04-II-Archive.zip` (original `Vesper-RIFT` preserved separately inside it)

| | |
|---|---|
| **Role** | Mid-engine twin-turbo active-aero concept (guide: "RIFT livery") |
| **Drivetrain** | Twin-turbo V8, rear-wheel drive **[ESTIMATE from `snd:"v8"`]** · SOURCED "Active aero and twin turbo concept" |
| **Power** | ❓ not in files · **≈570 hp [ESTIMATE]** = `pow 300 W/kg × 1,430 kg [EST]` |
| **Torque** | ❓ **≈560 N·m [ESTIMATE]**, torque-flattened by the two turbos |
| **Redline** | ❓ **≈8,000 rpm [ESTIMATE]** for a twin-turbo V8; not in files |
| **Gearing** | `gears: 7` SOURCED; ratios ❓ MISSING |
| **Weight** | ❓ **≈1,430 kg [ESTIMATE]** (4.8 m carbon mid-engine GT) |
| **Dimensions** | **4,800 × 2,040 × 1,120 mm** closed, **2,124 mm** across mirrors, **WB 2,880 mm** — SOURCED |
| **Aero** | Active rear wing, 3 trims SOURCED: `Speed 0 mm / 0°`, `Track 82 mm / 10°`, `Airbrake 143 mm / 43°`. Game `aero: 0.38` |
| **Special features** | Rear clamshell opens 62°; wing LEDs keyed to flap state; X-ray / mechanical layers |
| **Model condition** | **832,440 tris**, 682 meshes, 22 materials, 3 images, **4 wheel roots** ✅, named lamps ✅ (`LED low beam`, `Tail lamp mask`, `Split tail light`), **no interior ❌** (README: "no detailed cockpit is provided"), anims: `Vector | Speed-Track-Airbrake`, `V8 | Clamshell access` |
| **Handling plan** | The all-rounder. SOURCED tag: *"Even everywhere, very quick"*. `grip 1.42`, `brake 13.5`, `stiff 26`, `travel 0.13`. Baseline reference car — most neutral balance in the lineup, so it is the honest calibration target for tyre model constants. |
| **Sound character** | `v8`: 4 pulses/rev, lo 46 Hz → hi 228 Hz, 8 harmonics `[1,.62,.42,.5,.22,.16,.12,.08]`, sub 0.55, noise 0.20, Q 1.1, twin-turbo spool + blow-off. SOURCED from your `cS` voice table. |
| **Top speed** | `vmax 88 m/s` = **317 km/h** SOURCED |

## 2. Vane 02 II — *KAIRO*
`02` · `Vane-02-II-Archive.zip` (shares an original archive with Vesper per the guide)

| | |
|---|---|
| **Role** | KAIRO #02 pit-service racer |
| **Drivetrain** | Turbocharged inline-4, RWD **[ESTIMATE from `snd:"i4"`]** |
| **Power** | ❓ **≈375 hp [ESTIMATE]** = `250 W/kg × 1,050 kg [EST]` |
| **Torque** | ❓ **≈380 N·m [ESTIMATE]** |
| **Redline** | ❓ **≈8,800 rpm [ESTIMATE]** (high-revving 4-cyl) |
| **Gearing** | `gears: 6` SOURCED; ratios ❓ MISSING |
| **Weight** | ❓ **≈1,050 kg [ESTIMATE]** — lightest car in the lineup |
| **Dimensions** | **4,320 × 1,920 mm** (from game `L/W`); blueprint sheet dims ❓ not extracted per-car |
| **Aero** | `aero 0.34` SOURCED; 28 illustrated airflow paths through 7 passages (README warns: clearance samples, **not CFD**) |
| **Special features** | 14-second **full pit service**: jacks lift 184 mm, shell lifts a further 1,295 mm as one piece, each wheel slides out 712 mm laterally. Centre-lock roots animate separately. |
| **Model condition** | **851,324 tris**, 1,014 meshes, 25 materials, **4 wheel roots** ✅, lamps ✅, interior ✅ (`Console label`, `Dash graph`), anim: `KAIRO 02 • Pit service` (15 tracks) |
| **Handling plan** | SOURCED tag: *"Short, light, bites into corners"*. `grip 1.46` (2nd highest), `brake 14`, highest `assist 0.66`. Short wheelbase → sharp turn-in, flickable. Best in the tight urban district. |
| **Sound character** | `i4`: 2 pulses/rev, lo 58 → hi 290 Hz, `[1,.4,.55,.2,.28,.1,.1,.06]`, sub 0.3, Q 1.4. turbo spool + blow-off prominent |
| **Top speed** | `vmax 80 m/s` = **288 km/h** SOURCED |

## 3. Aeris R-09 II — *Solar 09* ⚡ ELECTRIC
`03` · `Aeris-R09-II-Archive.zip` (+ `Aeris-R09-Archive.zip` original) · guide: "Track hypercar"

| | |
|---|---|
| **Role** | Single-seat **electric** track hypercar — SOURCED "SINGLE-SEAT ELECTRIC TRACK STUDY", "twin rear motors" |
| **Drivetrain** | **BEV, twin rear motors** (one per rear wheel) SOURCED. Game `gears: 1`, `snd:"ev"` — single-speed, no gearbox. Driven wheels ❓ ambiguous (two rear motors ⇒ RWD; guide says "Track hypercar") |
| **Power** | ❓ **≈450 hp [ESTIMATE]** = `280 W/kg × 1,150 kg [EST]` — *note*: your `pow` for Aeris is lower than Vesper's despite instant torque; consistent with a lighter, track-focused car with a speed ceiling rather than a power ceiling |
| **Torque** | ❓ **≈1,100 N·m at the wheels [ESTIMATE]** — electric: max from 0 rpm |
| **Redline** | N/A — motor rpm ceiling ❓ **≈18,000 rpm [ESTIMATE]** |
| **Gearing** | `gears: 1` SOURCED — single-speed reduction |
| **Weight** | ❓ **≈1,150 kg [ESTIMATE]** (battery-heavy, single seat) |
| **Dimensions** | **5,000 × 2,080 × 1,084 mm**, WB **2,960 mm** SOURCED (width = across rear wheel pods) |
| **Aero** | Active `ApexWing`: `Track 105 mm / 12°`, `Airbrake 208 mm / 47°` SOURCED. Highest game `aero` before Forma: **0.55** |
| **Special features** | Canopy opens **57° at frame 49** (bubble visor is a separate object `Bubble`); `SteeringRoot` yoke pivot; Chassis view isolates the twin rear motors + steering + actuators; 32 ray-tested centreline paths (README: **not** simulated air speeds/downforce) |
| **Model condition** | **697,166 tris**, 712 meshes, **17 materials**, 4 images, **4 wheel roots** ✅, lamps ✅ (`Blade headlight lens`, `Forward blade LED`, `Keel tail blade`), interior ✅ (`Seat rib`, `Cockpit liner`, `Steering grip`, `Dash readout`), anims: `Canopy`, `Aero` |
| **Handling plan** | SOURCED tag: *"Electric. No gears, instant shove"*. Highest `acc 14.0`, `grip 1.52`, `brake 16`, `stiff 32`. The corner-speed and launch monster; `aero 0.55` means it needs speed to key the rear in. No shifts = no shift-cancellation window, so it wins on exit and loses on top-end. |
| **Sound character** | `ev`: 1 pulse/rev, lo 70 → **hi 1,250 Hz**, harmonic stack `[1,.12,.22,.05,.08]`, sub 0.15, noise 0.05, Q 0.8, `ev:1` flag ⇒ motor whine + tyre/wind dominant, no exhaust. |
| **Top speed** | `vmax 84 m/s` = **302 km/h** SOURCED |

## 4. Noctis G-12 III — *Oxblood*
`04` · `Noctis-G12-III-Archive.zip` (+ `Noctis-G12-II-Archive.zip`, which itself contains `Original.blend`) · guide: "Front-engine GT"

| | |
|---|---|
| **Role** | Front-engine grand tourer, V12 |
| **Drivetrain** | **60° V12** SOURCED (full geometry given: two offset banks, **40 mm crank radius**, **six shared throws**, **156 mm rods**, **nominal 89 mm bore**), RWD **[ESTIMATE from `snd:"v12"` + GT role]** |
| **Power** | ❓ **≈500 hp [ESTIMATE]** = `300 W/kg × 1,750 kg [EST]` |
| **Torque** | ❓ **≈620 N·m [ESTIMATE]** |
| **Redline** | ❓ **≈7,000 rpm [ESTIMATE]**. Engine geometry SOURCED but no rpm figures anywhere. |
| **Gearing** | `gears: 7` SOURCED; ratios ❓ MISSING |
| **Weight** | ❓ **≈1,750 kg [ESTIMATE]** (heaviest GT after Regalia) |
| **Dimensions** | **4,694 × 2,024 mm** SOURCED (game L/W) |
| **Aero** | `aero 0.22` SOURCED; wing openings lead to the front arches |
| **Special features** | Working animated **V12 cutaway**: at 330° crank, L1 & L6 at TDC, R3 & R4 at BDC; per-bore travel in mm from TDC; hood + both doors animate; luggage/leather saloon; 24 ray-tested paths |
| **Model condition** | **1,462,064 tris** ← **heaviest model in the collection**, 1,841 meshes, 27 materials, **4 wheel roots** ✅, lamps ✅ (`Lamp bucket`, `Brake louver`, `V12 head`), interior ✅ (`Seat piping`, alcantara/hide/instrument materials), anims: `V12 • four revolutions`, `Coachwork • hood and doors` |
| **Handling plan** | SOURCED tag: *"Fast grand tourer, loves to slide"*. `grip 1.30`, `stiff 20`, `travel 0.15`, **lowest `assist 0.52`** of the non-drift cars. Long-nosed front-engine weight bias (`flat [0.809, 0.858]` = earliest braking thresholds) ⇒ power-oversteer on entry, throttle-steer recovery. Deliberately the "big brake, big slide" car. |
| **Sound character** | `v12`: 6 pulses/rev, lo 62 → hi 392 Hz, `[1,.55,.3,.22,.18,.16,.1,.09]`, sub 0.35, noise 0.14, Q 1.2 — smooth, high-frequency-rich, no turbo |
| **Top speed** | `vmax 90 m/s` = **324 km/h** SOURCED (2nd fastest) |

## 5. Sola S-06 II — *Verde Marina*
`05` · `Sola-S06-II-Archive.zip` (+ `Sola-S06-Archive.zip`) · guide: "Open speedster"

| | |
|---|---|
| **Role** | Open-top two-seat speedster, rear flat-six |
| **Drivetrain** | **Rear-mounted flat-six** SOURCED ("rear flat-six concept with six inlet trumpets, horizontal fan, exhaust primaries, gearbox"); RWD |
| **Power** | ❓ **≈295 hp [ESTIMATE]** = `230 W/kg × 1,000 kg [EST]` |
| **Torque** | ❓ **≈300 N·m [ESTIMATE]** |
| **Redline** | ❓ **≈7,500 rpm [ESTIMATE]** |
| **Gearing** | `gears: 6` SOURCED; ratios ❓ MISSING |
| **Weight** | ❓ **≈1,000 kg [ESTIMATE]** |
| **Dimensions** | **4,353 × 1,980 mm** SOURCED (game L/W) |
| **Aero** | `aero 0.16` SOURCED — open car, low downforce; forward grille, bonnet outlets, side inlets, rear louvres all modelled as real openings |
| **Special features** | `Cofano` (deck) opens **64° at frame 53**; `Brezza` wind deflector travels **262 mm at frame 41**; `Turbina` cooling fan = 6 revolutions; 48 local clearance paths; 3 independent GLB clips; coastal "Riviera" fixed backdrop plate |
| **Model condition** | **1,087,452 tris**, 1,495 meshes, 24 materials, **4 wheel roots** ✅, lamps ✅ (`Cofano lamp`, `Sei head`), interior ✅ (`Seat piping`, `Screen rim`), anims: `Rear deck`, `Wind deflector`, `Cooling fan` |
| **Handling plan** | SOURCED tag: *"Open top, easy to place"*. `grip 1.34`, `brake 12.5`, `off 0.18`, `stiff 21`, `travel 0.14`. Mid-low everything — the learner's car and the most predictable. Low `vmax` and low `aero` mean it is left behind on the highway. |
| **Sound character** | `f6`: 3 pulses/rev, lo 52 → hi 300 Hz, `[1,.7,.35,.42,.2,.18,.08,.05]`, sub 0.45, noise 0.22, Q 1.5 — flat-six burble, strong 2nd harmonic |
| **Top speed** | `vmax 78 m/s` = **281 km/h** SOURCED |

## 6. Lumen C-05 II — *Ice Silver / Bordeaux*
`06` · `Lumen-C05-II-Archive.zip` (+ `Lumen-C05-Archive.zip`) · guide: "Pop-up headlights"

| | |
|---|---|
| **Role** | Pop-up-headlight grand tourer, six-cylinder |
| **Drivetrain** | **Inline-6** (node names `I6 head`, `I6 header` SOURCED) — game `snd:"v6"` ⚠️ **CONFLICT** (see below) |
| **Power** | ❓ **≈305 hp [ESTIMATE]** = `225 W/kg × 1,180 kg [EST]` |
| **Torque** | ❓ **≈310 N·m [ESTIMATE]** |
| **Redline** | ❓ **≈7,000 rpm [ESTIMATE]** |
| **Gearing** | `gears: 5` SOURCED (fewest gears of the ICE cars); ratios ❓ MISSING |
| **Weight** | ❓ **≈1,180 kg [ESTIMATE]** |
| **Dimensions** | **4,445 × 1,972 × 1,183 mm**, WB **2,604 mm**, **2,210 mm** across mirrors SOURCED |
| **Aero** | `aero 0.12` SOURCED — the lowest of the road cars apart from Strata |
| **Special features** | **Pop-up lamps `Popup_L/R` rotate 32°**; doors 55° about Z; hood +65°; hatch −57°; `Ignition` sequence = dashboard illumination, **six needle sweeps**, crank pulley, fan; luggage (case, tool roll, carpeted tray) under opening rear glass |
| **Model condition** | **990,556 tris** (README-stated, matches measured 990,556 exactly ✅), 1,390 meshes, 26 materials, **4 wheel roots** ✅, lamps ✅ (`Headlamp well`, `Popup_*`), interior ✅ (`Seat piping`, `Seat embroidery`, `instruments`, `OLED`), anims: `Ignition | lift, sweep and spin` (10 rotation tracks), `Coachwork | hood, doors and glass` (4 tracks) |
| **Handling plan** | SOURCED tag: *"Loose and playful. Drift it"*. **Lowest `grip 1.24`**, lowest `assist 0.50`, `stiff 19`, `travel 0.15`. Purpose-built drift platform; the counterpart to Forma's grip. |
| **Sound character** | game voice `v6`: 3 pulses/rev, lo 50 → hi 270 Hz, `[1,.5,.5,.3,.26,.12,.1,.05]`, sub 0.45, Q 1.2 |
| **Top speed** | `vmax 78 m/s` = **281 km/h** SOURCED |

> ⚠️ **CONFLICT — Lumen engine.** The model's engine nodes are explicitly `I6`
> (inline-six headers) and the `Ignition` clip sweeps **six** needles, but your
> nine-districts table assigns it `snd:"v6"` (V6 voice, `n:3` pulses). I will **use the
> model**: inline-six geometry with the `v6` harmonic table retuned to a 6-in-line
> firing order, and flag the mismatch rather than silently pick one. **Your call.**

## 7. Strata X-03 II — *Dune 07*
`07` · `Strata-X03-II-Archive.zip` (+ `Strata-X03-Archive.zip`) · guide: "Rally raid"

| | |
|---|---|
| **Role** | Two-seat rally-raid / dune racer |
| **Drivetrain** | V6 (nodes `V6 bulkhead`, `V6 header` SOURCED), four-wheel drive **[ESTIMATE — rally-raid + `off: 0.94`]** |
| **Power** | ❓ **≈290 hp [ESTIMATE]** = `220 W/kg × 1,320 kg [EST]` |
| **Torque** | ❓ **≈350 N·m [ESTIMATE]** |
| **Redline** | ❓ **≈6,800 rpm [ESTIMATE]** |
| **Gearing** | `gears: 6` SOURCED; ratios ❓ MISSING |
| **Weight** | ❓ **≈1,320 kg [ESTIMATE]** (long-travel raid car) |
| **Dimensions** | **4,668 × 2,333 × 2,106 mm** (2,336 w/ mirrors), WB **2,920 mm**, track **1,894 mm**, tyres **900 × 334 mm** — SOURCED at Stage height |
| **Aero** | `aero 0.08` SOURCED — effectively none; aerial included in height |
| **Special features** | Air-suspension ride cycle **Stage → Dune +90 mm → Transit −70 mm**; `SprungBody` carries shell/runners/spare/cockpit; per-corner `Upper_*`, `Lower_*`, `Coil_*`; cabin vent angle control; roof lamp housing |
| **Model condition** | **1,018,524 tris**, 1,501 meshes, 24 materials, **4 wheel roots** ✅, lamps ✅ (`Belt tail`, `Lamp mask`, `Roof lamp housing`), interior ✅ (`Console`, `Console switch` ×9, nomex), anims: `Ride height | Dune-Stage-Transit` (49 samples / 37 channels), `Engine access | 68 degrees` | README states 941,992 tris for **GLB validation** — measured I: 941,992 on **X-03**, 1,018,524 on **X-03 II** ⇒ consistent, not a conflict ✅ |
| **Handling plan** | SOURCED tag: *"Keeps its speed off the road"*. **`off: 0.94`** vs ≈0.1–0.2 for every other car ⇒ it is the *only* car that does not lose grip off-road; `stiff 11`, `travel 0.30` (3–4× the others), lowest `vmax 68 m/s`. Slowest on tarmac, unbeatable in the mountain canyon and on gravel/dirt. |
| **Sound character** | `v6` (shared with Lumen) + heavy induction noise and tyre/loam roar; low-frequency rumble from long-travel suspension |
| **Top speed** | `vmax 68 m/s` = **245 km/h** SOURCED |

## 8. Forma P-16 II — *Rame 16 / Works / Classic* 🔋 HYBRID
`08` · `Forma-P16-II-Archive.zip` (+ `Forma-P16-Archive.zip`, which contains the original `.blend`) · guide: "Serviceable track car"

| | |
|---|---|
| **Role** | Endurance prototype / hybrid track car — guide text "Serviceable track car"; Issue 06 |
| **Drivetrain** | **HYBRID V6 SOURCED**: "Front electric drive unit, side battery packs and a V6 with twin rear exhausts" (`drawings.py`, blueprint sheet 05) + "Hybrid V6 hypercar concept" (`README.txt`). Layout = **front e-axle + rear V6 ⇒ 4WD hybrid** SOURCED. Game `snd:"v8"` ⚠️ **CONFLICT** (see below) |
| **Power** | ❓ **≈680 hp [ESTIMATE]** = `330 W/kg × 1,550 kg [EST]` — highest system output in the lineup |
| **Torque** | ❓ **≈700 N·m combined [ESTIMATE]** (electric fill at low rpm + twin-turbo V6) |
| **Redline** | ❓ **≈9,000 rpm [ESTIMATE]** for an endurance V6 turbo |
| **Gearing** | `gears: 7` SOURCED; ratios ❓ MISSING |
| **Weight** | ❓ **≈1,550 kg [ESTIMATE]** (battery + e-axle penalty) |
| **Dimensions** | **5,005 × 2,085 × 1,172 mm**, WB **3,060 mm**, track **1,638 mm F & R**, tyres **Ø700 × 333 mm** — SOURCED from `blueprint/metrics.json` (mesh-measured) |
| **Aero** | **`aero 0.75` SOURCED — the highest by a wide margin.** Dive planes, roof scoop, floor, gills. Overall width **2,092 mm** with dive planes. |
| **Special features** | 20 s service sequence, 18 tracks; clamshells rise 1,013 mm and split 482 mm apart; doors 75.6° about roof-strip axes; centre locks are children of the removable wheels; adjustable glass tint (visual only); **48 illustrated airflow guides** (nose 4 / brake ducts 8 / wheelhouse gills 16 / side coolers 4 / turbo intakes 4 / roof scoop 6 / floor 6) + 12 external; number panels emissive; three liveries **Scarlatto, Polaris, Kintsugi** in Studio (matches the guide) |
| **Model condition** | **853,300 tris**, 1,300 meshes, **40 materials (most in the collection)**, **4 wheel roots** ✅, lamps ✅ (`LED`, `Lamp bed`, `Lamp end return`, `Brake feed`), interior ✅ (`Cockpit liner`, `Console`, `Dash`, `Seat back/bolster/cushion`, `Steering column`), anim: `Forma P16 II - Works service` |
| **Issue-06 note** | Rear lights **redesigned**: twin light pipes + prism vanes + 20-diode rain grid replaced by one continuous ruby blade per tail lens + 3-segment centre rain beacon. Applied by `garage/fix_forma_tail_lights.py` (GLB surgery, scene/animation untouched) — **use the Issue-06 GLB, not Issue-05.** Track corrected 1,636 → **1,638 mm**. |
| **Handling plan** | SOURCED tag: *"Most grip, worst on dirt"*. **`grip 1.62`** and **`brake 17`** are the highest values in the file; `stiff 36`, `travel 0.085` (the flattest), **`off: 0.04`** — it is nearly helpless off-road. Front e-axle torque fill gives it the best traction out of slow corners, `vmax 92` the highest top end. Flagship: fastest on tarmac, punished everywhere else. |
| **Sound character** | Hybrid: electric whine under `ev` profile *plus* combustion. Game voice is `v8`; geometry says V6 ⚠️. Recommendation: **`v6` base (turbo spool, blow-off, backfires) blended with the `ev` whine under throttle**, crossfading as the e-axle takes load. |
| **Top speed** | `vmax 92 m/s` = **331 km/h** SOURCED (fastest) |

> ⚠️ **CONFLICT — Forma engine.** Both READMEs say **hybrid V6** ("Front electric drive
> unit, side battery packs and a V6"), and the blueprint inspection mode is labelled
> `HYBRID V6`. But your game table gives Forma `snd:"v8"` and Vesper — which *is* a
> V8 — also `snd:"v8"`. I will **model it as the hybrid V6 the blueprints describe** and
> keep the `v8` harmonic set as an optional alternate voice. **Your call.**

## 9. Regalia L-08 — *Signature two-tone*
`09` · `Regalia-L08-Archive.zip` · guide: "Four-door Gran Turismo" · **ARCHIVE only** (no II revision)

| | |
|---|---|
| **Role** | Flagship four-door grand tourer / limousine |
| **Drivetrain** | **6.5-litre V12** SOURCED (`README.txt`: "opening bonnet revealing a detailed 6.5-litre V12 engine bay"). 8-speed ⇒ modern automatic; AWD or RWD ❓ ambiguous (game gives no drivetrain flag; `gears: 8`) |
| **Power** | ❓ **≈445 hp [ESTIMATE]** = `270 W/kg × 2,000 kg [EST]` |
| **Torque** | ❓ **≈680 N·m [ESTIMATE]** — big naturally-aspirated V12, broad and flat |
| **Redline** | ❓ **≈6,500 rpm [ESTIMATE]** |
| **Gearing** | `gears: 8` SOURCED (most gears — automatic); ratios ❓ MISSING |
| **Weight** | ❓ **≈2,000 kg [ESTIMATE]** — the heaviest car here |
| **Dimensions** | **5,295 × 2,044 × 1,531 mm**, WB **3,267 mm** SOURCED (`README.txt`; game L = 5.299 ⚠️ 4 mm difference — immaterial, use 5,295) |
| **Aero** | `aero 0.10` SOURCED — saloon, minimal |
| **Special features** | **Coach rear doors hinged at the C-pillar**; opening bonnet; **four-seat interior with reclining rear executive seats, extending footrests, retractable picnic tables and displays**; configurable ambient lighting slider; **three-position air suspension**; passenger cameras for all four seats; X-ray / Mechanical; airflow routes |
| **Model condition** | **618,566 tris**, 243 meshes, 462 nodes, 32 materials, **4 wheel roots** ✅, lamps ✅ (structured names: `Lamp_body_drl_L/R`, `Lamp_body_lensF_*`, `Lamp_led_*`), **interior ✅ best-in-collection** (`Seat_FL/FR/RL/RR`, `Seatback_RL/RR`), glass objects ✅ (`roofglass`, `sunroof`, `windshield`, `backlight`), anims: **`Doors`, `Boot`, `Hood`, `Executive`, `Ride`** (5 clips) |
| **Handling plan** | SOURCED tag: *"Long, soft, hard to upset"*. **`grip 1.16` lowest**, `stiff 13`, `travel 0.18`, **`assist 0.70` highest** (most stability intervention), `off 0.22`, `acc 8.8` lowest. It will not spin — and it will not corner quickly. Highway + long-distance specialist, and the natural "comfort cruise" free-roam car. |
| **Sound character** | `v12`: 6 pulses/rev, lo 62 → hi 392 Hz, sub 0.35, noise 0.14 — refined, low exhaust noise; plus air-suspension whine and coach-door clunk |
| **Top speed** | `vmax 80 m/s` = **288 km/h** SOURCED |

## 10. Tidewater 63 — *teal / ivory works livery* 🚨 NO SPEC DATA
`10` · `Tidewater-63-Archive.zip` · guide: "Oval-track GT racer" · **ARCHIVE only**

| | |
|---|---|
| **Role** | Works oval-track GT racer — SOURCED "Works oval-track GT racer in teal and ivory with copper road wheels" |
| **Drivetrain** | **Carburetted V8** SOURCED in detail: "ribbed block and sump, alloy heads with red rocker covers, intake runners, **carburettor with oval airbox and velocity stack**, distributor with plug wires, tubular headers, collectors and side pipes, front drive with belt and alternator" ⇒ front-engine, **RWD** [ESTIMATE] |
| **Power / Torque / Redline / Gearing / Weight** | ❓❓❓❓❓ **ALL MISSING — and absent from nine-districts.html.** No numeric performance data exists anywhere in your files for this car. |
| **Dimensions** | **4,639 × 2,009 × 1,301 mm**, WB **2,790 mm**, track **1,624 F / 1,636 R**, tyres **Ø650 × 298 mm** — SOURCED (`blueprint/metrics.json`, measured from the shipped mesh) |
| **Aero** | Full roll cage, front splitter, rear wing, twin hood extractors, fender louvres, brake ducts SOURCED. 17 illustrated airflow routes (Grille / Extractors / Brakes / Sides / Floor). No drag/downforce figure ❓ |
| **Special features** | **Fixed bodywork throughout** — README is explicit: *"this is an oval-track racer, so there are no opening doors, hood or decklid and no air suspension."* Modelled radiator (finned core, end tanks, filler cap, spinning fan in shroud, rubber hoses) via Bay camera / Mechanical mode. Six paint finishes. |
| **Model condition** | **166,262 tris ← BY FAR THE LIGHTEST (4.3× fewer than the next)**, 166 meshes, 175 nodes, 29 materials, **11 texture images**, **4 wheel roots** ✅, lamps ✅ (`Headlight_HaloLED_Inner/Outer_L/R`, `Taillight_LEDs_*`, `RainLight_LEDs`, `BrakeDuct_*`), interior ✅ (`Dash_Display`, `Dash_SwitchPanel`, `SteeringWheel_Rim/Spokes/Hub`, `Dashboard`), **no animations ❌** |
| **Handling plan** | ⚠️ Cannot derive from your data — **this is the gap that needs your input.** Provisional direction, **clearly labelled as mine**: left-only oval geometry ⇒ high `grip`, high `stiff`, minimal `travel`, single dominant gear sense, strong `flat` front bias for trail-braking into banked corners. **I will not finalise this car's numbers without you.** |
| **Sound character** | Carburetted V8 with side pipes + velocity stack — the rawest, least-filtered voice in the collection. Derived from the SOURCED engine description, not from any spec sheet. |
| **Top speed** | ❓ MISSING |

## 11. Tamarack 62 — *Tamarack Green* 🚨 NO SPEC DATA
`11` · `Tamarack-62-Archive.zip` · guide: "Fendered oval racer" · **ARCHIVE only**

| | |
|---|---|
| **Role** | Fendered GT racer, racing green and ivory |
| **Drivetrain** | ❓ MISSING — engine description for Tamarack does not appear in its `README.txt` (the Bay/engine text in the guide entry I read belongs to Tidewater's template). No cylinder count sourced. |
| **Power / Torque / Redline / Gearing / Weight** | ❓❓❓❓❓ **ALL MISSING — and absent from nine-districts.html.** |
| **Dimensions** | **4,897 × 2,102 × 1,283 mm**, WB **2,794 mm**, track **1,557 F / 1,583 R**, tyres **Ø705 × 363 mm** — SOURCED (`blueprint/metrics.json`, mesh-measured) |
| **Aero** | Louvred rear-quarter extractor vents SOURCED ("modelled to match each car's bodywork, part of the extractor airflow path"); full roll cage; front splitter. No figures ❓ |
| **Special features** | Bay (9th) camera and Mechanical inspection ghost the bodywork to reveal a modelled engine and **coilover suspension (arms, dampers with chrome rods, coil springs) on every corner**; steering + spinning wheels with fixed calipers; 17 airflow routes; works livery is a tinted texture |
| **Model condition** | **686,920 tris**, **only 157 meshes / 157 nodes**, 29 materials, **15 texture images (most in the collection)**, ⚠️ **no nodes named `Wheel_*`** (different naming convention from the other 10 cars — wheel roots ❓ needs confirming before rigging), lamps ✅ (`Taillight_LED_L/R`, `Brake_Duct_Mesh`, `Brake_Disc_*`), interior ✅ (`Dashboard`, `Seat`, `Seat_Rails`, `Steering_Rim/Spokes/Hub`, `Display_Screen`), **no animations ❌** |
| **Handling plan** | ⚠️ Same gap as Tidewater — **no sourced numbers.** Provisional (mine): fendered + wider/scarcer tyres (Ø705 × 363 vs Tidewater's Ø650 × 298) ⇒ more mechanical grip and a slightly more planted, less nervous platform. |
| **Sound character** | ❓ Unknown engine — **flagged, not invented.** |
| **Top speed** | ❓ MISSING |

---

## Cross-cutting findings

**Count check: 11 cars confirmed.** `00 - Collection Guide.pdf` states *"Eleven cars"* and
lists 01–11; I resolved exactly 11 distinct cars across 17 archives. The extra archives are
revisions, not extra cars — the guide's own footnote: *"Vesper and Vane share an original
archive. Noctis original is Series II."*

**Electric / hybrid confirmed: 2 cars.** `Aeris R-09 II` = BEV twin rear motor;
`Forma P-16 II` = hybrid V6 + front electric drive unit. This matches your expectation
("including electric or hybrid ones"). No other car shows electrification.

**Revision families (use the latest as the game car):**

| Car | Original | Use for the game |
|---|---|---|
| Vesper | `Vesper-RIFT.blend` (inside II archive) | **K-04 II** |
| Vane | shared original archive | **02 II** |
| Aeris | `Aeris-R09-Archive` | **R-09 II** (adds pilot, wing modes, airflow) |
| Noctis | G-12-II (= original per guide) | **G-12 III** (animated V12) |
| Sola | `Sola-S06-Archive` | **S-06 II** ("PROJECT RE:ENGINEER") |
| Lumen | `Lumen-C05-Archive` | **C-05 II** ("IGNITION") |
| Strata | `Strata-X03-Archive` | **X-03 II** (+ engine access clip) |
| Forma | `Forma-P16-Archive` (+ `Original-Source.zip`) | **P-16 II Issue 06** (tail lights + regenerated blueprints) |
| Regalia | (single) | **L-08** |
| Tidewater | (single) | **63** |
| Tamarack | (single) | **62** |

**Model condition summary.** All 11 cars are game-usable: every GLB has normals + UVs,
14–40 PBR materials each, and the ten non-Regalia cars report 0 glTF errors/warnings.
Triangle counts range **166 K (Tidewater) → 1.46 M (Noctis III)** with a median ≈ 870 K.
**All of these exceed real-time open-world budgets at 60 fps**, so the pipeline must
generate LODs (your `nine-districts` prototype already ships per-car LOD meshsets with
`hi` parts and baked hub positions — I will extend that proven approach rather than
invent a new one). 10 of 11 expose four separate wheel roots named `Wheel_FL/FR/RL/RR`;
**Tamarack 62 does not** and needs its wheel hierarchy resolved before rigging.

**Files I could not open:** none. Every archive downloaded, extracted, checksum-verified
and parsed successfully. The 17 `.blend` files were **not** opened — this machine has no
Blender and no display, so all model-condition data above comes from parsing the
authoritative `.glb` exports directly. Where the `.blend` holds studio-only data
(subdivision surfaces, packed textures, lighting collections — stated in several READMEs),
I have noted it as a Phase 2 pipeline dependency rather than treating the GLB as complete.

---

## Open questions for you (Phase 1 approval gate)

1. **Kerb weight** — one number per car turns every `[ESTIMATE]` power/torque figure into
   real data via `power = pow(W/kg) × mass`. Do you have these, or should I keep the
   archetype estimates and mark them in-game as "design-study figures"?
2. **Redline & gear ratios** — absent everywhere. Acceptable if I derive them from
   `vmax`, `acc`, `pow` and the engine type so the curves are self-consistent?
3. **Tidewater 63 & Tamarack 62** — no performance data at all. Options: (a) you supply
   numbers, (b) I derive oval-racer archetypes and label them, (c) they ship as
   free-roam/presence-only cars for Phase 5 and get real stats in Phase 6.
4. **Lumen inline-6 vs `v6` voice** and **Forma V6-hybrid vs `v8` voice** — my default is
   the models/blueprints, overriding the old game table. Confirm or reverse.
5. **Are `nine-districts.html` / `regalia_grand_tour.html` intended as the *baseline* I
   extend, or only as a *data source*?** They are working builds with their own world.
   My plan treats them as a proven reference implementation whose spec tables, physics
   constants, LOD scheme and audio-voice tables I port into the new TypeScript project —
   and never overwrites. Say the word if you'd rather I start clean.
