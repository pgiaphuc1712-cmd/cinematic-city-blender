/**
 * The authored district map, i.e. the user's `enhance-cinematic-city-visuals.zip`.
 *
 * These tests are doing two different jobs.
 *
 * The first is arithmetic the map has to survive: parcels may not overlap, may not sit on the carriageway
 * the map itself draws, and may not fill the plaza it deliberately left open. Getting any of those wrong is
 * not subtle — it is a building in the road or two buildings inside each other.
 *
 * The second is the reason the map was worth importing at all: it is an *independent source* for the same
 * city the Blender assets were baked from. When the map says the hero parcel is 50.5 x 112.1 m at 126.3 m
 * and `tower.glb` reports 51.41 x 112.14 m at 127.9 m, two unrelated reconstructions of the shot agree to
 * under 2%, and that agreement is what makes it safe to place an asset by name instead of by probability.
 * If a future export changes the model and the map no longer matches, the cross-source test fails loudly.
 */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AUTHORED_RECT, CONTEXT_TINTS, FILM_BLOCKS, FILM_LOOKS, FILM_STEAM, FILM_STREETS, FILM_VOIDS,
  avenueCentre, authoredLots, contextHeightCap, inAuthored, inVoid,
} from '../src/core/districtMap.ts';
import {
  AUTHORED_PLAN_MAX, AUTHORED_PLAN_MIN, planScaleFor, selectRealModels,
  type RealModelCandidate, type RealModelSpec,
} from '../src/core/realModels.ts';
import { buildCity, ColliderWorld, createWorldSurface } from '../src/core/world.ts';
import { buildTestTrack } from '../src/core/track.ts';

const manifestPath = new URL('../assets/city/manifest.json', import.meta.url);
const manifest = existsSync(manifestPath)
  ? JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, { meters: [number, number, number], role: string }>
  : null;

const width = (b: (typeof FILM_BLOCKS)[number]) => b.x1 - b.x0;
const depth = (b: (typeof FILM_BLOCKS)[number]) => b.z1 - b.z0;

describe('the authored parcels', () => {
  it('do not overlap each other, except where the map stacks a screen tower on a podium', () => {
    const byId = new Map(FILM_BLOCKS.map((b) => [b.id, b]));
    for (let i = 0; i < FILM_BLOCKS.length; i++) {
      for (let j = i + 1; j < FILM_BLOCKS.length; j++) {
        const a = FILM_BLOCKS[i], b = FILM_BLOCKS[j];
        const gap = a.x1 <= b.x0 || b.x1 <= a.x0 || a.z1 <= b.z0 || b.z1 <= a.z0;
        if (gap) continue;
        // BB1/BB2 are LED towers standing *in* the theatre block's footprint: the reference draws the 8.4 m
        // podium and then the tower through it. That is a deliberate stack, so it has to be declared, the
        // host has to exist, and the guest has to be the taller of the two.
        const guest = a.stacked ? a : b.stacked ? b : null;
        expect(guest, `${a.id} overlaps ${b.id} without declaring a stack`).toBeTruthy();
        // The guest names the podium it rises out of. The theatre block is two footprints wide in the map
        // (MIDW + MIDE), so a tower mounted between them overlaps both and only declares one.
        const host = byId.get(guest!.stacked!);
        expect(host, `${guest!.id} stacks on an unknown block`).toBeTruthy();
        expect(guest!.h, `${guest!.id} is not taller than its host ${host!.id}`).toBeGreaterThan(host!.h);
        expect(guest!.screen, `${guest!.id} stacks on ${host!.id} but carries no screen`).toBeTruthy();
      }
    }
  });

  it('stand off the carriageway the map itself draws', () => {
    const av = FILM_STREETS.avenue;
    for (const b of FILM_BLOCKS) {
      // A block may not straddle the avenue: it either fronts it from the west or from the east.
      const spans = b.x0 < av.centre && b.x1 > av.centre;
      expect(spans, `${b.id} sits on the avenue (${b.x0}..${b.x1})`).toBe(false);
      // In the reference the cross streets only cross the AVENUE (ground.ts paints kerbs and lane lines
      // inside ROAD_X and nothing between the blocks further out), so the rule is only a rule for the
      // blocks that front it. Asserting it for DARK1 would be wrong: that tower sits mid-block, and the
      // map's own cross street band passes under nothing at all.
      const fronts = b.x1 > av.x0 - 20 && b.x0 < av.x1 + 20;
      if (!fronts) continue;
      for (const [c0, c1] of FILM_STREETS.cross) {
        const across = b.z0 < (c0 + c1) / 2 && b.z1 > (c0 + c1) / 2;
        expect(across, `${b.id} sits on a cross street (${b.z0}..${b.z1})`).toBe(false);
      }
    }
  });

  it('leave the plaza open', () => {
    for (const v of FILM_VOIDS) {
      for (const b of FILM_BLOCKS) {
        const inside = b.x0 < v.x1 && b.x1 > v.x0 && b.z0 < v.z1 && b.z1 > v.z0;
        expect(inside, `${b.id} is standing in the ${v.what}`).toBe(false);
      }
    }
  });

  it('are all inside the rectangle the generator stands down for', () => {
    for (const b of FILM_BLOCKS) {
      expect(b.x0).toBeGreaterThanOrEqual(AUTHORED_RECT.x0);
      expect(b.x1).toBeLessThanOrEqual(AUTHORED_RECT.x1);
      expect(b.z0).toBeGreaterThanOrEqual(AUTHORED_RECT.z0);
      expect(b.z1).toBeLessThanOrEqual(AUTHORED_RECT.z1);
    }
  });

  it('have heights the renderer is allowed to draw, in order from the map', () => {
    // The map's own ranking: the hero slab is the tallest authored thing on set except the two curtain
    // towers behind it, and nothing on the avenue frontage outranks it.
    const hero = FILM_BLOCKS.find((b) => b.id === 'HERO')!;
    expect(hero.h).toBeGreaterThan(120);
    expect(hero.h).toBeLessThanOrEqual(240);
    for (const b of FILM_BLOCKS) {
      if (b.id === 'HERO') continue;
      if (b.kind === 'retail') expect(b.h, `${b.id} is a low street wall`).toBeLessThan(20);
      if (b.id.startsWith('DARK')) continue;                      // these two do outrank it, by design
      expect(b.h, `${b.id} outranks the hero slab`).toBeLessThanOrEqual(hero.h);
    }
  });
});

