/**
 * Graphics presets. Every option must actually change behaviour — a settings row that
 * cannot be observed is a bug, not a feature (RESEARCH.md §6). `custom` starts as a copy of
 * whichever tier the player chose, then every row is theirs to move.
 */

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra' | 'photo' | 'custom';

export interface QualityPreset {
  name: string;
  /** internal-resolution multiplier applied to the pixel ratio */
  renderScale: number;
  shadows: boolean;
  shadowMapSize: number;
  /** screen-space reflections on wet asphalt — the single biggest Carbon cue */
  ssr: boolean;
  bloom: boolean;
  bloomStrength: number;
  bloomThreshold: number;
  /** per-object velocity motion blur */
  motionBlur: boolean;
  motionSamples: number;
  chromatic: number;
  vignette: number;
  grain: number;
  exposure: number;
  /** volumetric headlight/neon shafts */
  /** Haze strength, 0 = clear air, 1 = authored night haze, >1 = thick. */
  volumetrics: number;
  /** rain/spray/spark particle ceiling */
  particleBudget: number;
  /** how many emissive street/neon lights may be real scene lights */
  maxDynamicLights: number;
  anisotropy: number;
  msaa: number;
  /** Photo Mode only: full path tracing. Never enabled while driving (RESEARCH.md §4). */
  pathTracing: boolean;
  lodBias: number;
}

const base: Omit<QualityPreset, 'name'> = {
  renderScale: 1, shadows: true, shadowMapSize: 1024, ssr: false,
  bloom: true, bloomStrength: 0.8, bloomThreshold: 0.72,
  motionBlur: true, motionSamples: 8, chromatic: 0.25, vignette: 0.5, grain: 0.05,
  exposure: 1.08, volumetrics: 1, particleBudget: 600, maxDynamicLights: 12,
  anisotropy: 4, msaa: 0, pathTracing: false, lodBias: 0,
};

const high: QualityPreset = {
  ...base, name: 'High', renderScale: 1, shadows: true, shadowMapSize: 2048, ssr: true,
  bloom: true, bloomStrength: 0.85, motionBlur: true, motionSamples: 8, chromatic: 0.28,
  grain: 0.05, volumetrics: 1, particleBudget: 900, maxDynamicLights: 20,
  anisotropy: 8, msaa: 4, lodBias: 0,
};

export const QualityPresets: Record<QualityTier, QualityPreset> = {
  low: {
    ...base, name: 'Low', renderScale: 0.7, shadows: false, ssr: false, bloom: false,
    motionBlur: false, motionSamples: 0, chromatic: 0, grain: 0.02, volumetrics: 0,
    particleBudget: 120, maxDynamicLights: 4, anisotropy: 2, msaa: 0, lodBias: 1.5,
  },
  medium: {
    ...base, name: 'Medium', renderScale: 0.85, shadows: true, shadowMapSize: 1024, ssr: false, volumetrics: 0.8,
    bloom: true, motionBlur: true, motionSamples: 4, chromatic: 0.15, grain: 0.03,
    particleBudget: 350, maxDynamicLights: 8, anisotropy: 4, msaa: 0, lodBias: 0.8,
  },
  high,
  ultra: {
    ...base, name: 'Ultra', volumetrics: 1.15, renderScale: 1.25, shadows: true, shadowMapSize: 4096, ssr: true,
    bloom: true, bloomStrength: 0.9, motionBlur: true, motionSamples: 12, chromatic: 0.32,
    grain: 0.05, particleBudget: 1800, maxDynamicLights: 36,
    anisotropy: 16, msaa: 8, lodBias: -0.4,
  },
  /** Photo Mode: offline-ish budget, path traced. Not reachable while driving. */
  photo: {
    ...base, name: 'Photo Mode', volumetrics: 1.2, renderScale: 1.5, shadows: true, shadowMapSize: 4096, ssr: true,
    bloom: true, bloomStrength: 1.0, motionBlur: false, motionSamples: 0, chromatic: 0.2,
    grain: 0.03, particleBudget: 3000, maxDynamicLights: 64,
    anisotropy: 16, msaa: 8, pathTracing: true, lodBias: -1,
  },
  /** starts identical to High; the player owns every row from there */
  /** starts byte-identical to High; the player owns every row from there */
  custom: { ...high, name: 'Custom' },
};

export const TIERS: QualityTier[] = ['low', 'medium', 'high', 'ultra', 'photo', 'custom'];

/** Rows the settings screen exposes. `key` must exist on QualityPreset and be read by the renderer. */
export interface SettingRow {
  key: keyof QualityPreset;
  label: string;
  kind: 'toggle' | 'slider' | 'choice';
  min?: number;
  max?: number;
  step?: number;
  /** for kind:'choice' — must be the same type as the field (number) */
  options?: number[];
  /** what the player will actually notice when they move it */
  hint: string;
  /** false = documented as an approximation, not native (RESEARCH.md §4 honesty rule) */
  native: boolean;
  note?: string;
}

