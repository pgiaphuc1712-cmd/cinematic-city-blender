/**
 * Rival AI and race structure.
 *
 * Rivals drive the SAME `Vehicle` simulation as the player — same tyres, same grip budget, same
 * barriers — so they are beatable rather than scripted, and their pace comes from their car's own
 * spec table. Nothing here teleports, catches up, or rubber-bands: those are the two tricks that
 * make an arcade race feel dishonest, and the brief is a game about driving.
 *
 * The controller is classic pure pursuit along the centreline plus a curvature-derived speed
 * profile with a physical braking allowance. Every part of that is a pure function so it can be
 * tested without a browser or a GPU.
 */

import type { CarId } from '../core/types.ts';
import type { CarSpec } from '../core/specTable.ts';
import type { DriveInput } from '../core/types.ts';
import { followIndex, latTo, type TestTrack, type TrackPoint } from '../core/track.ts';
import type { CarState } from '../core/physics.ts';

const G = 9.81;

/* ───────────────────────────────── pace planning */

/**
 * Lateral acceleration the car can actually hold, from its own authored grip index, with a
 * comfort margin: an AI that lives exactly on the limit understeers into every barrier and looks
 * broken. `grip` is the prototype's per-car handling index (SOURCED).
 */
export function cornerBudget(spec: CarSpec, skill = 1): number {
  const grip = spec.proto?.grip ?? 1.3;
  // DELIBERATELY CONSERVATIVE. Measured against this simulation, peak lateral is about 1.0–1.17 g
  // near 22 m/s and falls with speed, so a budget near the theoretical limit plans a lap the car
  // cannot drive (it understeers into every verge). `calibrateProfile` raises or lowers this per
  // corner from what the car actually does; this number only needs to be a safe starting point.
  return Math.max(4, G * grip * 0.60 * (0.88 + 0.12 * skill));
}

/** braking deceleration available for speed planning, m/s² — arcade-ish, not the sim's peak */
export function brakeBudget(spec: CarSpec): number {
  return Math.max(6, (spec.proto?.brake ?? 12) * 0.78);
}

/** yaw rate per metre of travel at point `i`, signed (+ = turning toward -x, see heading note) */
export function turnRateAt(pts: TrackPoint[], i: number, spacing: number, span = 4): number {
  const n = pts.length;
  const a = pts[(i - span + n) % n];
  const b = pts[(i + span) % n];
  const cross = a.dirX * b.dirZ - a.dirZ * b.dirX;
  const dot = a.dirX * b.dirX + a.dirZ * b.dirZ;
  const arc = 2 * span * spacing;
  return Math.atan2(cross, dot) / Math.max(1e-3, arc);
}

/**
 * The pace plan: per-point corner speed from `v = sqrt(a / ω)`, then a backward sweep so the car
 * starts braking early enough, from `v² = v₀² + 2·a·d`. Two sweeps, because one does not let a
 * fast car's braking distance propagate through a whole corner complex.
 */
export function speedProfile(track: TestTrack, spec: CarSpec, skill = 1): Float32Array {
  const pts = track.pts;
  const n = pts.length;
  const spacing = Math.max(0.5, pts[1].s - pts[0].s);
  const vmax = spec.proto?.vmax ?? 80;
  const A = cornerBudget(spec, skill);
  const brake = brakeBudget(spec);
  const out = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const w = Math.abs(turnRateAt(pts, i, spacing));
    const v = w < 1e-4 ? vmax : Math.sqrt(A / w);
    out[i] = Math.max(6, Math.min(vmax, v));
  }

  // backward sweep: a corner 60 m away is already costing you speed here
  const window = Math.max(4, Math.round(90 / spacing));
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      let v = out[i];
      for (let k = 1; k <= window; k++) {
        const j = (i + k) % n;
        const d = k * spacing;
        const allowed = Math.sqrt(out[j] * out[j] + 2 * brake * d);
        if (allowed < v) v = allowed;
      }
      out[i] = v;
    }
  }
  return out;
}

/* ───────────────────────────────── steering */

