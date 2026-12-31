/**
 * Lit windows: the thing that turns a night skyline from prisms into a city.
 *
 * The repository already says this is the right trick — `source/assets/backdrop.py` gives a backdrop
 * window a lit interior with probability `P_LIT = .022`, and the previous code here put one glowing
 * cornice near each roof and called it a storey of windows. Both are honest for their own purpose:
 * the film is a DAYTIME shot (sun elevation 27 deg), so almost nobody's lights are on; a game set at
 * midnight is the opposite case, and a single rim per building reads as a halo, not as occupancy.
 *
 * So: a building gets a few LIT FLOORS, spaced at a real floor height, each drawn as a thin band of
 * window strip. The strip is generated as a plain RGBA buffer — a pure function, so how many windows
 * are lit and where can be asserted without a GPU or a canvas — and the floor placement is likewise
 * pure, so a band can never end up above the parapet or below the street wall.
 *
 * Band count is capped per building on purpose. Every floor of every building would be ~45,000
 * instances; five spread through the height reads the same from a moving car and costs 20× less.
 */

export interface WindowStripOptions {
  /** window cells across the strip */
  cells?: number;
  /** pixels per cell */
  cellPx?: number;
  /** strip height in px */
  rows?: number;
  /** fraction of cells that are lit */
  litFraction?: number;
  seed?: number;
  /** linear-ish emissive tint of a lit window */
  warm?: readonly [number, number, number];
}

export const WINDOW_DEFAULTS = {
  cells: 24, cellPx: 6, rows: 10, litFraction: 0.34, seed: 20261231,
  warm: [1.0, 0.74, 0.46] as readonly [number, number, number],
} as const;

/**
 * Real-world typical Midtown floor-to-floor: ~3.7 m for older loft and apartment stock. The brief
 * models window units per floor but never states the height, so this is real-world, not sourced.
 */
export const FLOOR_HEIGHT_M = 3.7;

/** How many lit floors a single building box gets, at most. */
export const MAX_LIT_FLOORS = 5;

// Murmur3's finalizer. The first version here was an LCG, and with the small integer inputs this
// module actually feeds it (`c * 7 + seed` for c = 0..23) it lit only 4 of 24 cells when asked for
// 34% — the strip came out patchy and the occupancy was simply wrong. Measured over 96 cells the
// finalizer lands within a couple of percent of the requested fraction for every seed tried.
/** murmur3's finalizer: cheap, and unlike an LCG it does not bias a 24-cell draw (see test/windows.spec.ts). */
export function hash01(n: number): number {
  let x = (n ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export interface WindowStrip {
  width: number;
  height: number;
  /** RGBA, 0..255 */
  data: Uint8Array;
  /** how many cells came out lit — exposed so a test can check the fraction, not just the bytes */
  litCells: number;
}

/**
 * A horizontal band of windows: lit cells bright, unlit cells a dark glassy value, with a mullion
 * gap at the top and bottom of each cell so the band has rhythm instead of being a stripe.
 */
export function windowStrip(opts: WindowStripOptions = {}): WindowStrip {
  const o = { ...WINDOW_DEFAULTS, ...opts };
  const width = Math.max(1, o.cells) * o.cellPx;
  const height = Math.max(3, o.rows);
  const data = new Uint8Array(width * height * 4);
  let litCells = 0;

  for (let c = 0; c < o.cells; c++) {
    // Two draws per cell: whether it is lit at all, and how warm it burns. Offices are not uniform.
    const lit = hash01(c * 7 + o.seed) < o.litFraction;
    const level = 0.45 + 0.55 * hash01(c * 31 + o.seed + 11);
    if (lit) litCells++;
    const [wr, wg, wb] = o.warm;
    for (let px = 0; px < o.cellPx; px++) {
      for (let y = 0; y < height; y++) {
        // a 1 px frame at each cell edge and a darker sill across the bottom third
        const mullion = px === 0 || px === o.cellPx - 1 || y === 0 || y === height - 1;
        const sill = y > height * 0.72;
        const i = ((y * width) + c * o.cellPx + px) * 4;
        if (!lit) {
          const v = mullion ? 6 : sill ? 10 : 16;
          data[i] = v * 0.8; data[i + 1] = v * 0.9; data[i + 2] = v * 1.25;
        } else {
          const k = mullion ? 0.16 : sill ? 0.35 : 1;
          data[i] = Math.min(255, wr * 255 * level * k);
          data[i + 1] = Math.min(255, wg * 255 * level * k);
          data[i + 2] = Math.min(255, wb * 255 * level * k);
        }
        data[i + 3] = 255;
      }
    }
  }
  return { width, height, data, litCells };
}

/**
 * Which heights on a building of height `h` get a lit floor.
 *
 * Floors are taken from the whole occupied range and then thinned to `max` so a 200 m tower still
 * shows five bands spread over its height rather than five bands bunched at the top. `from` is the
 * top of the tier below, which keeps lit floors out of the box a setback sits on.
 */
export function litFloors(
  h: number, from = 0, opts: { floorHeight?: number; max?: number; seed?: number } = {},
): number[] {
  const fh = opts.floorHeight ?? FLOOR_HEIGHT_M;
  const max = opts.max ?? MAX_LIT_FLOORS;
  const seed = opts.seed ?? 20261231;
  // A 10 m shed with five lit storeys is a lantern, not a building. Guarded here as well as in the
  // caller, so the maths cannot hand out nonsense to whoever asks it next.
  if (h < MIN_HEIGHT_FOR_WINDOWS) return [];
  if (h <= from + fh * 1.5) return [];
  const floors = Math.floor((h - from) / fh);
  if (floors <= 0) return [];

  const out: number[] = [];
  const stride = Math.max(1, Math.ceil(floors / max));
  const offset = Math.floor(hash01(seed + Math.round(h * 13)) * stride);
  for (let f = offset; f < floors && out.length < max; f += stride) {
    const y = from + (f + 0.5) * fh;
    // never a lit band poking through the parapet
    if (y > h - fh * 0.4) continue;
    out.push(y);
  }
  return out;
}

/**
 * Roughly how many buildings are worth lit floors at all: a 6 m kiosk with five glowing storeys is
 * a lantern, not a building.
 */
export const MIN_HEIGHT_FOR_WINDOWS = 14;

/** Fraction of the field's buildings that get windows, bounded so the instance budget is known. */
export function windowInstanceBudget(buildingCount: number, maxFloors = MAX_LIT_FLOORS): number {
  return buildingCount * maxFloors;
}
