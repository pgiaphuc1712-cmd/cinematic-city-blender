/**
 * The film's block, transcribed from the author's own map.
 *
 * This is not the procedural Manhattan grid. Everything in here is copied out of
 * `enhance-cinematic-city-visuals.zip` (the user's reference build of the shot, "MIDTOWN"), which places
 * every building by hand in metres: `src/city/hero.ts` (the finned slab tower + the art-deco blocks),
 * `src/city/north.ts` (theatre block, LED towers, curtain towers), `src/city/ground.ts` (avenue, cross
 * streets, plaza) and `src/city/context.ts` (the massing beyond, with the two keep-open rules).
 *
 * Two things make it worth carrying as ground truth rather than as inspiration:
 *
 *  - **The footprints are real.** `tower.glb` measures 51.4 x 112.1 x 127.9 m and the map's hero slab is
 *    50.5 x 112.1 x 126.3 m; `r1.glb` is 56.1 x 86.7 x 113.3 against the map's R1 at 48.6 x 78 + crowns
 *    to 112. Same buildings, independent sources. The generated grid could never host them because it
 *    invents ~52 m lots; the map gives them the avenue-side parcels they actually have.
 *  - **The framing comes with it.** The map's height caps around the shot and the solved camera are what
 *    make a screenshot read as the film, and neither is derivable from a box count.
 *
 * Frame: the map is Z-up `(x, y, height)`, metres, origin at the avenue's first cross street, +y upscreen.
 * This game is Y-up `(x, z, height)`, so the mapping is `x -> x`, `y -> z`, `z -> y`. The avenue centre is
 * at x -3.95 there and x 0 here, which is inside the roadway width (23.1 m vs 22 m), so the two grids
 * agree without a transform. See `MAP_OFFSET` if the shot ever needs re-anchoring.
 */

import { ARCHETYPES, type ManhattanLot } from './manhattan.ts';

/**
 * Where the map goes in our world.
 *
 * This is not cosmetic. The circuit in `core/track.ts` occupies x -217..229, z -235..240, and the film's
 * block occupies x -104..120, z -180..302 — the same ground. Placed at the map's own coordinates, the
 * track's keep-out deleted 19 of the 21 parcels, including the hero tower, because a building standing on
 * the racing line is not a cinematic choice, it is an unpassable track.
 *
 * The offset was searched on a 25 m grid against the real clearance function: x 0, z -325 is one of the
 * positions that keeps **all 21 parcels** while the avenue centreline sits 42 m from the nearest point of
 * the circuit, 272 of the ~410 track points that pass the block run along one of its street axes (so the
 * buildings flank the road like a street rather than facing it end-on), and the hero tower stands 166 m
 * off the line — a landmark you drive toward for most of a sector.
 *
 * x is deliberately 0 so every easting in this file stays identical to the reference build.
 */
export const MAP_OFFSET = { x: 0, z: -325 } as const;

/** The rectangle the map owns. The procedural generator stands down inside it. */
export const AUTHORED_RECT = { x0: -104, x1: 120, z0: -180, z1: 302 } as const;

/**
 * Streets, exactly as the map lays them (`ground.ts`). Kept even though the renderer draws its own roads,
 * because the lane paint and the lot edges both reference them.
 */
export const FILM_STREETS = {
  /** avenue carriageway, `ROAD_X` */
  avenue: { x0: -15.5, x1: 7.6, centre: -3.95, yellow: [-4.75, -4.35] },
  /** carriageway bands of the cross streets, `CROSS`, north last; [-230,-216] is the one behind camera */
  cross: [[-10.6, -0.6], [76, 92], [184, 196], [284, 296], [-230, -216]] as Array<[number, number]>,
  /** kerb-to-kerb lane line x positions on the avenue */
  lanes: [-11.2, -7.8, -0.9, 3.1],
  /** pavement height above carriageway, `pave` boxes */
  kerb: 0.16,
} as const;

/**
 * Open ground the map deliberately leaves empty. The plaza (`ground.ts` plaza()) is brick paving, hedges,
 * wedge planters, an oval kiosk and two news stands — a building here would destroy the shot, and the
 * procedural grid happily fills it, so it has to be stated.
 */
