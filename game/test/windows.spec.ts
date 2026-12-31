import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  FLOOR_HEIGHT_M, MAX_LIT_FLOORS, MIN_HEIGHT_FOR_WINDOWS, WINDOW_DEFAULTS,
  litFloors, windowInstanceBudget, windowStrip,
} from '../src/render/windows.ts';
import { BACKDROP_WINDOW_LIT_FRACTION } from '../src/core/manhattan.ts';

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('the window strip', () => {
  it('is byte-identical every boot', () => {
    expect(Array.from(windowStrip().data)).toEqual(Array.from(windowStrip().data));
  });

  it('lights roughly the fraction it claims, and a lot more than the film did', () => {
    // Sampled over many cells, not one 24-cell strip: 24 samples have a standard deviation of about
    // 0.1, so a tolerance that honest for a large sample fails on luck alone.
    let lit = 0, cells = 0;
    for (const seed of [1, 7, 99, 4242, 20261231]) {
      const s = windowStrip({ cells: 96, seed });
      lit += s.litCells; cells += 96;
    }
    const frac = lit / cells;
    expect(frac).toBeGreaterThan(WINDOW_DEFAULTS.litFraction - 0.08);
    expect(frac).toBeLessThan(WINDOW_DEFAULTS.litFraction + 0.08);
    // A daytime shot lights 2.2% of its windows; a midnight city has to, or it reads as abandoned.
    expect(frac).toBeGreaterThan(BACKDROP_WINDOW_LIT_FRACTION * 5);
  });

  it('is opaque everywhere and never exceeds 8-bit range', () => {
    const s = windowStrip();
    expect(s.data.length).toBe(s.width * s.height * 4);
    for (let i = 0; i < s.data.length; i += 4) {
      expect(s.data[i + 3]).toBe(255);
      expect(s.data[i]).toBeLessThanOrEqual(255);
      expect(Number.isFinite(s.data[i + 1])).toBe(true);
    }
  });

  it('has panes rather than a solid stripe', () => {
    // the mullion frame at each cell edge must be darker than the middle of a lit cell
    const s = windowStrip({ cells: 4, cellPx: 8, rows: 8, litFraction: 1, seed: 3 });
    const row = Math.floor(s.height / 2);
    const edge = s.data[(row * s.width + 0) * 4];
    const mid = s.data[(row * s.width + 4) * 4];
    expect(mid).toBeGreaterThan(edge);
  });
});

describe('lit floor placement', () => {
  it('never puts a band above the parapet or below the street wall', () => {
    for (const h of [14, 22, 45, 95.5, 126.5, 170, 235]) {
      const floors = litFloors(h);
      for (const y of floors) {
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(h);
      }
    }
  });

  it('spreads bands over the whole height instead of clustering at the top', () => {
    const tall = litFloors(200);
    expect(tall.length).toBeGreaterThan(2);
    expect(tall[0]).toBeLessThan(200 * 0.4);          // something lit near the bottom
    expect(tall[tall.length - 1]).toBeGreaterThan(120);
  });

  it('honours the cap that keeps the instance budget finite', () => {
    for (const h of [40, 120, 235]) expect(litFloors(h).length).toBeLessThanOrEqual(MAX_LIT_FLOORS);
    expect(windowInstanceBudget(100)).toBe(100 * MAX_LIT_FLOORS);
  });

  it('gives nothing to a hut, and nothing to a tier a floor cannot fit in', () => {
    expect(litFloors(MIN_HEIGHT_FOR_WINDOWS - 4)).toEqual([]);
    expect(litFloors(30, 28)).toEqual([]);            // only 2 m left above the tier below
    expect(litFloors(120, 90).length).toBeGreaterThan(0);
  });

  it('is deterministic and varies by seed', () => {
    expect(litFloors(120, 0, { seed: 1 })).toEqual(litFloors(120, 0, { seed: 1 }));
    expect(litFloors(120, 0, { seed: 1 })).not.toEqual(litFloors(120, 0, { seed: 77 }));
  });

  it('uses a real floor pitch, not a share of the building height', () => {
    const floors = litFloors(FLOOR_HEIGHT_M * 20, 0, { max: 20 });
    for (let i = 1; i < floors.length; i++) {
      expect(floors[i] - floors[i - 1]).toBeCloseTo(FLOOR_HEIGHT_M, 4);
    }
  });
});

describe('the renderer draws it', () => {
  const view = src('../src/render/cityView.ts');

  it('emissive-maps the strip instead of a solid glowing rim', () => {
    expect(view).toMatch(/emissiveMap: stripTex/);
    expect(view).toMatch(/stripTex\.repeat\.set\(3, 1\)/);
    expect(view).toMatch(/stripTex\.colorSpace = SRGBColorSpace/);   // an image, decoded like one
    expect(view).toMatch(/stripTex\.dispose\(\)/);                   // and freed with the view
  });

  it('places bands on the floor pitch, one per lit floor', () => {
    expect(view).toMatch(/litFloors\(b\[i\]\.h, 0,/);
    expect(view).toMatch(/FLOOR_HEIGHT_M \* 0\.66/);
    expect(view).toMatch(/if \(b\[i\]\.h < MIN_HEIGHT_FOR_WINDOWS\) continue/);
  });

  it('culles each band with its own building and lights the street from crowns only', () => {
    expect(view).toMatch(/if \(!visible\[bands\[j\]\.bi\]\) continue/);
    expect(view).toMatch(/if \(entry\.crown\) anchors\.push/);
  });
});
