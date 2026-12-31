/**
 * MIDNIGHT CIRCUIT — arcade vehicle physics.
 *
 * A clean, typed rewrite *informed by* the user's own integrator in
 * `nine-districts.html` (used as a data source only). The force structure, coefficient
 * shapes and every tuning knob are kept so the handling differences the user authored
 * survive verbatim: grip, aero, off, stiff, travel, brake, acc, vmax, pow, assist.
 *
 * Arcade position (RESEARCH.md §2): keep the weighty sweep and the sense of speed, discard
 * the snap of an exceeded slip angle. Drift is the fast line, not a mistake.
 *
 * Fixed timestep, decoupled from render rate — asserted in test/physics.spec.ts.
 */

import type { CarSpec } from './specTable.ts';
import type { DriveInput, GroundSample, SurfaceInfo } from './types.ts';

export const FIXED_DT = 1 / 120;
export const GRAVITY = 9.81;

export interface WheelState {
  jounce: number;
  load: number;
  spin: number;
  slipAngle: number;
  slipRatio: number;
  grounded: boolean;
}

export interface CarState {
  x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
  vx: number; vz: number; vy: number; yawRate: number; pitchRate: number; rollRate: number;
  vLong: number; vLat: number;
  speed: number; kmh: number;
  steer: number;
  gear: number; rpm: number; shiftTimer: number;
  throttle: number; brake: number; handbrake: number;
  slipF: number; slipR: number; drift: number;
  groundedFraction: number; airTime: number; landed: number;
  boost: number; nitrous: number; timeCut: number; timeCutCharge: number;
  impact: number; wall: number;
  wheels: WheelState[];
  surface: SurfaceInfo;
  wetness: number;
  accelG: number;
  distance: number;
}

export function newCarState(x = 0, z = 0, yaw = 0, y = 0): CarState {
  return {
    x, y, z, yaw, pitch: 0, roll: 0,
    vx: 0, vz: 0, vy: 0, yawRate: 0, pitchRate: 0, rollRate: 0,
    vLong: 0, vLat: 0, speed: 0, kmh: 0, steer: 0,
    gear: 1, rpm: 0, shiftTimer: 0, throttle: 0, brake: 0, handbrake: 0,
    slipF: 0, slipR: 0, drift: 0,
    groundedFraction: 1, airTime: 0, landed: 0,
    boost: 0, nitrous: 1, timeCut: 0, timeCutCharge: 1,
    impact: 0, wall: 0,
    wheels: [0, 1, 2, 3].map(() => ({ jounce: 0, load: 0, spin: 0, slipAngle: 0, slipRatio: 0, grounded: true })),
    surface: { kind: 'road', grip: 1, drag: 0, rumble: 0 },
    wetness: 0, accelG: 0, distance: 0,
  };
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** smoothstep of x across [a,b] — the ramp used for the top-speed ceiling */
export const ramp = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a || 1), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Coast drag coefficient (1/m) derived from a power balance at the authored top speed.
 *
 * UNITS FINDING (see PROGRESS.md): the source table's `pow` column is specific power in
 * W/kg, and the drive demo's flat coast constant 42e-5 reproduces `pow / vmax` to within
 * 0.89 +/- 0.12 for every car except Strata (0.60 — the deliberately underpowered
 * crossover). That is only true when `vmax` is read as **m/s**. The demo compared the
 * top-speed ceiling against km/h instead, which capped cars near 90 km/h regardless of
 * their stated vmax — a units bug, not a design intent. We keep the authored numbers and
 * the authored curve shape, in correct units, so `vmax` is a real top speed.
 *
 * Deriving drag from the balance (instead of a flat constant) means each car reaches its
 * authored vmax under its own authored power, and the aero column stays free to do the
 * job it was authored for: downforce.
 */
export function deriveDragK(vmax: number, pow: number): number {
  // 60% of the acceleration the car still has available at vmax is spent on coast drag; the
  // remaining 40% is what pushes it up into the ceiling ramp, which is the term that actually
  // enforces the authored vmax (as in the source model). A full drag/power balance would make
  // drag win first and the car would asymptote ~5% short of its stated top speed.
  const headroom = 0.65;
  return clamp(((pow / Math.max(vmax, 1) - 0.1) * (1 - headroom)) / (vmax * vmax), 1e-4, 1.4e-3);
}

