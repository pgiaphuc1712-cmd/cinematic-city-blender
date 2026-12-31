import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  MIN_PLAUSIBLE_MS, RECORDS_KEY, browserStore, createRecords, fmtDelta, fmtMs,
  parseRecords, serializeRecords, validRecord,
} from '../src/game/records.ts';
import { WEATHER_IDS, type WeatherId } from '../src/game/weather.ts';
import type { LapRecord } from '../src/game/records.ts';

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

/** A store that behaves like the browser one, so the tests can see exactly what was written. */
function fakeStore(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  const counter = { writes: 0 };
  return {
    map,
    get writes() { return counter.writes; },
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); counter.writes++; },
  };
}

/** A store that throws on access, the way `localStorage` does in private mode. */
const hostileStore = (where: 'get' | 'set' | 'both') => ({
  getItem: () => { if (where !== 'set') throw new Error('SecurityError'); return null; },
  setItem: () => { if (where !== 'get') throw new Error('QuotaExceededError'); },
});

const BASE = { at: 1_700_000_000_000, weather: 'clear' as WeatherId, clean: true };
const lap = (ms: number, over: Partial<LapRecord> = {}): LapRecord => ({ ...BASE, ms, ...over });
/** Deliberately malformed on purpose, and cast so it can be: the point is that the RUNTIME has to
    catch what the type system was talked into accepting. */
const wrong = (ms: number, over: Record<string, unknown> = {}) =>
  ({ ...BASE, ms, ...over }) as unknown as LapRecord;

describe('record parsing', () => {
  it('treats missing and corrupt text as no records', () => {
    expect(parseRecords(null)).toEqual({});
    expect(parseRecords('')).toEqual({});
    expect(parseRecords('not json at all')).toEqual({});
    expect(parseRecords('[]')).toEqual({});        // an array must not be read as a map
    expect(parseRecords('42')).toEqual({});
  });

  it('drops malformed entries but keeps the good ones next to them', () => {
    const text = JSON.stringify({
      vesper: lap(45_000),
      aeris: wrong(41_000, { weather: 'typhoon' }),       // not a real condition
      forma: wrong(MIN_PLAUSIBLE_MS - 1),                 // physically impossible
      regalia: wrong(44_000, { clean: 'yes' }),           // wrong type
      noctis: wrong(44_000, { at: NaN }),
      sola: null,
    });
    const out = parseRecords(text);
    expect(Object.keys(out)).toEqual(['vesper']);
  });

  it('accepts every condition the weather table defines', () => {
    // Hand-written list of valid ids was previously five guesses against an eight-member union,
    // which silently discarded records set in half the weathers. Derivation is now enforced here.
    for (const id of WEATHER_IDS) {
      expect(validRecord(lap(45_000, { weather: id }))).toBe(true);
      const parsed = parseRecords(JSON.stringify({ vesper: lap(45_000, { weather: id }) }));
      expect(parsed.vesper?.weather).toBe(id);
    }
  });

  it('round-trips through serialize', () => {
    const recs = { vesper: lap(45_210), aeris: lap(41_300, { weather: 'nightRain' }) };
    expect(parseRecords(serializeRecords(recs))).toEqual(recs);
  });
});

