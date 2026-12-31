/**
 * The driving surface, asserted against the REAL circuit rather than a stub. These are the
 * failure modes that would wreck the game and be invisible until someone drove: a building
 * sitting in the racing line, terrain height fighting the road, or the car spawning inside a
 * wall.
 */
import { describe, expect, it } from 'vitest';
import { buildTestTrack } from '../src/core/track.ts';
import {
  ColliderWorld, buildCity, buildingCorners, createWorldSurface, surfaceInfo, terrainHeight,
} from '../src/core/world.ts';

const track = buildTestTrack();
// an empty city, purely to read the circuit's own clearance function
const clearanceOnly = createWorldSurface(track, { buildings: [], colliders: new ColliderWorld() });
const city = buildCity({ clearance: clearanceOnly.clearance, radius: 1500, cell: 78 });
const world = createWorldSurface(track, city);

/** walk the racing line at fixed intervals */
function alongLine(step = 8) {
  const out: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < track.pts.length; i += step) out.push({ x: track.pts[i].x, z: track.pts[i].z });
  return out;
}

describe('the composed world', () => {
  // The greybox circuit doubles back on itself, so at a hairpin a probe legitimately meets the
  // barrier of the other arm (see the track suite). The property that must hold everywhere is
  // that the CITY adds nothing to what the circuit already does.
  it('is navigable: the city never blocks a line the circuit leaves open', () => {
    let checked = 0;
    for (const p of alongLine(4)) {
      const a = track.wallSample(p.x, p.z, 0.5, 1.2);
      const b = world.walls(p.x, p.z, 0.5, 1.2);
      expect(b.depth, `city intrudes at ${p.x.toFixed(0)},${p.z.toFixed(0)}`)
        .toBeLessThanOrEqual(Math.max(a.depth, 0) + 1e-9);
      if (a.depth <= 0) checked++;
    }
    expect(checked).toBeGreaterThan(30);          // the assertion must actually be exercised
  });

  it('keeps every building the full margin off the road edge', () => {
    const MARGIN = 14;                              // createWorldSurface's default keep-out
    let deepest = Infinity;
    for (const b of city.buildings) {
      for (const [x, z] of buildingCorners(b)) {          // the rotated corners, not the AABB
        deepest = Math.min(deepest, clearanceOnly.distRoad(x, z));
        expect(clearanceOnly.distRoad(x, z), `building ${b.x.toFixed(0)},${b.z.toFixed(0)}`)
          .toBeGreaterThanOrEqual(MARGIN - 1e-9);
      }
    }
  });

  it('on the road the ground IS the road — no terrain seam under the tyres', () => {
    for (const p of alongLine(6)) {
      const g = world.ground(p.x, p.z, 1);
      const r = track.sample(p.x, p.z, 1);
      expect(g.y).toBeCloseTo(r.y, 9);
      expect(g.surface.kind).toBe(r.surface.kind);
    }
  });

  it('matches the authored terrain once you are clear of the blend', () => {
    // filter on the ACTUAL distance: the circuit doubles back, so a fixed offset can land on
    // another arm, where the road legitimately owns the height
    let checked = 0;
    for (let x = -1400; x <= 1400; x += 71) {
      for (let z = -1400; z <= 1400; z += 83) {
        const off = clearanceOnly.distRoad(x, z);
        if (off < 40) continue;                        // inside the blend, or on another arm
        expect(world.ground(x, z, 1).y).toBeCloseTo(terrainHeight(x, z, off), 6);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('has no cliff at the verge — the road is carved, not tunnelled', () => {
    // The authored arena hill rises ~190 m and the circuit runs straight through it, so without
    // the corridor carve the shoulder of the road is the face of a cliff.
    // The rule is a crossfall limit, not a flat world: the ground may bank away from the road,
    // but within the run-off area (60 m) never steeper than 0.5 — about 27°. Beyond that it is
    // scenery and the authored hill is allowed to rise.
    let worstRatio = 0;
    for (let i = 0; i < track.pts.length; i++) {
      const p = track.pts[i];
      for (const off of [12, 30, 60]) {
        for (const side of [1, -1]) {
          const x = p.x + p.nx * off * side, z = p.z + p.nz * off * side;
          const d = Math.max(0, clearanceOnly.distRoad(x, z));
          const dh = Math.abs(terrainHeight(x, z, d) - p.y);
          worstRatio = Math.max(worstRatio, (dh - 12) / off);
        }
      }
    }
    expect(worstRatio).toBeLessThan(0.5);
  });

  it('never produces a NaN or infinite height where the car can go', () => {
    for (const p of alongLine(3)) {
      for (const off of [-30, -8, 0, 8, 30, 120]) {
        const x = p.x + off, z = p.z + off * 0.3;
        expect(Number.isFinite(world.ground(x, z, 1).y), `at ${x.toFixed(0)},${z.toFixed(0)}`).toBe(true);
      }
    }
  });

  it('off-road surfaces carry the authored grip, not a default', () => {
    const kinds = new Set<string>();
    for (const p of alongLine(5)) {
      for (const off of [40, 90, 200]) {
        const g = world.ground(p.x + off, p.z, 1);
        kinds.add(g.surface.kind);
        expect(g.surface.grip).toBeGreaterThan(0);
      }
    }
    expect(kinds.size).toBeGreaterThan(2);            // the wedges differ under the wheels
    expect([...kinds].some((k) => surfaceInfo(k as never).grip < 1)).toBe(true);
  });

  it('a crash into a building pushes the car out, not sideways into zero', () => {
    const b = city.buildings.find((x) => x.hz > 6 && clearanceOnly.distRoad(x.x, x.z) > x.hx + 30);
    expect(b, 'need at least one block away from the road to crash into').toBeDefined();
    const h = world.walls(b!.x + b!.hx + 0.3, b!.z, 1, 0.9);
    expect(h.depth).toBeGreaterThan(0);
    expect(Math.hypot(h.nx, h.nz)).toBeCloseTo(1, 5);
  });
});
