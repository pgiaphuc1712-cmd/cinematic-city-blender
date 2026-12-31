/**
 * The film's material library, as the browser can use it.
 *
 * `source/lib/mats/*.py` builds ~60 Blender node materials for Midtown. When the exported city GLBs
 * (`tools/export_manhattan.py`) arrive in the browser, they arrive with those material NAMES attached —
 * `metal_galv`, `brick_loft`, `trim_cream` — but not their shaders, because a night-time WebGPU renderer
 * cannot run a procedural grime/streak/rust node graph, and neither can it afford one material per
 * surface on a 45 k-triangle instanced block.
 *
 * So this table collapses each named material to what actually survives the trip: one albedo, one
 * roughness, and a lane that says how it should be drawn. Colours are the literals in the Python, read
 * in sRGB space (the same convention `manhattan.ts` uses) — and `test/materials.spec.ts` parses them
 * back out of `source/lib/mats/` so a row here cannot silently drift from the material it names.
 *
 * PROVENANCE per row: SOURCED = copied from a literal in the Python; DERIVED = computed from sourced
 * literals (a tint multiply, a ramp stop); OURS = a judgement call, usually about which stop of a ramp
 * to show at night.
 */

/** How a surface is drawn. `pane` surfaces are pulled out of the body mesh and given to the lit mesh. */
export type MaterialLane = 'body' | 'pane' | 'void' | 'sign';

export interface CityMaterial {
  /** sRGB albedo as authored in the Python (0..1). */
  rgb: readonly [number, number, number];
  rough: number;
  lane: MaterialLane;
  from: string;
}

/** brick_tan's ramp mid-stop, the tone the game already uses for step-tier facades. SOURCED. */
const BRICK_TAN_MID: [number, number, number] = [0.31, 0.168, 0.076];
/** brick_brown's ramp mid-stop. SOURCED. */
const BRICK_BROWN_MID: [number, number, number] = [0.17, 0.1, 0.066];

/**
 * `tinted()` in signs.py puts a ShaderNodeMix MULTIPLY in front of a base material, so `brick_loft` is
 * literally brick_tan times a constant — the film's own pale tan-brown. DERIVED from two sourced rows.
 */
const multiply = (
  base: readonly [number, number, number], mul: readonly [number, number, number],
): [number, number, number] => [base[0] * mul[0], base[1] * mul[1], base[2] * mul[2]];

