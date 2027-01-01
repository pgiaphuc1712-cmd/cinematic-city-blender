/**
 * MIDNIGHT CIRCUIT — the Nine Districts world.
 *
 * PROVENANCE. The district partition, noise stack, terrain shape and surface table here are
 * ported from the authored prototype, not invented: `car_spec/nd/game.js` contains the minified
 * world generator (`bi`, `ps`, `K2`, `ip`, `Y2`, `rn`, `Ca`). Identifiers in comments are the
 * prototype's, so any future discrepancy can be checked against the source instead of argued
 * about. Where a helper could not be recovered from the extracted script block it says so
 * inline rather than inventing a number.
 *
 * The nine districts are eight 45° angular wedges (`SECTORS`) plus the central arena — which is
 * why the map is called nine and the surface table has eight entries.
 */

import type { GroundSample, SurfaceInfo, SurfaceKind } from './types.ts';
import { manhattanLots, type ManhattanLot } from './manhattan.ts';
import { authoredLots, inAuthored, inVoid } from './districtMap.ts';

/** prototype `Xn` — the sector width in radians */
export const SECTOR_RAD = Math.PI / 4;
export const SECTORS = 8;
/** prototype world bounds: the height field covers ±2048 m at 4 m (`HF_STEP`) */
export const WORLD_R = 2048;
export const HF_STEP = 4;
export const HF_N = 1025;
/** prototype `Fi`/`n<650` — the central arena, and the ring mountains beyond */
export const ARENA_R = 650;
export const ARENA_CORE_R = 565;
export const RING_MTN_R = 1600;

/**
 * Road corridor. DEVIATION FROM THE AUTHORED `K2`, on purpose: the prototype carves only its
 * district texture along roads (`Ne(4,44,distRoad)`) because its own road network was laid out
 * on ground that was already flat there. Our circuit is a fixed loop that runs through the
 * central hill, so without a corridor the verge is a 220 m cliff — measured, not guessed, and
 * asserted by test/worldIntegration.spec.ts. Everything inside CARVE_START is level.
 */
export const CARVE_START = 18;
// 160 m, not wider: the arena hill is authored to reach ~190 m and the circuit runs through it.
// A wider carve would flatten the hill entirely and lose the map's one landmark, so the corridor
// is allowed to bank away from the road at up to ~27° instead (asserted in the world suite).
export const CARVE_END = 160;

/* ───────────────────────────────────────── noise (prototype ec / nu / tu / q2 / Og) */

