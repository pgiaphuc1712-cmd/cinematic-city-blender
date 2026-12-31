/**
 * MIDNIGHT CIRCuit — the resolved 11-car roster.
 *
 * Raw driving values are SOURCED (user's prototype / archives). Mass is OUR ESTIMATE,
 * so power, torque and gearing are OUR DERIVATION from it — every derived field carries
 * provenance 'ESTIMATE' and the formula is implemented once, in `resolve()`, and unit
 * tested in `test/specResolution.spec.ts`.
 *
 *   peakPowerKw   = pow[W/kg] * massKg / 1000
 *   peakTorqueNm  = max( 9550 * kW / rpmPeakPower ,                      // power-bound
 *                         acc * mass * wheelR / ratio1st )               // traction-bound
 *   gearing       = geometric, top gear puts redline exactly at vmax
 */

import { G, deriveGearing, gearSpan } from './specTable.ts';
import type { CarSpec, PrototypeSpec } from './specTable.ts';
import type { CarId } from './types.ts';

type Row = {
  id: CarId;
  name: string;
  code: string;
  no: number;
  role: string;
  tag: string;
  family: CarSpec['family'];
  powertrain: CarSpec['powertrain'];
  cylinders: number;
  engineConfig: string;
  aspiration: CarSpec['aspiration'];
  drivetrain: CarSpec['drivetrain'];
  frontTorqueShare: number;
  massKg: number;
  rpmRedline: number;
  rpmIdle: number;
  displacementL: number | null;
  /** N·m from zero rpm (EV/hybrid electric fill); 0 for pure ICE */
  instantTorqueNm: number;
  dims: CarSpec['dims'];
  hubs: CarSpec['hubs'];
  paint: CarSpec['paint'];
  features: string[];
  sound: CarSpec['sound'];
  proto: Omit<PrototypeSpec, 'L' | 'W'> | null;
  /** true when the user's prototype table had NO row for this car, so every driving value
   *  below is OUR archetype. Set on the row itself, never inferred after the fact —
   *  inferring it from `proto !== null` mislabels invented numbers as SOURCED. */
  archetypal?: boolean;
  /** collision box from the user's table, kept separate from blueprint dims */
  box: { L: number; W: number };
  notes: string[];
};

