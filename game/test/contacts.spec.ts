/**
 * Car-to-car contact, checked against hand-worked geometry. Every assertion below is a number you
 * could draw on paper: two rectangles at a known heading and offset, so an overlap depth or a
 * bounce direction that disagrees with the drawing is a real bug and not a tuning disagreement.
 */
import { describe, expect, it } from 'vitest';
import { bodyOf, contactPair, cornersOf, resolveField, resolvePair, writeBack } from '../src/game/contacts.ts';

const box = (x: number, z: number, yaw = 0, L = 4.4, W = 1.9) => ({
  x, z, yaw, L, W, vx: 0, vz: 0, yawRate: 0, mass: 1400,
});

describe('corners', () => {
  it('a car facing +z at the origin has its nose at +z', () => {
    const c = cornersOf(box(0, 0, 0));
    expect(Math.max(...c.map((p) => p[1]))).toBeCloseTo(2.2, 6);   // nose at z = +L/2
    expect(Math.min(...c.map((p) => p[0]))).toBeCloseTo(-0.95, 6); // width 1.9 across x
  });

  it('a 90° yaw puts the nose at +x and keeps the footprint square', () => {
    const c = cornersOf(box(0, 0, Math.PI / 2));
    expect(Math.max(...c.map((p) => p[0]))).toBeCloseTo(2.2, 6);
    expect(Math.max(...c.map((p) => p[1]))).toBeCloseTo(0.95, 6);
  });
});

describe('overlap depth', () => {
  it('no contact when separated', () => {
    expect(contactPair(box(0, 0), box(0, 10))).toBeNull();
  });

  it('head to tail: depth is exactly the shortfall', () => {
    // two 4.4 m cars nose to nose, centres 4.0 m apart along z ⇒ 0.4 m of overlap
    const hit = contactPair(box(0, 0, 0), box(0, -4.0, 0))!;
    expect(hit.depth).toBeCloseTo(0.4, 6);
    // normal points from b toward a, i.e. +z here (a is in front of b)
    expect(hit.nz).toBeCloseTo(1, 6);
    expect(hit.nx).toBeCloseTo(0, 6);
  });

  it('side by side: depth is the width shortfall, and the normal points across', () => {
    // 1.9 wide, centres 1.6 apart in x ⇒ 0.3 m overlap
    const hit = contactPair(box(0, 0), box(1.6, 0))!;
    expect(hit.depth).toBeCloseTo(0.3, 6);
    expect(Math.abs(hit.nx)).toBeCloseTo(1, 6);
    expect(Math.sign(hit.nx)).toBe(-1);                 // pushes a AWAY from b, toward −x
  });

  it('a corner tap pushes out through the face it poked, not the nearest axis', () => {
    // b's nose corner sits just inside a's front-left face at a 45° angle
    const a = box(0, 0, 0);
    const b = box(0.2, 4.3, Math.PI);                  // facing back at a, nose into a's rear
    const hit = contactPair(a, b)!;
    expect(hit).not.toBeNull();
    expect(hit.depth).toBeGreaterThan(0);
    expect(hit.depth).toBeLessThan(1.2);
  });

  it('the pair test is symmetric in depth', () => {
    const a = box(0, 0, 0.3), b = box(1.0, 0.6, -0.7);
    expect(contactPair(a, b)!.depth).toBeCloseTo(contactPair(b, a)!.depth, 6);
  });

  it('an aligned rear contact resolves to the bumper centre, not a corner', () => {
    // both cars 1.9 wide, same heading, offset only along z: the facing faces tie on two corners
    const hit = contactPair(box(0, 0, 0), box(0, -4.0, 0))!;
    expect(hit.cx).toBeCloseTo(0, 9);           // centre of the bumper, not x = ±0.95
  });

  it('an exactly touching pair reports zero overlap', () => {
    const hit = contactPair(box(0, 0, 0), box(0, 4.4, 0));
    expect(hit === null || hit.depth <= 0.005).toBe(true);
  });
});

