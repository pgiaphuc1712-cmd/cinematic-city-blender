import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  ARCHETYPES, ASPHALT, BACKDROP_WINDOW_LIT_FRACTION, BILLBOARD, BRICKS, BRICK_ROUGHNESS,
  FACADE_BY_KIND, GRID, LIMESTONE, facadeColour, manhattanLots,
} from '../src/core/manhattan.ts';
import { buildCity, tiersOf } from '../src/core/world.ts';

/**
 * Provenance. The point of this module is that its numbers come from THIS repository's production
 * brief and Blender material source rather than from my taste — so the tests re-read those files
 * and fail if the two ever disagree. A constant that silently drifts away from its source is worse
 * than an invented one, because it looks sourced.
 */
const repo = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const brief = repo('../../docs/appendix-the-brief.md');
const mats = repo('../../source/lib/mats/base.py');

describe('the grid and archetypes come from the brief', () => {
  it('avenue and cross-street widths still read as the brief states them', () => {
    expect(brief).toContain('avenue roadway x -12..10');          // 22 m
    expect(brief).toContain('Cross street A roadway y -10.6..-0.6');  // 10 m
    expect(GRID.avenueRoadway).toBe(22);
    expect(GRID.streetRoadway).toBe(10);
  });

  it('sidewalk depth still matches the CANOPY extent', () => {
    expect(brief).toMatch(/13\.4\.\.18/);            // the sidewalk shed along the street side
    expect(GRID.sidewalk).toBeCloseTo(18 - 13.4, 1);
  });

  it('every archetype height is a height the brief actually names', () => {
    for (const a of ARCHETYPES) {
      if (a.key === 'warehouse') { expect(brief).toMatch(/25\.\.45/); continue; }   // BACK block
      expect(brief.includes(String(a.h)), `${a.key} at ${a.h} m`).toBe(true);
    }
  });

  it('billboard dimensions are BB1 from the brief', () => {
    expect(brief).toMatch(/-31\.\.-18/);
    expect(BILLBOARD.width).toBeCloseTo(31 - 18, 1);
    expect(BILLBOARD.z1 - BILLBOARD.z0).toBeCloseTo(38 - 10, 1);
  });

  it('the lit-window fraction is backdrop.py\'s P_LIT', () => {
    expect(mats).toBeTruthy();
    const backdrop = repo('../../source/assets/backdrop.py');
    expect(backdrop).toMatch(/P_LIT = \.022/);
    expect(BACKDROP_WINDOW_LIT_FRACTION).toBe(0.022);
  });
});

/** Pull one function's source out of base.py, so a ramp is compared against ITS material. */
function pyFn(name: string): string {
  const i = mats.indexOf('def ' + name);
  expect(i).toBeGreaterThan(-1);            // lib/mats/base.py no longer defines it
  const j = mats.indexOf('\n@material', i);
  return mats.slice(i, j < 0 ? i + 3000 : j);
}

/** Ramp stops as written in Python: `(0, (.13, .118, .100))` -> { at, rgb }, leading dots optional. */
function rampStops(line: string) {
  // The dot belongs INSIDE the number: `(\.?[0-9.]+)` would strip it and read `.085` as 85, which
  // is how this test managed to compare a road ramp against stops of 18 and 420.
  return [...line.matchAll(/\(([0-9.]+), \(([0-9.]+), ([0-9.]+), ([0-9.]+)\)\)/g)]
    .map((m) => ({ at: Number(m[1]), rgb: [Number(m[2]), Number(m[3]), Number(m[4])] }));
}