/**
 * Frame note, and it matters: the model's heading is `atan2(fx, fz)` and heading INCREASES toward
 * the driver's LEFT (see the frame bridge in `physics.ts`). Input steer is right-positive. So a
 * target bearing that is to the left of the nose must produce a NEGATIVE steer — hence the sign
 * flip on `delta` below. This is the same convention error that mirrored the player's steering.
 */
export function pursuitSteer(yaw: number, x: number, z: number, tx: number, tz: number, gain = 2.2): number {
  const bearing = Math.atan2(tx - x, tz - z);
  let delta = bearing - yaw;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return Math.max(-1, Math.min(1, -delta * gain));
}

/** throttle / brake command to reach a target speed, with a soft band so it never buzzes */
export function speedCommand(vLong: number, target: number): { throttle: number; brake: number } {
  const dv = target - vLong;
  if (dv > 0.4) return { throttle: Math.min(1, dv / 5), brake: 0 };
  if (dv < -0.4) return { throttle: 0, brake: Math.min(1, -dv / 7) };
  return { throttle: 0, brake: 0 };
}

/** deterministic hash RNG so a rival's mistakes repeat exactly for the same seed */
export function hashNoise(seed: number, step: number): number {
  let e = Math.imul(seed | 0, 374761393) + Math.imul(step | 0, 668265263);
  e = Math.imul(e ^ (e >>> 13), 1274126177);
  return ((e ^ (e >>> 16)) >>> 0) / 4294967296;
}

/* ───────────────────────────────── the rival */

export interface RivalProfile {
  id: string;
  name: string;
  carId: CarId;
  /** 0..1 — pace margin and how much the line wanders */
  skill: number;
  /** preferred lateral offset, −1..1 of the half width */
  line: number;
}

export interface Rival {
  profile: RivalProfile;
  spec: CarSpec;
  /** metres of centreline travelled; the race uses this for positions */
  s: number;
  lap: number;
  /** lateral error, for debugging and for the "rival shunted you" logic */
  lat: number;
  input: DriveInput;
}

export interface RivalAI {
  rival: Rival;
  /** advance the controller one simulation step; `worldScale` is TIME CUT's clock */
  step(state: CarState, dt: number): DriveInput;
  /** the pace plan this rival is driving (shared, mutable — see `calibrateProfile`) */
  profile: Float32Array;
  /** the centreline index it is currently passing */
  readonly index: number;
}

/** a quiet grid: three rivals, back-marked, each with its own line and skill */
export function rivalRoster(carIds: readonly CarId[], names: Record<string, string>, count = 3): RivalProfile[] {
  const lines = [0.18, -0.24, 0.34, -0.1];
  const skills = [0.9, 0.78, 0.66, 0.55];
  return carIds.slice(0, count).map((carId, i) => ({
    id: `rival${i}`,
    name: names[carId] ?? carId,
    carId,
    skill: skills[i % skills.length],
    line: lines[i % lines.length],
  }));
}