describe('the map against the Blender export', () => {
  it('names parcels that the exported assets actually fit', { skip: !manifest }, () => {
    for (const block of FILM_BLOCKS) {
      if (!block.asset) continue;
      const meters = manifest![block.asset];
      expect(meters, `${block.asset} is not in the export`).toBeTruthy();
      const [w, d, h] = meters.meters;
      // The height the map draws and the height the model was baked at have to be the same building.
      expect(h, `${block.asset} height vs ${block.id}`).toBeGreaterThan(block.h * 0.6);
      expect(h, `${block.asset} height vs ${block.id}`).toBeLessThan(block.h * 1.6);
      // ...and the plan fit must be a reconciliation, not a crush.
      const plan = planScaleFor(
        { hx: width(block) / 2, hz: depth(block) / 2 }, { width: w, depth: d },
        AUTHORED_PLAN_MIN, AUTHORED_PLAN_MAX,
      );
      expect(plan, `${block.asset} does not fit ${block.id}`).not.toBeNull();
    }
  });

  it('agrees with tower.glb on the hero parcel to within 2 per cent', { skip: !manifest }, () => {
    const hero = FILM_BLOCKS.find((b) => b.id === 'HERO')!;
    const [w, d, h] = manifest!.tower.meters;
    expect(Math.abs(w - width(hero)) / width(hero)).toBeLessThan(0.02);
    expect(Math.abs(d - depth(hero)) / depth(hero)).toBeLessThan(0.02);
    expect(Math.abs(h - hero.h) / hero.h).toBeLessThan(0.02);
  });

  it('places every named asset by name, with no probability involved', () => {
    if (!manifest) return;
    const specs: RealModelSpec[] = Object.entries(manifest).map(([name, e]) => ({
      name, roles: [e.role], width: e.meters[0], depth: e.meters[1], height: e.meters[2],
    }));
    const lots = authoredLots({ clearance: () => 0 });
    const candidates: RealModelCandidate[] = lots
      .filter((l) => l.asset)
      .map((l, i) => ({ bi: i, kind: l.kind, hx: l.hx, hz: l.hz, h: l.h, asset: l.asset }));
    expect(candidates.length).toBe(3);                              // tower, r1, brickblock
    // share 0 is the point: an authored placement does not depend on the roll that governs everything else.
    const picked = selectRealModels(candidates, specs, { seed: 7, share: 0 });
    expect(picked.length).toBe(candidates.length);
    for (const p of picked) {
      const cand = candidates.find((c) => c.bi === p.bi)!;
      expect(specs[p.asset].name).toBe(cand.asset);
      expect(p.rot).toBe(false);                                 // the map's blocks are already turned
      expect(p.sx).toBeGreaterThan(0);
      expect(p.sy).toBeGreaterThan(0.5);
      expect(p.sy).toBeLessThan(2.2);
    }
    // One parcel per asset: the map never asks for the same building twice in the same block.
    expect(new Set(picked.map((p) => p.bi)).size).toBe(picked.length);
    const byAsset = new Map(picked.map((p) => [specs[p.asset].name, p]));
    expect(byAsset.has('tower')).toBe(true);                     // the hero slab
    expect(byAsset.has('r1')).toBe(true);                        // the art-deco foreground block
    expect(byAsset.has('brickblock')).toBe(true);                // R2, the block with the rust frame
  });
});

