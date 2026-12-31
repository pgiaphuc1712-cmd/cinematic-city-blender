/**
 * Camera rig invariants. Headless: the rig is pure maths over CarState, so it is fully
 * testable without a GPU. The WebGPU pipeline itself is NOT testable in this sandbox
 * (see PROGRESS.md — no /dev/dri), so it is verified by typecheck + build + browser run.
 */
import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { createCameraRig, CAMERA_VIEWS } from '../src/game/camera.ts';
import { newCarState } from '../src/core/physics.ts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const mk = () => new PerspectiveCamera(68, 16 / 9, 0.1, 1000);

function moving(over: Partial<ReturnType<typeof newCarState>> = {}) {
  const s = newCarState(0, 0, 0, 0.4);
  Object.assign(s, over);
  return s;
}

describe('camera rig', () => {
  it('offers at least the four driving views the brief requires', () => {
    expect(CAMERA_VIEWS.length).toBeGreaterThanOrEqual(4);
    const ids = CAMERA_VIEWS.map((c) => c.id);
    for (const need of ['chase', 'close', 'hood', 'orbit']) expect(ids).toContain(need);
    for (const c of CAMERA_VIEWS) expect(c.label.length).toBeGreaterThan(0);
  });

  it('every view produces a finite, non-degenerate camera pose', () => {
    for (const v of CAMERA_VIEWS) {
      const rig = createCameraRig();
      rig.set(v.id);
      const cam = mk();
      const s = moving({ speed: 44, vLong: 44, vz: 44, vx: 0, yaw: 0.7, yawRate: 0.3, pitch: 0.02, roll: -0.03 });
      for (let i = 0; i < 120; i++) rig.update(cam, s, 1 / 60, { timeCut: 0, speedMax: 90 });
      const p = cam.position;
      expect(Number.isFinite(p.x + p.y + p.z), `${v.id} position`).toBe(true);
      expect(cam.fov).toBeGreaterThan(20);
      expect(cam.fov).toBeLessThan(120);
      expect(p.distanceTo(new Vector3(s.x, s.y, s.z))).toBeGreaterThan(0.2);
      // the camera must never end up under the road
      expect(p.y).toBeGreaterThan(s.y - 0.6);
    }
  });

  it('chase pulls back and widens with speed — the free sense-of-speed cue', () => {
    const rig = createCameraRig();
    rig.set('chase');
    const slow = mk(), fast = mk();
    const a = moving({ speed: 4, vLong: 4, vz: 4 });
    const b = moving({ speed: 82, vLong: 82, vz: 82 });
    for (let i = 0; i < 200; i++) { rig.update(slow, a, 1 / 60, { timeCut: 0, speedMax: 90 }); rig.update(fast, b, 1 / 60, { timeCut: 0, speedMax: 90 }); }
    const dSlow = slow.position.distanceTo(new Vector3(a.x, a.y, a.z));
    const dFast = fast.position.distanceTo(new Vector3(b.x, b.y, b.z));
    expect(dFast).toBeGreaterThan(dSlow);
    expect(fast.fov).toBeGreaterThan(slow.fov);
  });

  it('TIME CUT closes the camera in and makes its sweep slower', () => {
    // Two separate design intents (see camera.ts): the shot gets more dramatic while the
    // car stays responsive. Assert each one on its own axis rather than mixing them.
    const settle = (cut: number) => {
      const rig = createCameraRig();
      rig.set('chase');
      const cam = mk();
      const s = moving({ speed: 40, vLong: 40, vz: 40 });
      for (let i = 0; i < 300; i++) rig.update(cam, s, 1 / 60, { timeCut: cut, speedMax: 90 });
      return { cam, s, rig };
    };
    const plain = settle(0), cut = settle(1);
    // 1. closer
    expect(plain.cam.position.distanceTo(new Vector3(plain.s.x, plain.s.y, plain.s.z)))
      .toBeGreaterThan(cut.cam.position.distanceTo(new Vector3(cut.s.x, cut.s.y, cut.s.z)));
    // 2. narrower FOV (tunnel vision, not a wider one)
    expect(cut.cam.fov).toBeLessThan(plain.cam.fov);
    // 3. slower sweep: jerk the car sideways and measure how far the camera itself moves
    const trail = (r: ReturnType<typeof settle>) => {
      const before = r.cam.position.clone();
      r.s.x += 14;
      for (let i = 0; i < 5; i++) r.rig.update(r.cam, r.s, 1 / 60, { timeCut: r.s === plain.s ? 0 : 1, speedMax: 90 });
      return r.cam.position.distanceTo(before);
    };
    expect(trail(cut)).toBeLessThan(trail(plain));
  });

  it('cycle() walks the views and wraps', () => {
    const rig = createCameraRig();
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) seen.add(rig.cycle());
    expect(seen.size).toBeGreaterThanOrEqual(3);
    expect(seen.has('cinematic')).toBe(false);      // not part of the driving cycle
  });
});

/**
 * The animation loop, guarded at the source level. A `requestAnimationFrame` that is not
 * re-armed renders exactly one frame and stops — which in a browser looks like a black canvas
 * with a perfectly healthy HUD, and there is no headless GPU to catch it. So the invariant is
 * asserted against the file itself: the loop must arm once and re-arm itself.
 */
describe('animation loop', () => {
  const src = readFileSync(fileURLToPath(new URL('../src/main.ts', import.meta.url)), 'utf8');

  it('re-arms requestAnimationFrame instead of running a single frame', () => {
    const arms = (src.match(/requestAnimationFrame\(/g) ?? []).length;
    expect(arms).toBeGreaterThanOrEqual(2);          // start + re-arm
    expect(src).toMatch(/const run = \(now: number\) => \{[\s\S]*?requestAnimationFrame\(run\);/);
  });

  it('a throwing frame surfaces on screen instead of dying silently', () => {
    expect(src).toMatch(/catch \(err\) \{[\s\S]{0,120}diag\.fatal\(err\);[\s\S]{0,60}return;/);
  });
});

describe('chase camera sits behind the car', () => {
  it('is on the trailing side of the car, so steering is not mirrored', () => {
    // A camera in front of the car makes left read as right no matter how correct the physics is.
    const rig = createCameraRig();
    rig.set('chase');
    const cam = mk();
    const s = moving({ speed: 55, vLong: 55, vz: 55, vx: 0 });
    for (let i = 0; i < 240; i++) rig.update(cam, s, 1 / 60, { timeCut: 0, speedMax: 90 });
    const fwd = new Vector3(Math.sin(s.yaw), 0, Math.cos(s.yaw));
    const toCam = cam.position.clone().sub(new Vector3(s.x, s.y, s.z)).setY(0);
    expect(toCam.dot(fwd)).toBeLessThan(-1);     // strictly behind
  });
});