export const SETTING_ROWS: SettingRow[] = [
  { key: 'renderScale', label: 'Resolution Scale', kind: 'slider', min: 0.5, max: 1.5, step: 0.05, hint: 'Sharpness vs. framerate. The biggest single lever.', native: true },
  { key: 'shadows', label: 'Dynamic Shadows', kind: 'toggle', hint: 'Lamp-lit shadows from the moon key and headlamps.', native: true },
  { key: 'shadowMapSize', label: 'Shadow Resolution', kind: 'choice', options: [512, 1024, 2048, 4096], hint: 'Crisper shadow edges, more VRAM.', native: true },
  { key: 'ssr', label: 'Screen-Space Reflections', kind: 'toggle', hint: 'Neon and headlights in the wet road. The Carbon look.', native: false, note: 'Approximated: screen-space only, so reflections pop out at screen edges. Path-traced in Photo Mode.' },
  { key: 'bloom', label: 'Bloom', kind: 'toggle', hint: 'How far the neon bleeds.', native: true },
  { key: 'bloomStrength', label: 'Bloom Intensity', kind: 'slider', min: 0, max: 2, step: 0.05, hint: 'Glow amount on emissive only.', native: true },
  { key: 'bloomThreshold', label: 'Bloom Threshold', kind: 'slider', min: 0, max: 1.5, step: 0.05, hint: 'Raises the bar for what glows.', native: true },
  { key: 'motionBlur', label: 'Motion Blur', kind: 'toggle', hint: 'Per-object blur from velocity vectors. Big speed cue.', native: true },
  { key: 'motionSamples', label: 'Blur Quality', kind: 'slider', min: 2, max: 16, step: 1, hint: 'Smoother streaks, more samples per pixel.', native: true },
  { key: 'volumetrics', label: 'Volumetric Fog', kind: 'slider', min: 0, max: 1.5, step: 0.05, hint: 'Night haze that thickens with distance and weather; also scales the scene fog.', native: false, note: 'Approximated: distance-based haze over Three\'s analytic exponential fog, depth-tested against the scene. Not a ray-marched volume.' },
  { key: 'chromatic', label: 'Chromatic Aberration', kind: 'slider', min: 0, max: 1, step: 0.05, hint: 'Colour fringing at the frame edge.', native: true },
  { key: 'vignette', label: 'Vignette', kind: 'slider', min: 0, max: 1, step: 0.05, hint: 'Tunnel darkening; also reads as speed.', native: true },
  { key: 'grain', label: 'Film Grain', kind: 'slider', min: 0, max: 0.2, step: 0.01, hint: 'Night-film texture over the frame.', native: true },
  { key: 'exposure', label: 'Exposure', kind: 'slider', min: 0.5, max: 2, step: 0.05, hint: 'Overall brightness of the grade.', native: true },
  { key: 'particleBudget', label: 'Weather Particles', kind: 'slider', min: 50, max: 3000, step: 50, hint: 'Rain, spray and sparks. Storm needs headroom.', native: true },
  { key: 'maxDynamicLights', label: 'Dynamic Lights', kind: 'slider', min: 2, max: 64, step: 2, hint: 'How many neon signs are real lights vs. flat emissive.', native: true },
  { key: 'anisotropy', label: 'Anisotropic Filtering', kind: 'choice', options: [2, 4, 8, 16], hint: 'Road texture clarity at a grazing angle.', native: true },
  { key: 'msaa', label: 'Anti-Aliasing (MSAA)', kind: 'choice', options: [0, 4], hint: 'Fence and wire edge crawling.', native: true,
    note: 'The WebGPU backend supports only 4 samples, and the count is fixed when the render target is created — changes apply on reload.',
  },
  { key: 'lodBias', label: 'Detail Distance', kind: 'slider', min: -1, max: 2, step: 0.5, hint: 'How far out buildings keep their full mesh.', native: true },
  {
    key: 'pathTracing',
    label: 'Stochastic Reflections',
    kind: 'toggle',
    hint: 'Photo Mode only: switches screen-space reflections from the blurred mirror trace to stochastic GGX sampling.',
    native: false,
    // Honest label. A full path tracer is NOT implemented in this build, so this row must not
    // be called one — see PROGRESS.md "Photo Mode". It is also unreachable while driving.
    note: 'Not a path tracer: this build has no path-traced GI. It selects the stochastic SSR sampler, the first stage of the planned Photo Mode pipeline. Path tracing cannot hold 60 fps while driving (RESEARCH.md §4), so it stays Photo Mode only.',
  },
];

export const clonePreset = (t: QualityTier): QualityPreset => ({ ...QualityPresets[t] });

/** Coerce a raw preset row into something the renderer can trust. */
export function sanitize(p: QualityPreset): QualityPreset {
  const c = { ...p };
  c.renderScale = Math.min(2, Math.max(0.4, c.renderScale));
  c.motionSamples = Math.round(Math.min(24, Math.max(0, c.motionSamples)));
  c.particleBudget = Math.round(Math.min(4000, Math.max(0, c.particleBudget)));
  c.maxDynamicLights = Math.round(Math.min(64, Math.max(0, c.maxDynamicLights)));
  c.shadowMapSize = Math.min(4096, Math.max(256, c.shadowMapSize));
  c.anisotropy = Math.min(16, Math.max(1, c.anisotropy));
  c.msaa = [0, 2, 4, 8].includes(c.msaa) ? c.msaa : 0;
  c.volumetrics = Math.min(2, Math.max(0, c.volumetrics));
  c.lodBias = Math.min(3, Math.max(-1, c.lodBias));
  c.bloomStrength = Math.min(3, Math.max(0, c.bloomStrength));
  c.chromatic = Math.min(0.6, Math.max(0, c.chromatic));
  c.grain = Math.min(0.4, Math.max(0, c.grain));
  c.vignette = Math.min(1, Math.max(0, c.vignette));
  c.exposure = Math.min(2, Math.max(0.4, c.exposure));
  c.bloomThreshold = Math.min(0.95, Math.max(0.2, c.bloomThreshold));   // raised floor: a 0 threshold blooms the whole frame
  // Path tracing is Photo Mode only: it cannot hold 60 fps while driving (RESEARCH.md §4),
  // so the renderer treats it as unreachable outside the photo tier regardless of what a
  // saved config says.
  if (c.pathTracing && c.name !== 'Photo Mode') c.pathTracing = false;
  return c;
}
