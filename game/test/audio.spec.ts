/**
 * The audio parameter layer. The graph itself needs a browser and a user gesture, so everything
 * that decides WHAT the graph does is pure and lives here — the sourced voice table, the frequency
 * mapping, the harmonic stack, and the one-shot/duck levels.
 */
import { describe, expect, it } from 'vitest';
import {
  VOICES, engineFrequency, harmonicGains, idleRpmOf, limiterTremble, loadTone, masterDuck,
  tyreScreech, voiceFor, windLevel, IDLE_RPM,
} from '../src/game/audio.ts';

describe('the authored voice table', () => {
  it('matches the prototype `cS` table exactly', () => {
    expect(VOICES).toEqual({
      v8: { n: 4, lo: 46, hi: 228, sub: 0.55, ns: 0.20, q: 1.1 },
      i4: { n: 2, lo: 58, hi: 290, sub: 0.30, ns: 0.24, q: 1.4 },
      v12: { n: 6, lo: 62, hi: 392, sub: 0.35, ns: 0.14, q: 1.2 },
      f6: { n: 3, lo: 52, hi: 300, sub: 0.45, ns: 0.22, q: 1.5 },
      v6: { n: 3, lo: 50, hi: 270, sub: 0.45, ns: 0.24, q: 1.2 },
      ev: { n: 1, lo: 70, hi: 1250, sub: 0.15, ns: 0.05, q: 0.8, ev: true },
    });
  });

  it('pulses per revolution equal cylinders/2 for a four-stroke', () => {
    expect(VOICES.v8.n).toBe(4);            // 8 cylinders / 2
    expect(VOICES.i4.n).toBe(2);            // 4 / 2
    expect(VOICES.v12.n).toBe(6);           // 12 / 2
    expect(VOICES.v6.n).toBe(3);            // 6 / 2
    expect(VOICES.ev.ev).toBe(true);        // electric: one "pulse", a whine not a firing
  });

  it('unknown families fall back to something instead of crashing the sound', () => {
    expect(voiceFor('wankel')).toBe(VOICES.v8);
    expect(voiceFor('v8')).toBe(VOICES.v8);
  });

  it('the band floor is an audibility floor, not a literal idle', () => {
    // 60·lo/n is the rpm at which the authored floor equals the physical firing frequency. The
    // i4 lands at 1 740 rpm — ABOVE a real idle — which proves the floor is set for audibility.
    // That is why the pitch map is anchored to IDLE_RPM instead (see audio.ts).
    expect(idleRpmOf(VOICES.i4)).toBeGreaterThan(1500);
    for (const [name, v] of Object.entries(VOICES)) {
      if (v.ev) continue;
      expect(idleRpmOf(v), name).toBeGreaterThan(500);
      expect(idleRpmOf(v), name).toBeLessThan(2000);
    }
  });
});

describe('frequency mapping', () => {
  it('spans the authored band from idle to redline', () => {
    const v = VOICES.v8, redline = 8000;
    expect(engineFrequency(IDLE_RPM, v, redline)).toBeCloseTo(v.lo, 6);
    expect(engineFrequency(redline, v, redline)).toBeCloseTo(v.hi, 6);
    // the band has to be USED, not sat on: a real idle must leave room to climb, which is what
    // anchoring to IDLE_RPM buys for the two-lobed voices
    expect(IDLE_RPM).toBeLessThan(idleRpmOf(VOICES.i4));
    expect(engineFrequency(1500, VOICES.i4, 8800)).toBeGreaterThan(VOICES.i4.lo + 1);
  });

  it('is monotonic — revving up never drops the pitch', () => {
    for (const v of Object.values(VOICES)) {
      let prev = -1;
      for (let rpm = 0; rpm <= 20000; rpm += 250) {
        const f = engineFrequency(rpm, v, 9000);
        expect(Number.isFinite(f)).toBe(true);
        expect(f).toBeGreaterThan(0);
        expect(f).toBeGreaterThanOrEqual(prev);
        prev = f;
      }
    }
  });

  it('survives nonsense input without going silent or NaN', () => {
    const v = VOICES.i4;
    for (const rpm of [-500, 0, NaN, Infinity, 1e9]) {
      const f = engineFrequency(rpm, v, 8800);
      expect(Number.isFinite(f), String(rpm)).toBe(true);
      expect(f).toBeGreaterThanOrEqual(v.lo - 1e-6);
      expect(f).toBeLessThanOrEqual(v.hi + 1e-6);
    }
  });

  it('keeps the voices distinguishable at the same rpm', () => {
    // A V12 must not sound like an I4: at equal rev fraction their fundamentals differ.
    const f12 = engineFrequency(6000, VOICES.v12, 6500);
    const f4 = engineFrequency(6000, VOICES.i4, 8800);
    expect(Math.abs(f12 - f4)).toBeGreaterThan(20);
  });
});