export type GroundFn = (x: number, z: number, probeY: number) => GroundSample;
export type WallFn = (x: number, z: number, y: number, radius: number) => { depth: number; nx: number; nz: number };

export interface SimContext {
  ground: GroundFn;
  walls?: WallFn;
  wetness: number;
  wind: [number, number];
}

/**
 * Engine torque curve, N·m at the crank. Used by the audio model and the garage screen;
 * the *driving* force is bounded by the user's `acc` / `pow` caps below, exactly as in the
 * source table, so feel and authoring stay identical.
 */
export function torqueAt(spec: CarSpec, rpm: number, throttle: number): number {
  const { peakTorqueNm, rpmPeakPower, rpmRedline, rpmIdle, peakPowerKw } = spec.power;
  const t = clamp(rpm, 1, rpmRedline * 1.02);
  const thr = 0.1 + 0.9 * clamp(throttle, 0, 1);
  if (spec.powertrain === 'bev') {
    // flat torque from zero rpm up to the speed where the power limit takes over, then the
    // hyperbolic constant-power branch. base = rpm at which P = T * omega.
    const base = (9550 * peakPowerKw) / Math.max(peakTorqueNm, 1);
    const raw = t < base ? peakTorqueNm : (9550 * peakPowerKw) / t;
    return Math.min(peakTorqueNm, raw) * thr;
  }
  const rise = 0.6 + 0.4 * ramp(rpmIdle, rpmPeakPower * 0.6, t);
  const fall = 1 - 0.45 * ramp(rpmPeakPower, rpmRedline * 1.02, t);
  const electric = spec.power.instantTorqueNm > 0
    ? spec.power.instantTorqueNm * (1 - ramp(rpmPeakPower * 0.5, rpmPeakPower * 1.3, t))
    : 0;
  // peakTorqueNm is BY DEFINITION the peak of the curve: the hybrid's electric fill lifts the
  // low end up to it and plateaus there, it never pushes the curve past its own stated peak.
  // Without this clamp the garage screen advertises a torque figure the car cannot make.
  return Math.min(peakTorqueNm, peakTorqueNm * rise + electric) * fall * thr;
}

export class Vehicle {
  readonly spec: CarSpec;
  readonly s: CarState;
  private readonly a: number;
  private readonly b: number;
  private readonly halfTrack: number;
  private readonly wheelbase: number;
  private readonly wheelR: number;
  private readonly inertia: number;
  private readonly springK: number;
  private readonly damperC: number;
  private readonly freqHz: number;
  /** spring pre-compression at ride height, m (source table used 1/stiff) */
  private readonly staticJounce: number;
  private readonly iPitch: number;
  private readonly iRoll: number;
  private readonly mass: number;
  private readonly dragK: number;
  private readonly lastGround = [0, 0, 0, 0];
  private limiterPhase = 0;
  private readonly stash = [0, 0];
  /** last event flags for the audio/gameplay layer */
  readonly events = { shifted: 0 as 0 | 1 | -1, limiter: false, landed: 0, impact: 0, wheelspin: 0, driftStart: false };

