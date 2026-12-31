/**
 * Weather states. Eight, per the brief. Each one drives four things at once so it is felt
 * rather than merely seen: grip, wetness (reflection + audio bed), the grade uniforms, and
 * the fog/sky colour. The coupling is the point — RESEARCH.md §2 took the per-cell dynamic
 * weather idea from Underground 2, where a rain cell changed the car under you.
 */

import type { SurfaceKind } from '../core/types.ts';

export type WeatherId =
  | 'clear' | 'overcast' | 'drizzle' | 'nightRain' | 'downpour' | 'storm' | 'fog' | 'blizzard';

export interface WeatherState {
  id: WeatherId;
  label: string;
  /** whole-grid grip multiplier, applied on top of per-car `grip` */
  gripMul: number;
  /** 0..1 road wetness: reflections, sheen, spray particles */
  wetness: number;
  /** sky colour, linear */
  sky: [number, number, number];
  fog: [number, number, number];
  fogDensity: number;
  /** grade: storm darkening and blizzard wash */
  dim: number;
  white: number;
  /** moon/ambient multiplier */
  lightMul: number;
  /** rain particle intensity 0..1 */
  rain: number;
  /** wind vector, world XZ, m/s — pushes the car and bends the rain */
  wind: [number, number];
  /** audio bed levels */
  audio: { rain: number; wind: number; thunder: boolean };
  /** surface the verges become, so a blizzard changes what grass means */
  verge: SurfaceKind;
  hint: string;
}

const S = (id: WeatherId, o: Omit<WeatherState, 'id'>): WeatherState => ({ id, ...o });

export const WEATHER: Record<WeatherId, WeatherState> = {
  clear: S('clear', {
    label: 'Clear Night', gripMul: 1, wetness: 0.05,
    sky: [0.006, 0.010, 0.022], fog: [0.024, 0.032, 0.055], fogDensity: 0.0022,
    dim: 0, white: 0, lightMul: 1.15, rain: 0, wind: [0, 0],
    audio: { rain: 0, wind: 0.1, thunder: false }, verge: 'grass',
    hint: 'Maximum grip. Neon reflects least — the driest, hardest-looking surface.',
  }),
  overcast: S('overcast', {
    label: 'Overcast', gripMul: 0.98, wetness: 0.22,
    sky: [0.012, 0.016, 0.028], fog: [0.040, 0.050, 0.070], fogDensity: 0.0032,
    dim: 0.12, white: 0, lightMul: 0.9, rain: 0, wind: [1.5, 0.4],
    audio: { rain: 0.05, wind: 0.2, thunder: false }, verge: 'grass',
    hint: 'Flattened light and slightly less bite. The safe weather.',
  }),
  drizzle: S('drizzle', {
    label: 'Drizzle', gripMul: 0.93, wetness: 0.5,
    sky: [0.010, 0.014, 0.026], fog: [0.036, 0.048, 0.072], fogDensity: 0.0042,
    dim: 0.2, white: 0, lightMul: 0.8, rain: 0.25, wind: [2.2, 1.1],
    audio: { rain: 0.35, wind: 0.24, thunder: false }, verge: 'grass',
    hint: 'The road starts to mirror. Slip angle arrives later and faster.',
  }),
  nightRain: S('nightRain', {
    label: 'Night Rain', gripMul: 0.86, wetness: 0.8,
    sky: [0.008, 0.012, 0.024], fog: [0.030, 0.044, 0.070], fogDensity: 0.0052,
    dim: 0.28, white: 0, lightMul: 0.72, rain: 0.6, wind: [3.0, 1.6],
    audio: { rain: 0.6, wind: 0.3, thunder: false }, verge: 'grass',
    hint: 'The signature condition: full reflections, real understeer, spray off everyone.',
  }),
  downpour: S('downpour', {
    label: 'Downpour', gripMul: 0.78, wetness: 1,
    sky: [0.006, 0.010, 0.020], fog: [0.028, 0.040, 0.064], fogDensity: 0.0075,
    dim: 0.4, white: 0, lightMul: 0.6, rain: 0.9, wind: [4.4, 2.2],
    audio: { rain: 0.85, wind: 0.38, thunder: false }, verge: 'dirt',
    hint: 'Standing water. Grip falls away above speed and the vision clears nothing.',
  }),
  storm: S('storm', {
    label: 'Storm', gripMul: 0.72, wetness: 1,
    sky: [0.004, 0.006, 0.014], fog: [0.020, 0.028, 0.048], fogDensity: 0.0095,
    dim: 0.62, white: 0, lightMul: 0.45, rain: 1, wind: [7.5, 3.4],
    audio: { rain: 1, wind: 0.6, thunder: true }, verge: 'dirt',
    hint: 'Lightning strobes the frame, wind shoves the car across lanes. Braking early is the whole game.',
  }),
  fog: S('fog', {
    label: 'Dense Fog', gripMul: 0.9, wetness: 0.45,
    sky: [0.030, 0.036, 0.048], fog: [0.130, 0.150, 0.175], fogDensity: 0.026,
    dim: 0.1, white: 0.18, lightMul: 0.85, rain: 0.05, wind: [0.6, 0.3],
    audio: { rain: 0.08, wind: 0.16, thunder: false }, verge: 'grass',
    hint: 'Grip is fine; you simply cannot see the corner. Headlights bloom back at you.',
  }),
  blizzard: S('blizzard', {
    label: 'Blizzard', gripMul: 0.6, wetness: 0.7,
    sky: [0.070, 0.082, 0.105], fog: [0.280, 0.310, 0.360], fogDensity: 0.021,
    dim: 0.05, white: 0.72, lightMul: 1.1, rain: 0.55, wind: [9.0, 4.5],
    audio: { rain: 0.12, wind: 0.95, thunder: false }, verge: 'salt',
    hint: 'Coldest grip on the grid and the whitest frame. Snow, not water, on the road.',
  }),
};

export const WEATHER_IDS = Object.keys(WEATHER) as WeatherId[];

/**
 * Weather also changes what the car's own tyres feel, through the surface the verges become.
 * Kept separate from `gripMul` so a track surface can still be its own authorable thing.
 */
export function surfaceOverride(w: WeatherId, base: SurfaceKind): SurfaceKind {
  if (w === 'blizzard' && base === 'grass') return 'salt';
  if ((w === 'downpour' || w === 'storm') && base === 'dirt') return 'salt';
  return base;
}
