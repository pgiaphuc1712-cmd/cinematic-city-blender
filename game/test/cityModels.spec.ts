import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import {
  BoxGeometry, Color, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Scene,
} from 'three/webgpu';
import {
  CITY_MATERIALS, baseMaterialName, cityMaterialColour, laneMaterials,
} from '../src/core/materials.ts';
import {
  FOOTPRINT_SLACK, HEIGHT_RATIO_MAX, HEIGHT_RATIO_MIN, PLAN_SCALE_MAX, PLAN_SCALE_MIN,
  planScaleFor, selectRealModels,
} from '../src/core/realModels.ts';
import { bakeAsset, buildGateTexture, gateUv, paneLevel } from '../src/render/cityModels.ts';
import { buildCityView } from '../src/render/cityView.ts';
import type { City } from '../src/core/world.ts';
import type { CityModels } from '../src/render/cityModels.ts';

const repo = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const base = repo('../../source/lib/mats/base.py');
const towerPy = repo('../../source/lib/mats/tower.py');
const kitPy = repo('../../source/lib/mats/kit_roof.py');
const manifestPath = new URL('../assets/city/manifest.json', import.meta.url);

/** literal tuple `(.31, .168, .076)` -> numbers; the leading dot must survive (a past test lost it). */
const trip = (s: string): [number, number, number] => {
  const m = s.match(/(-?\d*\.?\d+),\s*(-?\d*\.?\d+),\s*(-?\d*\.?\d+)/);
  expect(m).not.toBeNull();
  return [Number(m![1]), Number(m![2]), Number(m![3])];
};