describe('the district in the generated city', () => {
  it('replaces the generator inside its own rectangle', () => {
    const city = buildCity({ clearance: () => 0, radius: 1750, cell: 78 });
    const film = city.buildings.filter((b) => (b.blockId ?? '').startsWith('film:'));
    expect(film.length).toBeGreaterThan(30);                     // 21 parcels plus their screens and tiers
    for (const b of city.buildings) {
      if ((b.blockId ?? '').startsWith('film:')) continue;
      expect(inAuthored(b.x, b.z), `generated block ${b.x},${b.z} inside an authored parcel`).toBe(false);
      expect(inVoid(b.x, b.z), `generated block ${b.x},${b.z} standing in the plaza`).toBe(false);
    }
  });

  it('keeps the hero tower and drops what the track needs', () => {
    // A corridor down the avenue: blocks that front it are removed rather than shifted, because the map's
    // geometry is the reason for the map. The hero slab is west of the carriageway and survives.
    const open = buildCity({ clearance: () => 0, radius: 600, cell: 78 });
    const corridor = buildCity({
      clearance: (x) => (Math.abs(x + 3.95) < 60 ? 20 : 0),
      radius: 600, cell: 78,
    });
    const has = (city: typeof open, id: string) =>
      city.buildings.some((b) => b.blockId === `film:${id}`);
    expect(has(open, 'HERO')).toBe(true);
    expect(has(corridor, 'HERO')).toBe(false);                   // its west face is inside the corridor
    expect(corridor.buildings.length).toBeLessThan(open.buildings.length);
    expect(corridor.buildings.length).toBeGreaterThan(0);
  });

  it('survives the REAL circuit, not just an idealised keep-out', () => {
    // This is the test that was missing when the map first landed. Everything above builds a city with
    // `clearance: () => 0`, which keeps all 21 parcels and proves nothing about the game: the actual
    // circuit occupies the same ground as the film's block, and at the map's own coordinates the
    // keep-out deleted 19 of 21 parcels including the hero tower. If an offset change ever puts a
    // building on the racing line again, the game silently loses the district and this fails.
    const track = buildTestTrack();
    const surface = createWorldSurface(track, { buildings: [], colliders: new ColliderWorld() });
    const city = buildCity({ clearance: surface.clearance, radius: 1750, cell: 78 });
    const standing = new Set(
      city.buildings.map((b) => (b.blockId ?? '').replace('film:', '').replace(':screen', '')),
    );
    const missing = FILM_BLOCKS.filter((b) => !standing.has(b.id));
    expect(missing.map((b) => b.id), 'authored parcels the circuit ate').toEqual([]);
    // ...and the three buildings the map names must still be wearing their exported geometry.
    const named = new Map(city.buildings.filter((b) => b.asset).map((b) => [b.blockId, b.asset]));
    expect(named.get('film:HERO')).toBe('tower');
    expect(named.get('film:R1')).toBe('r1');
    expect(named.get('film:R2')).toBe('brickblock');
    expect(city.buildings.filter((b) => (b.blockId ?? '').endsWith(':screen')).length)
      .toBe(FILM_BLOCKS.filter((b) => b.screen).length);
  });

  it('is close enough to the circuit to be driven past', () => {
    const track = buildTestTrack();
    const [ax, az] = avenueCentre();
    let d = Infinity;
    for (const p of track.pts) d = Math.min(d, Math.hypot(p.x - ax, p.z - (az + 60)));
    expect(d).toBeLessThan(120);            // the avenue is on the skyline of a real corner
    let hero = Infinity;
    for (const p of track.pts) hero = Math.min(hero, Math.hypot(p.x - (-74.75), p.z - (-75.95 - 325)));
    expect(hero).toBeGreaterThan(80);       // ...but the tower is not sitting in the road
    expect(hero).toBeLessThan(300);
  });

  it('respects the keep-open rules the author wrote for the shot', () => {
    // context.ts: the camera side and the sun side stay low so the light reaches the street.
    expect(contextHeightCap(0, -260)).toBe(85);
    expect(contextHeightCap(200, -260)).toBeNull();                // 200 m out is outside the frame
    expect(contextHeightCap(-200, 0)).toBe(62);
    expect(contextHeightCap(-200, 240)).toBeNull();
    expect(CONTEXT_TINTS).toHaveLength(8);
  });

  it('carries the graded looks verbatim, including a sun that is not straight up', () => {
    const { night, morning } = FILM_LOOKS;
    expect(night.night).toBe(1);
    expect(morning.night).toBe(0);
    // Z-up: the third component is height, and it is the smallest of the three at golden hour, which is
    // the whole reason the shot has long shadows across the avenue.
    const g = FILM_LOOKS.golden.sunDir;
    expect(g[2]).toBeLessThan(g[1]);
    const len = Math.hypot(g[0], g[1], g[2]);
    expect(len).toBeGreaterThan(0.9);
    expect(len).toBeLessThan(1.1);
    expect(night.exposure).toBeGreaterThan(morning.exposure);   // night is graded brighter, not darker
    expect(night.bloom).toBeGreaterThan(morning.bloom);
    expect(FILM_STEAM.length).toBeGreaterThan(5);
  });
});
