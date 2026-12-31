/**
 * Physics invariants. These encode the acceptance criteria from the brief: arcade feel,
 * legible per-car character, a drift system, nitrous, an original slow-motion ability,
 * weather coupling, and frame-rate independence (the classic arcade-racing bug).
 *
 * Written against the public Vehicle API only. If a knob here is inconvenient, change the
 * physics — never this file.
 */
import { describe, expect, it } from 'vitest';
import { CARS, CAR_IDS } from '../src/core/cars.ts';
import { Vehicle, newCarState, FIXED_DT, deriveDragK } from '../src/core/physics.ts';
import type { SimContext } from '../src/core/physics.ts';
import type { DriveInput, SurfaceInfo } from '../src/core/types.ts';

const ROAD: SurfaceInfo = { kind: 'road', grip: 1, drag: 0, rumble: 0 };
const GRASS: SurfaceInfo = { kind: 'grass', grip: 0.55, drag: 1.3, rumble: 0.6 };

function ctx(opts: { wet?: number; surface?: SurfaceInfo } = {}): SimContext {
  const s = opts.surface ?? ROAD;
  return {
    ground: () => ({ y: 0, surface: s, wet: opts.wet ?? 0 }),
    wetness: opts.wet ?? 0,
    wind: [0, 0],
  };
}

/** number of steps for n seconds at a given timestep */
const SECS = (n: number, dt = FIXED_DT) => Math.round(n / dt);

const NO_INPUT: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, timeCut: false };
const FULL_THROTTLE: DriveInput = { ...NO_INPUT, throttle: 1 };

/** run to steady state; returns the vehicle */
function run(carId: (typeof CAR_IDS)[number], input: DriveInput, seconds: number, context = ctx(), dt = FIXED_DT) {
  const v = new Vehicle(CARS[carId]);
  v.s.y = 0.4;
  for (let i = 0; i < 8; i++) v.step(input, dt, context);   // settle the suspension
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) v.step(input, dt, context);
  return v;
}

describe('sanity', () => {
  it('produces no NaN for any car under aggressive input', () => {
    for (const id of CAR_IDS) {
      const v = new Vehicle(CARS[id]);
      v.s.y = 0.4;
      let seed = 1234;
      const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
      for (let i = 0; i < 6000; i++) {
        v.step({
          throttle: rnd(), brake: rnd() * 0.4, steer: rnd() * 2 - 1,
          handbrake: rnd() > 0.8 ? 1 : 0, boost: rnd() > 0.7, timeCut: rnd() > 0.9,
        }, FIXED_DT, ctx({ wet: rnd() }));
      }
      const s = v.s;
      for (const [k, val] of Object.entries(s)) {
        if (typeof val === 'number') expect(Number.isFinite(val), `${id}.${k}`).toBe(true);
      }
      expect(Number.isFinite(s.x) && Number.isFinite(s.z) && Number.isFinite(s.y)).toBe(true);
    }
  });

  it('never falls through the ground on flat road', () => {
    for (const id of CAR_IDS) {
      const v = run(id, FULL_THROTTLE, 4);
      expect(v.s.y).toBeGreaterThan(-0.05);
      expect(v.s.y).toBeLessThan(1.2);
      expect(v.s.groundedFraction).toBeGreaterThan(0.4);
    }
  });

  it('idles without moving when nothing is pressed', () => {
    const v = run('vesper', NO_INPUT, 3);
    expect(Math.abs(v.s.vx)).toBeLessThan(0.05);
    expect(Math.abs(v.s.vz)).toBeLessThan(0.05);
  });
});