  constructor(spec: CarSpec, state?: CarState) {
    this.spec = spec;
    this.s = state ?? newCarState();
    const p = spec.proto as NonNullable<CarSpec["proto"]>;
    this.a = spec.hubs.F[2];
    this.b = -spec.hubs.R[2];
    this.halfTrack = (spec.hubs.F[0] + spec.hubs.R[0]) / 2;
    this.wheelbase = this.a + this.b;
    this.wheelR = spec.gearing.wheelRadiusM;
    this.mass = spec.power.massKg;
    this.inertia = ((p.L * p.L + p.W * p.W) / 12) * 1.12;
    // Ride-rate calibration (ESTIMATE — CARS.md §5.2). `stiff` is authored in the source
    // table's internal units; we map it to a body-mode natural frequency, which is how
    // chassis engineers actually state a spring rate, and size the corner spring from
    // k = m * (2*pi*f)^2 / 4 wheels. That spreads the roster over 1.8 Hz (Strata, soft
    // crossover) to 3.8 Hz (Forma, track hyper) — the realistic road/track band — while
    // keeping the authored ordering exactly.
    this.freqHz = 0.9 + 0.08 * p.stiff;
    // corner spring rate, N/m: k = m_corner * (2*pi*f)^2
    this.springK = (this.mass / 4) * (2 * Math.PI * this.freqHz) ** 2;
    // 0.62 damping ratio, matching the source model's c = 2*0.62*sqrt(k) form but in real
    // units (N per m/s), so the body modes are critically-ish damped and do not ring.
    this.damperC = 2 * 0.62 * Math.sqrt(this.springK * (this.mass / 4));
    // static compression that carries kerb weight: k * staticJounce = m*g/4
    this.staticJounce = (GRAVITY * this.mass) / (4 * this.springK);
    // REAL mass moments (kg*m^2). Mixing Newton spring forces with the source table's
    // normalised inertias put body pitch at 82 rad; these are consistent.
    this.iPitch = (this.mass * p.L * p.L) / 12;
    this.iRoll = (this.mass * p.W * p.W) / 12;
    this.dragK = deriveDragK(p.vmax, p.pow);
  }

  reset(x: number, z: number, yaw: number, y: number) {
    const f = newCarState(x, z, yaw, y);
    f.rpm = this.spec.power.rpmIdle;
    Object.assign(this.s, f);
    for (let i = 0; i < 4; i++) this.lastGround[i] = y;
  }

  step(input: DriveInput, dt: number, ctx: SimContext) {
    const spec = this.spec;
    const p = spec.proto as NonNullable<CarSpec["proto"]>;
    const s = this.s;
    this.events.shifted = 0;
    this.events.limiter = false;
    this.events.landed = 0;
    this.events.impact = 0;

    const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw);
    let vLong = s.vx * sy + s.vz * cy;
    let vLat = s.vx * cy - s.vz * sy;
    const speed = Math.hypot(vLong, vLat);

    /* ──────────────────────────────────────────────────────── suspension */
    const lx = [this.halfTrack, -this.halfTrack, this.halfTrack, -this.halfTrack];
    const lz = [this.a, this.a, -this.b, -this.b];
    const travel = p.travel;
    let sumF = 0, pitchM = 0, rollM = 0, nGround = 0;
    for (let i = 0; i < 4; i++) {
      const wx = s.x + lz[i] * sy + lx[i] * cy;
      const wz = s.z + lz[i] * cy - lx[i] * sy;
      const g = ctx.ground(wx, wz, s.y + 0.6);
      // corner mount height from the body's own attitude, and its vertical velocity —
      // the damper must see the corner, not just the chassis centre, or pitch/roll have
      // nothing to damp and the car wallows forever
      const bodyY = s.y + lz[i] * -s.pitch + lx[i] * s.roll;
      const bodyVy = s.vy + lz[i] * -s.pitchRate + lx[i] * s.rollRate;
      const comp = g.y - bodyY;
      const rate = (g.y - this.lastGround[i]) / dt - bodyVy;
      this.lastGround[i] = g.y;
      let f = 0;
      let on = false;
      if (comp > -travel * 1.4) {
        on = true;
        const c = clamp(comp, -travel, travel * 1.4);
        // measured from the static ride point: at c = 0 the corner carries exactly its
        // share of kerb weight, so the car holds its authored ride height
        f = this.springK * (c + this.staticJounce) + this.damperC * rate * (c > -travel * 0.9 ? 1 : 0.4);
        if (c > travel) f += (c - travel) * this.springK * 3.5;   // bottoming-out bumper
        f = clamp(f, 0, this.mass * GRAVITY * 6);                 // no negative lift, no explosion
        nGround++;
      }
      const w = s.wheels[i];
      w.jounce = clamp(comp, -travel * 1.4, travel * 1.6);
      w.load = f;
      w.grounded = on;
      sumF += f;
      pitchM -= f * lz[i];
      rollM += f * lx[i];
    }
    const b = nGround / 4;
    s.groundedFraction = b;