export const CITY_MATERIALS: Record<string, CityMaterial> = {
  // ---- masonry ---------------------------------------------------------------- SOURCED: base.py BRICKS (158), limestone/terracotta (185)
  brick_tan: { rgb: BRICK_TAN_MID, rough: 0.84, lane: 'body', from: 'base.py BRICKS' },
  brick_brown: { rgb: BRICK_BROWN_MID, rough: 0.84, lane: 'body', from: 'base.py BRICKS' },
  brick_red: { rgb: [0.255, 0.092, 0.058], rough: 0.84, lane: 'body', from: 'base.py BRICKS' },
  brick_grey: { rgb: [0.22, 0.21, 0.198], rough: 0.84, lane: 'body', from: 'base.py BRICKS' },
  brick_loft: { rgb: multiply(BRICK_TAN_MID, [0.95, 1.1, 1.5]), rough: 0.84, lane: 'body', from: 'signs.py reg(tinted)' },
  brick_loft_dark: { rgb: multiply(BRICK_BROWN_MID, [1.25, 1.28, 1.38]), rough: 0.84, lane: 'body', from: 'signs.py reg(tinted)' },
  limestone: { rgb: [0.33, 0.3, 0.255], rough: 0.72, lane: 'body', from: 'base.py LIMESTONE' },
  terracotta: { rgb: [0.36, 0.14, 0.075], rough: 0.5, lane: 'body', from: 'base.py TERRACOTTA' },
  // ---- concrete / render ------------------------------------------------------- SOURCED: base.py concretes (193), signs.py stucco regs
  concrete_clean: { rgb: [0.42, 0.41, 0.385], rough: 0.9, lane: 'body', from: 'base.py concretes' },
  concrete_dirty: { rgb: [0.3, 0.29, 0.27], rough: 0.94, lane: 'body', from: 'base.py concretes' },
  concrete_fin: { rgb: [0.36, 0.35, 0.33], rough: 0.88, lane: 'body', from: 'base.py concretes' },
  curb_stone: { rgb: [0.34, 0.335, 0.315], rough: 0.92, lane: 'body', from: 'base.py concretes' },
  paint_ochre: { rgb: [0.54, 0.315, 0.15], rough: 0.82, lane: 'body', from: 'signs.py reg(stucco)' },
  paint_cream: { rgb: [0.78, 0.755, 0.7], rough: 0.82, lane: 'body', from: 'signs.py reg(stucco)' },
  paint_blue: { rgb: [0.03, 0.105, 0.33], rough: 0.38, lane: 'body', from: 'base.py PAINTS' },
  paint_red: { rgb: [0.42, 0.03, 0.022], rough: 0.38, lane: 'body', from: 'base.py PAINTS' },
  paint_yellow: { rgb: [0.62, 0.36, 0.028], rough: 0.4, lane: 'body', from: 'base.py PAINTS' },
  trim_cream: { rgb: [0.66, 0.55, 0.4], rough: 0.82, lane: 'body', from: 'signs.py reg(stucco)' },
  stucco_cream: { rgb: [0.7, 0.63, 0.5], rough: 0.82, lane: 'body', from: 'base.py stuccos (205)' },
  stucco_grey: { rgb: [0.55, 0.55, 0.53], rough: 0.82, lane: 'body', from: 'base.py stuccos (205)' },
  stucco_white_dirty: { rgb: [0.68, 0.67, 0.64], rough: 0.85, lane: 'body', from: 'base.py stuccos (205)' },
  // ---- metals ------------------------------------------------------------------ SOURCED: base.py PAINTS (262), zinc() ramps (253)
  metal_white: { rgb: [0.55, 0.54, 0.51], rough: 0.42, lane: 'body', from: 'base.py PAINTS' },
  metal_grey: { rgb: [0.175, 0.182, 0.187], rough: 0.45, lane: 'body', from: 'base.py PAINTS' },
  metal_dark: { rgb: [0.062, 0.064, 0.067], rough: 0.42, lane: 'body', from: 'base.py PAINTS' },
  metal_black: { rgb: [0.017, 0.017, 0.018], rough: 0.38, lane: 'body', from: 'base.py PAINTS' },
  metal_green: { rgb: [0.085, 0.155, 0.118], rough: 0.48, lane: 'body', from: 'base.py PAINTS' },
  metal_louvre_dark: { rgb: [0.06, 0.054, 0.047], rough: 0.46, lane: 'body', from: 'base.py PAINTS' },
  // zinc() ramps each name through three stops; the mid stop is what a facade reads from the street.
  metal_galv: { rgb: [0.375, 0.388, 0.4], rough: 0.44, lane: 'body', from: 'base.py zinc() ramp' },
  metal_galv_dirty: { rgb: [0.245, 0.248, 0.248], rough: 0.55, lane: 'body', from: 'base.py zinc() ramp' },
  metal_alu: { rgb: [0.46, 0.465, 0.47], rough: 0.35, lane: 'body', from: 'base.py zinc() ramp' },
  metal_rust: { rgb: [0.17, 0.066, 0.026], rough: 0.7, lane: 'body', from: 'base.py RUST' },
  metal_rust_dark: { rgb: [0.115, 0.045, 0.02], rough: 0.75, lane: 'body', from: 'base.py RUST x zinc dirt' },
  // ---- tower ------------------------------------------------------------------- SOURCED: mats/tower.py tower_metal table (137)
  tower_metal: { rgb: [0.1, 0.11, 0.128], rough: 0.4, lane: 'body', from: 'tower.py tower_metal' },
  tower_metal_light: { rgb: [0.2, 0.203, 0.205], rough: 0.4, lane: 'body', from: 'tower.py tower_metal' },
  tower_metal_dark: { rgb: [0.085, 0.084, 0.083], rough: 0.4, lane: 'body', from: 'tower.py tower_metal' },
  tower_concrete: { rgb: [0.28, 0.275, 0.265], rough: 0.85, lane: 'body', from: 'tower.py tower_concrete' },
  tower_rail: { rgb: [0.14, 0.145, 0.15], rough: 0.45, lane: 'body', from: 'tower.py metals' },
  tower_chrome: { rgb: [0.6, 0.62, 0.65], rough: 0.18, lane: 'body', from: 'tower.py metals' },
  // ---- roof --------------------------------------------------------------------- SOURCED: base.py roofs (225), woods (290), simple (299)
  roof_silver: { rgb: [0.34, 0.35, 0.35], rough: 0.55, lane: 'body', from: 'base.py roofs (225)' },
  roof_tar: { rgb: [0.045, 0.044, 0.045], rough: 0.75, lane: 'body', from: 'base.py roofs (225)' },
  roof_membrane_grey: { rgb: [0.24, 0.245, 0.245], rough: 0.7, lane: 'body', from: 'base.py roofs (225)' },
  gravel_pale: { rgb: [0.4, 0.36, 0.31], rough: 0.9, lane: 'body', from: 'signs.py gravel_pale ramp' },
  roof_gravel: { rgb: [0.185, 0.176, 0.16], rough: 0.88, lane: 'body', from: 'base.py gravels() ramp' },
  soil: { rgb: [0.052, 0.035, 0.023], rough: 0.95, lane: 'body', from: 'base.py gravels() ramp' },
  wood_tank: { rgb: [0.235, 0.162, 0.1], rough: 0.8, lane: 'body', from: 'base.py woods() ramp' },
  wood_tank_roof: { rgb: [0.165, 0.112, 0.071], rough: 0.8, lane: 'body', from: 'base.py woods() ramp' },
  wood_plank: { rgb: [0.15, 0.124, 0.096], rough: 0.85, lane: 'body', from: 'base.py woods() ramp' },
  rubber_black: { rgb: [0.018, 0.018, 0.019], rough: 0.62, lane: 'body', from: 'base.py simple()' },
  plastic_white: { rgb: [0.7, 0.7, 0.68], rough: 0.36, lane: 'body', from: 'base.py simple()' },
  // ---- roof kit ----------------------------------------------------------------- SOURCED: mats/kit_roof.py tarps, insul
  kit_tarp_blue: { rgb: [0.016, 0.062, 0.17], rough: 0.6, lane: 'body', from: 'kit_roof.py tarp_blue' },
  kit_tarp_green: { rgb: [0.03, 0.1, 0.06], rough: 0.6, lane: 'body', from: 'kit_roof.py tarp_green' },
  kit_tarp_grey: { rgb: [0.3, 0.3, 0.29], rough: 0.6, lane: 'body', from: 'kit_roof.py tarp_grey' },
  kit_insul: { rgb: [0.55, 0.53, 0.48], rough: 0.7, lane: 'body', from: 'kit_roof.py insul' },
  kit_board: { rgb: [0.24, 0.19, 0.13], rough: 0.85, lane: 'body', from: 'kit_roof.py (plywood)' },
  kit_cedar: { rgb: [0.2, 0.115, 0.075], rough: 0.8, lane: 'body', from: 'kit_roof.py cedar shake' },
  kit_cedar_roof: { rgb: [0.16, 0.095, 0.065], rough: 0.82, lane: 'body', from: 'kit_roof.py cedar shake' },
  kit_puddle: { rgb: [0.06, 0.065, 0.07], rough: 0.12, lane: 'body', from: 'kit_roof.py puddle' },
  kit_stain: { rgb: [0.11, 0.1, 0.09], rough: 0.8, lane: 'body', from: 'kit_roof.py stain' },
  kit_cardboard: { rgb: [0.28, 0.2, 0.12], rough: 0.88, lane: 'body', from: 'kit_roof.py (cardboard)' },
  // ---- shopfronts --------------------------------------------------------------- SOURCED: signs.py shop_* / awning_* / navy_panel
  shop_floor: { rgb: [0.5, 0.47, 0.42], rough: 0.28, lane: 'body', from: 'signs.py shop_floor ramp' },
  shop_wall: { rgb: [0.58, 0.31, 0.18], rough: 0.6, lane: 'body', from: 'signs.py shop_wall ramp' },
  shop_goods: { rgb: [0.231, 0.154, 0.139], rough: 0.5, lane: 'body', from: 'signs.py HSV (.55,.10,.08) S.42 V.42' },
  awning_red: { rgb: [0.15, 0.02, 0.02], rough: 0.75, lane: 'body', from: 'signs.py awning_red' },
  awning_green: { rgb: [0.03, 0.14, 0.07], rough: 0.75, lane: 'body', from: 'signs.py awning_green' },
  awning_stripe: { rgb: [0.38, 0.36, 0.32], rough: 0.75, lane: 'body', from: 'signs.py awning_stripe' },
  navy_panel: { rgb: [0.01, 0.012, 0.05], rough: 0.38, lane: 'body', from: 'signs.py navy_panel' },
  loft_sash: { rgb: [0.1, 0.085, 0.07], rough: 0.6, lane: 'body', from: 'signs.py reg(stucco)' },
  blind_tan: { rgb: [0.15, 0.118, 0.086], rough: 0.22, lane: 'pane', from: 'signs.py blind_tan' },
  // ---- glazed / void ------------------------------------------------------------ SOURCED: base.py glass (326), interior_dark (350)
  glass_window: { rgb: [0.12, 0.15, 0.18], rough: 0.12, lane: 'pane', from: 'base.py glass (326)' },
  glass_tower: { rgb: [0.1, 0.13, 0.16], rough: 0.1, lane: 'pane', from: 'base.py glass (326)' },
  glass_curtain: { rgb: [0.09, 0.12, 0.15], rough: 0.1, lane: 'pane', from: 'base.py glass (326)' },
  glass_skylight: { rgb: [0.16, 0.2, 0.23], rough: 0.15, lane: 'pane', from: 'base.py glass_skylight (346)' },
  frosted_rib: { rgb: [0.66, 0.72, 0.75], rough: 0.14, lane: 'pane', from: 'signs.py frosted_rib ramp' },
  shop_glass: { rgb: [0.72, 0.78, 0.78], rough: 0.03, lane: 'pane', from: 'signs.py shop_glass' },
  tower_spandrel: { rgb: [0.075, 0.085, 0.1], rough: 0.25, lane: 'pane', from: 'tower.py tower_spandrel' },
  shop_warm: { rgb: [0.9, 0.72, 0.45], rough: 0.3, lane: 'pane', from: 'signs.py shop_cool sibling' },
  shop_cool: { rgb: [0.9, 0.9, 0.9], rough: 0.5, lane: 'pane', from: 'signs.py m4() (.9,.9,.9)' },
  interior_dark: { rgb: [0.012, 0.012, 0.014], rough: 0.6, lane: 'void', from: 'base.py interior_dark (350)' },
  // ---- printed ads: these ARE light sources at night ----------------------------- SOURCED: signs.py print_*
  print_shops: { rgb: [0.5, 0.48, 0.45], rough: 0.5, lane: 'sign', from: 'signs.py print_*' },
  print_double_ad: { rgb: [0.5, 0.48, 0.45], rough: 0.5, lane: 'sign', from: 'signs.py print_*' },
  print_triple_ad: { rgb: [0.5, 0.48, 0.45], rough: 0.5, lane: 'sign', from: 'signs.py print_*' },
  print_wrap_ad: { rgb: [0.5, 0.48, 0.45], rough: 0.5, lane: 'sign', from: 'signs.py print_*' },
  print_superdrip_fascia: { rgb: [0.55, 0.5, 0.44], rough: 0.5, lane: 'sign', from: 'signs.py print_*' },
  box_marquee: { rgb: [0.5, 0.5, 0.48], rough: 0.4, lane: 'sign', from: 'signs.py box_*' },
  box_red_sign: { rgb: [0.42, 0.03, 0.022], rough: 0.4, lane: 'sign', from: 'base.py paint_red' },
  box_vr: { rgb: [0.1, 0.06, 0.3], rough: 0.4, lane: 'sign', from: 'signs.py box_*' },
  box_blade: { rgb: [0.35, 0.34, 0.32], rough: 0.45, lane: 'sign', from: 'signs.py box_*' },
  box_finance_blue: { rgb: [0.03, 0.105, 0.33], rough: 0.4, lane: 'sign', from: 'base.py paint_blue' },
  led_kiosk: { rgb: [0.06, 0.5, 0.75], rough: 0.3, lane: 'sign', from: 'signs.py led_*' },
  led_ticker2: { rgb: [0.9, 0.35, 0.1], rough: 0.3, lane: 'sign', from: 'signs.py led_*' },
  letter_side: { rgb: [0.8, 0.1, 0.08], rough: 0.35, lane: 'sign', from: 'signs.py letter_*' },
  letter_white: { rgb: [0.85, 0.86, 0.88], rough: 0.3, lane: 'sign', from: 'signs.py letter_*' },
};