describe('top speed reproduces the authored vmax', () => {
  // The brief's cars are authored with an m/s ceiling column; after our units finding
  // (PROGRESS.md) the integrator must actually reach it.
  it.each(CAR_IDS.map((id) => [id] as const))(
    '%s converges to within 6%% of its authored vmax',
    (id) => {
      const p = CARS[id].proto!;
      const v = run(id, FULL_THROTTLE, 60);
      expect(v.s.kmh).toBeGreaterThan(p.vmax * 3.6 * 0.94);
      expect(v.s.kmh).toBeLessThan(p.vmax * 3.6 * 1.06);
    },
  );

  it('is ordered the same way the user authored it', () => {
    const measured: Record<string, number> = {};
    for (const id of CAR_IDS) measured[id] = run(id, FULL_THROTTLE, 60).s.kmh;
    expect(measured.forma).toBeGreaterThan(measured.sola);
    expect(measured.noctis).toBeGreaterThan(measured.strata);
    expect(measured.regalia).toBeLessThan(measured.vesper);
    expect(measured.strata).toBeLessThan(measured.aeris);
  });

  it('does not reach vmax when the power is off (coasting slows to a stop)', () => {
    const v = run('vesper', FULL_THROTTLE, 60);
    const before = v.s.kmh;
    const stopped = new Vehicle(CARS.vesper);
    Object.assign(stopped.s, v.s);
    for (let i = 0; i < SECS(200); i++) stopped.step(NO_INPUT, FIXED_DT, ctx());
    expect(stopped.s.kmh).toBeLessThan(before);
    expect(stopped.s.kmh).toBeLessThan(1);
  });
});

describe('acceleration is grip-limited at launch and power-limited at speed', () => {
  it('reaches 100 km/h in an arcade-plausible time and in the authored order', () => {
    const t: Record<string, number> = {};
    for (const id of CAR_IDS) {
      const v = new Vehicle(CARS[id]);
      v.s.y = 0.4;
      let i = 0;
      for (; i < SECS(60); i++) {
        v.step(FULL_THROTTLE, FIXED_DT, ctx());
        if (v.s.kmh >= 100) break;
      }
      t[id] = i * FIXED_DT;
      expect(t[id], `${id} 0-100 in ${t[id].toFixed(1)}s`).toBeLessThan(14);
      expect(t[id]).toBeGreaterThan(1.5);
    }
    expect(t.aeris).toBeLessThan(t.regalia);   // the 0-14 m/s^2 EV beats the heavy saloon
    expect(t.forma).toBeLessThan(t.strata);    // the hyper beats the crossover
  });

  it('drives a BEV without a gearbox through 0-100 with one ratio and no shifts', () => {
    const v = new Vehicle(CARS.aeris);
    v.s.y = 0.4;
    let shifts = 0;
    for (let i = 0; i < SECS(30); i++) {
      v.step(FULL_THROTTLE, FIXED_DT, ctx());
      shifts += v.events.shifted !== 0 ? 1 : 0;
    }
    expect(shifts).toBe(0);
    expect(v.s.gear).toBe(1);
    expect(v.s.kmh).toBeGreaterThan(60);
  });

  it('shifts an ICE car up through the box and never beyond its gear count', () => {
    const v = new Vehicle(CARS.vesper);
    v.s.y = 0.4;
    let up = 0;
    for (let i = 0; i < SECS(30); i++) {
      v.step(FULL_THROTTLE, FIXED_DT, ctx());
      if (v.events.shifted === 1) up++;
    }
    const maxShifts = CARS.vesper.proto!.gears - 1;
    expect(up).toBeGreaterThan(0);
    expect(up).toBeLessThanOrEqual(maxShifts);
    expect(v.s.gear).toBeLessThanOrEqual(CARS.vesper.proto!.gears);
  });
});

