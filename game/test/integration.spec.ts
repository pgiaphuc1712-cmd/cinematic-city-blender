/**
 * End-to-end: session + physics + rival controllers + contact, all running together on the real
 * circuit. Every other suite tests one layer in isolation, and the bug this catches is the kind that
 * only exists BETWEEN layers — a lap that is never credited, a rival that never arrives, contact that
 * is solved but never written back.
 *
 * It is slow on purpose (it drives a whole race). If this ever gets fast, something stopped simulating.
 */
import { describe, expect, it } from 'vitest';
import { CARS, CAR_IDS } from '../src/core/cars.ts';
import { Vehicle, FIXED_DT } from '../src/core/physics.ts';
import { buildTestTrack, followIndex } from '../src/core/track.ts';
import { createRivalAI, makeRivalProfile, rivalRoster } from '../src/game/rivals.ts';
import { addEntry, createRace } from '../src/game/race.ts';
import { bodyOf, resolveField, writeBack } from '../src/game/contacts.ts';

const track = buildTestTrack();
const nPts = track.pts.length;
const gridFrom = 4;
const env = {
  ground: (x: number, z: number, y: number) => track.sample(x, z, y),
  walls: (x: number, z: number, y: number, r: number) => track.wallSample(x, z, y, r),
  wetness: 0,
  wind: [0, 0] as [number, number],
};
const NO_INPUT = { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, timeCut: false };

/** the exact assembly main.ts performs, minus the browser */
function buildRace(laps: number, rivalCount: number, playerSkill = 0.8) {
  const race = createRace({ laps });
  const spec = CARS.vesper;
  const p0 = track.pts[gridFrom];
  const sim = new Vehicle(spec);
  sim.reset(p0.x, p0.z, Math.atan2(p0.dirX, p0.dirZ), p0.y + spec.gearing.wheelRadiusM + 0.2);
  addEntry(race, 'player', spec.name);
  // the "player" of this harness is driven by the same controller, so it needs a real profile
  const playerAI = createRivalAI(track, spec,
    { ...makeRivalProfile('vesper', 'Player', 'racer', -0.15), id: 'player', skill: playerSkill }, 4242);

  const profiles = rivalRoster(
    CAR_IDS.filter((c) => c !== 'vesper'),
    Object.fromEntries(CAR_IDS.map((c) => [c, CARS[c].name])), rivalCount,
    Object.fromEntries(CAR_IDS.map((c) => [c, { paint: CARS[c].paint }])) as never);
  const field = profiles.map((profile, i) => {
    const rs = CARS[profile.carId];
    const slotIdx = (gridFrom + (i + 1) * 10) % nPts;
    const slot = track.pts[slotIdx];
    const off = (i % 2 === 0 ? 1 : -1) * track.width * 0.22;
    const s = new Vehicle(rs);
    s.reset(slot.x + slot.nx * off, slot.z + slot.nz * off,
      Math.atan2(slot.dirX, slot.dirZ), slot.y + rs.gearing.wheelRadiusM + 0.2);
    addEntry(race, profile.id, profile.name);
    return { profile, spec: rs, sim: s, ai: createRivalAI(track, rs, profile, 1000 + i * 77), idx: slotIdx, t: 0 };
  });
  // main.ts arms the session when the boot overlay fades; a harness that forgot this would sit on
  // 'grid' forever, which is exactly what the first run of this file did.
  race.start();
  return { race, spec, sim, playerAI, field };
}

function run(r: ReturnType<typeof buildRace>, seconds: number) {
  let playerIdx = gridFrom;
  const bodies: ReturnType<typeof bodyOf>[] = [];
  let contactFrames = 0;
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps; i++) {
    r.sim.step(r.race.locked ? { ...NO_INPUT, handbrake: 1 } : r.playerAI.step(r.sim.s, FIXED_DT), FIXED_DT, env);
    for (const f of r.field) {
      f.sim.step(r.race.locked ? { ...NO_INPUT, handbrake: 1 } : f.ai.step(f.sim.s, FIXED_DT), FIXED_DT, env);
      f.idx = followIndex(track, f.idx, f.sim.s.x, f.sim.s.z);
      f.t = f.idx / (nPts - 1);
    }
    if (!r.race.locked) {
      bodies.length = 0;
      bodies.push(bodyOf(r.sim.s, r.spec));
      for (const f of r.field) bodies.push(bodyOf(f.sim.s, f.spec));
      contactFrames += resolveField(bodies).touching;
      writeBack(bodies[0], r.sim.s);
      for (let k = 0; k < r.field.length; k++) writeBack(bodies[k + 1], r.field[k].sim.s);
    }
    playerIdx = followIndex(track, playerIdx, r.sim.s.x, r.sim.s.z);
    r.race.step(FIXED_DT, [
      { id: 'player', t: playerIdx / (nPts - 1) },
      ...r.field.map((f) => ({ id: f.profile.id, t: f.t })),
    ]);
  }
  return contactFrames;
}

