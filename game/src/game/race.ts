/**
 * Race session: the difference between "cars driving around" and a race.
 *
 * Pure logic, deliberately: the state machine, the light sequence, the lap crossing and the timing
 * are all decided here so they can be tested to the millisecond without a browser, a GPU or an
 * audio device. Rendering the lights is the HUD's job; deciding when they change is this one.
 */

export type RacePhase = 'grid' | 'countdown' | 'racing' | 'finished';

export interface RaceEntry {
  id: string;
  name: string;
  /** laps completed — increments on a forward crossing of the start line only */
  lap: number;
  /** 0..1 along the lap, from the monotonic centreline index */
  t: number;
  /** accumulated seconds of the lap in progress */
  lapTime: number;
  lapTimes: number[];
  best: number | null;
  totalTime: number;
  finished: boolean;
  finishAt: number | null;
  /** true while the car is being held on the grid */
  jumped: boolean;
}

export interface RaceOptions {
  laps: number;
  /** seconds of held red lights before go; three reds then green, classic */
  countdown?: number;
  /** the interval between red lights, so the sequence can be counted out */
  stagger?: number;
}

export interface Race {
  phase: RacePhase;
  elapsed: number;
  readonly laps: number;
  entries: RaceEntry[];
  /** inputs are ignored while true — the grid holds EVERYONE, rivals included, so nobody gets a free lap */
  locked: boolean;
  /** -1 before the start; 3/2/1 red lights, 0 = GO */
  lights: number;
  step(dt: number, positions: { id: string; t: number }[]): void;
  start(): void;
  restart(): void;
  standings(): RaceEntry[];
  positionOf(id: string): number;
  /** metres the given entry is behind the leader */
  gapTo(id: string, lapLength: number): number;
  format(ms: number | null): string;
}

export const formatLapTime = (s: number | null): string => {
  if (s === null || !Number.isFinite(s) || s <= 0) return '--:--.---';
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? '0' : ''}${rest.toFixed(3)}`;
};

export function createRace(opts: RaceOptions): Race {
  const countdown = opts.countdown ?? 3;
  const stagger = opts.stagger ?? 1;
  const entries: RaceEntry[] = [];

  const race: Race = {
    phase: 'grid',
    elapsed: 0,
    laps: Math.max(1, opts.laps),
    entries,
    locked: true,
    lights: -1,
    start() { race.phase = 'countdown'; race.elapsed = 0; },
    restart() {
      for (const e of entries) {
        e.lap = 0; e.t = 0; e.lapTime = 0; e.lapTimes = []; e.best = null;
        e.totalTime = 0; e.finished = false; e.finishAt = null; e.jumped = false;
      }
      race.phase = 'countdown'; race.elapsed = 0; race.locked = true; race.lights = 3;
    },
    standings() {
      return [...entries].sort((a, b) => {
        if (a.finished !== b.finished) return a.finished ? -1 : 1;
        if (a.finishAt !== b.finishAt) return (a.finishAt ?? Infinity) - (b.finishAt ?? Infinity);
        if (a.lap !== b.lap) return b.lap - a.lap;
        return b.t - a.t;
      });
    },
    positionOf(id) {
      const i = race.standings().findIndex((e) => e.id === id);
      return i < 0 ? entries.length : i + 1;
    },
    gapTo(id, lapLength) {
      const s = race.standings();
      const me = s.find((e) => e.id === id);
      const leader = s[0];
      if (!me || !leader) return 0;
      const d = (leader.lap - me.lap) * lapLength + (leader.t - me.t) * lapLength;
      return d > -0.001 ? d : 0;
    },
    format: formatLapTime,

    step(dt, positions) {
      if (race.phase === 'grid') return;

      if (race.phase === 'countdown') {
        race.elapsed += dt;
        const left = countdown - race.elapsed;
        // 3, 2, 1 reds then go — and the count keeps working for any stagger
        // The epsilon is not decoration: 120 steps of 1/120 sum to 0.9999999999999999, so
        // ceil() would show "3" for one frame longer than it should at every light change.
        race.lights = left > 1e-6 ? Math.min(3, Math.ceil(left / stagger - 1e-9)) : 0;
        if (race.lights === 0) { race.phase = 'racing'; race.locked = false; race.elapsed = 0; }
        return;
      }

      race.elapsed += dt;

      for (const p of positions) {
        const e = entries.find((x) => x.id === p.id);
        if (!e) continue;
        const prev = e.t;
        // A crossing LOOKS like a huge jump in t (0.998 → 0.002), so "the delta is large" cannot be
        // the test for a teleport. The honest version is the distance travelled around the lap in
        // each direction: a real step is small going one way, and a respawn is large going BOTH
        // ways. Modulo arithmetic gives that directly.
        const fwd = (p.t - prev + 1) % 1;
        const back = (prev - p.t + 1) % 1;
        e.t = p.t;
        if (fwd > 0.25 && back > 0.25) continue;      // neither direction is plausible: a teleport
        if (e.finished) continue;

        e.lapTime += dt;
        e.totalTime += dt;

        // A forward crossing only. `t` comes from a monotonic index, so wrapping high→low is a real
        // start-line pass and nothing else — which is the whole reason lap counting does not use the
        // nearest-point search (at a hairpin that jumps arms and fires a phantom lap).
        if (prev > 0.8 && p.t < 0.2) {
          e.lapTimes.push(e.lapTime);
          if (e.best === null || e.lapTime < e.best) e.best = e.lapTime;
          e.lap++;
          e.lapTime = 0;
          if (e.lap >= race.laps) { e.finished = true; e.finishAt = e.totalTime; }
        } else if (prev < 0.2 && p.t > 0.8) {
          // went backwards over the line: undo, or reversing across start would bank a free lap
          e.lap = Math.max(0, e.lap - 1);
          e.lapTimes.pop();
          e.lapTime = 0;
        }
      }

      if (entries.length && entries.every((e) => e.finished)) race.phase = 'finished';
    },
  };

  return race;
}

export function addEntry(race: Race, id: string, name: string): RaceEntry {
  const e: RaceEntry = {
    id, name, lap: 0, t: 0, lapTime: 0, lapTimes: [], best: null,
    totalTime: 0, finished: false, finishAt: null, jumped: false,
  };
  race.entries.push(e);
  return e;
}

/** Who is nearest ahead and who is nearest behind, for the "behind you / attacking you" HUD hint. */
export function neighbours(race: Race, id: string): { ahead: RaceEntry | null; behind: RaceEntry | null } {
  const s = race.standings();
  const i = s.findIndex((e) => e.id === id);
  if (i < 0) return { ahead: null, behind: null };
  return { ahead: i > 0 ? s[i - 1] : null, behind: i < s.length - 1 ? s[i + 1] : null };
}

/** Leaderboard rows for the results screen, with gaps expressed in seconds of race time. */
export function results(race: Race, lapLength: number): { entry: RaceEntry; pos: number; gap: string }[] {
  const s = race.standings();
  const leader = s[0];
  return s.map((e, i) => {
    if (!leader) return { entry: e, pos: 1, gap: '—' };
    if (i === 0) return { entry: e, pos: 1, gap: 'leader' };
    const metres = (leader.lap - e.lap) * lapLength + (leader.t - e.t) * lapLength;
    return { entry: e, pos: i + 1, gap: `+${(metres / 1000).toFixed(2)} km` };
  });
}