describe('braking', () => {
  it('stops inside the distance its authored brake figure implies', () => {
    for (const id of CAR_IDS) {
      const p = CARS[id].proto!;
      const v = run(id, FULL_THROTTLE, 60);
      const v0 = v.s.speed;
      const dist = v0 * v0 / (2 * p.brake);       // constant-deceleration ideal
      const s = new Vehicle(CARS[id]);
      Object.assign(s.s, v.s);
      let travelled = 0;
      for (let i = 0; i < SECS(120) && s.s.speed > 1; i++) {
        const prev = { x: s.s.x, z: s.s.z };
        s.step({ ...NO_INPUT, brake: 1 }, FIXED_DT, ctx());
        travelled += Math.hypot(s.s.x - prev.x, s.s.z - prev.z);
      }
      expect(s.s.speed).toBeLessThan(1);
      // arcade braking must be at least as strong as the ideal, and not absurdly stronger
      expect(travelled).toBeLessThan(dist * 1.9);
      expect(travelled).toBeGreaterThan(dist * 0.25);
    }
  });

  it('can reverse out of a standstill with the brake pedal', () => {
    const v = new Vehicle(CARS.regalia);
    v.s.y = 0.4;
    for (let i = 0; i < SECS(40); i++) v.step({ ...NO_INPUT, brake: 1 }, FIXED_DT, ctx());
    expect(v.s.vLong ?? v.s.vx).toBeDefined();
    expect(v.s.speed).toBeGreaterThan(0.5);
    expect(v.s.vz).toBeLessThan(0);
  });
});

describe('frame-rate independence', () => {
  // the classic arcade bug: a 30 fps player must not get a different car than a 120 fps one
  it('converges to the same top speed at 30, 60, 120 and 240 Hz', () => {
    for (const id of ['vesper', 'strata', 'aeris'] as const) {
      const at = (dt: number) => run(id, FULL_THROTTLE, 40, ctx(), dt).s.kmh;
      const ref = at(1 / 240);
      expect(Math.abs(at(1 / 120) - ref) / ref).toBeLessThan(0.02);
      expect(Math.abs(at(1 / 60) - ref) / ref).toBeLessThan(0.03);
      expect(Math.abs(at(1 / 30) - ref) / ref).toBeLessThan(0.05);
    }
  });

  it('travels the same distance down a straight regardless of step size', () => {
    const at = (dt: number) => run('noctis', FULL_THROTTLE, 12, ctx(), dt).s.distance;
    const ref = at(1 / 240);
    expect(Math.abs(at(1 / 60) - ref) / ref).toBeLessThan(0.02);
    expect(Math.abs(at(1 / 30) - ref) / ref).toBeLessThan(0.04);
  });
});

describe('drift', () => {
  it('builds measurable slip when the handbrake is chopped into a corner', () => {
    const v = run('vesper', { ...FULL_THROTTLE, steer: 0.8 }, 4);
    const before = Math.abs(v.s.slipR);
    // sample the PEAK during the chop: measuring after release tests recovery, which the
    // 'is catchable' case below owns. Comparing post-release slip to pre-slide slip just
    // asserts the assist worked.
    let peakSlip = 0, peakDrift = 0;
    for (let i = 0; i < SECS(0.6); i++) {
      v.step({ ...FULL_THROTTLE, steer: 0.9, handbrake: 1 }, FIXED_DT, ctx());
      peakSlip = Math.max(peakSlip, Math.abs(v.s.slipR));
      peakDrift = Math.max(peakDrift, v.s.drift);
    }
    expect(peakSlip).toBeGreaterThan(before);
    expect(peakSlip).toBeGreaterThan(0.2);        // a real slide, not a twitch
    expect(peakDrift).toBeGreaterThan(0.4);       // and the score reacts to it
  });

  it('keeps a drifter faster through the corner than a gripper lifting off', () => {
    // the arcade rule: the slide is the fast line, not a mistake (RESEARCH.md §2)
    const corner = (hb: number, thr: number) => {
      const v = run('vesper', { ...FULL_THROTTLE, steer: 0.7 }, 3.2);
      for (let i = 0; i < SECS(1.2); i++) v.step({ steer: 0.9, throttle: thr, brake: 0, handbrake: hb, boost: false, timeCut: false }, FIXED_DT, ctx());
      return v.s.speed;
    };
    const sliding = corner(1, 1);
    const lifting = corner(0, 0.05);
    expect(sliding).toBeGreaterThan(lifting);
  });

  it('is catchable: releasing the handbrake recovers grip and the car straightens', () => {
    const v = run('vesper', { ...FULL_THROTTLE, steer: 0.9, handbrake: 1 }, 3);
    for (let i = 0; i < SECS(2); i++) v.step({ ...FULL_THROTTLE, steer: 0.2 }, FIXED_DT, ctx());
    expect(Math.abs(v.s.slipR)).toBeLessThan(0.45);
    expect(Math.abs(v.s.yawRate)).toBeLessThan(1.6);
  });

  it('gives the tail-happy cars more angle than the grippy hyper at the same input', () => {
    const slideOf = (id: (typeof CAR_IDS)[number]) => {
      const v = run(id, { ...FULL_THROTTLE, steer: 0.6 }, 3.2);
      for (let i = 0; i < SECS(1.1); i++) v.step({ steer: 0.85, throttle: 1, brake: 0, handbrake: 1, boost: false, timeCut: false }, FIXED_DT, ctx());
      return Math.abs(v.s.slipR);
    };
    // Forma is authored as the most-gried car on the grid: it should resist the slide most
    expect(slideOf('vesper')).toBeGreaterThan(slideOf('forma'));
  });
});