    /* ─────────────────────────────────────────────────────────── airtime */
    const wasAir = s.airTime;
    if (nGround === 0) s.airTime += dt;
    else if (nGround >= 2) {
      if (wasAir > 0.25) this.events.landed = wasAir;
      s.airTime = 0;
    }

    /* ──────────────────────────────────────────────────── body rotation */
    // the springs themselves are the restoring force for pitch and roll — no artificial
    // centring term, which is what made the old model either wallow or freeze
    s.pitchRate += (pitchM / this.iPitch) * dt;
    s.rollRate += (rollM / this.iRoll) * dt;
    s.pitchRate = clamp(s.pitchRate, -6, 6);
    s.rollRate = clamp(s.rollRate, -8, 8);
    s.pitch = clamp(s.pitch + s.pitchRate * dt, -0.30, 0.30);
    s.roll = clamp(s.roll + s.rollRate * dt, -0.30, 0.30);
    if (Math.abs(s.pitch) >= 0.3) s.pitchRate *= 0.4;
    if (Math.abs(s.roll) >= 0.3) s.rollRate *= 0.4;
    s.vy += (sumF / this.mass - GRAVITY) * dt;
    s.y += s.vy * dt;

    /* ───────────────────────────────────────────────── surface and grip */
    const mid = ctx.ground(s.x, s.z, s.y + 0.6);
    s.surface = mid.surface;
    s.wetness = clamp(Math.max(mid.wet, ctx.wetness), 0, 1);
    const offRoad = mid.surface.kind !== 'road' && mid.surface.kind !== 'kerb' && mid.surface.kind !== 'grid';
    // `off` is the authored fraction of grip RETAINED off-road (higher = more capable:
    // Strata .94 goes anywhere, Forma .04 does not want to be on grass). The demo applied a
    // harsher speed-ramped version that stripped ~86% of grip; we keep the authored ordering
    // but fold it with the surface's own grip so the result stays playable at speed
    // (documented deviation, RESEARCH.md §2 arcade rule: the car must stay catchable).
    const offFactor = offRoad ? lerp(clamp(mid.surface.grip, 0, 1), 1, p.off) : 1;
    const wetFactor = 1 - 0.28 * s.wetness;
    const downforce = 1 + p.aero * Math.min(1, (speed / 70) ** 2);
    const mu = p.grip * GRAVITY * offFactor * wetFactor * downforce * b;

    /* ─────────────────────────────────────────────────────── powertrain */
    const nGears = spec.gearing.ratios.length;
    const gearIdx = clamp(s.gear, 1, nGears) - 1;
    const ratio = spec.gearing.ratios[gearIdx];
    const wheelRps = Math.abs(vLong) / this.wheelR;
    const rawRpm = wheelRps * 60 * ratio;
    const revLimit = spec.power.rpmRedline;
    const idle = spec.power.rpmIdle || 700;
    let targetRpm: number;
    if (speed < 1.2 && s.throttle < 0.02) targetRpm = idle;
    else targetRpm = clamp(rawRpm, idle, revLimit);
    s.rpm += (targetRpm - s.rpm) * Math.min(1, dt * 16);

    // upshift / downshift on the user's rev window; the shift timer cuts torque
    if (spec.powertrain !== 'bev') {
      const upAt = revLimit * 0.965;
      const downAt = idle + (revLimit - idle) * 0.24;
      if (s.shiftTimer > 0) {
        s.shiftTimer -= dt;
      } else if (s.rpm >= upAt && s.gear < nGears && (s.throttle > 0.15 || speed > 6)) {
        s.gear++; s.shiftTimer = 0.085; this.events.shifted = 1;
      } else if (s.rpm < downAt && s.gear > 1 && s.throttle < 0.25) {
        s.gear--; s.shiftTimer = 0.06; this.events.shifted = -1;
      }
    } else {
      s.gear = 1;
    }
    if (s.rpm >= revLimit * 0.995 && s.throttle > 0.5) {
      this.limiterPhase += dt;
      this.events.limiter = true;
    }

    /* ────────────────────────────────────────────────────────── nitrous */
    const wantsBoost = input.boost && s.throttle > 0.1 && input.brake < 0.05 && s.nitrous > 0.02;
    s.boost += ((wantsBoost ? 1 : 0) - s.boost) * Math.min(1, dt * 6);
    s.nitrous = clamp(
      s.nitrous + (wantsBoost ? -dt / 4 : dt / (s.drift > 0.5 ? 6 : 14)),
      0, 1,
    );

