/**
 * Which buildings get real Blender geometry, and how much they are stretched to get there.
 *
 * Pure numbers on purpose (no three, no GLB parsing): this is the part with judgement in it, and it is the
 * part that can be wrong in a way that only shows up as "the city looks like the same building 400 times".
 * The renderer just executes the plan.
 *
 * The constraint nobody mentions when you propose "load real buildings": the exported assets are *fixed
 * footprints*. `triple` is a 37.6 x 56.5 m corner block, `tower` is 51 x 112 m, `shopfront` is a 47 x 72 m
 * street wall. A generated lot is 6-76 m deep. So a real asset can only stand in for a building whose lot
 * it fits, and the only axis you may scale hard is height — squash a facade in X and the windows become
 * slots, stretch it in Y and the cornices turn into towers.
 */

/** The generator's own units: a candidate is described by half-extents and a height. */
export interface RealModelCandidate {
  /** index into `City.buildings` */
  bi: number;
  kind: string;
  hx: number;
  hz: number;
  h: number;
  /**
   * The asset this building is known to be, from the authored district map. When it is set the fit gates are
   * skipped: the parcel was measured from the same building the GLB came out of, so the only question left
   * is how much stretch the two sources disagree by.
   */
  asset?: string;
}

/** One exported asset, reduced to what placement needs (see `render/cityModels.ts`). */
export interface RealModelSpec {
  name: string;
  /** archetype kinds this asset is allowed to stand in for */
  roles: readonly string[];
  width: number;
  depth: number;
  height: number;
}

export interface RealModelPlacement {
  bi: number;
  /** index into the asset list */
  asset: number;
  /** scale factors to apply: sx/sz in plan, sy in height */
  sx: number;
  sy: number;
  sz: number;
  /**
   * True when the asset is turned a quarter turn, i.e. its depth runs along the lot's width. Midtown's
   * grid is axis-aligned and so are the film's blocks, so rotating is free — and it is what lets a
   * 37 x 55 m corner block sit on a 55 x 40 m lot without squashing either facade.
   */
  rot: boolean;
}

/** A building may not be crowded out of its lot: 10 % of the frontage stays as pavement. SOURCED-ish. */
export const FOOTPRINT_SLACK = 0.9;
/**
 * Plan distortion the eye forgives. Beyond ±35 % a window stops being a window; inside it, a 37 m block
 * dropped onto a 30 m lot still reads as that block. OURS.
 */
export const PLAN_SCALE_MIN = 0.75;
export const PLAN_SCALE_MAX = 1.35;
/**
 * Height latitude is wider, because a tower's shaft is repetitive by nature: 0.6x is a shortened block,
 * 1.9x is a tall one with extra storeys. The cornice and roof plant stretch with it, which is the honest
 * cost of instancing real geometry across a height range. OURS.
 */
export const HEIGHT_RATIO_MIN = 0.6;
export const HEIGHT_RATIO_MAX = 1.9;
/**
 * Bounds for a building the map names explicitly. Wider than the probabilistic ones on purpose: this asset
 * is not being substituted for a similar building, it IS the building, so a fit of 0.5..2.2 is a discrepancy
 * between two sources to reconcile rather than a wrong choice to reject. OURS.
 */
export const AUTHORED_PLAN_MIN = 0.5;
export const AUTHORED_PLAN_MAX = 2.2;
export const AUTHORED_HEIGHT_MIN = 0.5;
export const AUTHORED_HEIGHT_MAX = 2.2;
/** How many eligible buildings actually get real geometry; the rest stay procedural boxes. OURS. */
export const REAL_MODEL_SHARE = 0.55;
/** Instances per asset: the near-LOD budget, not a total. OURS. */
export const REAL_MODEL_MAX_PER_ASSET = 96;