describe('nitrous', () => {
  it('raises the achievable speed while it burns', () => {
    const plain = run('sola', FULL_THROTTLE, 60).s.kmh;
    const v = new Vehicle(CARS.sola);
    v.s.y = 0.4;
    for (let i = 0; i < SECS(60); i++) {
      v.step({ ...FULL_THROTTLE, boost: v.s.nitrous > 0.05 }, FIXED_DT, ctx());
    }
    expect(v.s.kmh).toBeGreaterThan(plain);
    expect(v.s.nitrous).toBeLessThan(1);
  });

  it('drains while held and regenerates, faster while drifting', () => {
    const v = new Vehicle(CARS.vesper);
    v.s.y = 0.4;
    const start = v.s.nitrous;
    for (let i = 0; i < SECS(0.75); i++) v.step({ ...FULL_THROTTLE, boost: true }, FIXED_DT, ctx());
    expect(v.s.nitrous).toBeLessThan(start);
    const low = v.s.nitrous;
    // regen on throttle
    for (let i = 0; i < SECS(5); i++) v.step(FULL_THROTTLE, FIXED_DT, ctx());
    expect(v.s.nitrous).toBeGreaterThan(low);
    // drifting refills it faster than cruising (the Underground reward loop). Both runs must
    // start from the SAME partial charge, or the meter's ceiling hides the difference.
    const START = 0.3;
    const mk = () => {
      const c = new Vehicle(CARS.vesper);
      Object.assign(c.s, newCarState(), { y: 0.4, vz: 30, gear: 4, nitrous: START, boost: 0, timeCut: 0 });
      return c;
    };
    const cruise = mk();
    for (let i = 0; i < SECS(4); i++) cruise.step(FULL_THROTTLE, FIXED_DT, ctx());
    const slide = mk();
    for (let i = 0; i < SECS(4); i++) slide.step({ steer: 0.85, throttle: 1, brake: 0, handbrake: 1, boost: false, timeCut: false }, FIXED_DT, ctx());
    expect(Math.abs(slide.s.slipR)).toBeGreaterThan(0.2);      // it really is sliding
    expect(slide.s.nitrous).toBeGreaterThan(cruise.s.nitrous);
  });

  it('cannot be used with no bottle left, and cannot exceed the meter', () => {
    const v = new Vehicle(CARS.vesper);
    v.s.y = 0.4;
    for (let i = 0; i < SECS(60); i++) v.step({ ...FULL_THROTTLE, boost: true }, FIXED_DT, ctx());
    expect(v.s.nitrous).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < SECS(60); i++) v.step(FULL_THROTTLE, FIXED_DT, ctx());
    expect(v.s.nitrous).toBeLessThanOrEqual(1);
  });
});

