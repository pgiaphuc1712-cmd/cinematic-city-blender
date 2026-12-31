/**
 * Camera views. Four driving views plus a Photo Mode orbit, per the brief.
 *
 * Chase-cam design rules applied from RESEARCH.md §2:
 *   • the chase camera is the widest-awareness view, so it is the default and the safest
 *   • reference geometry close to the car sells speed — the chase cam sits low enough that
 *     the barrier line and cat's-eyes whip past, and pulls BACK with speed
 *   • the FOV is a speed cue, not a setting; it is driven, not slid
 */

import { MathUtils, PerspectiveCamera, Vector3 } from 'three/webgpu';
import type { CarState } from '../core/physics.ts';

export type CameraView = 'chase' | 'close' | 'hood' | 'orbit' | 'cinematic';

export const CAMERA_VIEWS: Array<{ id: CameraView; label: string; hint: string }> = [
  { id: 'chase', label: 'Chase', hint: 'Widest view, reads speed best' },
  { id: 'close', label: 'Close Chase', hint: 'Tighter, sees the front axle' },
  { id: 'hood', label: 'Hood', hint: 'Best apex placement, least context' },
  { id: 'orbit', label: 'Trackside', hint: 'Static, for watching others pass' },
  { id: 'cinematic', label: 'Cinematic', hint: 'Low and fast, for replay and Photo Mode' },
];

export interface CameraRig {
  view: CameraView;
  cycle(): CameraView;
  set(v: CameraView): void;
  update(cam: PerspectiveCamera, s: CarState, dt: number, opts: { timeCut: number; speedMax: number }): void;
}

export function createCameraRig(): CameraRig {
  let view: CameraView = 'chase';
  let idx = 0;
  const look = new Vector3();
  const want = new Vector3();
  const back = new Vector3();

  // smoothed so a bump does not shake the horizon; these are the "weighty sweep" values
  const pos = new Vector3();
  const tgt = new Vector3();
  let initialised = false;

  return {
    get view() { return view; },
    set(v) { view = v; initialised = false; },
    cycle() {
      idx = (idx + 1) % CAMERA_VIEWS.filter((c) => c.id !== 'cinematic').length;
      view = CAMERA_VIEWS[idx].id;
      initialised = false;
      return view;
    },
    update(cam, s, dt, opts) {
      const sp = Math.min(1, s.speed / Math.max(opts.speedMax, 1));
      const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw);
      // world offset helpers: +z along heading in the sim's convention
      const fx = sy, fz = cy;

      let dist = 6.6 + sp * 2.9;      // pulls back with speed — a static cam hides velocity
      let height = 2.05 + sp * 0.55;
      let fov = 62 + sp * 22;         // 62° parked → 84° flat out
      let lag = 5.2;                  // positional smoothing
      let lateral = 0;

      switch (view) {
        case 'close':
          dist = 4.1 + sp * 1.2; height = 1.72; fov = 66 + sp * 18; lag = 7.5;
          break;
        case 'hood':
          dist = -0.35; height = 1.16; fov = 70 + sp * 24; lag = 22;
          break;
        case 'orbit': {
          // planted beside the racing line; the car crossing the frame is the speed cue here
          dist = 0; height = 1.5; fov = 50;
          const rx = s.x - fz * 12, rz = s.z + fx * 12;
          want.set(rx, s.y + height, rz);
          look.set(s.x, s.y + 0.7, s.z);
          break;
        }
        case 'cinematic':
          dist = 5.2; height = 0.78; fov = 46 + sp * 12; lag = 3.4; lateral = 1.6;
          break;
        default:
          break;
      }

      // TIME CUT: the camera closes in, narrows its FOV and sweeps more slowly, while the CAR
      // keeps answering at full rate. That contrast — dramatic camera, responsive vehicle — is
      // what makes a slow-motion ability read as a decision rather than as a pause.
      const cut = opts.timeCut;
      if (view !== 'orbit' && cut > 0) {
        dist *= 1 - 0.16 * cut;
        height *= 1 - 0.12 * cut;
        fov *= 1 - 0.13 * cut;
        // `lag` is a FOLLOW RATE (a = 1 - exp(-lag*dt)), so a smaller number is the slower,
        // more cinematic sweep. Raising it here would have tightened the camera instead.
        lag *= 1 - 0.55 * cut;
      }

      if (view === 'orbit') {
        cam.position.copy(want);
        cam.lookAt(look);
        cam.fov += (fov - cam.fov) * Math.min(1, dt * 6);
        cam.updateProjectionMatrix();
        return;
      }

      back.set(-fx, 0, -fz).multiplyScalar(dist);
      lateral && back.add(new Vector3(-fz, 0, fx).multiplyScalar(lateral));
      want.set(s.x + back.x, s.y + height, s.z + back.z);
      // look a little ahead of the car: framing the road you are about to take, not the road
      // you have left, is what makes a chase cam readable at speed
      const lead = 3.4 + sp * 7.5;
      look.set(s.x + fx * lead, s.y + 1.0 + sp * 0.4, s.z + fz * lead);

      const a = 1 - Math.exp(-lag * dt);
      if (!initialised) { pos.copy(want); tgt.copy(look); initialised = true; }
      else { pos.lerp(want, a); tgt.lerp(look, a); }

      cam.position.copy(pos);
      cam.lookAt(tgt);
      // roll into the slide a touch — pure arcade, and it reads as commitment in a drift
      cam.up.set(MathUtils.clamp(s.vLat * 0.02, -0.22, 0.22), 1, 0).normalize();
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 6);
      cam.updateProjectionMatrix();
    },
  };
}
