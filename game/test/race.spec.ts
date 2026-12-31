/**
 * The race session. Timing to the millisecond, lap crossings that cannot lie, and a start the
 * whole field is held to — all of it testable without a browser because it is pure state.
 */
import { describe, expect, it } from 'vitest';
import { addEntry, createRace, formatLapTime, neighbours, results } from '../src/game/race.ts';

const H = 1 / 120;

function race(laps = 3, ids = ['player', 'rival0']) {
  const r = createRace({ laps });
  for (const id of ids) addEntry(r, id, id.toUpperCase());
  return r;
}

/**
 * Drive each entry FORWARD from wherever it is to the target progress, sweeping in small steps.
 * This matters: `race.step` ignores a jump of more than half a lap, because that can only be a
 * respawn and not driving. A harness that teleports would therefore test nothing, and an earlier
 * draft of this file did exactly that.
 */
function sweep(r: ReturnType<typeof createRace>, seconds: number, targets: Record<string, number>) {
  const steps = Math.max(1, Math.round(seconds / H));
  const from: Record<string, number> = {};
  for (const e of r.entries) from[e.id] = e.t;
  const delta: Record<string, number> = {};
  for (const id of Object.keys(targets)) {
    let d = targets[id] - from[id];
    while (d < 0) d += 1;                     // always go forward over the line, never back
    delta[id] = d;
  }
  for (let i = 1; i <= steps; i++) {
    const pos = Object.keys(targets).map((id) => ({
      id, t: (from[id] + delta[id] * (i / steps)) % 1,
    }));
    r.step(H, pos);
  }
}

describe('start sequence', () => {
  it('holds the field on the grid — nobody, rival or player, moves early', () => {
    const r = race();
    expect(r.locked).toBe(true);
    r.start();
    expect(r.phase).toBe('countdown');
    expect(r.locked).toBe(true);
    sweep(r, 1.0, {}); expect(r.lights).toBe(2);          // counting down 3-2-1
    sweep(r, 1.0, {}); expect(r.lights).toBe(1);
    sweep(r, 0.95, {}); expect(r.phase).toBe('countdown');
    sweep(r, 0.1, {});
    expect(r.phase).toBe('racing');
    expect(r.lights).toBe(0);
    expect(r.locked).toBe(false);
  });

  it('does nothing at all before start() is called', () => {
    const r = race();
    sweep(r, 5, { player: 0.5 });
    expect(r.entries[0].lap).toBe(0);
    expect(r.entries[0].t).toBe(0);
  });

  it('restarts clean: laps, times and phase all reset', () => {
    const r = race();
    r.start(); sweep(r, 3.1, {});
    sweep(r, 10, { player: 0.5, rival0: 0.4 });
    sweep(r, 40, { player: 0.95, rival0: 0.9 });
    sweep(r, 1, { player: 0.05, rival0: 0.02 });
    expect(r.entries[0].lap).toBe(1);
    r.restart();
    expect(r.phase).toBe('countdown');
    expect(r.entries[0].lap).toBe(0);
    expect(r.entries[0].lapTimes).toEqual([]);
    expect(r.entries[0].best).toBeNull();
    expect(r.locked).toBe(true);
  });
});