describe('harmonic stack (estimate, labelled)', () => {
  it('is finite, positive and bounded for every voice and load', () => {
    for (const v of Object.values(VOICES)) {
      for (const load of [0, 0.5, 1]) {
        const h = harmonicGains(v, load);
        expect(h.length).toBeGreaterThanOrEqual(5);
        let sum = 0;
        for (const g of h) {
          expect(Number.isFinite(g)).toBe(true);
          expect(g).toBeGreaterThan(0);
          sum += g;
        }
        expect(sum).toBeLessThan(6);
      }
    }
  });

  it('the fundamental dominates a combustion engine, and the EV is nearly pure', () => {
    for (const [name, v] of Object.entries(VOICES)) {
      if (v.ev) continue;
      const h = harmonicGains(v, 1);
      expect(h[0], name).toBeGreaterThan(h[1]);
    }
    const ev = harmonicGains(VOICES.ev, 1);
    expect(ev[0]).toBeGreaterThan(ev[1] * 3);
  });

  it('more cylinders mean a flatter spectrum', () => {
    const four = harmonicGains(VOICES.i4, 1);
    const twelve = harmonicGains(VOICES.v12, 1);
    expect(twelve[2] / twelve[0]).toBeGreaterThan(four[2] / four[0]);
  });

  it('off-load adds rasp rather than removing content', () => {
    const on = harmonicGains(VOICES.v8, 1);
    const off = harmonicGains(VOICES.v8, 0);
    expect(off[4]).toBeGreaterThan(on[4]);
  });
});

describe('behaviour levels', () => {
  it('the limiter trembles instead of hard-cutting', () => {
    expect(limiterTremble(6000, 8000, 1.234)).toBe(1);
    const at = limiterTremble(8000, 8000, 0.5);
    expect(at).toBeLessThan(0.8);
    expect(at).toBeGreaterThan(0);
    // and it actually varies — a static gain is not a limiter flutter
    const samples = new Set<number>();
    for (let i = 0; i < 20; i++) samples.add(Number(limiterTremble(8000, 8000, i * 0.037).toFixed(3)));
    expect(samples.size).toBeGreaterThan(4);
  });

  it('tyres are silent until they let go, then saturate', () => {
    expect(tyreScreech(0.02, 60, 1)).toBe(0);
    expect(tyreScreech(0.5, 2, 1)).toBe(0);                 // 2 m/s is not a screech
    const a = tyreScreech(0.2, 40, 1);
    const b = tyreScreech(0.45, 40, 1);
    expect(b).toBeGreaterThan(a);
    expect(tyreScreech(5, 90, 1)).toBeLessThanOrEqual(1);
  });

  it('wind is superlinear', () => {
    const half = windLevel(39), full = windLevel(78);
    expect(half).toBeLessThan(full * 0.5);
    expect(windLevel(0)).toBe(0);
    expect(windLevel(500)).toBeLessThanOrEqual(1);
  });

  it('braking does not read as throttle, and Time Cut ducks without muting', () => {
    expect(loadTone(0, 1)).toBe(0);
    expect(loadTone(1, 0)).toBe(1);
    expect(masterDuck(1, 0)).toBeLessThan(1);
    expect(masterDuck(1, 0)).toBeGreaterThan(0.25);
    expect(masterDuck(0, 1)).toBeGreaterThan(0.9);
  });
});