describe('the material table is the film\'s material table', () => {
  it('copies every base.py PAINTS colour and roughness', () => {
    // Two regex traps, both of which made a provenance test pass without testing anything:
    // `PAINTS` closes on the same line as its last entry, so `[^]*?\n\}` never matches; and `[^]]` is NOT
    // "not a bracket" in JavaScript — it is the class `[^]` (any character) followed by a literal `]`, so
    // `([^]]+)` swallows the rest of the file instead of stopping. The escape `[^\]]` is mandatory.
    const block = base.match(/PAINTS = \{([^\}]+)\}/);
    expect(block).not.toBeNull();
    const rows = [...block![1].matchAll(/'([a-z_0-9]+)': \(\(([^)]+)\), (\.?\d+)/g)];
    expect(rows.length).toBe(9);
    for (const row of rows) {
      const hit = CITY_MATERIALS[row[1]];
      expect(hit, `missing ${row[1]}`).toBeDefined();
      const want = trip(row[2]);
      expect(hit.rgb[0]).toBeCloseTo(want[0], 5);
      expect(hit.rgb[1]).toBeCloseTo(want[1], 5);
      expect(hit.rgb[2]).toBeCloseTo(want[2], 5);
      expect(hit.rough).toBeCloseTo(Number(row[3]), 5);
    }
  });

  it('uses real ramp stops for the masonry, not invented ones', () => {
    const block = base.match(/BRICKS = \{([^]*?)\n\}/);
    expect(block).not.toBeNull();
    const rows = [...block![1].matchAll(/'(brick_[a-z]+)':\s*\(\[([^\]]+)\]/g)];
    // Guard the match count: with the unescaped class above this loop ran zero times and the test still
    // reported green, which is how a provenance check stops being one.
    expect(rows.length).toBe(4);
    for (const row of rows) {
      const stops = [...row[2].matchAll(/\(\.?\d+, \(([^)]+)\)/g)].map((s) => trip(s[1]));
      expect(stops.length).toBe(5);
      const mid = stops[Math.floor(stops.length / 2)];
      const hit = CITY_MATERIALS[row[1]];
      expect(hit, `missing ${row[1]}`).toBeDefined();
      expect(hit.rgb[0]).toBeCloseTo(mid[0], 5);
      expect(hit.rgb[1]).toBeCloseTo(mid[1], 5);
      expect(hit.rgb[2]).toBeCloseTo(mid[2], 5);
    }
  });

  it('takes brick_loft from signs.py tinted() and nothing else', () => {
    const row = base.match(/'brick_tan':\s*\(\[([^\]]+)\]/);
    expect(row).not.toBeNull();
    const stops = [...row![1].matchAll(/\(\.?\d+, \(([^)]+)\)/g)].map((s) => trip(s[1]));
    expect(stops.length).toBe(5);
    expect(stops.length).toBe(5);
    const mid = stops[Math.floor(stops.length / 2)];
    // signs.py: reg('brick_loft', tinted, 'brick_tan', 'brick_loft', (.95, 1.10, 1.50))
    const mul = trip(repo('../../source/lib/mats/signs.py').match(/'brick_loft', \(([^)]+)\)/)![1]);
    expect(CITY_MATERIALS.brick_loft.rgb[0]).toBeCloseTo(mid[0] * mul[0], 6);
    expect(CITY_MATERIALS.brick_loft.rgb[1]).toBeCloseTo(mid[1] * mul[1], 6);
    expect(CITY_MATERIALS.brick_loft.rgb[2]).toBeCloseTo(mid[2] * mul[2], 6);
  });

  it('copies the tower metal table from tower.py', () => {
    for (const name of ['tower_metal', 'tower_metal_light', 'tower_metal_dark']) {
      const row = towerPy.match(new RegExp(`'${name}': \\(\\(([^)]+)\\),`));
      expect(row, `${name} is not in tower.py any more`).not.toBeNull();
      const want = trip(row![1]);
      expect(cityMaterialColour(name)).toEqual([want[0], want[1], want[2]]);
    }
  });

  it('copies the tarp colours from kit_roof.py', () => {
    for (const name of ['kit_tarp_blue', 'kit_tarp_green', 'kit_tarp_grey']) {
      const row = kitPy.match(new RegExp(`_tarp\\('${name}', \\(\\(([^)]+)\\)`, '')) ?? kitPy.match(new RegExp(`'${name}', \\(([^)]+)\\)`));
      expect(row, `${name} is not in kit_roof.py any more`).not.toBeNull();
      const want = trip(row![1]);
      expect(CITY_MATERIALS[name].rgb[0]).toBeCloseTo(want[0], 5);
      expect(CITY_MATERIALS[name].rgb[1]).toBeCloseTo(want[1], 5);
      expect(CITY_MATERIALS[name].rgb[2]).toBeCloseTo(want[2], 5);
    }
  });

  it('knows an unlit night window from a lit one', () => {
    expect(CITY_MATERIALS.interior_dark.lane).toBe('void');
    expect(CITY_MATERIALS.glass_window.lane).toBe('pane');
    expect(CITY_MATERIALS.print_shops.lane).toBe('sign');
    // A void material must not be bright enough to pass for a lit facade.
    const lum = (c: readonly number[]) => c[0] + c[1] + c[2];
    expect(lum(CITY_MATERIALS.interior_dark.rgb)).toBeLessThan(lum(CITY_MATERIALS.metal_galv.rgb));
  });
});

describe('laneMaterials sorts a GLB material list', () => {
  it('strips Blender de-duplication suffixes', () => {
    expect(baseMaterialName('metal_galv.001')).toBe('metal_galv');
    expect(baseMaterialName('brick_tan')).toBe('brick_tan');
    expect(cityMaterialColour('limestone.007')).toEqual(cityMaterialColour('limestone'));
  });

  it('routes known names into the right draw lane', () => {
    const lanes = laneMaterials(['brick_tan.001', 'glass_window', 'print_shops', 'interior_dark']);
    expect(lanes.body).toEqual(['brick_tan.001']);
    expect(lanes.pane).toEqual(['glass_window']);
    expect(lanes.sign).toEqual(['print_shops']);
    expect(lanes.void).toEqual(['interior_dark']);
    expect(lanes.missing).toEqual([]);
  });

  it('reports an unknown name instead of silently inventing one', () => {
    const lanes = laneMaterials(['brick_tan', 'unobtainium']);
    expect(lanes.missing).toEqual(['unobtainium']);
    expect(lanes.body).toContain('unobtainium');
  });

  it('covers every material the baked assets actually use', () => {
    // Skips when the assets have not been baked (they are gitignored); when they HAVE been, a new Blender
    // module must not be able to introduce an uncoloured surface without failing here first.
    if (!existsSync(manifestPath)) return;
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, { materials: string[] }>;
    const names = new Set<string>();
    for (const entry of Object.values(manifest)) for (const n of entry.materials) names.add(baseMaterialName(n));
    expect(names.size).toBeGreaterThan(20);
    const missing = [...names].filter((n) => !CITY_MATERIALS[n]);
    expect(missing).toEqual([]);
  });
});