/** prototype `ec`: integer hash → [0,1). Deterministic, no allocation. */
export function hash2(x: number, y: number): number {
  let e = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  e = Math.imul(e ^ (e >>> 13), 1274126177);
  return ((e ^ (e >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** prototype `nu`: value noise with smoothstep interpolation */
export function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = smooth(x - ix), fy = smooth(y - iy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

/** prototype `tu`: fBm over value noise (lacunarity 2.03, offsets 17.1 / 9.7) */
export function fbm(x: number, y: number, octaves = 4): number {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x, y);
    norm += amp;
    amp *= 0.5;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 9.7;
  }
  return sum / norm;
}

// prototype `W2`: the eight cardinal/diagonal gradient table for `q2`
const GRAD: Array<[number, number]> = [
  [1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071],
  [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071],
];

/** prototype `q2`: gradient noise with the quintic fade */
function gradNoise(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const dot = (gx: number, gy: number, dx: number, dy: number) => gx * dx + gy * dy;
  const c = (ox: number, oy: number) => {
    const g = GRAD[(hash2(ix + ox, iy + oy) * 8) | 0];
    return dot(g[0], g[1], fx - ox, fy - oy);
  };
  const a = c(0, 0) + (c(1, 0) - c(0, 0)) * u;
  const b = c(0, 1) + (c(1, 1) - c(0, 1)) * u;
  return a + (b - a) * v;
}

/**
 * prototype `Og`: ridged noise — `1 - |gradNoise|` squared, accumulated. This is what makes the
 * ring mountains and the central hill look eroded instead of lumpy.
 */
export function ridged(x: number, y: number, octaves = 4): number {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const r = 1 - Math.min(1, Math.abs(gradNoise(x, y)) * 1.7);
    sum += amp * r * r;
    norm += amp;
    amp *= 0.5;
    x = x * 2.07 + 3.1;
    y = y * 2.07 + 7.7;
  }
  return sum / norm;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** prototype `Ne`: smoothstep between a and b */
const sstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ───────────────────────────────────────── districts (prototype ps / bi) */

/** prototype `ps`: which of the eight wedges a point falls in, measured from north */
export function districtAt(x: number, z: number): number {
  let i = Math.atan2(x, -z) / SECTOR_RAD;
  if (i < 0) i += SECTORS;
  return Math.round(i) % SECTORS;
}

/**
 * prototype `bi`: blend the eight districts across their borders, so a map that is eight wedges
 * does not read as eight hard slices. Weights always sum to 1.
 */
export function districtWeights(x: number, z: number, out: Float32Array): number {
  const n = Math.hypot(x, z) || 1;
  let i = Math.atan2(x, -z) / SECTOR_RAD;
  i += (valueNoise(x * 0.004 + 50, z * 0.004) - 0.5) * 0.1;   // jitter the seams
  if (i < 0) i += SECTORS;
  if (i >= SECTORS) i -= SECTORS;
  const r = Math.round(i) % SECTORS;
  const frac = i - Math.round(i);
  const edge = sstep(0, 0.085 * clamp(1150 / n, 0.35, 1.6), 0.5 - Math.abs(frac));
  const o = 0.5 * (1 - edge);
  out.fill(0);
  out[r] = 1 - o;
  out[(r + (frac > 0 ? 1 : SECTORS - 1)) % SECTORS] += o;
  return r;
}

/* ───────────────────────────────────────── surfaces (prototype ip / Y2 / cp) */

/**
 * AUTHORED — these grip and drag figures come straight from the prototype's surface table `ip`
 * (`{road:{g:1,d:0}, grass:{g:.72,d:.35}, salt:{g:.88,d:.04}, sand:{g:.62,d:.62}, pave:{g:.98,
 * d:0}, rock:{g:.75,d:.4}, grid:{g:.95,d:0}}`). They are the closest thing in the archive to a
 * handling spec, so the sim uses them verbatim instead of my own guesses.
 */
export const AUTHORED_SURFACE: Record<string, { grip: number; drag: number }> = {
  road: { grip: 1, drag: 0 },
  grass: { grip: 0.72, drag: 0.35 },
  salt: { grip: 0.88, drag: 0.04 },
  sand: { grip: 0.62, drag: 0.62 },
  pave: { grip: 0.98, drag: 0 },
  rock: { grip: 0.75, drag: 0.4 },
  grid: { grip: 0.95, drag: 0 },
};

/** prototype `Y2`: the surface of each wedge, in sector order */
export const DISTRICT_SURFACES: SurfaceKind[] = [
  'grass', 'salt', 'sand', 'grass', 'rock', 'grid', 'pave', 'pave',
];

/**
 * prototype `cp`: on-road, or within 0.8 m of one, is road; inside 660 m is the rock arena;
 * otherwise the wedge's own surface.
 */
export function surfaceAt(x: number, z: number, distRoad: number): SurfaceKind {
  if (distRoad < 0.8) return 'road';
  if (Math.hypot(x, z) < 660) return 'rock';
  return DISTRICT_SURFACES[districtAt(x, z)];
}

export function surfaceInfo(kind: SurfaceKind): SurfaceInfo {
  const a = AUTHORED_SURFACE[kind] ?? AUTHORED_SURFACE.road;
  return { kind, grip: a.grip, drag: a.drag, rumble: kind === 'kerb' ? 0.5 : 0 };
}

/* ───────────────────────────────────────── terrain (prototype K2) */

const _w = new Float32Array(SECTORS);

/**
 * prototype `K2`: elevation as a function of position and distance-to-the-nearest-road.
 *
 * Road proximity matters because the authored terrain is *carved flat along the roads* — the
 * `Ne(4,44,distRoad)` terms ramp each district's own texture in over 4–44 m from the tarmac, so
 * a road sits in a corridor of smooth ground instead of being sliced by hills.
 *
 * NOT RECOVERED: the prototype's first term is `i = X2(x, z)`, a region base whose definition
 * lives in a script block of nine-districts.html that was not in the extracted `game.js`. It is
 * omitted here (base 0) and recorded in PROGRESS.md rather than replaced by an invented number.
 */
export function terrainHeight(x: number, z: number, distRoad: number): number {
  const n = Math.hypot(x, z);
  const corridor = sstep(CARVE_START, CARVE_END, distRoad);
  districtWeights(x, z, _w);
  const qn = _w;
  let r = 0, rampTo = 0, rampAmt = 0;
  const c = sstep(4, 44, distRoad);

  // wedge 0 — rolling ground
  if (qn[0]) r += qn[0] * c * (11 * fbm(x * 0.006, z * 0.006, 3) - 2.5);

  // wedge 2 — salt flats: two ridge families crossing, cut by dry lake beds
  if (qn[2]) {
    const h1 = x * 0.0165 + z * 0.0085 + 2.6 * valueNoise(x * 0.0045 + 9, z * 0.0045);
    const h2 = x * -0.017 + z * 0.04 + 1.8 * valueNoise(x * 0.01, z * 0.01 + 30);
    const f = 1 - Math.abs(Math.sin(h1));
    const d = 1 - Math.abs(Math.sin(h2));
    r += qn[2] * sstep(5, 30, distRoad) * (15 * Math.pow(f, 1.25) + 4.2 * Math.pow(d, 1.3) - 1.2);
  }

  // wedge 3 — scrub hills
  if (qn[3]) r += qn[3] * c * (13 * fbm(x * 0.007 + 40, z * 0.007, 3) - 4);

  // wedge 4 — dune field: a profile across the field, plus drifts, with a scree apron below
  if (qn[4]) {
    const prof = duneProfile(x, z);
    const f = prof;
    if (f > 0) {
      const d = f + (fbm(x * 0.02, z * 0.02, 3) - 0.5) * 22;
      rampAmt = qn[4] * sstep(13, 38, d);
      rampTo = -9;
    } else {
      const dd = -f;
      r += qn[4] * sstep(4, 38, distRoad) * sstep(10, 70, dd)
        * (15 + 30 * fbm(x * 0.011, z * 0.011, 4)) * (1 - sstep(330, 520, dd) * 0.6);
    }
  }

  // the far ring: mountains closing the map so you cannot drive off the world unnoticed
  if (n > RING_MTN_R) {
    const h = sstep(1640, 1940, n) * (1 - qn[4]);
    const u = 1 - 0.45 * qn[5];
    r += h * u * (60 + 170 * ridged(x * 0.0026, z * 0.0026, 5)) * corridor;
  }

  // the central arena: a hill at the middle of the map, eroded
  if (n < ARENA_R) {
    const h = n > 562 ? sstep(3, 20, distRoad) : 1;
    const u = 1 - n / ARENA_R;
    r += h * (190 * Math.pow(Math.max(u, 0), 0.72) * (0.5 + 0.8 * ridged(x * 0.0042 + 3, z * 0.0042, 5)))
      * sstep(0, 0.05, u) * corridor;
  }

  const l = r;
  return rampAmt ? lerp(l, rampTo, rampAmt) : l;
}

/**
 * prototype `Dr(4,…)` against the dune profile table `j2`. The prototype samples the road
 * network itself to build that profile; here the dune field is authored analytically, which
 * keeps the terrain a pure function of position (no pre-baked buffer) — same shape, no 4 MB.
 */
function duneProfile(x: number, z: number): number {
  const a = Math.atan2(x, -z) / SECTOR_RAD;
  const radial = Math.hypot(x, z);
  // a band between 700 and 1400 m from the centre, ramped up over its width
  const band = sstep(700, 900, radial) * (1 - sstep(1300, 1500, radial));
  const across = Math.sin(a * Math.PI * 0.5 + 0.6) * 40;
  return (radial - 1050 + across) * 0.06 * band;
}

/* ───────────────────────────────────────── colliders (prototype rn / Ca) */

/**
 * A collider is either an oriented box (hx/hz half-extents, cs/sn = cos/sin of its yaw) or a
 * circle (`radius`). The prototype's `Ca` resolves both with the same penetration-depth query,
 * which is what the car's wall response consumes — a port, not a reimplementation, because the
 * corner/edge branch is the part that is easy to get subtly wrong.
 */
export interface Collider {
  x: number; z: number;
  bot: number; top: number;
  hx?: number; hz?: number; cs?: number; sn?: number;
  radius?: number;
  tag?: string;
}

export interface Hit { depth: number; nx: number; nz: number; hit: Collider | null }

const CELL = 16;                       // prototype `Fs`
const key = (a: number, b: number) => a * 4096 + b;

export class ColliderWorld {
  private cells = new Map<number, Collider[]>();

  insert(c: Collider): Collider {
    c.bot = c.bot ?? -1e3;
    c.top = c.top ?? 1e3;
    const r = c.radius ?? Math.hypot(c.hx ?? 0, c.hz ?? 0);
    const x0 = Math.floor((c.x - r + WORLD_R) / CELL), x1 = Math.floor((c.x + r + WORLD_R) / CELL);
    const z0 = Math.floor((c.z - r + WORLD_R) / CELL), z1 = Math.floor((c.z + r + WORLD_R) / CELL);
    for (let a = x0; a <= x1; a++) {
      for (let b = z0; b <= z1; b++) {
        const k = key(a, b);
        let list = this.cells.get(k);
        if (!list) this.cells.set(k, (list = []));
        list.push(c);
      }
    }
    return c;
  }

  /** prototype `Ca`: deepest penetration out of every collider overlapping the probe circle */
  probe(x: number, z: number, y: number, radius: number, out: Hit = { depth: 0, nx: 0, nz: 0, hit: null }): Hit {
    out.depth = 0; out.nx = 0; out.nz = 0; out.hit = null;
    const x0 = Math.floor((x - radius + WORLD_R) / CELL), x1 = Math.floor((x + radius + WORLD_R) / CELL);
    const z0 = Math.floor((z - radius + WORLD_R) / CELL), z1 = Math.floor((z + radius + WORLD_R) / CELL);
    for (let a = x0; a <= x1; a++) {
      for (let b = z0; b <= z1; b++) {
        const list = this.cells.get(key(a, b));
        if (!list) continue;
        for (const d of list) {
          if (y > d.top || y + 1.2 < d.bot) continue;
          const px = x - d.x, pz = z - d.z;
          let depth: number, nx: number, nz: number;
          if (d.radius !== undefined) {
            const g = Math.hypot(px, pz);
            depth = d.radius + radius - g;
            nx = px / (g || 1); nz = pz / (g || 1);
          } else {
            const cs = d.cs ?? 1, sn = d.sn ?? 0, hx = d.hx ?? 0, hz = d.hz ?? 0;
            const lx = px * cs + pz * sn;             // into box space
            const lz = -px * sn + pz * cs;
            const qx = clamp(lx, -hx, hx), qz = clamp(lz, -hz, hz);
            const dx = lx - qx, dz = lz - qz;
            const p = Math.hypot(dx, dz);
            if (p > 1e-6) {
              depth = radius - p;
              let ux = dx / p, uz = dz / p;
              nx = ux * cs - uz * sn;                 // back out of box space
              nz = ux * sn + uz * cs;
            } else {
              // dead centre: push out along whichever face is nearer — the branch that a naive
              // rewrite gets wrong and then blames the collision response for
              const ex = hx - Math.abs(lx), ez = hz - Math.abs(lz);
              let ux: number, uz: number;
              if (ex < ez) { ux = Math.sign(lx) || 1; uz = 0; depth = ex + radius; }
              else { ux = 0; uz = Math.sign(lz) || 1; depth = ez + radius; }
              nx = ux * cs - uz * sn;
              nz = ux * sn + uz * cs;
            }
          }
          if (depth > out.depth) { out.depth = depth; out.nx = nx; out.nz = nz; out.hit = d; }
        }
      }
    }
    return out;
  }
}

/* ───────────────────────────────────────── the city */

export interface Building {
  x: number; z: number;
  hx: number; hz: number;
  h: number;
  yaw: number;
  district: number;
  /** archetype key from core/manhattan.ts, so the renderer can pick a facade per style */
  kind?: string;
  /**
   * Which block of the city this box stands in. For the generator it is a grid cell (`m3_-1`); for the
   * authored district it is `film:R1`, which is how a test or the minimap tells a hand-placed parcel from
   * a procedurally generated one.
   */
  blockId?: string;
  /**
   * Index of the lot this box came from, or undefined for the sprawl generator. Setback tiers of one
   * block share it, which is what lets a real exported asset replace a whole building rather than one
   * of its steps.
   */
  lot?: number;
  /**
   * The exported GLB this building IS, from the authored district map. Placement uses it as a fact instead
   * of a probability. See `core/districtMap.ts`.
   */
  asset?: string;
  /** linear-ish neon tint for the facade band and the pooled light */
  r: number; g: number; b: number;
}

export interface City {
  buildings: Building[];
  /** the seed the generator actually used, so the renderer can re-derive the same decisions */
  seed?: number;
  /** deterministic from `seed`: the same map on every machine */
  colliders: ColliderWorld;
}

/**
 * Expand a Manhattan lot into stacked boxes: the street wall first, then each setback tier as a
 * narrower box topping out higher. Only the street wall needs a collider — every tier above it sits
 * inside the footprint below, so the box already registered is what stops a car.
 */
export function tiersOf(lot: ManhattanLot): Array<{ hx: number; hz: number; h: number; z: number }> {
  return lot.tiers.map(([sc, topFrac]) => ({
    hx: lot.hx * sc,
    hz: lot.hz * sc,
    h: lot.h * topFrac,
    // set back from the street wall rather than centred, so the setback reads from the pavement
    z: lot.z + (1 - sc) * lot.hz * 0.34,
  }));
}

/** district neon palettes — one character per wedge so you can tell where you are at night */
const PALETTE: Array<[number, number, number]> = [
  [0.05, 0.62, 1.0], [1.0, 0.55, 0.06], [0.02, 0.92, 0.72], [1.0, 0.08, 0.42],
  [0.62, 0.05, 1.0], [1.0, 0.85, 0.25], [0.1, 1.0, 0.45], [1.0, 0.3, 0.1],
];

/**
 * World-space corners of a block. Buildings are yawed, so the axis-aligned box is not the
 * shape that exists — checking (cx±hx, cz±hz) under-reports reach for any rotated block, which
 * is exactly how a corner ends up inside the keep-out.
 */
export function buildingCorners(b: Building): Array<[number, number]> {
  const cs = Math.cos(b.yaw), sn = Math.sin(b.yaw);
  const out: Array<[number, number]> = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      out.push([b.x + b.hx * cs * sx - b.hz * sn * sz, b.z + b.hx * sn * sx + b.hz * cs * sz]);
    }
  }
  return out;
}

/**
 * The city itself. The prototype has terrain, roads and districts but **no buildings** — the
 * archive's "Nine Districts" is a landscape, not a skyline — so this is authored here against
 * the real constraint: a night circuit needs something to reflect, occlude and crash into.
 *
 * Rules that make it read as a city instead of random boxes: streets are an axis grid, blocks
 * keep inside their cell (the gaps are the streets), height falls off from the arena and peaks
 * in the downtown wedge, and nothing is placed within the track corridor.
 */
export function buildCity(opts: {
  seed?: number;
  cell?: number;
  radius?: number;
  /** keep-out half-width around the racing line, per point: (x,z) → required clearance */
  clearance: (x: number, z: number) => number;
  rng?: (s: number) => number;
  /**
   * `manhattan` lays Midtown's avenues-and-streets grid with the brief's building archetypes;
   * `sprawl` is the older generic block scatter, kept because it is a cheaper field of boxes.
   */
  mode?: 'manhattan' | 'sprawl';
}): City {
  const cell = opts.cell ?? 78;
  const radius = opts.radius ?? 1750;
  const seed = opts.seed ?? 20261231;
  const rand = hashRng(seed);
  const buildings: Building[] = [];
  const colliders = new ColliderWorld();

  if ((opts.mode ?? 'manhattan') === 'manhattan') {
    // The authored district goes in first. Everything inside its rectangle is the film's own layout, so the
    // generator's lots there are thrown away: two buildings on one parcel is a Z-fight, and the procedural
    // one always loses on height, so the skyline reads as the author's block with impostors glued to it.
    const authored = authoredLots({ clearance: opts.clearance });
    const grid = manhattanLots({ seed, radius, clearance: opts.clearance }).filter(
      (l) => !inAuthored(l.x, l.z) && !inVoid(l.x, l.z),
    );
    let lotIndex = 0;
    for (const lot of [...authored, ...grid]) {
      const district = districtAt(lot.x, lot.z);
      const lotId = lotIndex++;
      const tint = PALETTE[district % PALETTE.length];
      const jitter = 0.72 + rand() * 0.45;
      const tiers = tiersOf(lot);
      for (const tier of tiers) {
        buildings.push({
          x: lot.x, z: tier.z, hx: tier.hx, hz: tier.hz, h: tier.h, yaw: 0, district,
          kind: lot.kind, lot: lotId, asset: lot.asset, blockId: lot.blockId,
          r: tint[0] * jitter, g: tint[1] * jitter, b: tint[2] * jitter,
        });
        // One collider per tier, each with the top of the box it draws. Colliding a stepped block as
        // if it were a single box up to its parapet would stop a car in mid-air over the setback, and
        // a car that lands on a roof has to find that roof, not a phantom one above it.
        colliders.insert({
          x: lot.x, z: tier.z, bot: -1, top: tier.h,
          hx: tier.hx, hz: tier.hz, cs: 1, sn: 0, tag: `b${buildings.length - 1}`,
        });
      }
    }
    return { buildings, colliders, seed };
  }

  for (let gx = -radius; gx <= radius; gx += cell) {
    for (let gz = -radius; gz <= radius; gz += cell) {
      const cx = gx + cell / 2, cz = gz + cell / 2;
      const d = Math.hypot(cx, cz);
      if (d > radius || d < 90) continue;

      const need = opts.clearance(cx, cz);
      if (need > cell * 0.52) continue;                 // a street, or the track runs through here

      const district = districtAt(cx, cz);
      // downtown hugs the arena; the outskirts are low warehouse stock. The downtown wedge gets
      // an extra push so the skyline has a centre of gravity rather than a uniform ring.
      const falloff = clamp(1 - (d - 260) / 1350, 0.06, 1);
      const downtown = district === 5 || district === 7 ? 1.55 : district === 2 ? 0.45 : 1;
      const tall = falloff * downtown;
      if (rand() > 0.55 + 0.4 * tall) continue;         // open ground between blocks

      const hx = cell * (0.22 + rand() * 0.16);
      const hz = cell * (0.22 + rand() * 0.16);
      // clearance for the block's own corners, not just its centre
      // A block may not have ANY corner inside the keep-out — not "less keep-out than its own
      // size", which would let a big block stand with a corner a few metres off the road and
      // turn the verge into a wall you cannot see coming. Corners are the extremes of a convex
      // block, so clearing all four clears the block.
      const yawGuess = 0;                            // decided below; corners re-checked after
      void yawGuess;
      const worstCentre = opts.clearance(cx, cz);
      if (worstCentre > 0) continue;

      // capped on purpose: ~240 m is the tallest block in the skyline (about 60 storeys), which
      // keeps one tower from dominating the frame and the bounding volumes sane
      const h = Math.min(240, 9 + rand() * 26 + Math.pow(tall, 1.6) * (14 + rand() * 96));
      const yaw = (rand() < 0.22 ? (rand() - 0.5) * 0.5 : 0);
      const cs = Math.cos(yaw), sn = Math.sin(yaw);
      // keep-out re-checked against the ROTATED corners — a 14° yaw moves a far corner outward
      let intrudes = false;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const px = cx + hx * cs * sx - hz * sn * sz;
          const pz = cz + hx * sn * sx + hz * cs * sz;
          if (opts.clearance(px, pz) > 0) { intrudes = true; break; }
        }
        if (intrudes) break;
      }
      if (intrudes) continue;
      const tint = PALETTE[district];
      const b: Building = {
        x: cx, z: cz, hx, hz, h, yaw, district,
        r: tint[0] * (0.7 + rand() * 0.5),
        g: tint[1] * (0.7 + rand() * 0.5),
        b: tint[2] * (0.7 + rand() * 0.5),
      };
      buildings.push(b);
      colliders.insert({
        x: cx, z: cz, bot: -1, top: h,
        hx, hz, cs: Math.cos(yaw), sn: Math.sin(yaw),
        tag: `b${buildings.length}`,
      });
    }
  }
  return { buildings, colliders, seed };
}