describe('the palettes are the material source, not my hex', () => {
  it('asphalt matches the ramp inside asphalts()', () => {
    // The first `g.ramp(tone,` in the file is LIMESTONE's. Scoping to the function is not pedantry:
    // unscoped, this test asserted a wall's colour and passed while the road was wrong.
    const line = pyFn('asphalts').split('\n').find((l) => l.includes('g.ramp(tone,'));
    expect(line, 'the asphalt ramp moved or was renamed').toBeTruthy();
    const found = rampStops(line!);
    expect(found.length).toBeGreaterThanOrEqual(4);
    for (const want of ASPHALT.ramp) {
      const hit = found.find((f) => Math.abs(f.at - want.at) < 0.005);
      expect(hit, `no ramp stop at ${want.at}`).toBeTruthy();
      for (let i = 0; i < 3; i++) expect(hit!.rgb[i]).toBeCloseTo(want.rgb[i], 4);
    }
  });

  it('brick and stone ramps are the tables in base.py', () => {
    const table = mats.slice(mats.indexOf('BRICKS = {'), mats.indexOf('def weather'));
    expect(table.length).toBeGreaterThan(100);
    for (const [name, def] of Object.entries(BRICKS)) {
      const line = table.split('\n').find((l) => l.includes(`'${name}'`));
      expect(line, name).toBeTruthy();
      const stops = rampStops(line!);
      expect(stops.length, `${name} ramp length`).toBe(def.ramp.length);
      for (let i = 0; i < stops.length; i++) {
        for (let c = 0; c < 3; c++) expect(stops[i].rgb[c], `${name} stop ${i}`).toBeCloseTo(def.ramp[i][c], 4);
      }
    }
    const stone = pyFn('stone');
    const lime = rampStops(stone.split('\n').find((l) => l.includes("name == 'limestone'"))!);
    for (let i = 0; i < LIMESTONE.ramp.length; i++) {
      for (let c = 0; c < 3; c++) expect(lime[i].rgb[c]).toBeCloseTo(LIMESTONE.ramp[i][c], 4);
    }
    expect(stone).toMatch(/\.72 if name == 'limestone'/);
    expect(LIMESTONE.roughness).toBe(0.72);
    expect(BRICK_ROUGHNESS).toBe(0.84);
    expect(pyFn('bricks')).toMatch(/\.84 \+ d \* \.1/);   // the file writes `d * .1`
  });

  it('keeps road paint from the same file', () => {
    expect(mats).toMatch(/\(\.60, \.595, \.57\)/);
    expect(ASPHALT.paintWhite).toEqual([0.60, 0.595, 0.57]);
    expect(ASPHALT.paintYellow).toEqual([0.55, 0.33, 0.045]);
  });
});

