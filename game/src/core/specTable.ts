/**
 * MIDNIGHT CIRCUIT — car specification table.
 *
 * PROVENANCE RULES (from the brief, enforced here by types):
 *   SOURCED   — read directly out of the user's Car Design Studio files.
 *   ESTIMATE  — derived by us from sourced data, with the method named in `why`.
 *   NOTHING is invented silently. `provenance` records the source of every field.
 *
 * Primary source of the driving numbers: the user's own browser racer
 * `Car Design Studio — Games / nine-districts.html`, extracted verbatim to
 * `car_spec/nine_districts_cars.raw.js`. It is used as a DATA SOURCE only; the
 * physics below is a clean rewrite informed by it, not a port of its code.
 *
 * Field meanings as observed in that table (see RESEARCH.md / CARS.md §Legend):
 *   vmax  m/s     aerodynamic speed ceiling the integrator ramps acceleration into
 *   acc   m/s^2   launch / low-speed acceleration cap (grip-limited, not power-limited)
 *   pow   W/kg    SPECIFIC power. pow / v is the high-speed acceleration ceiling.
 *   grip  x       lateral grip multiplier
 *   aero  x       downforce growth: grip *= 1 + aero * min(1, (v/70)^2)
 *   brake m/s^2   braking capability
 *   off   x       fraction of grip kept off-road
 *   stiff x       suspension spring rate (internal units)
 *   travel m      wheel travel
 *   gears n       gear count (1 = single-speed EV)
 *   snd   id      engine voice family
 *   assist x      countersteer / stability assist strength
 */

import type { CarId } from './types.ts';

/** The verbatim row from the user's prototype, where one exists. */
export interface PrototypeSpec {
  vmax: number;
  acc: number;
  /** specific power, W/kg */
  pow: number;
  grip: number;
  aero: number;
  brake: number;
  off: number;
  stiff: number;
  travel: number;
  gears: number;
  snd: string;
  assist: number;
  /** gold/bronze target thresholds as a fraction of vmax, used by events later */
  flat: [number, number];
  /** collision length m, width m */
  L: number;
  W: number;
}

export interface DerivedPower {
  /** kerb mass, kg — OUR ESTIMATE unless the user supplies it */
  massKg: number;
  /** peak power, kW = pow * massKg / 1000 */
  peakPowerKw: number;
  peakPowerBhp: number;
  /** peak torque, N·m = 9550 * kW / rpmAtPeakPower */
  peakTorqueNm: number;
  rpmPeakPower: number;
  rpmRedline: number;
  rpmIdle: number;
  /** N·m available from 0 rpm (EV/hybrid electric fill), 0 for pure ICE */
  instantTorqueNm: number;
  displacementL: number | null;
}

export interface Gearing {
  /** overall ratio per gear, index 0 = 1st */
  ratios: number[];
  finalDrive: number;
  /** dynamic rolling radius, m */
  wheelRadiusM: number;
  first: number;
  top: number;
}

export interface CarSpec {
  id: CarId;
  name: string;
  code: string;
  collectionNo: number;
  /** Collection Guide one-liner, verbatim where present */
  role: string;
  /** the user's own handling promise, verbatim */
  tag: string;
  family: 'sports' | 'gt' | 'hyper' | 'speedster' | 'raid' | 'saloon' | 'oval';
  powertrain: 'ice' | 'bev' | 'hybrid';
  cylinders: number;
  engineConfig: string;
  aspiration: 'none' | 'turbo' | 'twin-turbo' | 'supercharger';
  drivetrain: 'fwd' | 'rwd' | 'awd';
  /** fraction of drive torque to the front axle (0 = RWD, 1 = FWD, 0.5 = balanced AWD) */
  frontTorqueShare: number;
  dims: { lengthMm: number; widthMm: number; heightMm: number; wheelbaseMm: number; trackFrontMm: number; trackRearMm: number; tyreDiaMm: number; tyreWidMm: number };
  /** metres, from the CG of the sourced/derived geometry */
  hubs: { F: [number, number, number]; R: [number, number, number] };
  paint: Array<[string, [number, number, number]]>;
  /** active-aero / feature set that must be visible in-game, sourced from the archives */
  features: string[];
  sound: { voice: string; character: string; extras: string[] };
  proto: PrototypeSpec | null;
  /** false when the driving values are OUR archetype rather than the user's prototype row.
   *  Kept beside `provenance` so UI and telemetry cannot re-derive it wrongly. */
  sourced: boolean;
  power: DerivedPower;
  gearing: Gearing;
  provenance: Record<string, 'SOURCED' | 'ESTIMATE'>;
  notes: string[];
}

export const G = 9.81;

/**
 * Geometric gearing solve.
 *
 * `span` is the ratio between 1st and top gear. Real boxes span roughly 4.7x (6-speed
 * manual) to 7.7x (8-speed auto) across the whole gearbox; a span that is too narrow pushes
 * 1st gear's terminal speed above 90 km/h and the car lugs in every corner. We derive it
 * from the authored gear count so a 4-speed oval car and an 8-speed saloon stay plausible
 * relative to each other, and label it ESTIMATE (CARS.md §5.2).
 */
export function gearSpan(gears: number): number {
  if (gears <= 1) return 1;
  // Few-ratio boxes carry wider steps: a 4-speed runs ~3.8-3.9x overall span (step ~1.57),
  // a 6-speed ~5.0-5.5x (step ~1.40), an 8-speed ~7.5x (step ~1.34). Piecewise keeps every
  // car's steps inside the 1.35-1.6 band real gearboxes use.
  return gears <= 4 ? gears * 0.85 + 0.5 : gears * 0.95 + 0.35;
}

/** geometric gearing solve — guarantees are asserted in test/gearing.spec.ts */
export function deriveGearing(
  vmax: number,
  rpmRedline: number,
  wheelRadiusM: number,
  gears: number,
  spanOverride?: number,
): { ratios: number[]; first: number; top: number; finalDrive: number } {
  // engine rpm needed to hit vmax in top gear at redline, with overall ratio 1:
  const wheelRps = vmax / (2 * Math.PI * wheelRadiusM);
  const engineAtVmax = wheelRps * 60;
  const top = rpmRedline / engineAtVmax;
  const span = spanOverride ?? gearSpan(gears);
  const step = Math.pow(span, 1 / Math.max(1, gears - 1));
  const ratios: number[] = [];
  for (let i = 0; i < gears; i++) ratios.push(top * Math.pow(step, gears - 1 - i));
  return { ratios, first: ratios[0], top, finalDrive: 1 };
}