/** prototype `iu`: small deterministic PRNG so the skyline is identical on every machine */
function hashRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 1831565813) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ───────────────────────────────────────── road + world composed */

/** The slice of the circuit the world needs. Kept structural so the track module never
 *  imports the world module (and so a test can supply a stub track). */
export interface RoadLike {
  width: number;
  sample(x: number, z: number, probeY: number): GroundSample;
  progress(x: number, z: number): { t: number; dist: number };
  wallSample(x: number, z: number, y: number, radius: number): { depth: number; nx: number; nz: number };
}

export interface WorldSurface {
  ground(x: number, z: number, probeY: number): GroundSample;
  walls(x: number, z: number, y: number, radius: number): { depth: number; nx: number; nz: number };
  /** distance past the road edge; negative means still on the road */
  distRoad(x: number, z: number): number;
  /** how much clearance a building would need to avoid this point */
  clearance(x: number, z: number): number;
}

/**
 * The blend the car actually drives on: authored terrain outside the corridor, the road's own
 * surface inside it. It lives here rather than in main.ts so it can be asserted against the
 * real circuit — a driving game whose ground function is only exercised in a browser is a
 * driving game whose ground function is never tested.
 */
export function createWorldSurface(track: RoadLike, city: City, blend = 16, margin = 14): WorldSurface {
  const edge = track.width / 2;
  const hit: Hit = { depth: 0, nx: 0, nz: 0, hit: null };
  return {
    distRoad: (x, z) => track.progress(x, z).dist - edge,
    clearance: (x, z) => Math.max(0, edge + margin - track.progress(x, z).dist),
    ground(x, z, probeY) {
      const road = track.sample(x, z, probeY);
      const off = track.progress(x, z).dist - edge;
      if (off <= 0) return road;
      const t = smoothStep(0, blend, off);
      const kind = t < 0.5 ? road.surface.kind : surfaceAt(x, z, off);
      return {
        y: lerp(road.y, terrainHeight(x, z, off), t),
        wet: road.wet,
        surface: surfaceInfo(kind),
      };
    },
    walls(x, z, y, radius) {
      const a = track.wallSample(x, z, y, radius);
      const c = city.colliders.probe(x, z, y, radius, hit);
      return c.depth > a.depth ? { depth: c.depth, nx: c.nx, nz: c.nz } : a;
    },
  };
}

const smoothStep = (a: number, b: number, v: number) => sstep(a, b, v);
