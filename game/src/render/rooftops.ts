/**
 * Roof furniture, because a flat roof reads as a set and a cluttered one reads as a city.
 *
 * The brief names this stuff repeatedly: P1 is a penthouse with "stained white stucco, 2 wooden
 * tanks", P2 is a tall neighbour with a "tank + cooling unit on roof". Wooden tanks on legs are the
 * single most Midtown thing that happens on a roof — the film models them as an asset, and the game
 * drew nothing. So every roof with room gets up to two tanks and sometimes a cooling box.
 *
 * Sizes are real-world, not sourced: the brief says the tanks exist but never gives a dimension
 * (they are off-camera in the shot). Typical rooftop tanks are ~3 m across and ~3.4 m tall on a
 * short cradle, which is what these use. Colours ARE sourced, from `source/lib/mats/base.py woods()`
 * and `simple()` — see core/manhattan.ts.
 *
 * Pure module: it returns placements, and the renderer decides instancing. A tank poking through a
 * parapet or standing outside its own building is a geometry bug worth asserting about.
 */

export const TANK = {
  radius: 1.5,
  height: 3.4,
  /** the cradle the tank stands on, real-world-ish */
  legs: 1.1,
  /** inset from the parapet so a tank never overhangs the street */
  inset: 2.2,
  maxPerRoof: 2,
  /** a roof smaller than this gets nothing; tanks on a kiosk are a joke */
  minRoofSpan: 14,
  chance: 0.34,
} as const;

export const COOLING_BOX = { w: 2.6, h: 1.5, d: 2.2, chance: 0.45 } as const;

export interface RoofPlacement {
  /** offsets from the building centre */
  dx: number; dz: number;
  /** base height above the roofline (the cradle) */
  raise: number;
  kind: 'tank' | 'cooler';
  /** half-extents for the renderer to scale a unit primitive by */
  hx: number; hz: number; hy: number;
}

function hash01(n: number): number {
  let x = (n ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/**
 * What sits on a roof of half-extents `hx` x `hz`. `seed` should be stable per building so the same
 * city looks the same every boot.
 */
export function roofDetails(hx: number, hz: number, seed: number): RoofPlacement[] {
  const span = Math.min(hx, hz) * 2;
  if (span < TANK.minRoofSpan) return [];
  if (hash01(seed * 13 + 5) > TANK.chance) return [];

  const out: RoofPlacement[] = [];
  // Usable area is the roof minus the parapet inset, and a tank needs its own diameter of it.
  const ax = Math.max(0, hx - TANK.inset - TANK.radius);
  const az = Math.max(0, hz - TANK.inset - TANK.radius);
  if (ax === 0 && az === 0) return [];

  const count = 1 + (hash01(seed * 29 + 11) < 0.55 ? 1 : 0);   // P1: "2 wooden tanks"
  for (let i = 0; i < count && i < TANK.maxPerRoof; i++) {
    out.push({
      dx: (hash01(seed * 37 + i * 17 + 3) * 2 - 1) * ax,
      dz: (hash01(seed * 41 + i * 23 + 7) * 2 - 1) * az,
      raise: TANK.legs,
      kind: 'tank',
      hx: TANK.radius, hz: TANK.radius, hy: TANK.height,
    });
  }
  if (hash01(seed * 53 + 19) < COOLING_BOX.chance && ax + TANK.radius > COOLING_BOX.w) {
    out.push({
      dx: (hash01(seed * 59 + 23) * 2 - 1) * ax,
      dz: (hash01(seed * 61 + 31) * 2 - 1) * az,
      raise: 0,
      kind: 'cooler',
      hx: COOLING_BOX.w / 2, hz: COOLING_BOX.d / 2, hy: COOLING_BOX.h / 2,
    });
  }
  return out;
}