export const FILM_VOIDS: Array<{ x0: number, x1: number, z0: number, z1: number, what: string }> = [
  // The reference paves the plaza from x -58, which runs 8.5 m under the hero tower's own footprint (its
  // east face is at -49.5). Paving beneath a lobby is invisible in the shot; a generated lot standing there
  // is not, so the void starts at the wall.
  { x0: -49.5, x1: -24, z0: -118, z1: -11, what: 'brick plaza, hedge bed, oval kiosk, news stands' },
];

export interface AuthoredBlock {
  /** the map's own name, so a comment in the game can point back at a line in the reference */
  id: string;
  x0: number; x1: number; z0: number; z1: number;
  /** parapet / main roof height in metres */
  h: number;
  /** one of `ARCHETYPES[].key`; decides facade + massing, and which assets may stand in */
  kind: string;
  /**
   * The exported GLB that IS this building, when the map and the Blender set agree. Placement honours it
   * instead of rolling the dice, because a fit here is a fact rather than a guess.
   */
  asset?: string;
  /**
   * Set when this block does not stand on its own ground but rises out of another authored block's roof —
   * the map's LED towers are mounted behind the theatre podium, so their footprints deliberately overlap
   * it. Named by id, so the overlap is a documented stack rather than a transcription slip.
   */
  stacked?: string;
  /** explicit massing override; defaults to the archetype's tiers */
  tiers?: Array<[number, number]>;
  /** billboard screens carried by this block: [width, bottom, top], facing -x unless noted */
  screen?: { w: number; z0: number; z1: number; at?: 'west' | 'south' };
  note: string;
}

/**
 * Every building the map places by hand. Heights are the map's roof numbers, not the brief's: where the
 * two disagree (the hero slab at 126.3 vs the brief's 126.5) the modelled asset wins.
 */
