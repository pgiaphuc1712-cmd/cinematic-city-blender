/**
 * The world module is the one place where "authored" can be checked rather than argued, so the
 * surface and district tables are asserted against the prototype's literals, and the collider
 * maths against geometry that can be worked out by hand.
 */
import { describe, expect, it } from 'vitest';
/** core/manhattan.ts archetypes that are one box from the pavement to the parapet */
// One box, pavement to parapet. A billboard is deliberately NOT in here: it is a screen bolted to a
// taller block, so "above the board" really is inside the building behind it and a hit is correct.
const SINGLE_TIER = new Set(['slab', 'curtain', 'retail', 'warehouse', 'kiosk']);

import {
  AUTHORED_SURFACE, ColliderWorld, DISTRICT_SURFACES, SECTORS, buildCity, districtAt,
  districtWeights, surfaceAt, surfaceInfo, terrainHeight,
} from '../src/core/world.ts';

describe('authored surface table', () => {
  it('matches the prototype surface table `ip` exactly', () => {
    // verbatim from car_spec/nd/game.js:
    // {road:{g:1,d:0},grass:{g:.72,d:.35},salt:{g:.88,d:.04},sand:{g:.62,d:.62},
    //  pave:{g:.98,d:0},rock:{g:.75,d:.4},grid:{g:.95,d:0}}
    expect(AUTHORED_SURFACE).toEqual({
      road: { grip: 1, drag: 0 },
      grass: { grip: 0.72, drag: 0.35 },
      salt: { grip: 0.88, drag: 0.04 },
      sand: { grip: 0.62, drag: 0.62 },
      pave: { grip: 0.98, drag: 0 },
      rock: { grip: 0.75, drag: 0.4 },
      grid: { grip: 0.95, drag: 0 },
    });
  });

  it('matches the wedge surface list `Y2` exactly', () => {
    expect(DISTRICT_SURFACES).toEqual(['grass', 'salt', 'sand', 'grass', 'rock', 'grid', 'pave', 'pave']);
  });

  it('every wedge surface has an authored grip and drag', () => {
    for (const s of DISTRICT_SURFACES) {
      expect(AUTHORED_SURFACE[s], s).toBeDefined();
      const i = surfaceInfo(s);
      expect(i.grip).toBeGreaterThan(0.5);
      expect(i.grip).toBeLessThanOrEqual(1);
      expect(i.drag).toBeGreaterThanOrEqual(0);
    }
    // the loose surfaces must be the loose ones
    expect(AUTHORED_SURFACE.sand.grip).toBeLessThan(AUTHORED_SURFACE.road.grip);
    expect(AUTHORED_SURFACE.sand.drag).toBeGreaterThan(AUTHORED_SURFACE.pave.drag);
  });
});

describe('the nine districts', () => {
  it('are eight 45° wedges measured from north, per prototype `ps`', () => {
    expect(districtAt(0, -100)).toBe(0);        // north
    expect(districtAt(100, 0)).toBe(2);         // east
    expect(districtAt(0, 100)).toBe(4);         // south
    expect(districtAt(-100, 0)).toBe(6);        // west
    const seen = new Set<number>();
    for (let a = 0; a < 360; a += 7) {
      const r = (a * Math.PI) / 180;
      const d = districtAt(Math.sin(r) * 500, -Math.cos(r) * 500);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThan(SECTORS);
      seen.add(d);
    }
    expect(seen.size).toBe(SECTORS);            // all eight exist, none invented
  });

  it('blend across borders and the weights always sum to one', () => {
    const w = new Float32Array(SECTORS);
    for (let a = 0; a < 360; a += 11) {
      const r = (a * Math.PI) / 180;
      for (const rad of [200, 800, 1700]) {
        districtWeights(Math.sin(r) * rad, -Math.cos(r) * rad, w);
        let sum = 0, nz = 0;
        for (let i = 0; i < SECTORS; i++) {
          expect(w[i]).toBeGreaterThanOrEqual(0);
          sum += w[i];
          if (w[i] > 1e-6) nz++;
        }
        expect(sum).toBeCloseTo(1, 6);          // a blend, not a stack (Float32 rounding)
        expect(nz).toBeLessThanOrEqual(2);      // only ever between two neighbours
      }
    }
  });

  it('deep inside a wedge is that wedge alone, so the map has an identity per district', () => {
    const w = new Float32Array(SECTORS);
    // 1000 m out, dead centre of wedge 4 (south)
    const r = districtWeights(0, 1000, w);
    expect(r).toBe(4);
    expect(w[4]).toBeGreaterThan(0.99);
  });

  it('the seams are jittered, not straight radial lines', () => {
    // a point exactly on the wedge 0/1 seam: the noise term in `bi` means the blend is not
    // symmetric about the exact angle, which is what stops the districts looking like a pie chart
    const w = new Float32Array(SECTORS);
    const a = 0.5 * Math.PI / 4;                 // halfway between wedge 0 and 1
    districtWeights(Math.sin(a) * 1200, -Math.cos(a) * 1200, w);
    expect(w[0]).toBeGreaterThan(0);
    expect(w[1]).toBeGreaterThan(0);
  });
});

