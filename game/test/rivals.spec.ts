/**
 * Rival AI. The point of these tests is that a rival is a driver, not a script: its pace comes
 * from its own car spec and the track's own geometry, and it holds its line without wobbling into
 * the barriers. A rival that only looks right in a browser is not verifiable, so the controller is
 * exercised against the real simulation here.
 */
import { describe, expect, it } from 'vitest';
import { CARS } from '../src/core/cars.ts';
import { Vehicle, FIXED_DT } from '../src/core/physics.ts';
import { buildTestTrack } from '../src/core/track.ts';
import {
  brakeBudget, cornerBudget, createRivalAI, gapMetres, positionOf, pursuitSteer, rivalRoster,
  speedCommand, speedProfile, standings, turnRateAt,
} from '../src/game/rivals.ts';

const track = buildTestTrack();
const pts = track.pts;
const spacing = pts[1].s - pts[0].s;

function ctx() {
  return {
    ground: (x: number, z: number, y: number) => track.sample(x, z, y),
    walls: (x: number, z: number, y: number, r: number) => track.wallSample(x, z, y, r),
    wetness: 0,
    wind: [0, 0] as [number, number],
  };
}

describe('pace planning', () => {
  const spec = CARS.vesper;

  it('stays inside the car: never over vmax, never below a crawl', () => {
    const p = speedProfile(track, spec, 1);
    const vmax = spec.proto!.vmax;
    for (const v of p) {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(6);
      expect(v).toBeLessThanOrEqual(vmax + 1e-6);
    }
  });

  it('slows for corners — the slow points ARE the cornered points', () => {
    const p = speedProfile(track, spec, 1);
    // Float32Array.map returns a Float32Array, so order the indices with a plain loop instead.
    const order: number[] = [];
    for (let i = 0; i < p.length; i++) order.push(i);
    order.sort((a, b) => p[a] - p[b]);
    const slow = order.slice(0, 40).map((i) => Math.abs(turnRateAt(pts, i, spacing)));
    const fast = order.slice(-40).map((i) => Math.abs(turnRateAt(pts, i, spacing)));
    const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
    expect(mean(slow)).toBeGreaterThan(mean(fast) * 3);
  });

  it('a grippier car plans a faster lap', () => {
    const mean = (a: Float32Array) => [...a].reduce((s, v) => s + v, 0) / a.length;
    const quick = mean(speedProfile(track, CARS.vesper, 1));     // grip 1.42
    const heavy = mean(speedProfile(track, CARS.regalia, 1));    // heavy grand tourer
    expect(quick).toBeGreaterThan(heavy);
    // and skill raises pace within one car
    expect(mean(speedProfile(track, CARS.vesper, 1))).toBeGreaterThan(
      mean(speedProfile(track, CARS.vesper, 0.55)));
  });

  it('braking is planned early, not at the corner', () => {
    const p = speedProfile(track, spec, 1);
    // find the slowest point, then check that 25 m BEFORE it the plan is already below the
    // free-standing corner speed — that is the v² = v₀² + 2ad sweep doing its job
    let slow = 0;
    for (let i = 1; i < p.length; i++) if (p[i] < p[slow]) slow = i;
    const before = p[(slow - Math.round(25 / spacing) + p.length) % p.length];
    expect(before).toBeGreaterThan(p[slow]);
    expect(before).toBeLessThan(spec.proto!.vmax);
  });

  it('budgets are sane physical numbers', () => {
    const a = cornerBudget(spec, 1);
    expect(a).toBeGreaterThan(6);
    expect(a).toBeLessThan(30);                     // ~3 g is not available on tyres
    const b = brakeBudget(spec);
    expect(b).toBeGreaterThan(6);
    expect(b).toBeLessThan(25);
  });
});

describe('pursuit steering (the AI frame bridge)', () => {
  it('a target straight ahead is straight ahead', () => {
    expect(Math.abs(pursuitSteer(0, 0, 0, 0, 50))).toBeLessThan(0.02);
  });

  it('a target to the driver’s RIGHT asks for RIGHT steer', () => {
    // facing +z with y up ⇒ the driver's right hand points at −x. Input is right-positive, and
    // the model's heading increases toward the left, so this is the sign that was inverted for
    // the player. The AI must not repeat that mistake.
    expect(pursuitSteer(0, 0, 0, -6, 25)).toBeGreaterThan(0.2);
    expect(pursuitSteer(0, 0, 0, 6, 25)).toBeLessThan(-0.2);
  });

  it('never asks for more than full lock, even when spun around', () => {
    const s = pursuitSteer(0, 0, 0, 0, -30);
    expect(Math.abs(s)).toBeLessThanOrEqual(1);
    expect(Number.isFinite(s)).toBe(true);
  });
});

