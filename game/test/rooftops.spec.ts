import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { RUBBER_BLACK, WOOD_TANK } from '../src/core/manhattan.ts';
import { COOLING_BOX, TANK, roofDetails } from '../src/render/rooftops.ts';

const repo = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const mats = repo('../../source/lib/mats/base.py');

describe('roof pieces stay on the roof', () => {
  it('never lets a tank overhang the parapet', () => {
    for (const hx of [7, 12, 20, 40, 61]) {
      for (let seed = 0; seed < 40; seed++) {
        for (const d of roofDetails(hx, hx * 0.55, seed)) {
          expect(Math.abs(d.dx) + d.hx).toBeLessThanOrEqual(hx);
          expect(Math.abs(d.dz) + d.hz).toBeLessThanOrEqual(hx * 0.55);
          expect(d.hy).toBeGreaterThan(0);
        }
      }
    }
  });

  it('caps how much clutter one roof gets', () => {
    for (let seed = 0; seed < 60; seed++) {
      const d = roofDetails(30, 18, seed);
      expect(d.filter((x) => x.kind === 'tank').length).toBeLessThanOrEqual(TANK.maxPerRoof);
      expect(d.filter((x) => x.kind === 'cooler').length).toBeLessThanOrEqual(1);
      expect(d.length).toBeLessThanOrEqual(TANK.maxPerRoof + 1);
    }
  });

  it('gives nothing to a roof too small to carry a tank', () => {
    expect(roofDetails(3, 3, 7)).toEqual([]);
    expect(roofDetails(TANK.minRoofSpan / 2, 100, 7)).toEqual([]);
    // and nothing when the parapet inset eats the whole roof
    expect(roofDetails(TANK.inset + TANK.radius, 90, 7)).toEqual([]);
  });

  it('is deterministic and varies per building', () => {
    expect(roofDetails(24, 14, 5)).toEqual(roofDetails(24, 14, 5));
    // Three seeds is not enough to tell "varies" from "three in a row happened to be empty".
    const shapes = new Set<string>();
    for (let seed = 0; seed < 30; seed++) shapes.add(JSON.stringify(roofDetails(24, 14, seed)));
    expect(shapes.size).toBeGreaterThan(3);
    expect([...shapes].some((s) => s !== '[]')).toBe(true);
  });

  it('produces tanks on a meaningful share of big roofs, not on all of them', () => {
    let withAny = 0, total = 0;
    for (let seed = 0; seed < 200; seed++) {
      const d = roofDetails(22, 16, seed);
      total++;
      if (d.length) withAny++;
    }
    const frac = withAny / total;
    expect(frac).toBeGreaterThan(0.2);
    expect(frac).toBeLessThan(0.55);
  });

  it('cools with a box, not with a drum', () => {
    const coolers: string[] = [];
    for (let seed = 0; seed < 200; seed++) {
      for (const d of roofDetails(30, 20, seed)) if (d.kind === 'cooler') coolers.push(`${d.hx}:${d.hy}`);
    }
    expect(coolers.length).toBeGreaterThan(20);
    expect(new Set(coolers).size).toBe(1);
    expect(coolers[0]).toBe(`${COOLING_BOX.w / 2}:${COOLING_BOX.h / 2}`);
  });
});

describe('the roof materials are the source file', () => {
  it('wood_tank ramp is the one in woods()', () => {
    const line = mats.split('\n').find((l) => l.includes("'wood_tank': ["));
    expect(line, 'wood_tank ramp gone from base.py').toBeTruthy();
    const stops = [...line!.matchAll(/\(([0-9.]+), \(([0-9.]+), ([0-9.]+), ([0-9.]+)\)\\?/g)]
      .map((m) => [Number(m[2]), Number(m[3]), Number(m[4])]);
    expect(stops.length).toBe(WOOD_TANK.ramp.length);
    for (let i = 0; i < stops.length; i++) {
      for (let c = 0; c < 3; c++) expect(stops[i][c], `wood stop ${i}`).toBeCloseTo(WOOD_TANK.ramp[i][c], 4);
    }
    expect(mats).toMatch(/return g\.done\(col, \.80 \+ d \* \.1/);
    expect(WOOD_TANK.roughness).toBe(0.8);
  });

  it('rubber_black is the one in simple()', () => {
    expect(mats).toMatch(/\(\.018, \.018, \.019\)/);
    expect(RUBBER_BLACK.rgb).toEqual([0.018, 0.018, 0.019]);
  });

  it('and the renderer actually builds the tanks', () => {
    const view = repo('../src/render/cityView.ts');
    expect(view).toMatch(/roofDetails\(b\[i\]\.hx, b\[i\]\.hz/);
    expect(view).toMatch(/name = 'city\.tanks'/);
    expect(view).toMatch(/WOOD_TANK\.roughness/);
    expect(view).toMatch(/if \(!visible\[tanks\[j\]\.bi\]\) continue/);
    expect(view).toMatch(/if \(!visible\[coolers\[j\]\.bi\]\) continue/);
    expect(view).toMatch(/tankGeo\.dispose\(\)/);
    expect(view).toMatch(/group\.add\(shell, band, tank, cooler\)/);
  });

  it('exposes no helper nothing calls', () => {
    const mod = repo('../src/render/rooftops.ts');
    expect(mod).not.toMatch(/roofPieceBudget/);   // dead sizing API, deleted
  });
});