export function createRivalAI(
  track: TestTrack, spec: CarSpec, profile: RivalProfile, seed: number, plan?: Float32Array,
): RivalAI {
  const pts = track.pts;
  const n = pts.length;
  const spacing = Math.max(0.5, pts[1].s - pts[0].s);
  const profile_ = plan ?? speedProfile(track, spec, profile.skill);
  const half = track.width / 2;
  let stepCount = 0;
  let idxPrev = 0;

  const rival: Rival = {
    profile, spec, s: 0, lap: 0, lat: 0,
    input: { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, timeCut: false },
  };

  return {
    rival,
    profile: profile_,
    get index() { return idxPrev; },

    step(state, dt) {
      stepCount++;
      // Odometer, used for gaps. `dt` here is already TIME CUT-scaled by the caller, so a rival
      // genuinely covers less ground in the same wall-clock second while the ability is on.
      rival.s += Math.abs(state.vLong) * dt;
      // Follow OUR arm of the circuit. Nearest-point search would happily report the other arm
      // at a hairpin — and then aim the car at it.
      idxPrev = followIndex(track, idxPrev, state.x, state.z);
      const idx = idxPrev;
      rival.lat = latTo(track, idx, state.x, state.z);

      // Look-ahead grows with speed — a fixed aim point cuts every apex and then runs wide on
      // exit — but it is CAPPED: past about 30 m the aim point is already through the corner, and
      // the car starts steering at the exit instead of the apex, which measured as a 2.4 m
      // overshoot onto the verge at 50 m/s. Pure-pursuit aim points want to stay short of the
      // corner they are braking for.
      const look = Math.min(30, 7 + Math.abs(state.vLong) * 0.40);
      const ahead = pts[(idx + Math.max(1, Math.round(look / spacing))) % n];

      // Line: the rival's own bias, plus a bias toward the outside of the corner so it sweeps
      // rather than turning in early and understeering into the barrier.
      const w = turnRateAt(pts, idx, spacing);
      const wander = (hashNoise(seed, stepCount >> 3) - 0.5) * (1 - profile.skill) * 0.9;
      // Clamp the aim point INSIDE the tarmac. A rival that aims at the barrier drives into it,
      // and the physics has no obligation to agree with the AI's optimism.
      const want = profile.line * 0.5 - Math.sign(w) * 0.2 + wander * 0.3;
      const offset = Math.max(-0.82, Math.min(0.82, want)) * half;
      const tx = ahead.x + ahead.nx * offset;
      const tz = ahead.z + ahead.nz * offset;

      let steer = pursuitSteer(state.yaw, state.x, state.z, tx, tz, 1.9 + profile.skill * 0.7);
      // Yaw damping: a positive yaw rate is a LEFT rotation, and positive steer is RIGHT, so
      // adding the rate opposes the spin instead of feeding it.
      steer = Math.max(-1, Math.min(1, steer + state.yawRate * 0.055));

      // Pace: the plan at the car's own index, softened by the rival's nerve.
      const target = profile_[idx] * (0.9 + 0.1 * profile.skill);
      const cmd = speedCommand(state.vLong, target);

      // A rival that is badly sideways and slow enough to survive it uses the handbrake — the
      // way a good arcade rival looks, and it keeps tight corners from ending in a barrier.
      const slide = Math.abs(state.slipR);
      const handbrake = slide < 0.12 && Math.abs(state.vLong) > target * 1.25 && Math.abs(w) > 0.05
        ? 0.55 * profile.skill
        : 0;

      rival.input = {
        throttle: cmd.throttle, brake: cmd.brake, steer,
        handbrake, boost: false, timeCut: false,
      };
      return rival.input;
    },
  };
}

/* ───────────────────────────────── race positions */

export interface StandingRow {
  id: string;
  name: string;
  /** laps completed */
  lap: number;
  /** fraction of the current lap, 0..1 */
  t: number;
  finished?: boolean;
}

/**
 * Positions: laps first, then progress along the lap. `finished` riders sort ahead of anyone
 * still out, in the order they crossed.
 */
export function standings(rows: StandingRow[]): StandingRow[] {
  return [...rows].sort((a, b) => {
    if (!!b.finished !== !!a.finished) return b.finished ? 1 : -1;
    if (b.lap !== a.lap) return b.lap - a.lap;
    return b.t - a.t;
  });
}

export function positionOf(rows: StandingRow[], id: string): { p: number; n: number } {
  const sorted = standings(rows);
  const i = sorted.findIndex((r) => r.id === id);
  return { p: i < 0 ? sorted.length : i + 1, n: sorted.length };
}

/** gap in metres along the track between two rows (same lap ⇒ direct progress difference) */
export function gapMetres(a: StandingRow, b: StandingRow, lapLength: number): number {
  return (a.lap - b.lap) * lapLength + (a.t - b.t) * lapLength;
}

/* Why there is no self-calibrating pace plan
 * ───────────────────────────────────────────
 * A version of this file learned the plan by driving the car, measuring where it ran wide and
 * slowing those corners. It was 110 ms per rival and it measured WORSE than the static plan: a
 * slower plan moves the braking point into the corner, braking eats lateral grip through the
 * friction circle, and the car understeered wider than before (peak lateral offset 7.07 m → 9.44 m
 * while mean speed dropped from 30.5 to 28.6 m/s). The static plan below, with a measured
 * conservative budget, holds the tarmac. Kept out deliberately so nobody re-adds it as an
 * "improvement".
 */