describe('paneLevel and the gate texture', () => {
  it('is stable for the same pane and varies across panes', () => {
    const a = paneLevel(3.2, 4, 'pane', 1013);
    expect(paneLevel(3.2, 4, 'pane', 1013)).toEqual(a);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = paneLevel(i * 0.4, Math.floor(i / 7), 'pane', 1013);
      seen.add(`${p.row}:${p.level}`);
    }
    expect(seen.size).toBeGreaterThan(3);
  });

  it('lights roughly the fraction the window strips use', () => {
    let lit = 0;
    let total = 0;
    for (let seed = 0; seed < 8; seed++) {
      for (let i = 0; i < 400; i++) {
        total++;
        if (paneLevel(i * 0.37, i % 12, 'pane', seed).row === 1) lit++;
      }
    }
    expect(lit / total).toBeGreaterThan(0.24);
    expect(lit / total).toBeLessThan(0.45);
  });

  it('never leaves signage dark', () => {
    for (let i = 0; i < 50; i++) expect(paneLevel(i, 2, 'sign', 7).row).toBe(3);
  });

  it('builds a texture whose first texel is black and whose warm row is warm', () => {
    const tex = buildGateTexture();
    expect(tex.image.width).toBe(8);
    const d = tex.image.data as Uint8Array;
    expect(d[0]).toBe(0);                            // (0,0) unlit
    const warm = (1 * 8 + 7) * 4;                    // last warm texel, brightest
    expect(d[warm]).toBeGreaterThan(d[warm + 2]);    // r > b: warm, not blue
    expect(d[warm]).toBe(255);
  });

  it('points uv at texel centres, never between them', () => {
    const [u, v] = gateUv(3, 1);
    expect(u).toBeCloseTo((3 + 0.5) / 8, 6);
    expect(v).toBeCloseTo((1 + 0.5) / 4, 6);
  });
});

/** A stand-in for one exported GLB: two named surfaces, placed and rotated like the real thing. */
function makeScene(): Group {
  const root = new Group();
  const wall = new Mesh(new BoxGeometry(10, 20, 10), new MeshStandardMaterial({ name: 'brick_tan' }));
  wall.position.set(0, 10, 0);
  const pane = new Mesh(new PlaneGeometry(8, 16, 4, 8), new MeshStandardMaterial({ name: 'glass_window' }));
  pane.position.set(0, 10, 5.01);
  root.add(wall, pane);
  return root;
}