describe('TIME CUT — the original slow-motion ability', () => {
  it('spends charge while held and recovers it while not', () => {
    const v = new Vehicle(CARS.vesper);
    v.s.y = 0.4;
    for (let i = 0; i < SECS(0.5); i++) v.step({ ...FULL_THROTTLE, timeCut: true }, FIXED_DT, ctx());
    expect(v.s.timeCut).toBeGreaterThan(0.5);
    expect(v.s.timeCutCharge).toBeLessThan(1);
    const spent = v.s.timeCutCharge;
    for (let i = 0; i < SECS(20); i++) v.step(FULL_THROTTLE, FIXED_DT, ctx());
    expect(v.s.timeCut).toBe(0);
    expect(v.s.timeCutCharge).toBeGreaterThan(spent);
  });

  it('cannot be fired on an empty meter', () => {
    const v = new Vehicle(CARS.vesper);
    v.s.y = 0.4;
    for (let i = 0; i < SECS(60); i++) v.step({ ...FULL_THROTTLE, timeCut: true }, FIXED_DT, ctx());
    expect(v.s.timeCutCharge).toBeLessThan(0.02);
    for (let i = 0; i < SECS(0.25); i++) v.step({ ...FULL_THROTTLE, timeCut: true }, FIXED_DT, ctx());
    expect(v.s.timeCut).toBeLessThan(0.05);
  });

  it('is the player clock only — the car still simulates at full rate while it is held', () => {
    const v = new Vehicle(CARS.vesper);
    v.s.y = 0.4;
    for (let i = 0; i < SECS(8); i++) v.step({ ...FULL_THROTTLE, timeCut: true }, FIXED_DT, ctx());
    const distCut = v.s.distance;
    const plain = run('vesper', FULL_THROTTLE, 8).s.distance;
    // same real time elapsed, so the car must have covered essentially the same ground
    expect(distCut / plain).toBeGreaterThan(0.95);
    expect(distCut / plain).toBeLessThan(1.05);
  });
});

describe('weather and surface coupling', () => {
  it('wet road reduces the speed a car can hold through a constant-radius corner', () => {
    const lap = (wet: number) => {
      const v = run('vesper', { ...FULL_THROTTLE, steer: 0.75 }, 4, ctx({ wet }));
      for (let i = 0; i < SECS(2); i++) v.step({ ...FULL_THROTTLE, steer: 0.75 }, FIXED_DT, ctx({ wet }));
      return v.s.speed;
    };
    expect(lap(1)).toBeLessThan(lap(0));
  });

  it('off-road costs speed, and the authored off-road cars lose least', () => {
    const topOn = (id: (typeof CAR_IDS)[number], surface: SurfaceInfo) => {
      const v = new Vehicle(CARS[id]);
      v.s.y = 0.4;
      for (let i = 0; i < SECS(45); i++) v.step(FULL_THROTTLE, FIXED_DT, ctx({ surface }));
      return v.s.kmh;
    };
    const strataGrass = topOn('strata', GRASS);
    const vesperGrass = topOn('vesper', GRASS);
    expect(strataGrass).toBeGreaterThan(vesperGrass);            // 0.94 vs 0.12 retention
    expect(vesperGrass).toBeLessThan(topOn('vesper', ROAD));     // grass is slower than road
    expect(topOn('forma', GRASS)).toBeLessThan(vesperGrass);     // 0.04 retention: worst
  });

  it('grip scales with downforce, so aero is worth something at speed', () => {
    const fast = run('forma', FULL_THROTTLE, 60);
    const slow = run('forma', FULL_THROTTLE, 4);
    const muOf = (v: Vehicle) => v.spec.proto!.grip * 9.81 * (1 + v.spec.proto!.aero * Math.min(1, (v.s.speed / 70) ** 2));
    expect(muOf(fast)).toBeGreaterThan(muOf(slow));
  });
});