describe('a whole race, simulated', () => {
  const r = buildRace(2, 3);
  const contacts = run(r, 220);
  const done = r.race.entries.filter((e) => e.finished).length;

  it('the lights go, everyone starts moving, and nobody is left on the grid', () => {
    expect(r.race.phase).not.toBe('grid');
    for (const e of r.race.entries) expect(e.lap, `${e.name} never left the start`).toBeGreaterThan(0);
  }, 120_000);

  it('laps are credited the right number of times — no phantom lap, no dropped one', () => {
    // A car that crossed twice would show 2; a hairpin that jumped arms would show 3. Both are
    // silent in the browser and both make the result screen a lie.
    for (const e of r.race.entries) {
      expect(e.lap).toBeLessThanOrEqual(2);
      expect(e.lapTimes.length).toBe(e.lap);
    }
    expect(done).toBeGreaterThan(0);
  });

  it('every lap is a plausible time around this circuit, so the clock is honest', () => {
    for (const e of r.race.entries) {
      for (const lt of e.lapTimes) {
        expect(lt, e.name).toBeGreaterThan(30);        // 2247 m at 75 m/s would be 30 s
        expect(lt, e.name).toBeLessThan(200);          // and nobody should take three minutes
      }
      if (e.best !== null) expect(e.best).toBe(Math.min(...e.lapTimes));
    }
  });

  it('produces a strict order with non-negative gaps', () => {
    const s = r.race.standings();
    expect(s.length).toBe(4);
    for (let i = 0; i < s.length; i++) {
      expect(r.race.gapTo(s[i].id, track.length)).toBeGreaterThanOrEqual(0);
      if (i > 0) expect(r.race.gapTo(s[i].id, track.length)).toBeGreaterThanOrEqual(
        r.race.gapTo(s[i - 1].id, track.length) - 1e-9);
    }
    expect(r.race.positionOf('player')).toBeGreaterThan(0);
  });

  it('nothing went NaN anywhere in the field', () => {
    for (const e of r.race.entries) expect(Number.isFinite(e.lapTime + e.totalTime), e.name).toBe(true);
    for (const f of [...r.field.map((x) => x.sim.s), r.sim.s]) {
      expect(Number.isFinite(f.x + f.z + f.yaw + f.speed + f.yawRate)).toBe(true);
      expect(f.speed).toBeLessThan(140);
    }
    expect(contacts).toBeGreaterThanOrEqual(0);         // reported, not assumed: see the squeeze test
  });
});

describe('contact fires when cars are actually squeezed', () => {
  // The full race above touches nobody — the field spreads out by pace, so it never converges. That
  // would look identical to a broken solver in the output, so this forces the issue: a fast car
  // running down a slow one on the same line.
  it('a chase from behind makes contact and ends with the cars apart', () => {
    const spec = CARS.vesper, other = CARS.regalia;
    const p = track.pts[4];
    const yaw = Math.atan2(p.dirX, p.dirZ);
    const a = new Vehicle(spec), b = new Vehicle(other);
    a.reset(p.x, p.z, yaw, p.y + 0.6);
    b.reset(p.x, p.z - 9, yaw, p.y + 0.6);            // dead centre, 9 m back
    let touches = 0, strongest = 0, minD = Infinity;
    for (let i = 0; i < Math.round(8 / FIXED_DT); i++) {
      a.step({ ...NO_INPUT, throttle: 0.35 }, FIXED_DT, env);
      b.step({ ...NO_INPUT, throttle: 1 }, FIXED_DT, env);
      const bodies = [bodyOf(a.s, spec), bodyOf(b.s, other)];
      const r = resolveField(bodies);
      touches += r.touching;
      strongest = Math.max(strongest, r.closing);
      writeBack(bodies[0], a.s); writeBack(bodies[1], b.s);
      minD = Math.min(minD, Math.hypot(a.s.x - b.s.x, a.s.z - b.s.z));
    }
    expect(touches).toBeGreaterThan(3);                 // sustained, not one frame of noise
    expect(minD).toBeGreaterThan(1.4);                  // and they never ended up nested
    expect(Number.isFinite(a.s.x + b.s.yawRate)).toBe(true);
  }, 60_000);

  it('bodies never end up inside each other after a step', () => {
    const spec = CARS.vesper, other = CARS.noctis;
    const a = bodyOf({ x: 0, z: 0, yaw: 0, vx: 0, vz: 0, yawRate: 0 }, spec);
    const b = bodyOf({ x: 1.2, z: 0, yaw: 0, vx: 0, vz: 0, yawRate: 0 }, other);
    a.vz = 30; b.vz = -30;
    for (let i = 0; i < 5; i++) resolveField([a, b]);
    const dx = Math.abs(a.x - b.x);
    expect(dx).toBeGreaterThan((spec.dims.widthMm + other.dims.widthMm) / 2000 - 0.05);
  });
});