const ROWS: Row[] = [
  {
    id: 'vesper', name: 'Vesper', code: 'K–04 II', no: 1,
    role: 'Active aero and twin turbo concept', tag: 'Even everywhere, very quick',
    family: 'sports', powertrain: 'ice', cylinders: 8, engineConfig: '90° V8, mid-engine',
    aspiration: 'twin-turbo', drivetrain: 'rwd', frontTorqueShare: 0,
    massKg: 1430, rpmRedline: 8000, rpmIdle: 850, displacementL: 4.0, instantTorqueNm: 0,
    dims: { lengthMm: 4800, widthMm: 2040, heightMm: 1120, wheelbaseMm: 2880, trackFrontMm: 1638, trackRearMm: 1652, tyreDiaMm: 712, tyreWidMm: 300 },
    hubs: { F: [0.819, 0.356, 1.44], R: [0.826, 0.376, -1.44] },
    paint: [['RIFT Race', [0.09, 0.02, 0.45]], ['Ion Blue', [0.03, 0.1, 0.4]], ['Lime', [0.5, 0.78, 0.02]], ['Graphite', [0.045, 0.05, 0.055]], ['Silver', [0.46, 0.48, 0.5]]],
    features: ['Active rear wing: Speed 0 mm/0°, Track 82 mm/10°, Airbrake 143 mm/43°', 'Rear clamshell opens 62°', 'Wing LEDs keyed to flap state'],
    sound: { voice: 'v8', character: 'Flat-plane cross-flow V8, two turbos, mid-engine bark', extras: ['turbo spool', 'blow-off', 'backfire on lift-off'] },
    proto: { vmax: 88, acc: 11.2, pow: 300, grip: 1.42, aero: 0.38, brake: 13.5, off: 0.12, stiff: 26, travel: 0.13, gears: 7, snd: 'v8', assist: 0.62, flat: [0.839, 0.893] },
    box: { L: 4.78, W: 2.014 },
    notes: ['Width across body; 2,124 mm across mirrors (SOURCED).', '832,440 export triangles (SOURCED, matches measured GLB).'],
  },
  {
    id: 'vane', name: 'Vane', code: '02 II', no: 2,
    role: 'Pit-service racer, KAIRO #02', tag: 'Short, light, bites into corners',
    family: 'sports', powertrain: 'ice', cylinders: 4, engineConfig: 'Inline-4, front-mid',
    aspiration: 'turbo', drivetrain: 'rwd', frontTorqueShare: 0,
    massKg: 1050, rpmRedline: 8800, rpmIdle: 950, displacementL: 2.0, instantTorqueNm: 0,
    dims: { lengthMm: 4320, widthMm: 1920, heightMm: 1180, wheelbaseMm: 2680, trackFrontMm: 1620, trackRearMm: 1612, tyreDiaMm: 688, tyreWidMm: 280 },
    hubs: { F: [0.81, 0.344, 1.34], R: [0.806, 0.344, -1.34] },
    paint: [['Kairo Orange', [0.86, 0.27, 0.03]], ['Violet', [0.3, 0.05, 0.5]], ['Citrus', [0.8, 0.75, 0.05]], ['Chalk', [0.85, 0.85, 0.8]]],
    features: ['14 s pit service: jacks 184 mm, shell +1,295 mm, wheels slide out 712 mm', 'Centre-lock roots animate separately', 'Racing shell lifts as one piece'],
    sound: { voice: 'i4', character: 'High-revving short-stroke four with a big single turbo', extras: ['turbo spool', 'blow-off', 'gear whine'] },
    proto: { vmax: 80, acc: 10.6, pow: 250, grip: 1.46, aero: 0.34, brake: 14, off: 0.16, stiff: 27, travel: 0.13, gears: 6, snd: 'i4', assist: 0.66, flat: [0.878, 0.913] },
    box: { L: 4.32, W: 1.92 },
    notes: ['Shares an original archive with Vesper (SOURCED, Collection Guide).'],
  },
  {
    id: 'aeris', name: 'Aeris', code: 'R–09 II', no: 3,
    role: 'Single-seat electric track study', tag: 'Electric. No gears, instant shove',
    family: 'hyper', powertrain: 'bev', cylinders: 0, engineConfig: 'Twin rear motors, single-speed',
    aspiration: 'none', drivetrain: 'rwd', frontTorqueShare: 0,
    massKg: 1150, rpmRedline: 18000, rpmIdle: 0, displacementL: null, instantTorqueNm: 720,
    dims: { lengthMm: 5000, widthMm: 2080, heightMm: 1084, wheelbaseMm: 2960, trackFrontMm: 1708, trackRearMm: 1696, tyreDiaMm: 700, tyreWidMm: 320 },
    hubs: { F: [0.854, 0.35, 1.48], R: [0.848, 0.363, -1.48] },
    paint: [['Solar 09', [0.9, 0.35, 0.02]], ['Tide', [0.05, 0.5, 0.6]], ['Orchid', [0.5, 0.05, 0.45]], ['Papaya Satin', [0.95, 0.45, 0.1]]],
    features: ['Canopy opens 57° at frame 49 (separate object "Bubble")', 'ApexWing: Track 105 mm/12°, Airbrake 208 mm/47°', 'SteeringRoot yoke pivot', 'Chassis view isolates the twin rear motors'],
    sound: { voice: 'ev', character: 'Twin-motor reduction whine 70 Hz → 1.25 kHz, no exhaust', extras: ['inverter whine', 'tyre and wind dominant', 'regen onset tone'] },
    proto: { vmax: 84, acc: 14, pow: 280, grip: 1.52, aero: 0.55, brake: 16, off: 0.1, stiff: 32, travel: 0.1, gears: 1, snd: 'ev', assist: 0.6, flat: [0.881, 0.924] },
    box: { L: 5, W: 2.08 },
    notes: ['Width is across the rear wheel pods (SOURCED).', 'ELECTRIC — one of the two the brief expects.'],
  },
  {
    id: 'noctis', name: 'Noctis', code: 'G–12 III', no: 4,
    role: 'Front-engine GT', tag: 'Fast grand tourer, loves to slide',
    family: 'gt', powertrain: 'ice', cylinders: 12, engineConfig: '60° V12, front-mid',
    aspiration: 'none', drivetrain: 'rwd', frontTorqueShare: 0,
    massKg: 1750, rpmRedline: 8200, rpmIdle: 700, displacementL: 5.97, instantTorqueNm: 0,
    dims: { lengthMm: 4694, widthMm: 2024, heightMm: 1200, wheelbaseMm: 2860, trackFrontMm: 1672, trackRearMm: 1668, tyreDiaMm: 708, tyreWidMm: 300 },
    hubs: { F: [0.836, 0.354, 1.43], R: [0.834, 0.369, -1.43] },
    paint: [['Oxblood', [0.15, 0.003, 0.024]], ['Midnight', [0.008, 0.016, 0.055]], ['Champagne', [0.42, 0.29, 0.15]], ['Black', [0.008, 0.008, 0.01]]],
    features: ['Animated V12: 40 mm crank radius, six shared throws, 156 mm rods, 89 mm bore', 'L1/L6 at TDC and R3/R4 at BDC at 330°', 'Hood + both doors animate', 'Wing openings feed the front arches'],
    sound: { voice: 'v12', character: 'Natural-aspirated 6.0 L V12, saw-tooth induction roar', extras: ['induction howl', 'crackle on overrun'] },
    proto: { vmax: 90, acc: 9.8, pow: 300, grip: 1.3, aero: 0.22, brake: 12.5, off: 0.14, stiff: 20, travel: 0.15, gears: 7, snd: 'v12', assist: 0.52, flat: [0.809, 0.858] },
    box: { L: 4.694, W: 2.024 },
    notes: ['Displacement 5.97 L is DERIVED from sourced bore/stroke: 12 × π/4 × 89² × 80 mm.'],
  },
  {
    id: 'sola', name: 'Sola', code: 'S–06 II', no: 5,
    role: 'Open speedster, rear flat-six', tag: 'Open top, easy to place',
    family: 'speedster', powertrain: 'ice', cylinders: 6, engineConfig: 'Flat-6, rear-mounted',
    aspiration: 'none', drivetrain: 'rwd', frontTorqueShare: 0,
    massKg: 1000, rpmRedline: 8000, rpmIdle: 900, displacementL: 4.0, instantTorqueNm: 0,
    dims: { lengthMm: 4353, widthMm: 1980, heightMm: 1150, wheelbaseMm: 2630, trackFrontMm: 1592, trackRearMm: 1616, tyreDiaMm: 682, tyreWidMm: 280 },
    hubs: { F: [0.796, 0.341, 1.315], R: [0.808, 0.356, -1.315] },
    paint: [['Verde Marina', [0.006, 0.142, 0.094]], ['Coral', [0.62, 0.1, 0.05]], ['Cream', [0.74, 0.62, 0.42]], ['Azure', [0.03, 0.2, 0.42]]],
    features: ['Cofano (rear deck) opens 64° at frame 53', 'Brezza wind deflector travels 262 mm', 'Turbina cooling fan: six revolutions', 'Six inlet trumpets, horizontal fan, modelled gearbox'],
    sound: { voice: 'f6', character: 'Air-cooled flat-six burble, heavy 2nd harmonic', extras: ['fan whir', 'trumpet induction'] },
    proto: { vmax: 78, acc: 9.6, pow: 230, grip: 1.34, aero: 0.16, brake: 12.5, off: 0.18, stiff: 21, travel: 0.14, gears: 6, snd: 'f6', assist: 0.6, flat: [0.865, 0.907] },
    box: { L: 4.353, W: 1.98 },
    notes: ['Three independent GLB animation clips (SOURCED).'],
  },
  {
    id: 'lumen', name: 'Lumen', code: 'C–05 II', no: 6,
    role: 'Pop-up headlight GT', tag: 'Loose and playful. Drift it',
    family: 'gt', powertrain: 'ice', cylinders: 6, engineConfig: 'Inline-6, front',
    aspiration: 'turbo', drivetrain: 'rwd', frontTorqueShare: 0,
    massKg: 1180, rpmRedline: 7600, rpmIdle: 800, displacementL: 3.0, instantTorqueNm: 0,
    dims: { lengthMm: 4445, widthMm: 1972, heightMm: 1183, wheelbaseMm: 2604, trackFrontMm: 1606, trackRearMm: 1624, tyreDiaMm: 670, tyreWidMm: 270 },
    hubs: { F: [0.803, 0.335, 1.302], R: [0.812, 0.348, -1.302] },
    paint: [['Ice Silver', [0.47, 0.56, 0.64]], ['Hot Pink', [0.72, 0.03, 0.24]], ['Cyan', [0.03, 0.42, 0.58]], ['Bordeaux', [0.3, 0.02, 0.08]], ['Black', [0.01, 0.01, 0.014]]],
    features: ['Popup_L/R rotate 32°', 'Doors 55° about Z, hood +65°, hatch −57°', 'Ignition: six needle sweeps, crank pulley, fan', 'Luggage tray under opening rear glass'],
    sound: { voice: 'v6', character: 'Turbo inline-six, lumpy idle, lift-off whoosh', extras: ['turbo spool', 'blow-off', 'six-needle idle wobble'] },
    proto: { vmax: 78, acc: 9.4, pow: 225, grip: 1.24, aero: 0.12, brake: 12, off: 0.16, stiff: 19, travel: 0.15, gears: 5, snd: 'v6', assist: 0.5, flat: [0.854, 0.897] },
    box: { L: 4.445, W: 1.972 },
    notes: ['⚠ CONFLICT RESOLVED PER USER: model is an inline-6 (nodes "I6 head/header", six needle sweeps) — geometry and firing order follow the MODEL; the prototype table\'s "v6" voice is retuned to a 6-in-line order.', '990,556 triangles (SOURCED, matches measured GLB exactly).'],
  },
  {
    id: 'strata', name: 'Strata', code: 'X–03 II', no: 7,
    role: 'Two-seat rally-raid, Dune Series', tag: 'Keeps its speed off the road',
    family: 'raid', powertrain: 'ice', cylinders: 6, engineConfig: 'V6, front-mid',
    aspiration: 'turbo', drivetrain: 'awd', frontTorqueShare: 0.4,
    massKg: 1320, rpmRedline: 6800, rpmIdle: 900, displacementL: 3.5, instantTorqueNm: 0,
    dims: { lengthMm: 4668, widthMm: 2333, heightMm: 2106, wheelbaseMm: 2920, trackFrontMm: 1894, trackRearMm: 1894, tyreDiaMm: 900, tyreWidMm: 334 },
    hubs: { F: [0.947, 0.45, 1.46], R: [0.947, 0.45, -1.46] },
    paint: [['Dune Ivory', [0.78, 0.7, 0.55]], ['Dune 07', [0.9, 0.5, 0.12]], ['Forest', [0.06, 0.2, 0.12]], ['Ultraviolet', [0.16, 0.02, 0.62]]],
    features: ['Air suspension: Stage → Dune +90 mm → Transit −70 mm', 'SprungBody carries shell, runners, spare, cockpit', 'Per-corner Upper_*/Lower_*/Coil_* links', 'Nominal 900 × 334 tyres'],
    sound: { voice: 'v6', character: 'Rally-raid V6 with open exhaust and big turbo', extras: ['turbo spool', 'blow-off', 'loam and gravel spray noise'] },
    proto: { vmax: 68, acc: 9.6, pow: 220, grip: 1.22, aero: 0.08, brake: 12, off: 0.94, stiff: 11, travel: 0.3, gears: 6, snd: 'v6', assist: 0.62, flat: [0.931, 0.971] },
    box: { L: 4.668, W: 2.18 },
    notes: ['`off: 0.94` is the defining number: it keeps 94% of grip off-road where every other car keeps 4–22%.', 'Height includes the aerial; 2,336 mm across mirrors (SOURCED).'],
  },
  {
    id: 'forma', name: 'Forma', code: 'P–16 II', no: 8,
    role: 'Hybrid V6 endurance prototype', tag: 'Most grip, worst on dirt',
    family: 'hyper', powertrain: 'hybrid', cylinders: 6, engineConfig: 'Twin-turbo V6, mid + front e-axle',
    aspiration: 'twin-turbo', drivetrain: 'awd', frontTorqueShare: 0.3,
    massKg: 1550, rpmRedline: 9200, rpmIdle: 1100, displacementL: 3.0, instantTorqueNm: 250,
    dims: { lengthMm: 5005, widthMm: 2085, heightMm: 1172, wheelbaseMm: 3060, trackFrontMm: 1638, trackRearMm: 1638, tyreDiaMm: 700, tyreWidMm: 333 },
    hubs: { F: [0.818, 0.35, 1.53], R: [0.818, 0.35, -1.53] },
    paint: [['Rame 16', [0.85, 0.14, 0.1]], ['Scarlatto', [0.7, 0.03, 0.06]], ['Polaris', [0.05, 0.15, 0.4]], ['Kintsugi', [0.12, 0.1, 0.08]], ['Works', [0.8, 0.75, 0.6]]],
    features: ['Front electric drive unit + side battery packs + V6 (SOURCED)', '20 s service sequence, 18 tracks; clamshells +1,013 mm and split 482 mm', 'Doors 75.6° about roof-strip axes', 'Dive planes, roof scoop, floor, gills', 'Emissive number panels'],
    sound: { voice: 'v6', character: 'Endurance twin-turbo V6 at 9,200 rpm with an electric fill under it', extras: ['turbo spool', 'blow-off', 'e-axle whine rising with throttle', 'backfire'] },
    proto: { vmax: 92, acc: 11.8, pow: 330, grip: 1.62, aero: 0.75, brake: 17, off: 0.04, stiff: 36, travel: 0.085, gears: 7, snd: 'v8', assist: 0.62, flat: [0.849, 0.897] },
    box: { L: 5.005, W: 2.085 },
    notes: ['⚠ CONFLICT RESOLVED PER USER: blueprints and READMEs say HYBRID V6, the prototype table says snd:"v8" — we follow the blueprints.', 'Track 1,638 mm corrected from 1,636 in Issue 06 (SOURCED, mesh-measured).', 'HYBRID — the second car the brief expects.', 'Use the Issue-06 GLB: continuous ruby tail blade replaces the 20-diode rain grid.'],
  },
  {
    id: 'regalia', name: 'Regalia', code: 'L–08', no: 9,
    role: 'Four-door Gran Turismo flagship', tag: 'Long, soft, hard to upset',
    family: 'saloon', powertrain: 'ice', cylinders: 12, engineConfig: '65° V12, front',
    aspiration: 'none', drivetrain: 'awd', frontTorqueShare: 0.35,
    massKg: 2000, rpmRedline: 6500, rpmIdle: 650, displacementL: 6.5, instantTorqueNm: 0,
    dims: { lengthMm: 5295, widthMm: 2044, heightMm: 1531, wheelbaseMm: 3267, trackFrontMm: 1723, trackRearMm: 1723, tyreDiaMm: 744, tyreWidMm: 290 },
    hubs: { F: [0.86138, 0.37219, 1.63339], R: [0.86138, 0.37219, -1.63339] },
    paint: [['Signature Two-tone', [0.012, 0.075, 0.078]], ['Teal', [0.012, 0.075, 0.078]], ['Burgundy', [0.1, 0.006, 0.014]], ['Ink', [0.01, 0.014, 0.026]], ['Pearl', [0.62, 0.58, 0.5]]],
    features: ['Coach rear doors hinged at the C-pillar', '6.5-litre V12 engine bay under an opening bonnet', 'Reclining rear executive seats, extending footrests, retractable picnic tables, displays', 'Configurable ambient lighting', 'Three-position air suspension', 'Passenger cameras for all four seats'],
    sound: { voice: 'v12', character: 'Silent-cruising 6.5 L V12, deep and unhurried', extras: ['air-suspension compressor whine', 'coach-door clunk', 'seat servo'] },
    proto: { vmax: 80, acc: 8.8, pow: 270, grip: 1.16, aero: 0.1, brake: 11.5, off: 0.22, stiff: 13, travel: 0.18, gears: 8, snd: 'v12', assist: 0.7, flat: [0.868, 0.917] },
    box: { L: 5.299, W: 2.044 },
    notes: ['Displacement 6.5 L SOURCED from README. ⚠ Prototype length 5.299 m vs README 5.295 m — we use 5,295 mm (mesh-measured) and note the 4 mm difference.'],
  },
  {
    id: 'tidewater', name: 'Tidewater', code: '63', no: 10,
    role: 'Oval-track GT racer', tag: 'Flat out, left foot down',
    family: 'oval', powertrain: 'ice', cylinders: 8, engineConfig: 'OHV V8, front, carburetted',
    aspiration: 'none', drivetrain: 'rwd', frontTorqueShare: 0,
    massKg: 1280, rpmRedline: 6600, rpmIdle: 850, displacementL: 5.0, instantTorqueNm: 0,
    dims: { lengthMm: 4639, widthMm: 2009, heightMm: 1301, wheelbaseMm: 2790, trackFrontMm: 1624, trackRearMm: 1636, tyreDiaMm: 650, tyreWidMm: 298 },
    hubs: { F: [0.812, 0.325, 1.395], R: [0.818, 0.325, -1.395] },
    paint: [['Tidewater Teal', [0.01, 0.35, 0.4]], ['Ivory', [0.85, 0.82, 0.72]], ['Copper Trim', [0.55, 0.3, 0.12]], ['Works Black', [0.02, 0.02, 0.025]]],
    features: ['Full roll cage, front splitter, rear wing, twin hood extractors, fender louvres, brake ducts', 'FIXED bodywork: no opening doors, hood or decklid and no air suspension (SOURCED)', 'Modelled carburettor with oval airbox and velocity stack, distributor with plug wires, tubular headers and side pipes', 'Modelled radiator with finned core, end tanks, filler cap and spinning fan', 'Copper road wheels'],
    sound: { voice: 'v8', character: 'Carburetted big-block V8 with side pipes — the rawest voice in the roster', extras: ['carb glug on lift-off', 'velocity-stack intake', 'solid-lifter cam clatter'] },
    proto: null,
    archetypal: true,
    box: { L: 4.639, W: 2.009 },
    notes: ['❗ NO PERFORMANCE DATA in any of the 17 archives. All of vmax 78 / acc 9.9 / pow 210 / grip 1.30 / aero 0.30 / brake 13 / off 0.20 / stiff 22 / travel 0.12 / gears 4 / assist 0.6 are OUR OVAL-RACER ARCHETYPE, approved by the user, and labelled as such in-game.', 'Dimensions SOURCED and mesh-measured from blueprints/metrics.json.', 'Model is 166,262 triangles — 4.3× lighter than the next car, no animation clips.'],
  },
  {
    id: 'tamarack', name: 'Tamarack', code: '62', no: 11,
    role: 'Fendered oval racer', tag: 'Wide rubber, patient lines',
    family: 'oval', powertrain: 'ice', cylinders: 8, engineConfig: 'OHV V8, front, carburetted (ESTIMATE)',
    aspiration: 'none', drivetrain: 'rwd', frontTorqueShare: 0,
    massKg: 1310, rpmRedline: 6800, rpmIdle: 850, displacementL: 5.0, instantTorqueNm: 0,
    dims: { lengthMm: 4897, widthMm: 2102, heightMm: 1283, wheelbaseMm: 2794, trackFrontMm: 1557, trackRearMm: 1583, tyreDiaMm: 705, tyreWidMm: 363 },
    hubs: { F: [0.7785, 0.3525, 1.397], R: [0.7915, 0.3525, -1.397] },
    paint: [['Tamarack Green', [0.02, 0.16, 0.08]], ['Ivory', [0.85, 0.82, 0.72]], ['Racing Black', [0.03, 0.03, 0.035]], ['Bronze', [0.45, 0.28, 0.12]]],
    features: ['Fendered wheels (covered, unlike Tidewater)', 'Louvred rear-quarter extractor vents', 'Full roll cage, front splitter', 'Modelled coilover suspension: arms, dampers with chrome rods, coil springs, every corner', 'Modelled radiator and V8 revealed by the Bay camera / Mechanical mode'],
    sound: { voice: 'v8', character: 'Fendered V8 — same family as Tidewater but muffled by the covered wheels and body', extras: ['carb glug', 'tyre roar from the wider rubber'] },
    proto: null,
    archetypal: true,
    box: { L: 4.897, W: 2.102 },
    notes: ['❗ NO PERFORMANCE DATA in any archive. All driving values are OUR ARCHETYPE, approved by the user, labelled in-game.', '⚠ Engine family NOT stated in its README — we assume the sibling oval V8 and flag it.', '⚠ Its GLB has NO nodes named Wheel_* (different naming convention) — wheel hierarchy must be resolved before rigging.', 'Widest tyres in the roster: Ø705 × 363.'],
  },
];