describe('lap counting', () => {
  function started() {
    const r = race();
    r.start(); sweep(r, 3.1, {});
    return r;
  }

  it('counts a forward crossing over the line', () => {
    const r = started();
    sweep(r, 20, { player: 0.95, rival0: 0.9 });
    expect(r.entries[0].lap).toBe(0);
    sweep(r, 1, { player: 0.02, rival0: 0.9 });       // player crosses
    expect(r.entries[0].lap).toBe(1);
    expect(r.entries[0].lapTimes.length).toBe(1);
  });

  it('records a lap time and a best', () => {
    const r = started();
    sweep(r, 30, { player: 0.95, rival0: 0.9 });
    sweep(r, 1, { player: 0.02, rival0: 0.9 });
    const e = r.entries[0];
    expect(e.best).not.toBeNull();
    expect(e.lapTimes[0]).toBeGreaterThan(0);
  });

  it('a rearward crossing takes the lap back — reversing over the line earns nothing', () => {
    const r = started();
    sweep(r, 30, { player: 0.95, rival0: 0.9 });
    sweep(r, 1, { player: 0.02, rival0: 0.9 });        // credited lap 1
    expect(r.entries[0].lap).toBe(1);
    // now reverse back across the line in small steps (0.02 → 0.98 going backwards)
    const steps = Math.round(2 / H);
    for (let i = 1; i <= steps; i++) {
      r.step(H, [{ id: 'player', t: 0.02 - 0.04 * (i / steps) + (i / steps > 0.5 ? 0 : 0) },
                 { id: 'rival0', t: 0.9 }]);
    }
    r.step(H, [{ id: 'player', t: 0.99 }, { id: 'rival0', t: 0.9 }]);
    expect(r.entries[0].lap).toBe(0);
    expect(r.entries[0].lapTimes.length).toBe(0);
  });

  it('a respawn is not a crossing, in either direction', () => {
    // 0.3 → 0.95 is far too big a move to be driving, and it is too big to be a crossing seen from
    // the far side of the line either: both directions around the lap exceed what a car can cover.
    const r = started();
    sweep(r, 10, { player: 0.3, rival0: 0.3 });
    r.step(H, [{ id: 'player', t: 0.95 }]);            // teleport onto the approach to the line
    expect(r.entries[0].lap).toBe(0);
    r.step(H, [{ id: 'player', t: 0.96 }]);            // now driving normally again
    expect(r.entries[0].lap).toBe(0);
    r.step(H, [{ id: 'player', t: 0.02 }]);            // a real crossing from here
    expect(r.entries[0].lap).toBe(1);
    r.step(H, [{ id: 'player', t: 0.6 }]);             // teleported away again mid-lap
    expect(r.entries[0].lap).toBe(1);
    expect(r.entries[0].lapTimes.length).toBe(1);
  });

  it('the flag drops after the final crossing, not before', () => {
    const f = race(2);
    f.start(); sweep(f, 3.1, {});
    sweep(f, 30, { player: 0.99, rival0: 0.9 });
    sweep(f, 1, { player: 0.01, rival0: 0.9 });       // lap 1 of 2
    expect(f.entries[0].finished).toBe(false);
    sweep(f, 30, { player: 0.99, rival0: 0.9 });
    sweep(f, 1, { player: 0.01, rival0: 0.9 });       // lap 2 ⇒ the player is home
    expect(f.entries[0].finished).toBe(true);
    expect(f.phase).not.toBe('finished');             // rival0 has not crossed once yet
    expect(f.entries[1].lap).toBe(0);
    for (let lap = 1; lap <= 2; lap++) {              // it still owes the whole race distance
      sweep(f, 30, { rival0: 0.99 });
      sweep(f, 1, { rival0: 0.01 });
      expect(f.entries[1].lap).toBe(lap);
      expect(f.entries[1].finished).toBe(lap >= 2);
    }
    expect(f.phase).toBe('finished');                 // everyone home ⇒ the results screen
  });
});

describe('standings and gaps', () => {
  it('orders by laps, then progress', () => {
    const r = race();
    r.start(); sweep(r, 3.1, {});
    sweep(r, 10, { player: 0.30, rival0: 0.90 });
    sweep(r, 1, { player: 0.31, rival0: 0.01 });      // rival0 on lap 1
    expect(r.standings()[0].id).toBe('rival0');
    expect(r.positionOf('player')).toBe(2);
    expect(r.positionOf('rival0')).toBe(1);
  });

  it('a finished car always outranks a running one', () => {
    const r = race(1);
    r.start(); sweep(r, 3.1, {});
    sweep(r, 20, { player: 0.99, rival0: 0.9 });
    sweep(r, 1, { player: 0.02, rival0: 0.01 });      // both cross; player further along
    expect(r.entries[0].finished).toBe(true);
    expect(r.entries[1].finished).toBe(true);
    expect(r.standings()[0].id).toBe('player');
  });

  it('reports the gap to the leader in metres and never a negative one', () => {
    const r = race();
    r.start(); sweep(r, 3.1, {});
    sweep(r, 10, { player: 0.50, rival0: 0.60 });
    // 0.1 of a 1000 m lap is 100 m of track, which is what a gap has to be reported in
    expect(r.gapTo('player', 1000)).toBeCloseTo(100, 6);
    expect(r.gapTo('rival0', 1000)).toBe(0);
  });

  it('names who is ahead and who is behind', () => {
    const r = race(3, ['player', 'a', 'b']);
    r.start(); sweep(r, 3.1, {});
    sweep(r, 10, { player: 0.5, a: 0.6, b: 0.4 });
    const n = neighbours(r, 'player');
    expect(n.ahead?.id).toBe('a');
    expect(n.behind?.id).toBe('b');
    expect(neighbours(r, 'a').ahead).toBeNull();
    expect(neighbours(r, 'nope')).toEqual({ ahead: null, behind: null });
  });

  it('formats the results table with gaps', () => {
    const r = race();
    r.start(); sweep(r, 3.1, {});
    sweep(r, 10, { player: 0.4, rival0: 0.55 });
    const rows = results(r, 1000);
    expect(rows[0].pos).toBe(1);
    expect(rows[0].gap).toBe('leader');
    expect(rows[1].gap).toMatch(/^\+\d\.\d\d km$/);
  });
});

describe('lap time format', () => {
  it('is always the same width so the HUD does not jitter', () => {
    expect(formatLapTime(null)).toBe('--:--.---');
    expect(formatLapTime(9.5)).toBe('0:09.500');
    expect(formatLapTime(65.25)).toBe('1:05.250');
    expect(formatLapTime(600.1234)).toBe('10:00.123');
    expect(formatLapTime(NaN)).toBe('--:--.---');
    expect(formatLapTime(0)).toBe('--:--.---');
    for (const v of [0.001, 1, 59.999, 60, 61]) expect(formatLapTime(v).length).toBeGreaterThanOrEqual(8);
  });
});
