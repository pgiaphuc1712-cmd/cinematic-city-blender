import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  FLOOR_HEIGHT_M, MAX_LIT_FLOORS, MIN_HEIGHT_FOR_WINDOWS, WINDOW_DEFAULTS,
  litFloors, windowInstanceBudget, windowStrip,
} from '../src/render/windows.ts';
import { Scene, type InstancedMesh } from 'three/webgpu';
import { BACKDROP_WINDOW_LIT_FRACTION } from '../src/core/manhattan.ts';
import { buildCity } from '../src/core/world.ts';
import { buildCityView, type CityView } from '../src/render/cityView.ts';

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
  /** Build a real city view in node: `buildCityView` is pure three, so this measures the actual buffers. */
  function draw() {
    const scene = new Scene();
    const city = buildCity({ clearance: () => 0, radius: 620, cell: 78 });
    const view = buildCityView(city, scene);
    view.cull(0, 0, 2000);
    return { view, city };
  }
  const mesh = (view: CityView, name: string) => {
    const hit = view.group.children.find((o) => o.name === name) as InstancedMesh | undefined;
    if (!hit) throw new Error(`no ${name} in the city view`);
    return hit;
  };
  const view = src('../src/render/cityView.ts');

  it('emissive-maps the strip instead of a solid glowing rim', () => {
    expect(view).toMatch(/emissiveMap: stripTex/);
    expect(view).toMatch(/stripTex\.repeat\.set\(3, 1\)/);
    expect(view).toMatch(/stripTex\.colorSpace = SRGBColorSpace/);   // an image, decoded like one
    expect(view).toMatch(/stripTex\.dispose\(\)/);                   // and freed with the view
  });

  // Both of the guards above were regexes over the renderer's source, and both broke the moment the
  // city view grew a real-geometry LOD — they were asserting *wording*, not behaviour. These two do the
  // same job by drawing a city and reading the instance buffer back.
  it('places bands on the floor pitch, one per lit floor', () => {
    const { view: drawn } = draw();
    const neon = mesh(drawn, 'city.neon');
    const blocks = mesh(drawn, 'city.blocks');
    expect(neon.count).toBeGreaterThan(0);
    expect(neon.count).toBeLessThanOrEqual(blocks.count * MAX_LIT_FLOORS);
    const arr = neon.instanceMatrix.array as Float32Array;
    for (let j = 0; j < neon.count; j++) {
      const y = arr[j * 16 + 13];
      // a band centre is half a floor off the pitch: (f + 0.5) * FLOOR_HEIGHT_M
      expect(Math.abs((y / FLOOR_HEIGHT_M) % 1)).toBeCloseTo(0.5, 3);
      expect(y).toBeGreaterThan(0);
    }
  });

  it('lights the street from crowns only, one pooled light per banded building', () => {
    const { view: drawn, city } = draw();
    const neon = mesh(drawn, 'city.neon');
    const arr = neon.instanceMatrix.array as Float32Array;
    const buildings = new Set<string>();
    for (let j = 0; j < neon.count; j++) {
      buildings.add(`${Math.round(arr[j * 16 + 12])}:${Math.round(arr[j * 16 + 14])}`);
    }
    // Five lit storeys on a block must not become five street lights, and a block with three setback tiers
    // is ONE building on ONE intersection: the count that matters is lots, not band instances. Tiers of a
    // big parcel sit metres apart in plan, so positions alone over-count buildings by the tier count.
    expect(buildings.size).toBeGreaterThan(1);
    const lots = new Set(city.buildings.map((b) => b.lot ?? -1));
    expect(drawn.anchors.length).toBeLessThanOrEqual(Math.min(lots.size, buildings.size));
    expect(drawn.anchors.length).toBeGreaterThan(lots.size * 0.5);
  });
});