function resolve(r: Row): CarSpec {
  const wheelR = (r.dims.tyreDiaMm / 2000) * 0.97; // dynamic radius slightly under static
  /** the single gate for SOURCED vs ESTIMATE on every driving value — read before the
   *  archetype fallback is applied, and mirrored onto the spec as `sourced` */
  const sourced = r.proto !== null && !r.archetypal;
  const p = r.proto ?? archetypeProto(r);
  const mass = r.massKg;
  const specific = p.pow;
  const peakPowerKw = (specific * mass) / 1000;
  const rpmPeak = Math.round(r.rpmRedline * (r.powertrain === 'bev' ? 0.62 : 0.86));
  // the rally raid car runs a wider-ratio box (taller top, shorter first) by design
  const gearing = deriveGearing(
    p.vmax, r.rpmRedline, wheelR, p.gears,
    r.family === 'raid' ? gearSpan(p.gears) * 1.15 : undefined,
  );
  const powerBound = (9550 * peakPowerKw) / rpmPeak;
  const tractionBound = (p.acc * mass * wheelR) / gearing.ratios[0];
  const peakTorqueNm = Math.round(Math.max(powerBound, tractionBound));
  // a BEV has no torque curve to fill: its peak torque IS its zero-rpm torque. Deriving it
  // keeps the garage figure and the curve identical instead of authoring two numbers that
  // can disagree by rounding.
  const instantTorqueNm = r.powertrain === 'bev' ? peakTorqueNm : r.instantTorqueNm;

  return {
    id: r.id,
    name: r.name,
    code: r.code,
    collectionNo: r.no,
    role: r.role,
    tag: r.tag,
    family: r.family,
    powertrain: r.powertrain,
    cylinders: r.cylinders,
    engineConfig: r.engineConfig,
    aspiration: r.aspiration,
    drivetrain: r.drivetrain,
    frontTorqueShare: r.frontTorqueShare,
    dims: r.dims,
    hubs: r.hubs,
    paint: r.paint,
    features: r.features,
    sound: r.sound,
    proto: { ...p, L: r.box.L, W: r.box.W } as PrototypeSpec,
    /** true when every driving value came from the user's own prototype table */
    sourced,
    power: {
      massKg: mass,
      peakPowerKw: Math.round(peakPowerKw),
      peakPowerBhp: Math.round(peakPowerKw * 1.359621),
      peakTorqueNm,
      rpmPeakPower: rpmPeak,
      rpmRedline: r.rpmRedline,
      rpmIdle: r.rpmIdle,
      instantTorqueNm,
      displacementL: r.displacementL,
    },
    // ratios stay full precision: the physics reads them, and the exact "redline in top
    // gear == vmax" identity is asserted in test/gearing.spec.ts. Screens format on display.
    gearing: {
      ratios: gearing.ratios,
      first: gearing.first,
      top: gearing.top,
      finalDrive: gearing.finalDrive,
      wheelRadiusM: wheelR,
    },
    provenance: {
      dimensions: 'SOURCED',
      wheels: 'SOURCED',
      materials: 'SOURCED',
      features: 'SOURCED',
      vmax: sourced ? 'SOURCED' : 'ESTIMATE',
      acc: sourced ? 'SOURCED' : 'ESTIMATE',
      gearing: sourced ? 'SOURCED' : 'ESTIMATE',
      voice: sourced ? 'SOURCED' : 'ESTIMATE',
      massKg: 'ESTIMATE',
      peakPowerKw: 'ESTIMATE',
      peakTorqueNm: 'ESTIMATE',
      rpmRedline: 'ESTIMATE',
      displacementL: r.displacementL !== null && r.id === 'regalia' ? 'SOURCED' : r.id === 'noctis' ? 'ESTIMATE' : 'ESTIMATE',
    },
    notes: r.notes,
  };
}