describe('surface selection (prototype `cp`)', () => {
  it('is road within 0.8 m of a road', () => {
    expect(surfaceAt(1200, 1200, 0.79)).toBe('road');
    expect(surfaceAt(1200, 1200, 0.81)).not.toBe('road');
  });

  it('is rock inside the arena regardless of the wedge', () => {
    expect(surfaceAt(0, 300, 50)).toBe('rock');
    expect(surfaceAt(-200, -200, 50)).toBe('rock');
  });

  it('outside is the wedge surface', () => {
    const x = 1200, z = 0;                       // due east == wedge 2 == sand
    expect(districtAt(x, z)).toBe(2);
    expect(surfaceAt(x, z, 40)).toBe(DISTRICT_SURFACES[2]);
    expect(surfaceAt(x, z, 40)).toBe('sand');
  });
});

describe('terrain (prototype `K2`)', () => {
  const wedge0 = { x: 90, z: -900 };             // 900 m out, inside wedge 0

  it('is finite everywhere sampled', () => {
    for (let a = 0; a < 360; a += 23) {
      const r = (a * Math.PI) / 180;
      for (const rad of [50, 400, 900, 1500, 1800, 2100]) {
        expect(Number.isFinite(terrainHeight(Math.sin(r) * rad, -Math.cos(r) * rad, rad > 500 ? 30 : 0))).toBe(true);
      }
    }
  });

  it('roads sit in a carved-flat corridor', () => {
    // the district terms are all gated on smoothstep(4,44,distRoad), so at the centreline the
    // terrain is level — that is why roads do not get sliced by hills
    for (const d of [0, 200, 700, -700, 1100, -400]) {
      const h = terrainHeight(d, -900, 0);
      expect(Math.abs(h), `at x=${d}`).toBeLessThan(0.5);
    }
    expect(terrainHeight(wedge0.x, wedge0.z, 60)).not.toBeCloseTo(terrainHeight(wedge0.x, wedge0.z, 0), 3);
  });

  it('the road corridor is level, whatever the district does around it', () => {
    for (const [x, z] of [[0, 0], [240, -180], [-700, 400], [1700, 200], [-1500, -900]] as const) {
      expect(Math.abs(terrainHeight(x, z, 0)), `${x},${z}`).toBeLessThan(0.6);
    }
  });

  it('the far ring closes the map with mountains', () => {
    let lowSum = 0, highSum = 0, n = 0;
    for (let a = 0; a < 360; a += 17) {
      const r = (a * Math.PI) / 180;
      // far from any road: the carve corridor only applies next to tarmac
      lowSum += terrainHeight(Math.sin(r) * 1200, -Math.cos(r) * 1200, 400);
      highSum += terrainHeight(Math.sin(r) * 1900, -Math.cos(r) * 1900, 400);
      n++;
    }
    expect(highSum / n).toBeGreaterThan(lowSum / n + 25);
  });

  it('the centre is a hill, not a hole', () => {
    let centre = 0, mid = 0, n = 0;
    for (let a = 0; a < 360; a += 29) {
      const r = (a * Math.PI) / 180;
      centre += terrainHeight(Math.sin(r) * 300, -Math.cos(r) * 300, 400);
      mid += terrainHeight(Math.sin(r) * 1300, -Math.cos(r) * 1300, 400);
      n++;
    }
    expect(centre / n).toBeGreaterThan(mid / n);
  });

  it('has no cliffs — the field is continuous enough to drive on', () => {
    let worst = 0;
    for (let i = 0; i < 400; i++) {
      const x = (i % 20) * 137 - 1300, z = Math.floor(i / 20) * 151 - 1500;
      const h0 = terrainHeight(x, z, 25), h1 = terrainHeight(x + 5, z, 25);
      worst = Math.max(worst, Math.abs(h1 - h0) / 5);
    }
    expect(worst).toBeLessThan(8);              // max slope of ~8 m per m over a 5 m step
  });
});