    /* ──────────────────────────────────────────────────────── time cut */
    if (input.timeCut && s.timeCutCharge > 0.01) {
      s.timeCut = Math.min(1, s.timeCut + dt * 6);
      s.timeCutCharge = clamp(s.timeCutCharge - dt / 3.2, 0, 1);
    } else {
      s.timeCut = Math.max(0, s.timeCut - dt * 4);
      s.timeCutCharge = clamp(s.timeCutCharge + dt / 9, 0, 1);
    }

    /* ───────────────────────── acceleration ceiling: the user's model ── */
    //  acc   = launch cap; pow/v = power ceiling; ramp = aerodynamic wall at vmax
    const shiftCut = s.shiftTimer > 0 ? 0.35 : 1;
    const vmaxEff = p.vmax * (1 + 0.13 * s.boost) * (offRoad ? lerp(0.62, 1, p.off) : 1);
    const ut =
      Math.min(p.acc, p.pow / Math.max(speed, 4)) *
      (1 - ramp(vmaxEff * 0.90, vmaxEff * 1.04, Math.abs(vLong))) *
      (1 + 0.75 * s.boost) *
      shiftCut;

    let thr = input.throttle;
    let brk = input.brake;
    let parkBrake = 0;
    // brake at a standstill selects REVERSE (arcade convention: no clutch, no selector).
    // The old form assigned brake pressure to the throttle, which launched the car FORWARD.
    let rev = 0;
    if (thr < 0.05 && brk > 0.05 && vLong < 0.35) { rev = brk; brk = 0; }
    if (Math.abs(vLong) < 0.12 && thr < 0.02 && brk > 0.05 && input.handbrake > 0.3) parkBrake = 1;
    s.throttle = thr; s.brake = brk; s.handbrake = input.handbrake;

    // reverse is capped well below forward top speed and tapers into the cap
    const REVERSE_MAX = 12;                       // m/s ~ 43 km/h
    const revAccel = rev * Math.min(ut, 6) * (1 - ramp(REVERSE_MAX * 0.6, REVERSE_MAX, Math.abs(vLong)));
    const drive = thr * ut - revAccel;
    const kt = brk * p.brake * Math.min(1, mu / GRAVITY);
    let brakeAcc = vLong > 0 ? -kt : kt;
    if (Math.abs(vLong) < 0.25 && !thr && !parkBrake) brakeAcc = clamp(-vLong / dt, -kt - 2, kt + 2);
    if (parkBrake) brakeAcc = clamp(-vLong / dt, -6, 6);

    const wing = input.wing || 0;
    // induced drag grows with the downforce the aero column generates: high-downforce cars
    // (Forma .75) bleed more speed on the long straights, low-aero cars (Strata .08) do not
    const dragK = this.dragK * (1 + 0.10 * p.aero * Math.min(1, (speed / p.vmax) ** 2) + 0.25 * wing);
    const coast =
      -Math.sign(vLong) *
      (0.1 + dragK * speed * speed +
        mid.surface.drag * (1 - p.off) * Math.min(1, speed / 6) * 2.4 +
        (thr || brk ? 0 : 0.55 + 0.012 * speed));