/**
 * Archetype driving rows for the cars the user's prototype table does not cover
 * (Tidewater, Tamarack). Approved by the user in Phase 1 ("pls set the car spec by
 * yourself"), and labelled ESTIMATE through `Row.archetypal` — never presented as sourced.
 * Values bracketed from the nine cars that DO have a row (car_spec/nine_districts_cars.raw.js).
 */
function archetypeProto(r: Row): Omit<PrototypeSpec, 'L' | 'W'> {
  if (r.id === 'tamarack') {
    // flat-track oval study: most grip of the non-hypers, lowest top speed after Strata
    return { vmax: 79, acc: 10.1, pow: 215, grip: 1.36, aero: 0.36, brake: 13.5, off: 0.2,
      stiff: 23, travel: 0.12, gears: 4, snd: 'v8', assist: 0.6, flat: [0.9, 0.95] };
  }
  // Tidewater: endurance road-going GT, sits between Lumen and Vane
  return { vmax: 78, acc: 9.9, pow: 210, grip: 1.3, aero: 0.3, brake: 13, off: 0.2,
    stiff: 22, travel: 0.12, gears: 4, snd: 'v8', assist: 0.58, flat: [0.9, 0.95] };
}

export const CARS: Record<CarId, CarSpec> = Object.fromEntries(
  ROWS.map((r) => [r.id, resolve(r)]),
) as Record<CarId, CarSpec>;

export const CAR_IDS = ROWS.map((r) => r.id) as CarId[];
export const CAR = (id: CarId) => CARS[id];
export { G };