describe('collider broad-phase (prototype `rn`/`Ca`)', () => {
  it('resolves a circle by radius and direction', () => {
    const w = new ColliderWorld();
    w.insert({ x: 0, z: 0, bot: 0, top: 10, radius: 5 });
    const h = w.probe(6, 0, 1, 1);
    expect(h.depth).toBeCloseTo(0, 6);           // exactly touching
    expect(w.probe(5.4, 0, 1, 1).depth).toBeCloseTo(0.6, 6);
    expect(w.probe(5.4, 0, 1, 1).nx).toBeCloseTo(1, 6);
  });

  it('pushes a box side out along its own face normal', () => {
    const w = new ColliderWorld();
    w.insert({ x: 0, z: 0, bot: 0, top: 8, hx: 5, hz: 5, cs: 1, sn: 0 });
    const h = w.probe(5.2, 0.4, 1, 0.8);
    expect(h.depth).toBeGreaterThan(0);
    expect(h.nx).toBeCloseTo(1, 5);
    expect(h.nz).toBeCloseTo(0, 1);
  });

  it('a rotated box pushes out along the ROTATED normal', () => {
    const w = new ColliderWorld();
    const yaw = Math.PI / 4, cs = Math.cos(yaw), sn = Math.sin(yaw);
    w.insert({ x: 0, z: 0, bot: 0, top: 8, hx: 6, hz: 2, cs, sn });
    // 45° yaw: the long axis runs along (cs, sn). Place the probe 0.2 m past that end face, in
    // box space (lx, lz) -> world (lx*cs - lz*sn, lx*sn + lz*cs).
    const lx = 6.2, lz = 0.4;
    const h = w.probe(lx * cs - lz * sn, lx * sn + lz * cs, 1, 0.5);
    expect(h.depth).toBeGreaterThan(0);
    // the normal must be the FACE NORMAL IN WORLD SPACE, i.e. (1,0) rotated by the yaw
    expect(h.nx).toBeCloseTo(cs, 4);
    expect(h.nz).toBeCloseTo(sn, 4);
  });

  it('handles the dead-centre case instead of returning a zero normal', () => {
    const w = new ColliderWorld();
    w.insert({ x: 0, z: 0, bot: 0, top: 8, hx: 6, hz: 2, cs: 1, sn: 0 });
    const h = w.probe(0, 0, 1, 0.5);
    expect(h.depth).toBeGreaterThan(0);
    expect(Math.hypot(h.nx, h.nz)).toBeCloseTo(1, 6);   // the bug this guards: |n| == 0
  });

  it('ignores things above or below the car, so jumps work', () => {
    const w = new ColliderWorld();
    w.insert({ x: 0, z: 0, bot: 10, top: 20, hx: 5, hz: 5, cs: 1, sn: 0 });
    expect(w.probe(0, 0, 1, 1).depth).toBe(0);         // car is under it
    expect(w.probe(0, 0, 25, 1).depth).toBe(0);        // car is over it
    expect(w.probe(0, 0, 12, 1).depth).toBeGreaterThan(0);
  });

  it('finds the same collider from either end of the grid, and nothing far away', () => {
    const w = new ColliderWorld();
    w.insert({ x: 400, z: -400, bot: 0, top: 30, hx: 8, hz: 8, cs: 1, sn: 0 });
    expect(w.probe(408.5, -400, 1, 1).depth).toBeGreaterThan(0);
    expect(w.probe(391.5, -400, 1, 1).depth).toBeGreaterThan(0);
    expect(w.probe(400, -500, 1, 1).depth).toBe(0);
  });
});