/** hash01 without importing the render layer: this module must stay usable from tests and from node. */
function hash01i(n: number): number {
  let x = (n ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** Uniform plan scale that keeps the asset inside the lot, or null when even the minimum does not fit. */
export function planScaleFor(
  cand: { hx: number; hz: number }, asset: { width: number; depth: number },
  min = PLAN_SCALE_MIN, max = PLAN_SCALE_MAX,
): number | null {
  const room = Math.max(1e-3, FOOTPRINT_SLACK);
  const sx = (cand.hx * 2 * room) / asset.width;
  const sz = (cand.hz * 2 * room) / asset.depth;
  const s = Math.min(sx, sz);
  // The asset shrinks to fit, never grows past the lot; `PLAN_SCALE_MAX` only stops a tiny asset being
  // blown up to fill a whole avenue frontage.
  const clamped = Math.min(s, max);
  if (clamped < min) return null;
  return clamped;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Assign real assets to buildings.
 *
 * Deterministic: the same seed and the same city always produce the same plan, so the effect is stable
 * across culls (a building that swaps archetype every 250 ms is the failure mode this guards).
 */
export function selectRealModels(
  buildings: readonly RealModelCandidate[],
  assets: readonly RealModelSpec[],
  opts: { seed?: number; share?: number; maxPerAsset?: number } = {},
): RealModelPlacement[] {
  if (!buildings.length || !assets.length) return [];
  const seed = opts.seed ?? 0;
  const share = opts.share ?? REAL_MODEL_SHARE;
  const cap = opts.maxPerAsset ?? REAL_MODEL_MAX_PER_ASSET;
  const used = new Array(assets.length).fill(0);
  const out: RealModelPlacement[] = [];

  for (let i = 0; i < buildings.length; i++) {
    const cand = buildings[i];
    // Named by the map: place the asset it says, at whatever the two sources' disagreement works out to.
    // These are few (a couple of dozen) and they are the buildings the shot is actually about, so they
    // skip the roll and the per-asset cap.
    if (cand.asset) {
      const a = assets.findIndex((x) => x.name === cand.asset);
      if (a >= 0) {
        const asset = assets[a];
        const plan = planScaleFor(cand, asset, AUTHORED_PLAN_MIN, AUTHORED_PLAN_MAX);
        const sy = clamp(cand.h / asset.height, AUTHORED_HEIGHT_MIN, AUTHORED_HEIGHT_MAX);
        if (plan !== null) {
          used[a]++;
          out.push({ bi: cand.bi, asset: a, sx: plan, sy, sz: plan, rot: false });
          continue;
        }
      }
    }
    // Roll first, then look: taking the roll after choosing would bias towards whichever asset the loop
    // reaches first, and that asset would end up dominating the skyline.
    if (hash01i(i * 2654435761 + seed) >= share) continue;
    let best = -1;
    let bestPlan = 0;
    let bestY = 0;
    let bestRot = false;
    let bestGap = Infinity;
    for (let a = 0; a < assets.length; a++) {
      const asset = assets[a];
      if (used[a] >= cap) continue;
      if (!asset.roles.includes(cand.kind)) continue;
      const sy = cand.h / asset.height;
      if (sy < HEIGHT_RATIO_MIN || sy > HEIGHT_RATIO_MAX) continue;
      for (const rot of [false, true]) {
        const turned = rot ? { ...asset, width: asset.depth, depth: asset.width } : asset;
        const plan = planScaleFor(cand, turned);
        if (plan === null) continue;
        // Prefer the fit closest to 1: real proportions, minimal stretch. A quarter turn is not free
        // (the asset's entrance face moves), so the unrotated fit wins an exact tie.
        const gap = Math.abs(1 - plan) + Math.abs(1 - sy) * 0.35 + (rot ? 1e-6 : 0);
        if (gap < bestGap) { bestGap = gap; best = a; bestPlan = plan; bestY = sy; bestRot = rot; }
      }
    }
    if (best < 0) continue;
    used[best]++;
    // `cand.bi`, never `i`: the caller's buildings are grouped by lot before they get here, so the loop
    // index is a lot number and `bi` is a building number. Returning `i` made every placement point at
    // the wrong box — lot 1's asset was drawn on lot 0's setback tier.
    out.push({ bi: cand.bi, asset: best, sx: bestPlan, sy: bestY, sz: bestPlan, rot: bestRot });
  }
  return out;
}

/**
 * The distance beyond which a building reverts to its procedural shell. Real geometry is roughly 40x the
 * triangle count of a box, and past a few hundred metres a 45 k-triangle block and a 12-triangle block are
 * indistinguishable at night — this is the LOD switch, expressed as one number the caller can tune per
 * quality preset. OURS.
 */
export const REAL_MODEL_RADIUS_M = 460;