export const FILM_BLOCKS: AuthoredBlock[] = [
  // ---------------------------------------------------------------- hero.ts tower()
  {
    id: 'HERO', x0: -100, x1: -49.5, z0: -132, z1: -19.9, h: 126.3, kind: 'slab', asset: 'tower',
    note: 'finned slab tower, 18 storeys at 5.93 m under a louvred plant band; roof 120.5, parapet 126.3',
  },
  // ---------------------------------------------------------------- hero.ts rightBlocks()
  {
    id: 'R1', x0: 23.45, x1: 72, z0: -175, z1: -97, h: 95.5, kind: 'deco', asset: 'r1',
    tiers: [[1, 0.88], [0.82, 0.96], [0.5, 1.17]],
    screen: { w: 18.6, z0: 85, z1: 95, at: 'west' },
    note: 'art-deco block, nine projecting piers stepped to 100.2, stucco penthouse to 112',
  },
  { id: 'R1WING', x0: 18.1, x1: 23.45, z0: -96.4, z1: -90, h: 75, kind: 'step', note: 'narrow wing on the avenue side of R1' },
  {
    id: 'R2', x0: 18.8, x1: 58, z0: -88, z1: -51, h: 84.6, kind: 'deco', asset: 'brickblock',
    screen: { w: 18.6, z0: 85, z1: 95, at: 'west' },
    note: 'mid block: rust frame over the pit, plant room, billboard facing the avenue',
  },
  { id: 'R2N', x0: 46.6, x1: 76, z0: -51, z1: -17.4, h: 59.3, kind: 'deco', note: 'rear roofs down to the cross street, east half' },
  { id: 'R2S', x0: 18.6, x1: 46.6, z0: -51, z1: -17.4, h: 57.5, kind: 'step', note: 'rear roofs down to the cross street, west half' },
  { id: 'EDGE1', x0: 60, x1: 86, z0: -97, z1: -64, h: 100, kind: 'deco', note: 'tall masonry neighbour at the right edge' },
  { id: 'EDGE2', x0: 78, x1: 108, z0: -64, z1: -30, h: 112, kind: 'step', tiers: [[1, 0.92], [0.72, 1.09]], note: 'tallest right-edge block, setback crown to 122' },
  { id: 'EDGE3', x0: 74, x1: 104, z0: -128, z1: -99, h: 90, kind: 'deco', note: 'right-edge block behind R1' },
  // ---------------------------------------------------------------- north.ts
  // No shopfront asset either. The export's street wall is 15.3 m tall and the map's theatre podium is
  // 8.4 m (two storeys at 4.0), so the pairing is 0.55 in height — a two-storey block would be drawn as a
  // three-storey one. It stays on the probabilistic path, where that stretch is one option among many.
  { id: 'MIDW', x0: -57, x1: -25.4, z0: 3.6, z1: 66, h: 8.4, kind: 'retail', note: 'theatre / retail block, west half, skylight field on the roof' },
  { id: 'MIDE', x0: -25.4, x1: -18, z0: 3.6, z1: 66, h: 8.4, kind: 'retail', note: 'theatre block, stone east return' },
  {
    id: 'BB1', x0: -31, x1: -18.2, z0: 16.9, z1: 29, h: 36.1, kind: 'slab', stacked: 'MIDW',
    screen: { w: 19, z0: 11, z1: 35.6, at: 'south' },
    note: 'curved LED tower with the GET INSPIRE screen on the avenue face',
  },
  {
    id: 'BB2', x0: -34.2, x1: -18.3, z0: 56, z1: 66.4, h: 38.3, kind: 'slab', stacked: 'MIDW',
    screen: { w: 16, z0: 10.4, z1: 35.9, at: 'south' },
    note: 'flat LED tower behind BB1, ticker along the top',
  },
  // No asset hint here, and that is the map talking: `brickblock` (37.5 x 55 m) is the Blender file's
  // "triple", but the map's TRIPLE parcel is 32 x 20 m. Sharing a name in two reconstructions of the same
  // shot does not mean the same footprint, and forcing it would squash the depth to 0.36.
  { id: 'TRIPLE', x0: 14.6, x1: 46.7, z0: 8.5, z1: 28.6, h: 66.5, kind: 'deco', note: 'brick loft with the wrap-around burger ad' },
  { id: 'TRIPLE2', x0: 14.6, x1: 46.7, z0: 31.8, z1: 60, h: 46, kind: 'deco', screen: { w: 3, z0: 15, z1: 47, at: 'west' }, note: 'sister building with the vertical blade sign' },
  { id: 'TRIPLE3', x0: 15, x1: 44, z0: 62, z1: 70, h: 26, kind: 'warehouse', note: 'low run past the sister block' },
  { id: 'DARK1', x0: 47.3, x1: 79, z0: -12, z1: 24, h: 150, kind: 'curtain', note: 'dark curtain-wall tower, 2.4 m bays, ribs 0.45' },
  { id: 'DARK2', x0: 80.5, x1: 116, z0: -8, z1: 28, h: 132, kind: 'curtain', note: 'second curtain tower, finer 1.5 m bays' },
  { id: 'DARK3', x0: 48, x1: 84, z0: 34, z1: 68, h: 72, kind: 'curtain', note: 'third curtain tower, mid-rise' },
  { id: 'WEST1', x0: -96, x1: -60, z0: 6, z1: 36, h: 30, kind: 'deco', note: 'west of the theatre block, toward the tower side' },
  { id: 'WEST2', x0: -96, x1: -66, z0: 38, z1: 68, h: 22, kind: 'deco', note: 'brick run behind WEST1' },
];

/**
 * Steam sources, from `pr.steam` in `hero.ts` / `north.ts`. The game has no steam yet; these are the
 * manholes and roof vents the author put in the shot, in case it ever does.
 */
export const FILM_STEAM: Array<{ x: number, z: number, y: number, scale: number }> = [
  { x: -76, z: -95, y: 123.5, scale: 0.8 },
  { x: 57, z: -108, y: 113.5, scale: 1.15 },
  { x: 61, z: -126, y: 97, scale: 0.8 },
  { x: 46, z: -70, y: 91, scale: 1.5 },
  { x: 34, z: -64, y: 90, scale: 1.2 },
  { x: 50, z: -54, y: 88, scale: 1 },
  { x: -45, z: 40, y: 10, scale: 0.7 },
  { x: -13.3, z: -46.2, y: 0.5, scale: 0.4 },
  { x: 7.1, z: 129.8, y: 0.5, scale: 0.5 },
];