describe('facades are keyed to the archetype', () => {
  it('gives each kind its own masonry colour, in range', () => {
    const seen = new Set<string>();
    for (const a of ARCHETYPES) {
      const c = facadeColour(a.key, 0.4);
      expect(c.length).toBe(3);
      for (const v of c) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
      seen.add(FACADE_BY_KIND[a.key]);
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });

  it('walks the ramp instead of always using the middle stop', () => {
    const a = facadeColour('deco', 0.05), b = facadeColour('deco', 0.95);
    for (let i = 0; i < 3; i++) expect(b[i], 'burnt brick to pale brick').toBeGreaterThan(a[i]);
    expect(facadeColour('deco', 0.5)).toEqual(facadeColour('deco', 0.5));
    expect(facadeColour('nonsense-kind', 0.5).length).toBe(3);   // unknown kinds still draw
  });

  it('is what the renderer actually paints', () => {
    const view = repo('../src/render/cityView.ts');
    expect(view).toMatch(/facadeColour\(p\.kind/);
    expect(view).toMatch(/setRGB\(r, g, bl, LinearSRGBColorSpace\)/);
    // written once: a second shell colour lower down silently erased the masonry and the test above
    // stayed green, because "a facade colour is set somewhere" is not the property that matters
    expect((view.match(/shell\.setColorAt\(/g) ?? []).length).toBe(1);
    expect(view).toMatch(/roughness: BRICK_ROUGHNESS/);
    expect(view).toMatch(/road: ASPHALT\.ramp\[1\]\.rgb/);
    expect(view).not.toMatch(/road: 0x2b303c/);
    expect(view).not.toMatch(/color: 0x161b26/);
  });
});

// A corridor down the x axis, standing in for the circuit.
const corridor = (_x: number, z: number) => (Math.abs(z) < 60 ? 60 - Math.abs(z) : 0);

describe('the generated city', () => {
  const lots = manhattanLots({ clearance: corridor, radius: 1200 });

  it('is deterministic', () => {
    const again = manhattanLots({ clearance: corridor, radius: 1200 });
    expect(again).toEqual(lots);
  });

  it('never drops a lot into the track corridor, corners included', () => {
    expect(lots.length).toBeGreaterThan(50);
    for (const lot of lots) {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        expect(corridor(lot.x + lot.hx * sx, lot.z + lot.hz * sz), `lot ${lot.blockId} corner`).toBe(0);
      }
    }
  });

  it('lays a real street grid: no building ever straddles an avenue or a street', () => {
    // The roads are gaps in the block lattice, so a lot may never overlap a road centreline. This
    // is what "city you can drive around" means, and it is checkable without looking at a pixel.
    const crosses = (v: number, half: number, pitch: number) => {
      const k = Math.round(v / pitch);
      return Math.abs(v - k * pitch) < half;
    };
    for (const lot of lots) {
      expect(crosses(lot.x, lot.hx, GRID.avenuePitch)).toBe(false);   // avenue centreline
      expect(crosses(lot.z, lot.hz, GRID.streetPitch)).toBe(false);   // street centreline
    }
    expect(new Set(lots.map((l) => l.blockId)).size).toBeGreaterThan(20);
  });

  it('sets back the stepped blocks: taller and narrower as they rise', () => {
    const stepped = lots.filter((l) => l.tiers.length > 1);
    expect(stepped.length).toBeGreaterThan(10);
    for (const lot of stepped) {
      const boxes = tiersOf(lot);
      for (let i = 1; i < boxes.length; i++) {
        expect(boxes[i].h, 'each tier tops out higher').toBeGreaterThan(boxes[i - 1].h);
        expect(boxes[i].hx, 'each tier is narrower').toBeLessThan(boxes[i - 1].hx);
        expect(boxes[i].hz).toBeLessThan(boxes[i - 1].hz);
      }
    }
  });

  it('has a downtown: heights fall off away from the centre', () => {
    const near = lots.filter((l) => Math.hypot(l.x, l.z) < 500);
    const far = lots.filter((l) => Math.hypot(l.x, l.z) > 900);
    expect(near.length).toBeGreaterThan(10);
    expect(far.length).toBeGreaterThan(10);
    const mean = (a: typeof near) => a.reduce((s, l) => s + l.h, 0) / a.length;
    expect(mean(near)).toBeGreaterThan(mean(far) * 1.4);
  });

  it('keeps every parapet inside the collider budget', () => {
    for (const lot of lots) {
      expect(lot.h).toBeGreaterThanOrEqual(6);
      expect(lot.h).toBeLessThanOrEqual(235);
      expect(lot.hx).toBeGreaterThan(0);
      expect(lot.hz).toBeGreaterThan(0);
    }
  });

  it('puts up some billboards, at the brief\'s size', () => {
    const boards = lots.filter((l) => l.kind === 'billboard');
    expect(boards.length).toBeGreaterThan(2);
    for (const b of boards) {
      expect(b.hx * 2).toBe(BILLBOARD.width);
      expect(b.h).toBeLessThanOrEqual(BILLBOARD.z1);
    }
  });

  it('generates fast enough to run at boot', () => {
    const t0 = performance.now();
    const city = manhattanLots({ clearance: () => 0, radius: 1750 });
    const ms = performance.now() - t0;
    expect(city.length).toBeGreaterThan(800);
    expect(ms).toBeLessThan(400);
  });
});

describe('buildCity defaults to Manhattan', () => {
  it('stamps every building with its archetype', () => {
    const city = buildCity({ clearance: () => 0, radius: 900 });
    expect(city.buildings.length).toBeGreaterThan(50);
    for (const b of city.buildings) expect(typeof b.kind).toBe('string');
  });

  it('still offers the old block scatter', () => {
    const city = buildCity({ clearance: () => 0, radius: 900, cell: 90, mode: 'sprawl' });
    expect(city.buildings.length).toBeGreaterThan(10);
    for (const b of city.buildings.slice(0, 10)) expect(b.kind).toBeUndefined();
  });

  it('collides with the drawn boxes, not with the lot footprint', () => {
    const city = buildCity({ clearance: () => 0, radius: 700 });
    const stepped = city.buildings.filter((b) => b.kind === 'deco');
    expect(stepped.length).toBeGreaterThan(0);
    const b = stepped[0];
    // just above this tier's roof, inside its own footprint: the hit, if any, must be a taller tier
    const above = city.colliders.probe(b.x, b.z + (b.hz * 0.34), b.h + 2, 0.4);
    if (above.depth > 0) expect(above.depth).toBeLessThan(60);   // the next tier, not the whole tower
  });
});
