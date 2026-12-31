export type CarId =
  | 'vesper'
  | 'vane'
  | 'aeris'
  | 'noctis'
  | 'sola'
  | 'lumen'
  | 'strata'
  | 'forma'
  | 'regalia'
  | 'tidewater'
  | 'tamarack';

export interface DriveInput {
  throttle: number;
  brake: number;
  handbrake: number;
  steer: number;
  boost: boolean;
  timeCut: boolean;
  /** active-aero / airbrake request, -1..1 (optional: most inputs leave it alone) */
  wing?: number;
}

export const idleInput = (): DriveInput => ({
  throttle: 0,
  brake: 0,
  handbrake: 0,
  steer: 0,
  boost: false,
  timeCut: false,
  wing: 0,
});

export type SurfaceKind = 'road' | 'dirt' | 'salt' | 'sand' | 'rock' | 'kerb' | 'grass' | 'pave' | 'grid';

export interface SurfaceInfo {
  kind: SurfaceKind;
  /** grip multiplier */
  grip: number;
  /** rolling drag coefficient */
  drag: number;
  /** vertical roughness feeding the suspension + audio */
  rumble: number;
}

export interface GroundSample {
  y: number;
  surface: SurfaceInfo;
  /** wetness 0..1, drives grip loss + reflections */
  wet: number;
}

export interface GameState {
  time: number;
  frame: number;
  fps: number;
}