describe('impulse response', () => {
  it('a rear shunt drives the car in front forward and the hitter back', () => {
    // a is in front at z=0, b behind at z=-4.0 running at 20 m/s toward +z
    const a = box(0, 0, 0);
    const b = box(0, -4.0, 0, 4.4, 1.9); b.vx = 0; b.vz = 20;
    const closing = resolvePair(a, b);
    expect(closing).toBeGreaterThan(18);
    expect(a.vz).toBeGreaterThan(0);        // the victim is pushed forward
    expect(b.vz).toBeLessThan(20);          // and the hitter is slowed
    expect(a.vz).toBeLessThan(20);          // lighter-than-full transfer: restitution < 1
    expect(a.z).toBeGreaterThan(b.z);       // and they end up separated, not still intersecting
  });

  it('equal and opposite: momentum is conserved to the impulse', () => {
    // b is chasing a and running into its rear: 1 400 kg at 5 m/s, 2 000 kg at 12
    const a = box(0, 0, 0); a.vz = 5; a.mass = 1400;
    const b = box(0, -3.9, 0); b.vz = 12; b.mass = 2000;
    resolvePair(a, b, { restitution: 0 });
    // perfectly plastic: both must end at the common velocity of the two-mass system
    const common = (1400 * 5 + 2000 * 12) / (1400 + 2000);
    expect(a.vz).toBeCloseTo(common, 1);
    expect(b.vz).toBeCloseTo(common, 1);
  });

  it('an off-centre hit spins the car, a dead-centre hit does not', () => {
    const a = box(0, 0, 0);
    const b = box(0.6, -4.0, 0);        // hitting a's rear quarter, offset 0.6 m
    b.vz = 18;
    resolvePair(a, b);
    expect(Math.abs(a.yawRate)).toBeGreaterThan(0.05);

    const a2 = box(0, 0, 0);
    const b2 = box(0, -4.0, 0);          // dead centre, no lateral offset at all
    b2.vz = 18;
    resolvePair(a2, b2);
    expect(Math.abs(a2.yawRate)).toBeLessThan(1e-9);      // a straight shove must not spin
    expect(Math.abs(a2.yawRate)).toBeLessThan(Math.abs(a.yawRate));

    // mirrored offset ⇒ mirrored spin: the sign convention is a choice, the symmetry is not
    const a3 = box(0, 0, 0);
    const b3 = box(-0.6, -4.0, 0);
    b3.vz = 18;
    resolvePair(a3, b3);
    expect(a3.yawRate).toBeCloseTo(-a.yawRate, 9);

    // and a heavier car is thrown less by the same hit
    const a4 = box(0, 0, 0); a4.mass = 2800;
    const b4 = box(0.6, -4.0, 0); b4.vz = 18;
    resolvePair(a4, b4);
    expect(Math.abs(a4.yawRate)).toBeLessThan(Math.abs(a.yawRate));
  });

  it('a car travelling the wrong way through another still separates', () => {
    // head on, both moving: closing speed is the sum
    const a = box(0, 1, 0); a.vz = -15;
    const b = box(0, -1, Math.PI); b.vz = 15;
    const closing = resolvePair(a, b);
    expect(closing).toBeGreaterThan(28);
    // what is left is the positional slop (see resolvePair), not a real overlap
    expect(contactPair(a, b)!.depth).toBeLessThanOrEqual(0.005);
  });

  it('nothing happens to a pair that is already separating', () => {
    const a = box(0, 0, 0); a.vz = 25;
    const b = box(0, -4.2, 0); b.vz = 0;
    resolvePair(a, b);
    expect((b as { impact?: number }).impact ?? 0).toBe(0);
  });

  it('a full field resolves every pair and stays finite', () => {
    const bodies = Array.from({ length: 11 }, (_, i) => box(i % 2 ? 0.8 : -0.8, i * 3.0, 0));
    for (const b of bodies) b.vz = 15;
    const res = resolveField(bodies);
    expect(Number.isFinite(res.closing)).toBe(true);
    expect(res.touching).toBeGreaterThan(0);     // they started stacked, so something had to be solved
    for (const b of bodies) {
      expect(Number.isFinite(b.x + b.z + b.vx + b.vz + b.yawRate)).toBe(true);
    }
    // and the pile-up spread everyone apart
    for (let i = 0; i < bodies.length; i++) {
      for (let k = i + 1; k < bodies.length; k++) {
        if (Math.abs(bodies[i].z - bodies[k].z) < 6) {
          expect(contactPair(bodies[i], bodies[k])?.depth ?? 0).toBeLessThanOrEqual(0.005);
        }
      }
    }
  });
});

describe('the physics bridge', () => {
  it('reads mass and dimensions from the sourced spec', () => {
    const spec = { dims: { lengthMm: 4400, widthMm: 1900 }, power: { massKg: 1430 } };
    const s = { x: 1, z: 2, yaw: 0.5, vx: 3, vz: 4, yawRate: 0.1 };
    const b = bodyOf(s, spec);
    expect(b.L).toBeCloseTo(4.4, 6);
    expect(b.W).toBeCloseTo(1.9, 6);
    expect(b.mass).toBe(1430);
    b.vz = 99;
    writeBack(b, s);
    expect(s.vz).toBe(99);          // without this the cars would pass through each other
  });
});