describe('bakeAsset converts an exported scene', () => {
  it('produces one body geometry and one glow geometry', () => {
    const asset = bakeAsset(makeScene(), { name: 'test', roles: ['deco'], seed: 1 });
    expect(asset).not.toBeNull();
    // box = 12 tris of masonry, plane = 4x8x2 = 64 tris of glass
    expect(asset!.body.attributes.position.count / 3).toBe(12);
    expect(asset!.glow).not.toBeNull();
    expect(asset!.glow!.attributes.position.count / 3).toBe(64);
    expect(asset!.body.attributes.uv).toBeUndefined();
    expect(asset!.glow!.attributes.uv).toBeDefined();
  });

  it('paints faces with the sourced colour of their material name, in linear space', () => {
    const asset = bakeAsset(makeScene(), { name: 'test', roles: ['deco'], seed: 1 })!;
    const want = new Color().setRGB(...CITY_MATERIALS.brick_tan.rgb, SRGBColorSpace);
    const c = asset.body.attributes.color;
    for (let i = 0; i < c.count; i++) {
      expect(c.getX(i)).toBeCloseTo(want.r, 5);
      expect(c.getY(i)).toBeCloseTo(want.g, 5);
      expect(c.getZ(i)).toBeCloseTo(want.b, 5);
    }
  });

  it('sits on the ground and centres in plan', () => {
    const root = makeScene();
    root.position.set(40, -6, -17);          // an asset exported off-origin, as Blender often leaves them
    const asset = bakeAsset(root, { name: 'test', roles: ['deco'], seed: 1 })!;
    asset.body.computeBoundingBox();
    const bb = asset.body.boundingBox!;
    expect(bb.min.y).toBeCloseTo(0, 3);
    expect(Math.abs((bb.min.x + bb.max.x) / 2)).toBeLessThan(2);
    expect(asset.height).toBeCloseTo(20, 1);
    expect(asset.width).toBeCloseTo(10, 1);
  });

  it('records its own dimensions in metres so placement can scale it', () => {
    const asset = bakeAsset(makeScene(), { name: 'test', roles: ['deco'], seed: 1 })!;
    expect(asset.depth).toBeGreaterThan(9);
    expect(asset.depth).toBeLessThan(12);
    expect(asset.roles).toEqual(['deco']);
  });

  it('honours a triangle cap instead of trusting the export', () => {
    const asset = bakeAsset(makeScene(), { name: 'test', roles: ['deco'], maxTris: 20, seed: 1 })!;
    expect(asset.tris).toBeLessThanOrEqual(40);
  });

  it('returns null for an empty scene rather than a zero-triangle mesh', () => {
    expect(bakeAsset(new Group(), { name: 'none', roles: ['deco'] })).toBeNull();
  });

  it('gives glow faces a dark albedo so emission is the only light', () => {
    const asset = bakeAsset(makeScene(), { name: 'test', roles: ['deco'], seed: 1 })!;
    const c = asset.glow!.attributes.color;
    let max = 0;
    for (let i = 0; i < c.count; i++) max = Math.max(max, c.getX(i), c.getY(i), c.getZ(i));
    expect(max).toBeLessThan(0.1);
  });
});