describe('record store', () => {
  it('keeps one best per car and reports the delta with the right sign', () => {
    const r = createRecords(fakeStore());
    expect(r.bestOf('vesper')).toBeNull();
    expect(r.deltaToBest('vesper', 45_000)).toBeNull();
    expect(r.submit('vesper', lap(45_000))).toBe(true);
    expect(r.submit('aeris', lap(41_000))).toBe(true);
    expect(r.count()).toBe(2);
    expect(r.deltaToBest('vesper', 45_420)).toBeCloseTo(420);
    expect(r.deltaToBest('vesper', 44_100)).toBeCloseTo(-900);
  });

  it('only writes a record when the lap is genuinely quicker', () => {
    const store = fakeStore();
    const r = createRecords(store);
    r.submit('vesper', lap(45_000));
    const writesAfterFirst = store.writes;
    expect(r.submit('vesper', lap(45_001))).toBe(false);
    expect(r.submit('vesper', lap(45_000))).toBe(false);   // an equal lap is not a record
    expect(store.writes).toBe(writesAfterFirst);   // a slower lap must not touch storage
    expect(r.submit('vesper', lap(44_999))).toBe(true);
    expect(r.bestOf('vesper')?.ms).toBe(44_999);
  });

  it('refuses a lap it would not have accepted from disk', () => {
    const r = createRecords(fakeStore());
    expect(r.submit('vesper', wrong(10))).toBe(false);
    expect(r.submit('vesper', wrong(45_000, { weather: 'sunny' }))).toBe(false);
    expect(r.bestOf('vesper')).toBeNull();
  });

  it('still works when the store throws on read', () => {
    const r = createRecords(hostileStore('get'));
    expect(r.count()).toBe(0);
    expect(r.submit('vesper', lap(45_000))).toBe(true);
    expect(r.bestOf('vesper')?.ms).toBe(45_000);   // the cache must survive a failed read
  });

  it('keeps the session record when the store throws on write', () => {
    const r = createRecords(hostileStore('set'));
    expect(() => r.submit('vesper', lap(45_000))).not.toThrow();
    expect(r.bestOf('vesper')?.ms).toBe(45_000);   // a quota error must not cost the player the PB
  });

  it('works with no store at all', () => {
    const r = createRecords(null);
    expect(r.submit('vesper', lap(45_000))).toBe(true);
    expect(r.bestOf('vesper')?.ms).toBe(45_000);
    r.clear();
    expect(r.bestOf('vesper')).toBeNull();
  });

  it('restores from a store that already has data, and survives garbage in the key', () => {
    const seeded = fakeStore({ [RECORDS_KEY]: JSON.stringify({ vesper: lap(43_000) }) });
    const reopened = createRecords(seeded);
    expect(reopened.bestOf('vesper')?.ms).toBe(43_000);
    expect(createRecords(fakeStore({ [RECORDS_KEY]: '<html>error 500</html>' })).count()).toBe(0);
  });

  it('reports no browser store under node instead of throwing', () => {
    expect(browserStore()).toBeNull();
  });
});

describe('record formatting', () => {
  it('formats a lap and a delta', () => {
    expect(fmtMs(45_210)).toBe('45.21');
    expect(fmtMs(9_050)).toBe('9.05');
    expect(fmtMs(60_000)).toBe('60.00');
    expect(fmtDelta(420)).toBe('+0.42');
    expect(fmtDelta(-420)).toBe('-0.42');
  });
});

describe('records are wired into the race, not just into a module', () => {
  const main = src('../src/main.ts');
  const hud = src('../src/ui/hud.ts');

  it('reaches storage only through the injected store', () => {
    expect(main).toMatch(/createRecords\(browserStore\(\)\)/);
    // the word appears in a comment; what must not appear is a call site reaching past the store
    expect(main).not.toMatch(/(window\.)?localStorage\s*[.[]/);
  });

  it('does not bank the run from the lights to the first line crossing', () => {
    // Without this gate a deep-linked boot with `lapStart === 0` submits a lap equal to the
    // elapsed time since the scene loaded — a nonsense record that then beats nothing forever.
    expect(main).toMatch(/if \(prog\.t < prevT - 0\.7\)[\s\S]{0,400}if \(lapStart\) \{/);
  });

  it('clears the clean flag at the start of every lap and on a restart', () => {
    const crossings = main.match(/lapClean = true; offRoadFor = 0;/g) ?? [];
    expect(crossings.length).toBeGreaterThanOrEqual(3);   // lap end, startRace, restartRace
    expect(main).toMatch(/offRoadFor > 0\.4 \|\| loudestImpact > 0\.05\) lapClean = false/);
  });

  it('renders the record row and the live gap to it', () => {
    expect(hud).toContain('id="hud-pb"');
    expect(hud).toMatch(/setBestLap\(rec, isNew\)/);
    expect(hud).toMatch(/classList\.toggle\('ahead'/);
    expect(main).toMatch(/toPb: pb && lapStart > 0 \? now \/ 1000 - lapStart - pb\.ms \/ 1000 : null/);
  });
});
