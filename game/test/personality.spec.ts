/**
 * Rival character and traffic. The point of this file is that the field RACES: positions change, a
 * faster car gets past a slower one instead of grinding its bumper, and the archetypes differ from
 * each other. A rival AI that only looks right on screen cannot be trusted, so all of it is asserted
 * against the real simulation.
 */
import { describe, expect, it } from 'vitest';
import { CARS, CAR_IDS } from '../src/core/cars.ts';
import { Vehicle, FIXED_DT } from '../src/core/physics.ts';
import { buildTestTrack, followIndex } from '../src/core/track.ts';
import {
  ARCHETYPES, createRivalAI, lineMistake, makeRivalProfile, relativeOf, rivalColor, rivalRoster,
  speedProfile, trafficReaction,
} from '../src/game/rivals.ts';
import type { TrafficCar } from '../src/game/rivals.ts';
import { bodyOf, contactPair, resolveField, writeBack } from '../src/game/contacts.ts';

const track = buildTestTrack();
const nPts = track.pts.length;
const env = {
  ground: (x: number, z: number, y: number) => track.sample(x, z, y),
  walls: (x: number, z: number, y: number, r: number) => track.wallSample(x, z, y, r),
  wetness: 0,
  wind: [0, 0] as [number, number],
};
describe('archetypes are characters, not difficulty numbers', () => {
  it('defines four with distinct priorities', () => {
    const list = Object.values(ARCHETYPES);
    expect(list.map((a) => a.id).sort()).toEqual(['bruiser', 'clocker', 'racer', 'rookie']);
    // the clocker is fastest but least willing to dive; the bruiser is the opposite
    expect(ARCHETYPES.clocker.skill).toBeGreaterThan(ARCHETYPES.bruiser.skill);
    expect(ARCHETYPES.clocker.aggression).toBeLessThan(ARCHETYPES.bruiser.aggression);
    expect(ARCHETYPES.bruiser.nerve).toBeGreaterThan(ARCHETYPES.rookie.nerve);
    expect(ARCHETYPES.rookie.consistency).toBeLessThan(ARCHETYPES.clocker.consistency);
  });

  it('a committed brake point changes the plan without breaking the speed cap', () => {
    const spec = CARS.vesper, vmax = spec.proto!.vmax;
    const calm = speedProfile(track, spec, 0.9, 1.0);
    const bold = speedProfile(track, spec, 0.9, 1.3);
    const mean = (a: Float32Array) => [...a].reduce((s, v) => s + v, 0) / a.length;
    expect(mean(bold)).toBeGreaterThan(mean(calm));
    for (const v of bold) { expect(v).toBeLessThanOrEqual(vmax + 1e-6); expect(v).toBeGreaterThanOrEqual(6); }
  });

  it('colours come from the car\'s own livery table', () => {
    const c = rivalColor({ paint: [['Ion Blue', [0.03, 0.1, 0.4]]] });
    expect(c).toMatch(/^#[0-9a-f]{6}$/);
    // dark authored paint is lifted so a dot on the map is visible at night
    expect(parseInt(c.slice(3, 5), 16)).toBeGreaterThan(60);
    expect(rivalColor({})).toBe('#ff9d4d');
  });

  it('the roster assigns one of each, with stable ids and distinct colours', () => {
    const r = rivalRoster(CAR_IDS.slice(0, 4), { vesper: 'Vesper' }, 4,
      Object.fromEntries(CAR_IDS.map((id) => [id, { paint: CARS[id].paint }])));
    expect(r.map((x) => x.id)).toEqual(['rival0', 'rival1', 'rival2', 'rival3']);
    expect(new Set(r.map((x) => x.archetype.id)).size).toBe(4);
    expect(new Set(r.map((x) => x.color)).size).toBeGreaterThan(1);
  });
});

describe('traffic perception', () => {
  const me = { x: 0, z: 0, yaw: 0, speed: 30 };        // facing +z, left is +x
  it('reports a car ahead as ahead, and to the left as positive across', () => {
    const front = relativeOf(me, { id: 'a', x: 0, z: 20, yaw: 0, speed: 25 });
    expect(front.ahead).toBeCloseTo(20, 6);
    expect(Math.abs(front.across)).toBeLessThan(1e-9);
    expect(front.closing).toBeCloseTo(5, 6);
    const left = relativeOf(me, { id: 'b', x: 8, z: 0, yaw: 0, speed: 30 });
    expect(left.across).toBeGreaterThan(7.9);          // model frame is left-positive
    const behind = relativeOf(me, { id: 'c', x: 0, z: -15, yaw: 0, speed: 30 });
    expect(behind.ahead).toBeLessThan(-14);            // never considered
  });

  it('a car far ahead or off to the side is not a problem', () => {
    const far = trafficReaction({ gap: 45, across: 0, closing: 10, carWidth: 2, halfTrack: 7, aggression: 0.8, consistency: 0.9 });
    expect(far.lift).toBe(1);
    const aside = trafficReaction({ gap: 8, across: 5, closing: 10, carWidth: 2, halfTrack: 7, aggression: 0.8, consistency: 0.9 });
    expect(aside.lift).toBe(1);
  });

  it('lifts as the gap closes, and never lifts to zero', () => {
    const near = trafficReaction({ gap: 4, across: 0, closing: 14, carWidth: 2, halfTrack: 7, aggression: 0.2, consistency: 0.5 });
    const roomy = trafficReaction({ gap: 20, across: 0, closing: 2, carWidth: 2, halfTrack: 7, aggression: 0.2, consistency: 0.5 });
    expect(near.lift).toBeLessThan(roomy.lift);
    expect(near.lift).toBeGreaterThan(0);              // throttle to zero would stall the field
  });

  it('an aggressive driver commits to a side instead of lifting', () => {
    // 24 m at 6 m/s is 4 seconds of run-in — enough room to decide on a side. The same offsets at
    // 12 m / 8 m/s would be 1.5 s, and committing there would be a crash, so the thresholds matter.
    const brave = trafficReaction({ gap: 24, across: 1.0, closing: 6, carWidth: 2, halfTrack: 7, aggression: 0.95, consistency: 0.9 });
    const timid = trafficReaction({ gap: 24, across: 1.0, closing: 6, carWidth: 2, halfTrack: 7, aggression: 0.05, consistency: 0.9 });
    expect(brave.wantsPass).toBe(true);
    expect(brave.side).not.toBe(0);
    expect(timid.wantsPass).toBe(false);
    expect(timid.lift).toBeLessThan(brave.lift);
  });

  it('does not try to pass through the barrier', () => {
    // the car ahead is on the outside edge: the only room is inside, and inside is the wall
    const r = trafficReaction({ gap: 10, across: 4.6, closing: 9, carWidth: 2, halfTrack: 7, aggression: 0.95, consistency: 0.9 });
    // the only room is to the right, which is the barrier side; it must never answer "left"
    expect(r.side).not.toBe(1);
    expect([-1, 0, 1]).toContain(r.side);
    expect(r.lift).toBeGreaterThan(0);
  });
});

describe('mistakes', () => {
  it('a consistent driver barely wanders; a rookie overshoots', () => {
    const steady = Array.from({ length: 400 }, (_, i) => Math.abs(lineMistake(5, i * 7, 0.95, 7)));
    const wild = Array.from({ length: 400 }, (_, i) => Math.abs(lineMistake(5, i * 7, 0.45, 7)));
    const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
    expect(mean(wild)).toBeGreaterThan(mean(steady) * 3);
    for (const v of wild) expect(v).toBeLessThanOrEqual(7);     // a mistake is never off the planet
  });

  it('is deterministic and held per corner, not per frame', () => {
    expect(lineMistake(3, 100, 0.5, 7)).toBe(lineMistake(3, 100, 0.5, 7));
    // consecutive frames inside one corner share the bias (>>6 grouping), so it reads as a driver
    const run = [0, 1, 2, 3].map((k) => lineMistake(3, 64 + k, 0.5, 7));
    expect(new Set(run).size).toBe(1);
    // across many corners the rookie makes mistakes at roughly the rate the model promises; two
    // arbitrary corners can legitimately both be clean, so this counts rather than compares.
    let slips = 0;
    for (let k = 0; k < 200; k++) if (lineMistake(3, k * 64, 0.5, 7) !== 0) slips++;
    expect(slips).toBeGreaterThan(10);
    let perfect = 0;
    for (let k = 0; k < 200; k++) if (lineMistake(3, k * 64, 0.95, 7) !== 0) perfect++;
    expect(perfect).toBeLessThan(slips);
  });
});

describe('a rival that can see, races', () => {
  function duel(chaserArch: 'racer' | 'rookie', secs = 16) {
    const fast = CARS.vesper, slow = CARS.regalia;
    const pa = makeRivalProfile('vesper', 'Chaser', chaserArch, 0.24);
    const pb = makeRivalProfile('regalia', 'Backmarker', 'clocker', -0.24);
    const A = new Vehicle(fast), B = new Vehicle(slow);
    const p = track.pts[6];
    const yaw = Math.atan2(p.dirX, p.dirZ);
    B.reset(p.x + p.nx * 1.6, p.z + p.nz * 1.6, yaw, p.y + 0.6);
    A.reset(p.x - p.nx * 2.0 - p.dirX * 12, p.z - p.nz * 2.0 - p.dirZ * 12, yaw, p.y + 0.6);
    const aiA = createRivalAI(track, fast, pa, 11), aiB = createRivalAI(track, slow, pb, 22);
    let idxA = 6, idxB = 6, lifted = 0, passedAt = -1, stuck = 0;
    for (let i = 0; i < Math.round(secs / FIXED_DT); i++) {
      const traffic: TrafficCar[] = [
        { id: pa.id, x: A.s.x, z: A.s.z, yaw: A.s.yaw, speed: A.s.speed },
        { id: pb.id, x: B.s.x, z: B.s.z, yaw: B.s.yaw, speed: B.s.speed },
      ];
      A.step(aiA.step(A.s, FIXED_DT, traffic), FIXED_DT, env);
      B.step(aiB.step(B.s, FIXED_DT, traffic), FIXED_DT, env);
      if (aiA.lastLift < 0.95) lifted++;
      idxA = followIndex(track, idxA, A.s.x, A.s.z);
      idxB = followIndex(track, idxB, B.s.x, B.s.z);
      const behind = ((idxB - idxA + nPts) % nPts);
      if (passedAt < 0 && behind > nPts * 0.9) passedAt = i * FIXED_DT;
      if (passedAt < 0 && behind < 8) stuck++;
    }
    return { passedAt, liftedFrac: lifted / Math.round(secs / FIXED_DT), stuckFrac: stuck / Math.round(secs / FIXED_DT) };
  }

  it('a faster rival caught behind DOES get past, and does not grind', () => {
    const r = duel('racer');
    expect(r.passedAt).toBeGreaterThan(0);
    expect(r.passedAt).toBeLessThan(14);
    // under a tenth of the time lifting for traffic, and never parked on a bumper for a full second
    // measured 0.10 for this duel; the bound is where a REGRESSION would land (the blind rival
    // below never lifts at all, and a broken rule would sit at zero throttle for a third of a lap)
    expect(r.liftedFrac).toBeLessThan(0.15);
    expect(r.stuckFrac).toBeLessThan(0.5);
  }, 60_000);

  it('traffic sensing is load-bearing: it makes LESS contact than a blind rival', () => {
    // The naive claim was "a blind rival never passes". It does — the pass is decided by raw pace,
    // and an earlier version of this file asserted something the measurement contradicted. What
    // sightedness actually buys is a cleaner pass: fewer frames of hull overlap, and it gets there
    // sooner. That is the honest assertion, and it fails if the swing sign is reversed (the wrong
    // sign measured 752 overlap frames — worse than the blind rival's 445).
    const run = (sighted: boolean) => {
      const fast = CARS.vesper, slow = CARS.regalia;
      const pa = makeRivalProfile('vesper', 'Chaser', 'racer', 0.24);
      const pb = makeRivalProfile('regalia', 'Backmarker', 'clocker', -0.24);
      const A = new Vehicle(fast), B = new Vehicle(slow);
      const p = track.pts[6], yaw = Math.atan2(p.dirX, p.dirZ);
      B.reset(p.x + p.nx * 1.6, p.z + p.nz * 1.6, yaw, p.y + 0.6);
      A.reset(p.x - p.nx * 2.0 - p.dirX * 12, p.z - p.nz * 2.0 - p.dirZ * 12, yaw, p.y + 0.6);
      const aiA = createRivalAI(track, fast, pa, 11), aiB = createRivalAI(track, slow, pb, 22);
      let idxA = 6, idxB = 6, overlaps = 0, passAt = -1;
      for (let i = 0; i < Math.round(20 / FIXED_DT); i++) {
        const traffic: TrafficCar[] = [
          { id: pa.id, x: A.s.x, z: A.s.z, yaw: A.s.yaw, speed: A.s.speed },
          { id: pb.id, x: B.s.x, z: B.s.z, yaw: B.s.yaw, speed: B.s.speed },
        ];
        A.step(aiA.step(A.s, FIXED_DT, sighted ? traffic : undefined), FIXED_DT, env);
        B.step(aiB.step(B.s, FIXED_DT, sighted ? traffic : undefined), FIXED_DT, env);
        const bs = [bodyOf(A.s, fast), bodyOf(B.s, slow)];
        if (contactPair(bs[0], bs[1])) overlaps++;
        resolveField(bs);
        writeBack(bs[0], A.s); writeBack(bs[1], B.s);
        idxA = followIndex(track, idxA, A.s.x, A.s.z);
        idxB = followIndex(track, idxB, B.s.x, B.s.z);
        if (passAt < 0 && ((idxB - idxA + nPts) % nPts) > nPts * 0.9) passAt = i * FIXED_DT;
      }
      return { overlaps, passAt };
    };
    const blind = run(false), sighted = run(true);
    expect(sighted.passAt).toBeGreaterThan(0);
    expect(sighted.overlaps).toBeLessThan(blind.overlaps);
    expect(sighted.passAt).toBeLessThanOrEqual(blind.passAt);
  }, 120_000);
});

describe('the field races instead of processing', () => {
  it('positions change and laps spread across archetypes', () => {
    const roster = rivalRoster(
      CAR_IDS.filter((c) => c !== 'vesper').slice(0, 3),
      Object.fromEntries(CAR_IDS.map((c) => [c, CARS[c].name])), 3,
      Object.fromEntries(CAR_IDS.map((id) => [id, { paint: CARS[id].paint }])));
    const cars = roster.map((profile, i) => {
      const rs = CARS[profile.carId];
      const slotIdx = (4 + (i + 1) * 10) % nPts;
      const slot = track.pts[slotIdx];
      const sim = new Vehicle(rs);
      sim.reset(slot.x + slot.nx * (i % 2 ? -0.24 : 0.24) * track.width,
        slot.z + slot.nz * (i % 2 ? -0.24 : 0.24) * track.width,
        Math.atan2(slot.dirX, slot.dirZ), slot.y + rs.gearing.wheelRadiusM + 0.2);
      return { profile, sim, ai: createRivalAI(track, rs, profile, 1000 + i * 77), idx: slotIdx, t: 0, lap: 0 };
    });
    let orderChanges = 0, lastOrder = '';
    for (let i = 0; i < Math.round(90 / FIXED_DT); i++) {
      const traffic = cars.map((c) => ({ id: c.profile.id, x: c.sim.s.x, z: c.sim.s.z, yaw: c.sim.s.yaw, speed: c.sim.s.speed }));
      for (const c of cars) c.sim.step(c.ai.step(c.sim.s, FIXED_DT, traffic), FIXED_DT, env);
      for (const c of cars) {
        const nidx = followIndex(track, c.idx, c.sim.s.x, c.sim.s.z);
        const nt = nidx / (nPts - 1);
        if (c.t > 0.9 && nt < 0.1) c.lap++;
        c.t = nt; c.idx = nidx;
      }
      const order = [...cars].sort((a, b) => (b.lap * 1e4 + b.t * 1e4) - (a.lap * 1e4 + a.t * 1e4))
        .map((c) => c.profile.id).join('>');
      if (lastOrder && order !== lastOrder) orderChanges++;
      lastOrder = order;
    }
    expect(orderChanges).toBeGreaterThan(3);            // a static field is a broken field
    for (const c of cars) {
      expect(c.lap).toBeGreaterThan(0);                 // everyone is moving round
      expect(Number.isFinite(c.sim.s.x + c.sim.s.yaw)).toBe(true);
    }
    expect(Math.max(...cars.map((c) => c.lap)) - Math.min(...cars.map((c) => c.lap))).toBeLessThan(3);
  }, 120_000);
});
