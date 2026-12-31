/**
 * Personal-best persistence.
 *
 * Three rules this file exists to enforce:
 *
 *   1. Storage is injected, never reached for. `localStorage` throws on access in private
 *      mode and in some embedded contexts, and the test environment is node with no DOM —
 *      a module that touched `window` directly would be untestable AND capable of killing
 *      the boot of the whole game from inside a lap-completion callback.
 *   2. Everything read back is validated. Corrupt JSON, a future schema, or a lap time of
 *      0.3 s written by a desynced timer must not surface as a personal best, so the parser
 *      drops anything it does not recognise instead of trusting it.
 *   3. Losing the records must be survivable. A quota error or a failed parse degrades to
 *      "no records", never to an exception on the track.
 *
 * The record is kept per car, with the conditions it was set in stored alongside it: a lap
 * in the rain is slower, and burying that fact would make the number meaningless when the
 * player is on a dry line chasing it.
 */

import { WEATHER_IDS, type WeatherId } from './weather.ts';

export interface LapRecord {
  ms: number;
  /** epoch ms of when it was set — shown as a date, so an old record reads as old */
  at: number;
  weather: WeatherId;
  /** false when a wall hit or a off-track excursion touched the lap */
  clean: boolean;
}

export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const RECORDS_KEY = 'midnight-circuit.records.v1';

// Derived from the weather table rather than restated here. The first version of this list was a
// hand-written guess of five ids and was wrong: `WeatherId` has eight members, so half the legal
// conditions would have had their records silently discarded as malformed.
const WEATHERS = new Set<string>(WEATHER_IDS);
/** A lap under this is physically impossible on any layout, so it can only be garbage. */
export const MIN_PLAUSIBLE_MS = 1200;

export function validRecord(v: unknown): v is LapRecord {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return typeof r.ms === 'number' && Number.isFinite(r.ms) && r.ms >= MIN_PLAUSIBLE_MS
    && typeof r.at === 'number' && Number.isFinite(r.at)
    && typeof r.weather === 'string' && WEATHERS.has(r.weather)
    && typeof r.clean === 'boolean';
}

/** Parse stored text into `car id -> record`, silently discarding anything malformed. */
export function parseRecords(text: string | null): Record<string, LapRecord> {
  if (!text) return {};
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return {}; }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, LapRecord> = {};
  for (const [car, v] of Object.entries(raw as Record<string, unknown>)) {
    if (validRecord(v)) out[car] = { ms: v.ms, at: v.at, weather: v.weather, clean: v.clean };
  }
  return out;
}

export function serializeRecords(recs: Record<string, LapRecord>): string {
  return JSON.stringify(recs);
}

export interface Records {
  bestOf(carId: string): LapRecord | null;
  /** @returns true when this lap beat the stored best and was written */
  submit(carId: string, rec: LapRecord): boolean;
  /** the gap to the record: positive means the lap was slower. null when there is no record. */
  deltaToBest(carId: string, ms: number): number | null;
  count(): number;
  clear(): void;
}

export function createRecords(store: Store | null): Records {
  let cache: Record<string, LapRecord> | null = null;
  const load = (): Record<string, LapRecord> => {
    if (cache) return cache;
    let text: string | null = null;
    if (store) { try { text = store.getItem(RECORDS_KEY); } catch { text = null; } }
    cache = parseRecords(text);
    return cache;
  };

  return {
    bestOf: (carId) => load()[carId] ?? null,
    deltaToBest: (carId, ms) => {
      const best = load()[carId];
      return best ? ms - best.ms : null;
    },
    submit: (carId, rec) => {
      if (!validRecord(rec)) return false;
      const all = load();
      const prev = all[carId];
      if (prev && prev.ms <= rec.ms) return false;
      all[carId] = rec;
      if (store) {
        // A write failure must not cost the player the session: the in-memory cache above is
        // already updated, so the PB still shows for this run even if it never reaches disk.
        try { store.setItem(RECORDS_KEY, serializeRecords(all)); } catch { /* keep the cache only */ }
      }
      return true;
    },
    count: () => Object.keys(load()).length,
    clear: () => {
      cache = {};
      if (store) { try { store.setItem(RECORDS_KEY, '{}'); } catch { /* nothing to do */ } }
    },
  };
}

/**
 * The browser store, wrapped so that merely *accessing* `localStorage` cannot throw out of
 * the caller. Returns null when there is no usable store, which every call site treats as
 * "records are off for this session".
 */
export function browserStore(): Store | null {
  try {
    const ls = (globalThis as { localStorage?: Store }).localStorage;
    if (!ls) return null;
    const probe = '__mc_probe__';
    ls.setItem(probe, '1');
    ls.getItem(probe);
    return ls;
  } catch {
    return null;
  }
}

/** `45.21` — the same shape as the HUD's lap readout, kept here so tests can pin it. */
export function fmtMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${s}.${String(Math.floor((ms % 1000) / 10)).padStart(2, '0')}`;
}

export function fmtDelta(ms: number): string {
  const v = Math.abs(ms) / 1000;
  return `${ms < 0 ? '-' : '+'}${v.toFixed(2)}`;
}