describe('selectRealModels places real blocks honestly', () => {
  const tower = { name: 'tower', roles: ['slab', 'curtain'], width: 51, depth: 112, height: 128 };
  const block = { name: 'brickblock', roles: ['deco', 'step'], width: 37.6, depth: 56.5, height: 74.4 };

  it('accepts a lot that can host the footprint', () => {
    const out = selectRealModels([{ bi: 0, kind: 'slab', hx: 30, hz: 60, h: 150 }], [tower], { share: 1 });
    expect(out.length).toBe(1);
    expect(out[0].sy).toBeGreaterThanOrEqual(HEIGHT_RATIO_MIN);
    expect(out[0].sy).toBeLessThanOrEqual(HEIGHT_RATIO_MAX);
    expect(out[0].sx * tower.width).toBeLessThanOrEqual(60 * FOOTPRINT_SLACK + 1e-6);
    expect(out[0].sz * tower.depth).toBeLessThanOrEqual(120 * FOOTPRINT_SLACK + 1e-6);
  });

  it('refuses to squash a facade narrower than it can survive', () => {
    const out = selectRealModels([{ bi: 0, kind: 'slab', hx: 8, hz: 8, h: 150 }], [tower], { share: 1 });
    expect(out).toEqual([]);
    expect(planScaleFor({ hx: 8, hz: 8 }, tower)).toBeNull();
  });

  it('will not stretch a block to a height the asset cannot read as', () => {
    expect(selectRealModels([{ bi: 0, kind: 'slab', hx: 40, hz: 70, h: 12 }], [tower], { share: 1 })).toEqual([]);
    expect(selectRealModels([{ bi: 0, kind: 'slab', hx: 40, hz: 70, h: 900 }], [tower], { share: 1 })).toEqual([]);
    const t = planScaleFor({ hx: 40, hz: 70 }, tower);
    expect(t).not.toBeNull();
    expect(t!).toBeLessThanOrEqual(PLAN_SCALE_MAX);
    expect(t!).toBeGreaterThanOrEqual(PLAN_SCALE_MIN);
  });

  it('only uses an asset for the archetypes it was built for', () => {
    const out = selectRealModels([
      { bi: 0, kind: 'retail', hx: 30, hz: 30, h: 140 },
      { bi: 1, kind: 'slab', hx: 30, hz: 60, h: 140 },
    ], [tower], { share: 1 });
    expect(out.map((o) => o.bi)).toEqual([1]);
  });

  it('prefers the asset closest to its real proportions', () => {
    const tiny = { name: 'tiny', roles: ['deco'], width: 10, depth: 10, height: 20 };
    const out = selectRealModels([{ bi: 0, kind: 'deco', hx: 20, hz: 30, h: 75 }], [tiny, block], { share: 1 });
    expect(out[0].asset).toBe(1);
  });

  it('is deterministic for a seed and varied across seeds', () => {
    const buildings = Array.from({ length: 300 }, (_, i) => ({
      bi: i, kind: i % 2 ? 'deco' : 'step', hx: 26, hz: 26, h: 40 + (i % 9) * 6,
    }));
    const a = selectRealModels(buildings, [block], { seed: 11 });
    const b = selectRealModels(buildings, [block], { seed: 11 });
    expect(a).toEqual(b);
    const other = selectRealModels(buildings, [block], { seed: 904 });
    expect(JSON.stringify(a) === JSON.stringify(other)).toBe(false);
  });

  it('mixes real geometry with procedural rather than replacing everything', () => {
    const buildings = Array.from({ length: 200 }, (_, i) => ({
      bi: i, kind: 'deco', hx: 26, hz: 26, h: 60,
    }));
    const half = selectRealModels(buildings, [block], { seed: 5 });
    expect(half.length).toBeGreaterThan(0);
    expect(half.length).toBeLessThan(buildings.length);
    expect(selectRealModels(buildings, [block], { seed: 5, share: 0 })).toEqual([]);
  });

  it('respects a per-asset cap so the near LOD stays affordable', () => {
    const buildings = Array.from({ length: 200 }, (_, i) => ({
      bi: i, kind: 'deco', hx: 26, hz: 26, h: 60,
    }));
    const out = selectRealModels(buildings, [block], { seed: 5, share: 1, maxPerAsset: 10 });
    expect(out.length).toBe(10);
  });

  it('turns a long block a quarter turn rather than squash it', () => {
    // 20 x 90 m into a 90 x 30 m lot: only the rotated fit clears the plan limit, and a quarter turn is
    // free on an axis-aligned grid.
    const long = { name: 'long', roles: ['deco'], width: 20, depth: 90, height: 60 };
    const out = selectRealModels([{ bi: 0, kind: 'deco', hx: 45, hz: 15, h: 60 }], [long], { share: 1 });
    expect(out.length).toBe(1);
    expect(out[0].rot).toBe(true);
    // ...and an unrotated fit wins when both would do, so an entrance does not move for no reason.
    const square = { name: 'square', roles: ['deco'], width: 40, depth: 40, height: 60 };
    expect(selectRealModels([{ bi: 0, kind: 'deco', hx: 24, hz: 24, h: 60 }], [square], { share: 1 })[0].rot).toBe(false);
  });

  it('reports the caller\'s building ids, not its own loop positions', () => {
    // Candidates arrive grouped by lot, so their `bi` values are sparse. Echoing the loop index instead
    // put every asset on the wrong building and nobody noticed until the LOD test disagreed with itself.
    const buildings = [
      { bi: 5, kind: 'deco', hx: 26, hz: 26, h: 60 },
      { bi: 11, kind: 'deco', hx: 26, hz: 26, h: 60 },
      { bi: 12, kind: 'deco', hx: 26, hz: 26, h: 60 },
    ];
    const out = selectRealModels(buildings, [block], { seed: 5, share: 1, maxPerAsset: 10 });
    expect(out.length).toBe(3);
    expect(out.map((o) => o.bi).sort((a, b) => a - b)).toEqual([5, 11, 12]);
  });

  it('returns nothing when there is nothing baked', () => {
    expect(selectRealModels([{ bi: 0, kind: 'deco', hx: 26, hz: 26, h: 60 }], [], { share: 1 })).toEqual([]);
    expect(selectRealModels([], [block], { share: 1 })).toEqual([]);
  });
});