describe('speed command', () => {
  it('accelerates when short of target and brakes when over', () => {
    expect(speedCommand(10, 40).throttle).toBeGreaterThan(0.5);
    expect(speedCommand(10, 40).brake).toBe(0);
    expect(speedCommand(60, 30).brake).toBeGreaterThan(0.5);
    expect(speedCommand(60, 30).throttle).toBe(0);
    const near = speedCommand(30, 30.2);
    expect(near.throttle + near.brake).toBe(0);      // the dead band stops throttle buzz
  });
});

describe('a rival driving the real simulation', () => {
  function drive(carId: 'vesper' | 'regalia', seconds: number, seed = 7) {
    const spec = CARS[carId];
    const profile = rivalRoster([carId], { [carId]: spec.name }, 1)[0];
    const ai = createRivalAI(track, spec, { ...profile, id: 'x' }, seed);
    const v = new Vehicle(spec);
    const p = pts[4];
    v.reset(p.x, p.z, Math.atan2(p.dirX, p.dirZ), p.y + spec.gearing.wheelRadiusM + 0.2);
    const c = ctx();
    let maxLat = 0, sumSpeed = 0, sumSteer = 0, contacts = 0;
    const steps = Math.round(seconds / FIXED_DT);
    for (let i = 0; i < steps; i++) {
      const input = ai.step(v.s, FIXED_DT);
      v.step(input, FIXED_DT, c);
      maxLat = Math.max(maxLat, Math.abs(ai.rival.lat));
      sumSpeed += v.s.speed;
      sumSteer += Math.abs(input.steer);
      if (Math.abs(v.events.impact) > 0.1) contacts++;
    }
    return {
      s: v.s.x, z: v.s.z, travelled: ai.rival.s, maxLat, contacts,
      meanSpeed: sumSpeed / steps, meanSteer: sumSteer / steps,
      progress: track.progress(v.s.x, v.s.z).t, laps: v.s.x,
    };
  }

  it('drives the circuit: keeps to it, keeps moving, and does not saw at the wheel', () => {
    const r = drive('vesper', 45);
    expect(r.meanSpeed).toBeGreaterThan(22);              // actually driving, not grinding a wall
    // 0.07 m of overhang onto the painted edge is racing; two metres off the tarmac is broken.
    expect(r.maxLat).toBeLessThan(track.width / 2 + 1.2);
    expect(r.meanSteer).toBeLessThan(0.55);               // smooth inputs, no limit-cycle wobble
    expect(r.contacts).toBeLessThan(20);                  // 5400 steps, so occasional contact is fine
  }, 60_000);

  it('is deterministic — same seed, same drive', () => {
    const a = drive('vesper', 12, 1234);
    const b = drive('vesper', 12, 1234);
    expect(a.progress).toBeCloseTo(b.progress, 9);
    expect(a.meanSpeed).toBeCloseTo(b.meanSpeed, 9);
  }, 60_000);

  it('a heavier, less grippy car is slower around it', () => {
    const quick = drive('vesper', 20, 99);
    const heavy = drive('regalia', 20, 99);
    expect(quick.meanSpeed).toBeGreaterThan(heavy.meanSpeed * 1.02);
  }, 60_000);
});

describe('race positions', () => {
  const rows = [
    { id: 'p', name: 'Player', lap: 2, t: 0.35 },
    { id: 'a', name: 'Rival A', lap: 2, t: 0.61 },
    { id: 'b', name: 'Rival B', lap: 3, t: 0.10 },
    { id: 'c', name: 'Rival C', lap: 2, t: 0.35, finished: true },
  ];

  it('orders by lap, then progress', () => {
    const s = standings(rows);
    expect(s[0].id).toBe('c');            // finished first, whoever crossed first
    expect(s[1].id).toBe('b');            // most laps
    expect(s[2].id).toBe('a');            // same lap, further along
    expect(s[3].id).toBe('p');
  });

  it('reports the player’s position and the field size', () => {
    expect(positionOf(rows, 'p')).toEqual({ p: 4, n: 4 });
    expect(positionOf(rows, 'b')).toEqual({ p: 2, n: 4 });
    expect(positionOf(rows, 'ghost').p).toBeGreaterThan(0);
  });

  it('turns positions into a real gap in metres', () => {
    const a = { id: 'a', name: '', lap: 3, t: 0.5 };
    const b = { id: 'b', name: '', lap: 2, t: 0.5 };
    expect(gapMetres(a, b, 1000)).toBeCloseTo(1000, 6);
    const close = { id: 'c', name: '', lap: 3, t: 0.52 };
    expect(gapMetres(close, a, 1000)).toBeCloseTo(20, 6);
    expect(gapMetres(b, a, 1000)).toBeCloseTo(-1000, 6);   // behind is negative
  });

  it('a rival overtaking the player changes the order', () => {
    const before = standings([{ id: 'p', name: '', lap: 1, t: 0.8 }, { id: 'a', name: '', lap: 1, t: 0.7 }]);
    expect(before[0].id).toBe('p');
    const after = standings([{ id: 'p', name: '', lap: 1, t: 0.8 }, { id: 'a', name: '', lap: 2, t: 0.1 }]);
    expect(after[0].id).toBe('a');
  });
});