    /* ────────────────────────────────────────────────────────── tyres */
    const speedSteer = lerp(0.56, 0.052, Math.pow(clamp(speed / 88, 0, 1), 0.52));
    // FRAME BRIDGE — the one place the two conventions meet.
    // This model runs a LEFT-positive body frame: forward is (sin yaw, cos yaw) and the lateral
    // axis (cos yaw, −sin yaw) is the driver's LEFT, so positive yaw / yawRate / steer / vLat all
    // mean "left". That is not an accident to work around — it is exactly what `root.rotateY(yaw)`
    // draws, so the mesh, the camera and the maths agree. Input, gamepad axes and the HUD are
    // RIGHT-positive (D and stick-right are +1), so the sign flips here, once, and `s.steer`
    // downstream stays in the model frame.
    // Before this bridge the car turned away from the wheel, and the stability-assist term below
    // — which reads vLat, a model-frame quantity — was fighting the driver's own steering.
    let desired = -input.steer * speedSteer;
    // `assist` is the source table's countersteer / stability strength. Applied flat it makes
    // the car point where it is going and no slide can survive — correct for their demo, fatal
    // for a drift game. It stays strong at low/mid speed (forgiving) and yields to driver
    // intent: fully under the handbrake, and partly at full throttle, where arcade oversteer
    // is supposed to live. Ordering across the roster (0.50 lumen -> 0.70 regalia) is preserved.
    if (speed > 7 && vLong > 0) {
      const authority = (1 - clamp(input.handbrake, 0, 1)) *
        (1 - 0.45 * thr * ramp(18, 40, speed));
      desired += clamp(Math.atan2(vLat, Math.max(speed, 3)) * p.assist * authority, -0.42, 0.42);
    }
    desired = clamp(desired, -0.62, 0.62);
    s.steer += clamp(desired - s.steer, -dt * 3.4, dt * 3.4);

    let fLat = 0, rLat = 0;
    if (speed > 1.6 || Math.abs(s.yawRate) > 0.4) {
      const dir = vLong >= 0 ? 1 : -1;
      const vEff = Math.max(Math.abs(vLong), 2.4);
      const aF = Math.atan2(vLat + this.a * s.yawRate, vEff) - s.steer * dir;
      const aR = Math.atan2(vLat - this.b * s.yawRate, vEff);
      s.slipF = aF; s.slipR = aR;
      const tau = (this.b / this.wheelbase) * (1 - clamp(s.accelG * (this.a + this.b) / (2 * GRAVITY * this.wheelbase) , -0.35, 0.35));
      const frontW = 1 - tau;
      const k = offRoad ? 6.5 : 10;
      const curve = (alpha: number, kk: number, shape: number, max: number) =>
        -max * Math.sin(shape * Math.atan(kk * alpha));
      const rearAvail = mu * frontW;
      const util = clamp(Math.pow((Math.abs(drive * this.mass) * (spec.drivetrain === 'rwd' ? 0.8 : 0.5) + Math.abs(brakeAcc) * this.mass * 0.4) / Math.max(rearAvail * this.mass, 0.1), 2) * 0.62, 0, 0.88);
      const circle = Math.sqrt(Math.max(0.12, 1 - util)) * (input.handbrake > 0.3 ? 0.34 : 1);
      fLat = curve(aF, k, 1.42, mu * tau * 1.02);
      rLat = curve(aR, k * 1.08, 1.38, mu * frontW * 1.1 * circle);
      this.stash[0] = aF; this.stash[1] = aR;
    } else { s.slipF = 0; s.slipR = 0; }

    /* ───────────────────────────────────────────── longitudinal net accel */
    // the drive/brake pair is traction-limited (+/- mu*1.25) exactly as in the source
    // model; drag, weight transfer and lateral scrub are added outside that clamp
    const maxTract = mu * 1.25;
    let aLong = clamp(drive * Math.min(1, b) + brakeAcc * b, -maxTract, maxTract);
    aLong += coast * Math.max(b, 0.25) - GRAVITY * s.pitch * b - fLat * Math.sin(s.steer);

    /* ──────────────────────────────────────────────────────── lateral net */
    let aLat = (fLat * Math.cos(s.steer) + rLat) / 1;
    const kinBlend = 1 - ramp(1.6, 4.5, speed);
    if (kinBlend > 0 && b) aLat = lerp(aLat, -vLat * 9, kinBlend);

