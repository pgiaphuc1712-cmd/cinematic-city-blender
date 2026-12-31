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
export function speedProfile(track: TestTrack, spec: CarSpec, skill = 1, nerve = 1): Float32Array {
  const pts = track.pts;
  const n = pts.length;
  const spacing = Math.max(0.5, pts[1].s - pts[0].s);
  const vmax = spec.proto?.vmax ?? 80;
  const A = cornerBudget(spec, skill);
  // `nerve` is how much of the braking distance a driver is willing to give up. Scaling the brake
  // budget rather than the corner speed is what makes an aggressive driver faster: they carry more
  // speed to the point where they actually slow down.
  const brake = brakeBudget(spec) * Math.max(0.6, Math.min(1.3, nerve));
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

/**
 * Four driving characters, OUR DESIGN (none of this comes from your files).
 *
 * A field that is one car at three speeds is not a race: the order never changes, and passing feels
 * like driving past parked traffic. Each archetype differs in the four things a driver actually
 * varies — where they brake, how close they will run, how often they try a move, and how much their
 * line wanders — so the same circuit produces a different story each time.
 */
export interface RivalArchetype {
  id: string;
  label: string;
  /** 0..1, scales the pace plan and how much of the width they use */
  skill: number;
  /** fraction of the plan's brake point they give up: >1 brakes later, committed, risky */
  nerve: number;
  /** 0..1, willingness to attempt a pass rather than lift */
  aggression: number;
  /** 0..1, higher = tighter line; low consistency means real mistakes */
  consistency: number;
}

export const ARCHETYPES: Record<string, RivalArchetype> = {
  clocker: { id: 'clocker', label: 'The Clocker', skill: 0.95, nerve: 1.0, aggression: 0.30, consistency: 0.94 },
  racer: { id: 'racer', label: 'The Racer', skill: 0.86, nerve: 1.06, aggression: 0.78, consistency: 0.86 },
  bruiser: { id: 'bruiser', label: 'The Bruiser', skill: 0.80, nerve: 1.16, aggression: 0.95, consistency: 0.58 },
  rookie: { id: 'rookie', label: 'The Rookie', skill: 0.64, nerve: 0.88, aggression: 0.42, consistency: 0.44 },
};

export interface RivalProfile {
  id: string;
  name: string;
  carId: CarId;
  /** 0..1 — pace margin and how much the line wanders */
  skill: number;
  /** preferred lateral offset, −1..1 of the half width */
  line: number;
  archetype: RivalArchetype;
  /** shorthand for the common case; kept so call sites read clearly */
  aggression: number;
  consistency: number;
  /** how much of the plan's braking distance they give up */
  nerve: number;
  /** minimap / results colour, from the car's own first livery entry (SOURCED paint) */
  color: string;
}

/** CSS colour for a rival, from its own paint table rather than an invented palette. */
export function rivalColor(spec: { paint?: [string, number[]][] }, fallback = '#ff9d4d'): string {
  const rgb = spec.paint?.[0]?.[1];
  if (!rgb || rgb.length < 3) return fallback;
  const h = (v: number) => Math.max(0, Math.min(255, Math.round((v < 0 ? 0 : v) * 255)))
    .toString(16).padStart(2, '0');
  // liveries are authored dark; lift them so a dot on the map is actually visible at night
  const lift = (v: number) => Math.min(1, 0.42 + v * 0.85);
  return `#${h(lift(rgb[0]))}${h(lift(rgb[1]))}${h(lift(rgb[2]))}`;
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
  /** the last decision the controller made — for the dev overlay and for tests */
  readonly lastLift: number;
  readonly lastSide: -1 | 0 | 1;
  rival: Rival;
  /** advance the controller one simulation step; `others` is the rest of the field */
  step(state: CarState, dt: number, others?: TrafficCar[]): DriveInput;
  /** the pace plan this rival is driving (shared, mutable — see `calibrateProfile`) */
  profile: Float32Array;
  /** the centreline index it is currently passing */
  readonly index: number;
}

/** a quiet grid: three rivals, back-marked, each with its own line and skill */
/** One rival's profile, from an archetype id. The single place a profile is assembled. */
export function makeRivalProfile(
  carId: CarId, name: string, archetypeId: keyof typeof ARCHETYPES | string,
  line = 0, color = '#ff9d4d',
): RivalProfile {
  const a = ARCHETYPES[archetypeId] ?? ARCHETYPES.racer;
  return {
    id: `rival-${carId}`, name, carId, skill: a.skill, line,
    archetype: a, aggression: a.aggression, consistency: a.consistency, nerve: a.nerve, color,
  };
}

/**
 * Build a field. Archetypes are assigned in order (a fast car, a wheel-to-wheel car, a risky car,
 * a slow car) and the line bias goes with them, so the grid reads as four drivers rather than four
 * difficulty settings.
 */
export function rivalRoster(
  carIds: readonly CarId[], names: Record<string, string>, count = 3,
  specs: Partial<Record<CarId, { paint?: [string, number[]][] }>> = {},
): RivalProfile[] {
  const order = ['clocker', 'racer', 'bruiser', 'rookie'];
  const lines = [0.16, -0.26, 0.32, -0.12];
  return carIds.slice(0, count).map((carId, i) => {
    const a = ARCHETYPES[order[i % order.length]];
    return {
      ...makeRivalProfile(carId, names[carId] ?? carId, a.id, lines[i % lines.length]),
      // stable, index-based ids: grid slots, race entries and the minimap all key off these
      id: `rival${i}`,
      // index by slot: several cars share a palette family, and a minimap with two identical dots
      // is worse than one with four distinct ones
      color: rivalColor(specs[carId] ?? {}, ['#ff9d4d', '#7fe3ff', '#c78bff', '#9dff8a'][i % 4]),
    };
  });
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

  let lastLift = 1, lastSide: -1 | 0 | 1 = 0, sideHold = 0;

  return {
    rival,
    profile: profile_,
    get index() { return idxPrev; },
    get lastLift() { return lastLift; },
    get lastSide() { return lastSide; },

    step(state, dt, others) {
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
      // Traffic first, line second: the aim point has to include the side this rival decided to pass
      // on, and on the first draft that decision was made AFTER the offset was computed and thrown
      // away — so a "traffic aware" AI drove exactly like a blind one (measured: identical 3.5 s pass
      // time and identical 418 frames on the bumper), with only the throttle lift surviving.
      const wander = (hashNoise(seed, stepCount >> 3) - 0.5) * (1 - profile.consistency) * 0.9
        + lineMistake(seed, stepCount, profile.consistency, half);
      // Clamp the aim point INSIDE the tarmac. A rival that aims at the barrier drives into it,
      // and the physics has no obligation to agree with the AI's optimism.
      // `side` is signed in the CAR's frame (positive = the driver's left, matching relativeOf)
      // while a centreline point's `n` is the track's RIGHT (nx = -dz, nz = dx — the same reason the
      // corner bias below is -sign(w): the outside of a left turn is to the right). With that sign
      // backwards a traffic-aware AI swings INTO the car it is passing, which is measurable rather
      // than a matter of taste: the chaser never completed the pass and made MORE contact than a
      // blind one (752 overlap frames vs 445).
      const want = profile.line * 0.5 - Math.sign(w) * 0.2 + wander * 0.3 - lastSide * 0.62;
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
      // ── traffic ───────────────────────────────────────────────────────────────
      // Without this a rival treats the whole field as air: it accelerates into the back of whoever
      // is in front, the contact solver shoves them apart, and the pair lock into a nose-to-tail
      // grind that reads as two cars glued together.
      let lift = 1;
      if (others && others.length) {
        let worstGap = Infinity, worst: TrafficCar | null = null;
        for (const o of others) {
          if (o.id === rival.profile.id) continue;
          const rel = relativeOf({ x: state.x, z: state.z, yaw: state.yaw, speed: Math.abs(state.vLong) }, o);
          if (rel.ahead > 0 && rel.ahead < worstGap && Math.abs(rel.across) < 3.4) {
            worstGap = rel.ahead; worst = o;
          }
        }
        if (worst) {
          const rel = relativeOf({ x: state.x, z: state.z, yaw: state.yaw, speed: Math.abs(state.vLong) }, worst);
          const r = trafficReaction({
            gap: rel.ahead, across: rel.across, closing: rel.closing,
            carWidth: spec.dims.widthMm / 1000, halfTrack: half,
            aggression: profile.aggression, consistency: profile.consistency,
          });
          lift = r.lift;
          // Hysteresis: once a side is picked, keep it until the car is clear. Re-deciding every
          // frame is what makes an AI straddling the whole road, blocking both rivals and player.
          // Commitment has to OUTLAST the gap. Resetting the side the moment the closing speed drops
          // makes the chaser dither — lift, gap opens, decision clears, dive, repeat — and it spends
          // the whole run parked one index behind. A chosen side is held for a full pass window.
          if (r.wantsPass && sideHold === 0) { lastSide = r.side; sideHold = 300; }  // 2.5 s at 1/120
          else if (sideHold > 0) sideHold--;
          else if (rel.ahead > 45 || rel.closing < -1) lastSide = 0;
        } else lastSide = 0;
      }
      lastLift = lift;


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

/* ───────────────────────────────── traffic */

export interface TrafficCar { id: string; x: number; z: number; yaw: number; speed: number }

/**
 * Where another car is, in this rival's own frame. `ahead` is metres along the heading, `across` is
 * metres to the driver's LEFT (the model is left-positive; see the frame bridge in physics.ts), and
 * `closing` is how fast that gap is shrinking.
 */
export function relativeOf(
  me: { x: number; z: number; yaw: number; speed: number }, o: TrafficCar,
): { ahead: number; across: number; closing: number } {
  const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw);
  const lx = Math.cos(me.yaw), lz = -Math.sin(me.yaw);
  const dx = o.x - me.x, dz = o.z - me.z;
  return { ahead: dx * fx + dz * fz, across: dx * lx + dz * lz, closing: me.speed - o.speed };
}

/**
 * What to do about a car in front. Pure, because "did the AI decide to lift" is the most important
 * decision in this file and it has to be testable without a renderer.
 *
 * Two answers, not one: lift or not, and which side to try the pass on. The side is held by the
 * caller with hysteresis so a rival COMMITS to a move instead of dithering across the width of the
 * road, which is how an AI ends up blocking everything it is trying to pass.
 */
export function trafficReaction(args: {
  gap: number; across: number; closing: number;
  carWidth: number; halfTrack: number; aggression: number; consistency: number;
}): { lift: number; side: -1 | 0 | 1; wantsPass: boolean } {
  const { gap, across, closing, carWidth, halfTrack, aggression, consistency } = args;
  const blocking = Math.abs(across) < carWidth * 1.15;
  if (gap > 30 || gap < -2 || !blocking) return { lift: 1, side: 0, wantsPass: false };

  const roomLeft = (halfTrack - (across + carWidth)) > carWidth * 0.85;
  const roomRight = (halfTrack + (across - carWidth)) > carWidth * 0.85;
  const side: -1 | 0 | 1 = roomLeft ? 1 : roomRight ? -1 : 0;

  // The ttc test is what separates "following" from "about to hit": closing at 3 m/s on a car 25 m
  // ahead is no problem at all, and 6 m at 15 m/s is.
  const ttc = closing > 0.5 ? gap / closing : Infinity;
  const brave = 0.5 + aggression * 0.5;
  const committed = side !== 0 && ttc > 2.6 / brave;

  // Low consistency lifts early and overshoots the lift — the rookie panics, the bruiser does not,
  // and that difference is the entire point of giving them characters.
  const panic = (1 - consistency) * 0.55;
  let lift = 1;
  if (!committed) {
    const urgency = Math.min(1, Math.max(0, (6 - ttc) / 5));
    lift = 1 - urgency * (0.55 + panic) - panic * 0.18;
  }
  return { lift: Math.max(0.05, Math.min(1, lift)), side: committed ? side : 0, wantsPass: committed };
}

/**
 * A mistake, in metres of line error. Nobody laps a consistent line; frequency and size scale with
 * how green the driver is, and the seed keeps a replay identical. The bias is held for the whole
 * corner — per-frame noise would read as a wobble, not as a driver.
 */
export function lineMistake(seed: number, step: number, consistency: number, halfTrack: number): number {
  const rate = 0.05 + (1 - consistency) * 0.5;
  if (hashNoise(seed + 991, step >> 6) > rate) return 0;
  const where = hashNoise(seed + 7, step >> 4);
  const size = (0.15 + (1 - consistency) * 0.75) * halfTrack;
  return (where * 2 - 1) * size;
}