/** Strip Blender's de-duplication suffix: `metal_galv.001` and `metal_galv.002` are the same material. */
export function baseMaterialName(name: string): string {
  return name.replace(/\.0*\d+$/, '');
}

/** Everything the game draws a building with, keyed by material lane. */
export interface MaterialLanes {
  body: string[];
  pane: string[];
  void: string[];
  sign: string[];
  missing: string[];
}

/**
 * Sort a GLB's material list into draw lanes and report anything unnamed, so a new export cannot quietly
 * introduce surfaces the game has no colour for. `laneOf` is the single place that decides it.
 */
export function laneMaterials(names: readonly string[]): MaterialLanes {
  const out: MaterialLanes = { body: [], pane: [], void: [], sign: [], missing: [] };
  for (const raw of names) {
    const name = baseMaterialName(raw);
    const lane = CITY_MATERIALS[name]?.lane ?? guessLane(name);
    if (!CITY_MATERIALS[name]) out.missing.push(raw);
    out[lane].push(raw);
  }
  return out;
}

/**
 * Prefix fallbacks for materials nobody has seen yet, so a missing entry costs a colour and not a crash.
 * OURS, but deliberately narrow: only families the library already uses.
 */
export function guessLane(name: string): MaterialLane {
  if (name.startsWith('glass') || name.endsWith('_glass') || name === 'blind_tan') return 'pane';
  if (name.startsWith('print_') || name.startsWith('led_') || name.startsWith('letter_')
    || name.startsWith('box_')) return 'sign';
  if (name === 'interior_dark' || name.startsWith('soot')) return 'void';
  return 'body';
}

/** Albedo for a GLB material name. Unknown names fall back to weathered concrete, not to white. */
export function cityMaterialColour(name: string): [number, number, number] {
  const hit = CITY_MATERIALS[baseMaterialName(name)];
  if (hit) return [hit.rgb[0], hit.rgb[1], hit.rgb[2]];
  const guessed = guessLane(baseMaterialName(name));
  if (guessed === 'pane') return [0.12, 0.15, 0.18];
  if (guessed === 'sign') return [0.4, 0.4, 0.4];
  return [0.3, 0.29, 0.27];
}

/**
 * What a lit window costs, in the game's own words: the strip's warm colour is reused so real geometry
 * and procedural geometry light up with the same lamps. SOURCED-ish (see windows.ts `warm`).
 */
export const LIT_PANE: readonly [number, number, number] = [1, 0.74, 0.46];
/** ...and an unlit one, which is a night window: cold sky reflected, faintly interior. OURS. */
export const DARK_PANE: readonly [number, number, number] = [0.035, 0.045, 0.062];
/** A sign panel at night is emissive by definition; this is the gain applied on top of its albedo. OURS. */
export const SIGN_GAIN = 2.4;