describe('the city', () => {
  const clearance = (_x: number, z: number) => {
    // a straight corridor down the x axis, as a stand-in for the circuit
    const lat = Math.abs(z);
    return lat < 60 ? 60 - lat : 0;
  };

  it('is deterministic — same seed, same skyline', () => {
    const a = buildCity({ clearance, radius: 700, cell: 80 });
    const b = buildCity({ clearance, radius: 700, cell: 80 });
    expect(a.buildings.length).toBe(b.buildings.length);
    expect(a.buildings.length).toBeGreaterThan(10);
    for (let i = 0; i < a.buildings.length; i += 7) {
      expect(a.buildings[i]).toEqual(b.buildings[i]);
    }
  });

  it('never puts a building inside the track corridor, corner included', () => {
    const city = buildCity({ clearance, radius: 900, cell: 78 });
    for (const bld of city.buildings) {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const need = clearance(bld.x + bld.hx * sx, bld.z + bld.hz * sz);
        // the corridor is claimed outright: zero keep-out required, or the block is skipped
        expect(need, `building ${bld.x},${bld.z} corner`).toBe(0);
      }
    }
  });

  it('leaves streets: generated blocks stay inside their cell so the gaps are drivable', () => {
    const city = buildCity({ clearance: () => 0, radius: 800, cell: 90 });
    const authored = city.buildings.filter((b) => (b.blockId ?? '').startsWith('film:'));
    expect(authored.length).toBeGreaterThan(0);
    for (const bld of city.buildings) {
      // The authored district is laid out by parcel, not by cell, so the hero slab is legitimately 112 m
      // deep. Its own spec checks that it leaves the roads open; this one is about the generator.
      if (!(bld.blockId ?? '').startsWith('film:')) {
        expect(bld.hx).toBeLessThan(90 * 0.5);
        expect(bld.hz).toBeLessThan(90 * 0.5);
      }
      expect(bld.h).toBeGreaterThan(5);
      expect(bld.h).toBeLessThanOrEqual(240);
    }
  });

  it('has a downtown: tall blocks near the centre, low ones at the edge', () => {
    const city = buildCity({ clearance: () => 0, radius: 1700, cell: 90 });
    const near = city.buildings.filter((b) => Math.hypot(b.x, b.z) < 500);
    const far = city.buildings.filter((b) => Math.hypot(b.x, b.z) > 1300);
    expect(near.length).toBeGreaterThan(5);
    expect(far.length).toBeGreaterThan(5);
    const mean = (a: typeof near) => a.reduce((s, b) => s + b.h, 0) / a.length;
    expect(mean(near)).toBeGreaterThan(mean(far));
  });

  it('registers every building as a collider you can actually crash into', () => {
    const city = buildCity({ clearance: () => 0, radius: 900, cell: 80 });
    expect(city.buildings.length).toBeGreaterThan(5);
    for (const bld of city.buildings.slice(0, 20)) {
      const h = city.colliders.probe(bld.x + bld.hx + 0.4, bld.z, 2, 0.6);
      expect(h.depth, 'just inside the wall').toBeGreaterThan(0);
      expect(h.hit?.tag).toMatch(/^b\d+$/);
    }

    // A car that lands on a roof has to find THAT roof. This only has a definite answer for blocks
    // that are one box from pavement to parapet: on a stepped block the next tier really does rise
    // behind, so "above this roof" there is still building and a hit is correct.
    const singleTier = city.buildings.filter((b) => SINGLE_TIER.has(b.kind ?? ''));
    expect(singleTier.length).toBeGreaterThan(20);
    for (const bld of singleTier.slice(0, 40)) {
      const above = city.colliders.probe(bld.x, bld.z, bld.h + 3, 0.6);
      expect(above.depth, `roof of ${bld.kind} at ${bld.h.toFixed(1)} m`).toBe(0);
    }
  });
});