    /* ────────────────────────────────────────────────────────────── yaw */
    let yawAcc =
      (this.a * fLat * Math.cos(s.steer) - this.b * rLat) / this.inertia -
      s.yawRate * (b ? 0.25 : 1);
    if (kinBlend > 0 && b) {
      const kinematic = (vLong * Math.tan(s.steer)) / this.wheelbase;
      yawAcc = lerp(yawAcc, (kinematic - s.yawRate) * 12, kinBlend);
    }
    if (b && speed > 7 && vLong > 0) {
      const heading = Math.atan2(vLat, Math.max(vLong, 0.5));
      const stability = lerp(0.92, 0.34, clamp((speed - 16) / 52, 0, 1));
      const over = Math.abs(heading) - stability;
      if (input.handbrake > 0.3) {
        if (over > 0.25) yawAcc += Math.sign(heading) * (over - 0.25) * 12;
      } else {
        if (over > 0) {
          yawAcc += Math.sign(heading) * over * 13 - s.yawRate * Math.min(1, over * 4) * 1.5;
        }
        if (s.drift > 0.25 && thr > 0.3) {
          // holding the slide straightens the car and pays you back for the scrub,
          // scaled by how much angle you are actually carrying
          const add = s.drift * thr * Math.min(4.6, ut * 0.55) * (1 - ramp(0.55, 0.95, s.drift));
          aLong += (add * vLong) / Math.max(speed, 1);
          aLat += (add * vLat) / Math.max(speed, 1);
        }
      }
    }
    // the handbrake must COST speed (otherwise it is free) but not erase it:
    // 0.10*mu ~ 1.4 m/s^2 for a grippy car, so a 3 s slide loses ~4 m/s, not 14
    if (input.handbrake > 0.3 && speed > 0.5) aLong -= Math.sign(vLong) * mu * 0.10;

    /* ───────────────────────────────────────────────────────── integrate */
    s.accelG = lerp(s.accelG, aLong, 0.12);
    s.vx += (aLong * sy + aLat * cy) * dt;
    s.vz += (aLong * cy - aLat * sy) * dt;
    s.yawRate = clamp(s.yawRate + yawAcc * dt, -3.2, 3.2);
    s.yaw += s.yawRate * dt;
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.distance += speed * dt;

    s.vLong = vLong = s.vx * sy + s.vz * cy;
    s.vLat = vLat = s.vx * cy - s.vz * sy;
    s.speed = Math.hypot(vLong, vLat);
    s.kmh = Math.abs(vLong) * 3.6;
    // Drift score: the velocity-vs-heading angle, normalised to 0..1 over 5deg..29deg.
    // Feeds the drift HUD, the nitrous regen and the tyre-audio bed, so it has to be alive
    // during a real slide and exactly zero during ordinary gripped cornering.
    const beta = Math.abs(Math.atan2(vLat, Math.max(Math.abs(vLong), 0.8)));
    s.drift = b > 0.4 && s.speed > 8 ? clamp((beta - 0.09) / 0.35, 0, 1) : 0;

    /* ──────────────────────────────────────────────────────── collisions */
    if (ctx.walls) {
      const hit = ctx.walls(s.x, s.z, s.y, Math.max(p.W, 1.8) * 0.5);
      if (hit.depth > 0) {
        s.x += hit.nx * hit.depth;
        s.z += hit.nz * hit.depth;
        const into = s.vx * hit.nx + s.vz * hit.nz;
        if (into < 0) {
          s.impact = Math.max(s.impact, -into);
          this.events.impact = -into;
          s.vx -= into * hit.nx * 1.35;
          s.vz -= into * hit.nz * 1.35;
          s.yawRate *= 0.55;
        }
        s.wall = 1;
      } else s.wall = 0;
    }
    s.impact *= 1 - Math.min(1, dt * 6);

    /* ─────────────────────────────────────────────────────── wheel spin */
    let spinSum = 0;
    for (let i = 0; i < 4; i++) {
      const driven = spec.drivetrain === 'awd' ? true : spec.drivetrain === 'fwd' ? i < 2 : i >= 2;
      let w = vLong / this.wheelR;
      if (driven && thr > 0.6 && Math.abs(vLong) < 14 && b) w += thr * (14 - Math.abs(vLong)) * 0.9;
      if (i >= 2 && input.handbrake > 0.3) w = 0;
      const s2 = s.wheels[i];
      s2.spin = lerp(s2.spin, w, Math.min(1, dt * 12));
      s2.slipRatio = clamp((s2.spin * this.wheelR - Math.abs(vLong)) / Math.max(Math.abs(vLong), 2), -1, 1);
      s2.slipAngle = i < 2 ? this.stash[0] : this.stash[1];
      spinSum += Math.max(0, s2.slipRatio);
    }
    this.events.wheelspin = spinSum / 4;
  }
}