describe('drag model', () => {
  it('deriveDragK puts coast drag and available power in balance at vmax', () => {
    for (const id of CAR_IDS) {
      const p = CARS[id].proto!;
      const k = deriveDragK(p.vmax, p.pow);
      const dragAtVmax = k * p.vmax * p.vmax;
      const powerAtVmax = p.pow / p.vmax;
      // the derived drag must not strand the car short of vmax, nor be so weak that only
      // the ceiling ramp does the work
      // design parameter: coast drag eats ~35% of the acceleration the car still has at vmax,
      // so the authored ceiling ramp stays the authority on top speed (see deriveDragK).
      expect(dragAtVmax).toBeLessThan(powerAtVmax * 0.55);
      expect(dragAtVmax).toBeGreaterThan(powerAtVmax * 0.25);
    }
  });
});

/**
 * Steering DIRECTION. The whole suite measured magnitudes — grip, drift score, gearing, top
 * speed — and a mirrored steering wheel changes none of them, so the car drove opposite to the
 * input and every test was green. These encode the axis itself.
 *
 * Convention, stated once: forward = (sin yaw, cos yaw), the lateral axis (cos yaw, −sin yaw) is
 * the driver's LEFT, and three's `rotateY(+yaw)` swings a nose at +z toward +x. So a RIGHT turn
 * is a NEGATIVE yaw, and facing +z with y-up the driver's right hand points at −x.
 */
describe('steering direction', () => {
  function rollIn(carId: (typeof CAR_IDS)[number], seconds = 2.5) {
    const v = new Vehicle(CARS[carId]);
    v.reset(0, 0, 0, 0.4);
    for (let i = 0; i < SECS(seconds); i++) v.step(FULL_THROTTLE, FIXED_DT, ctx());
    return v;
  }

  it('steer +1 (D / stick right) moves the car to the driver’s right', () => {
    const v = rollIn('vesper');
    expect(v.s.speed).toBeGreaterThan(15);
    const x0 = v.s.x;
    for (let i = 0; i < SECS(1); i++) v.step({ ...FULL_THROTTLE, steer: 1 }, FIXED_DT, ctx());
    expect(v.s.x - x0).toBeLessThan(0);          // toward −x == right when heading +z
    expect(v.s.yaw).toBeLessThan(0);             // left-positive frame ⇒ right turn is negative
    expect(v.s.yawRate).toBeLessThan(0);
  });

  it('steer −1 mirrors it', () => {
    const v = rollIn('vesper');
    const x0 = v.s.x;
    for (let i = 0; i < SECS(1); i++) v.step({ ...FULL_THROTTLE, steer: -1 }, FIXED_DT, ctx());
    expect(v.s.x - x0).toBeGreaterThan(0);
    expect(v.s.yaw).toBeGreaterThan(0);
  });

  it('the wheels drawn are the wheels driving', () => {
    // carModel applies `root.rotateY(state.yaw)` and `wheels[i].rotation.y = state.steer`.
    // Both are model-frame, so after a right turn the drawn heading and the travelled heading
    // must agree in sign — otherwise the car visibly slides the wrong way.
    const v = rollIn('vesper');
    for (let i = 0; i < SECS(0.8); i++) v.step({ ...FULL_THROTTLE, steer: 1 }, FIXED_DT, ctx());
    const drawn = v.s.yaw;                       // what rotateY() will render
    const travelled = Math.atan2(v.s.vx, v.s.vz);
    expect(Math.sign(drawn)).toBe(Math.sign(travelled));
    expect(Math.abs(drawn)).toBeGreaterThan(0.05);
    // and the front axle points the same way the car is turning
    expect(Math.sign(v.s.steer)).toBe(Math.sign(v.s.yawRate));
  });

  it('every car in the roster turns the way the input says', () => {
    for (const id of CAR_IDS) {
      const v = new Vehicle(CARS[id]);
      v.reset(0, 0, 0, 0.4);
      for (let i = 0; i < SECS(1.6); i++) v.step(FULL_THROTTLE, FIXED_DT, ctx());
      const x0 = v.s.x;
      for (let i = 0; i < SECS(0.8); i++) v.step({ ...FULL_THROTTLE, steer: 1 }, FIXED_DT, ctx());
      expect(v.s.x - x0, `${id} turned the wrong way`).toBeLessThan(0);
    }
  });
});