/**
 * The two keep-open rules from `context.ts`, quoted for what they say rather than what they build:
 *
 *   if (ya < -170 && Math.abs(x) < 130) h = Math.min(h, 85);   // camera side
 *   if (x < -100 && x > -300 && ya > -180 && ya < 190) h = Math.min(h, 62);  // sun side
 *
 * "keep the camera side and the sun side open so the shot keeps its light". A skyline authored for a
 * shot caps the blocks behind and beside the frame; a skyline authored for a box count does not.
 */
export function contextHeightCap(x: number, z: number): number | null {
  if (z < -170 && Math.abs(x) < 130) return 85;
  if (x < -100 && x > -300 && z > -180 && z < 190) return 62;
  return null;
}

/** Facade tints of the surrounding massing, `context.ts tints`. */
export const CONTEXT_TINTS = [0xb59a7a, 0x9a6a50, 0xc9bda6, 0x8a8580, 0xa7a29a, 0x6d7580, 0xd0c6b4, 0x7c5a48];

/** The three graded looks, verbatim from `engine.ts LOOKS` (sun direction is Z-up). */
export const FILM_LOOKS = {
  morning: {
    sunDir: [-0.479, 0.751, 0.454], sun: 0xffdbb0, sunI: 7.2, sky: 0xc3d4ec, gnd: 0xa89178, hemi: 1.75,
    fogSun: [1.9, 1.6, 1.25], fogAmb: [0.5, 0.54, 0.6], density: 0.0026, exposure: 1.22, bloom: 0.09, night: 0,
    zenith: 0x6f95c9, horizon: 0xe9dcc8,
  },
  golden: {
    sunDir: [-0.42, 0.84, 0.34], sun: 0xffb871, sunI: 8.5, sky: 0xa9bdec, gnd: 0xa87658, hemi: 1.9,
    fogSun: [2.1, 1.15, 0.52], fogAmb: [0.28, 0.24, 0.34], density: 0.0026, exposure: 1.35, bloom: 0.15, night: 0.18,
    zenith: 0x5a6fae, horizon: 0xffb06a,
  },
  night: {
    sunDir: [-0.5, 0.35, 0.79], sun: 0x8fa9e0, sunI: 1.3, sky: 0x5f7cc4, gnd: 0xb87a48, hemi: 2.0,
    fogSun: [0.06, 0.08, 0.16], fogAmb: [0.07, 0.055, 0.08], density: 0.0014, exposure: 1.4, bloom: 0.42, night: 1,
    zenith: 0x0d1632, horizon: 0x6a4a66,
  },
} as const;

/**
 * Camera solved from the reference footage (`engine.ts KEYS`): position, euler in degrees, three keys over
 * a 10 s shot, plus the lens. Recorded here so the game's cine camera can be pointed at the same block.
 */
export const FILM_CAMERA = {
  duration: 10,
  lensTan: 18 / 31.881,
  keys: [
    { t: 1, p: [-1.72, -215.97, 196.38] as const, e: [50.41, 0.99, 1.96] as const },
    { t: 4, p: [-1.8, -192.46, 196.35] as const, e: [45.68, 1.05, 1.96] as const },
    { t: 7.2, p: [-1.89, -166.89, 196.32] as const, e: [40.53, 1.13, 1.94] as const },
  ],
} as const;

const TIERS: Record<string, Array<[number, number]>> = Object.fromEntries(
  ARCHETYPES.map((a) => [a.key, a.tiers]),
);

/** The avenue and its cross streets are the frontage; a block that touches neither is interior. */
function touchesStreet(x0: number, x1: number, z0: number, z1: number): boolean {
  const av = FILM_STREETS.avenue;
  if (x0 < av.x1 + FILM_STREETS.kerb + 6 && x1 > av.x0 - FILM_STREETS.kerb - 6) return true;
  return FILM_STREETS.cross.some(([a, b]) => z0 < b + 6 && z1 > a - 6);
}