/** One procedural street wall plus its setback tier, sharing a lot index — the shape `buildCity` emits. */
function fakeCity(): City {
  const buildings = [
    { x: 0, z: 0, hx: 26, hz: 26, h: 60, yaw: 0, district: 1, kind: 'deco', lot: 0, r: 0.3, g: 0.2, b: 0.5 },
    { x: 0, z: 3, hx: 18, hz: 18, h: 74, yaw: 0, district: 1, kind: 'deco', lot: 0, r: 0.3, g: 0.2, b: 0.5 },
    { x: 620, z: 0, hx: 26, hz: 26, h: 60, yaw: 0, district: 1, kind: 'deco', lot: 1, r: 0.3, g: 0.2, b: 0.5 },
  ];
  return { buildings, colliders: null as never, seed: 7 } as unknown as City;
}

function fakeModels(): CityModels {
  const asset = bakeAsset(makeScene(), { name: 'brickblock', roles: ['deco', 'step'], seed: 3 })!;
  asset.width = 37.6; asset.depth = 56.5; asset.height = 74.4;   // as exported
  return {
    assets: [asset],
    bodyMaterial: new MeshStandardMaterial({ vertexColors: true }),
    glowMaterial: new MeshStandardMaterial({ vertexColors: true, emissiveMap: buildGateTexture() }),
    dispose() { asset.body.dispose(); asset.glow?.dispose(); },
  };
}

describe('the city view draws exported blocks', () => {
  it('gives the near LOD priority over the procedural shell', () => {
    const view = buildCityView(fakeCity(), new Scene(), fakeModels(), { modelRadius: 460, share: 1 });
    expect(view.modelCount).toBe(2);
    const drawn = view.cull(0, 0, 2000);
    expect(view.realCount).toBe(1);
    // Both tiers of the modelled lot are gone from the shell mesh — leaving the procedural street wall
    // standing inside the exported building is the bug this asserts against.
    expect(drawn).toBe(1);
    view.dispose();
  });

  it('falls back to the shell once the block is beyond the model radius', () => {
    const view = buildCityView(fakeCity(), new Scene(), fakeModels(), { modelRadius: 460, share: 1 });
    // Camera at the far lot: its own asset is in range, the near one is not — and the near lot reverts to
    // its procedural boxes, BOTH of them, because a stepped block is judged as one unit.
    const drawn = view.cull(620, 0, 2000);
    expect(view.realCount).toBe(1);
    expect(drawn).toBe(2);
    // From out past both, nothing is modelled but every shell is still drawn — a building must never
    // disappear just because its real version left the radius.
    const away = view.cull(60000, 0, 900);
    expect(view.realCount).toBe(0);
    expect(away).toBe(0);
    const wide = view.cull(60000, 0, 62000);
    expect(view.realCount).toBe(0);
    expect(wide).toBe(3);
    view.dispose();
  });

  it('draws the procedural city unchanged when no assets have been baked', () => {
    const withModels = buildCityView(fakeCity(), new Scene(), null);
    expect(withModels.modelCount).toBe(0);
    expect(withModels.realCount).toBe(0);
    expect(withModels.cull(0, 0, 2000)).toBe(3);
    withModels.dispose();
  });

  it('releases its instanced meshes without touching the shared geometry', () => {
    const models = fakeModels();
    const view = buildCityView(fakeCity(), new Scene(), models, { modelRadius: 460, share: 1 });
    view.cull(0, 0, 2000);
    view.dispose();
    // dispose() must not have disposed the asset, which every future view shares
    expect(models.assets[0].body.attributes.position.count).toBeGreaterThan(0);
    models.dispose();
  });
});