/**
 * Map coordinates -> game coordinates. One function, because the suppression test in `world.ts` and the
 * lot placement below MUST agree: they were separate expressions of the same shift, which meant a non-zero
 * `MAP_OFFSET` moved the district but left its keep-out rectangle behind, and the generator then filled
 * the old position with boxes while the film's buildings stood at the new one.
 */
export function mapToGame(x: number, z: number): [number, number] {
  return [x + MAP_OFFSET.x, z + MAP_OFFSET.z];
}

/** True when a generated lot's centre falls inside a block the author already placed. */
export function inAuthored(x: number, z: number): boolean {
  const r = AUTHORED_RECT;
  if (x < r.x0 + MAP_OFFSET.x || x > r.x1 + MAP_OFFSET.x) return false;
  if (z < r.z0 + MAP_OFFSET.z || z > r.z1 + MAP_OFFSET.z) return false;
  return FILM_BLOCKS.some((bl) =>
    x >= bl.x0 + MAP_OFFSET.x - 2 && x <= bl.x1 + MAP_OFFSET.x + 2 &&
    z >= bl.z0 + MAP_OFFSET.z - 2 && z <= bl.z1 + MAP_OFFSET.z + 2);
}

/** True when a generated lot's centre is on open ground the map keeps empty (the plaza). */
export function inVoid(x: number, z: number): boolean {
  return FILM_VOIDS.some((v) =>
    x >= v.x0 + MAP_OFFSET.x - 4 && x <= v.x1 + MAP_OFFSET.x + 4 &&
    z >= v.z0 + MAP_OFFSET.z - 4 && z <= v.z1 + MAP_OFFSET.z + 4);
}

/** Shortest distance from the district's avenue centreline to a point, in map->game space. */
export function avenueCentre(): [number, number] {
  return mapToGame(FILM_STREETS.avenue.centre, 0);
}

/**
 * The authored district as lots, in the generator's own shape, so `buildCity` treats them like any other
 * building: same tiering, same colliders, same windows, same keep-out rule against the racing line.
 *
 * A block the track needs is dropped rather than moved — the map's geometry is the point of the map, and
 * a car that cannot pass a hero tower is worse than a hero tower that is not there.
 */
export function authoredLots(opts: { clearance: (x: number, z: number) => number }): ManhattanLot[] {
  const out: ManhattanLot[] = [];
  for (const bl of FILM_BLOCKS) {
    const x0 = bl.x0 + MAP_OFFSET.x, x1 = bl.x1 + MAP_OFFSET.x;
    const z0 = bl.z0 + MAP_OFFSET.z, z1 = bl.z1 + MAP_OFFSET.z;
    const hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
    const cx = x0 + hx, cz = z0 + hz;
    const corners: Array<[number, number]> = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]];
    if (corners.some(([px, pz]) => opts.clearance(px, pz) > 0)) continue;
    out.push({
      x: cx, z: cz, hx, hz, h: bl.h,
      tiers: bl.tiers ?? TIERS[bl.kind] ?? [[1, 1]],
      kind: bl.kind,
      frontage: touchesStreet(x0, x1, z0, z1),
      blockId: `film:${bl.id}`,
      asset: bl.asset,
    });
    if (bl.screen) {
      // The screen is a thin neon slab standing on the block's roof edge, not a box on the ground: it is
      // the brightest thing in the frame and the renderer already knows how to draw a 'billboard' lot.
      const s = bl.screen;
      const south = s.at === 'south';
      out.push({
        x: south ? cx : x0 + 0.6, z: south ? z0 + 0.6 : cz,
        hx: (south ? s.w : 1) / 2, hz: (south ? 1 : s.w) / 2,
        h: s.z1,
        tiers: [[1, 1]], kind: 'billboard', frontage: true,
        blockId: `film:${bl.id}:screen`,
      });
    }
  }
  return out;
}
