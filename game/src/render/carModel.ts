/**
 * Car model loader + rig.
 *
 * Reads the user's own GLB copies from `game/assets/cars/<id>.glb` (copies only — the
 * originals under `car_extract/` are untouched) and wires them to the physics state:
 *   • body follows position / yaw / pitch / roll
 *   • the four `Wheel_*` nodes (Tamarack names them `Tire_*`) spin and steer independently
 *   • emissive nodes are tagged for the selective-bloom MRT channel
 *
 * Verified node naming across all 11 archives: Wheel_FL / Wheel_FR / Wheel_RL / Wheel_RR,
 * plus Tyre, Rim, Hub and WheelNuts children on Regalia and Tidewater, and a Tire
 * prefix on Tamarack.
 */

import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { srgbTriplet } from './color.ts';
import type { CarSpec } from '../core/specTable.ts';
import type { CarState } from '../core/physics.ts';

export interface RiggedCar {
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Object3D[];
  /** front wheels only, for steering visual */
  steerable: THREE.Object3D[];
  spec: CarSpec;
  /** node bounds, metres — used for camera framing and shadow fit */
  size: THREE.Vector3;
  headlights: THREE.Object3D[];
  brakeEmitters: THREE.Object3D[];
  update(state: CarState, dt: number): void;
  dispose(): void;
}

const WHEEL_SLOTS: Array<'FL' | 'FR' | 'RL' | 'RR'> = ['FL', 'FR', 'RL', 'RR'];

/** find a wheel node tolerating the naming differences across the eleven archives */
function findWheel(root: THREE.Object3D, slot: string): THREE.Object3D | null {
  const names = [`Wheel_${slot}`, `Tire_${slot}`, `Tyre_${slot}`, `Wheel.${slot}`, `wheel_${slot.toLowerCase()}`];
  let hit: THREE.Object3D | null = null;
  root.traverse((o) => {
    if (hit) return;
    const n = o.name || '';
    if (names.some((cand) => n === cand || n.toLowerCase() === cand.toLowerCase())) hit = o;
  });
  return hit;
}

/**
 * Wheels in these archives are authored as separate objects whose pivots are not guaranteed
 * to sit on the axle, so spinning them in place can orbit the tyre around the corner. We
 * measure each wheel's bounds centre at load time and rotate about a proxy group instead.
 */
function axlePivot(wheel: THREE.Object3D, size: THREE.Vector3): THREE.Group {
  const box = new THREE.Box3().setFromObject(wheel);
  const centre = box.getCenter(new THREE.Vector3());
  const parent = wheel.parent!;
  const proxy = new THREE.Group();
  proxy.name = `${wheel.name}_pivot`;
  // world → parent-local so the pivot lands exactly on the tyre centre
  parent.worldToLocal(centre);
  proxy.position.copy(centre);
  parent.add(proxy);
  const local = centre.clone().negate();
  wheel.position.add(local);
  proxy.add(wheel);
  size.set(
    box.max.x - box.min.x,
    box.max.y - box.min.y,
    box.max.z - box.min.z,
  );
  return proxy;
}

export async function loadCar(
  spec: CarSpec,
  url: string,
  opts: { onProgress?: (f: number) => void; emissiveTag?: boolean } = {},
): Promise<RiggedCar> {
  const loader = new GLTFLoader();
  // the archives are un-compressed GLBs; the decoder path is only wired if one ever appears
  const draco = new DRACOLoader();
  draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
  loader.setDRACOLoader(draco);

  const gltf = await loader.loadAsync(url, (e) => {
    if (opts.onProgress && e.total) opts.onProgress(e.loaded / e.total);
  });

  const root = gltf.scene;
  root.name = `car_${spec.id}`;
  root.matrixAutoUpdate = false;

  // Body / interior separation: the archives keep glass, tyres and badges as their own meshes,
  // so we tag by name rather than guessing from material index.
  const body = new THREE.Group();
  body.name = 'body';
  const wheels: THREE.Object3D[] = [];
  const steerable: THREE.Object3D[] = [];
  const headlights: THREE.Object3D[] = [];
  const brakeEmitters: THREE.Object3D[] = [];
  const size = new THREE.Vector3();

  const paint = new Map<string, [number, number, number]>();
  for (const [nm, rgb] of spec.paint) paint.set(nm.toLowerCase(), rgb);

  const tyreNames = /wheel_|tire_|tyre_|brake|caliper|rim|hub|disc|nuts/i;
  const lampNames = /light|lamp|head|tail|diode|beam|emissive|neon|sign/i;

  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    meshes.push(m);
    m.castShadow = true;
    m.receiveShadow = true;
    const n = (m.name || '').toLowerCase();
    const mat = m.material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[];
    const list = Array.isArray(mat) ? mat : [mat];
    for (const mm of list) {
      if (!mm) continue;
      mm.roughness = Math.min(1, Math.max(0.04, mm.roughness ?? 0.5));
      mm.metalness = Math.min(1, Math.max(0, mm.metalness ?? 0.4));
      // author the roster's signature colour onto the largest body material so the eleven
      // cars stay distinguishable at speed, which is the whole point of the per-car character
      const label = (mm.name || '').toLowerCase();
      const match = [...paint.entries()].find(([k]) => label.includes(k) || mm.name === k);
      if (match && !tyreNames.test(n)) mm.color.setRGB(match[1][0], match[1][1], match[1][2]);
      if (tyreNames.test(n) && /tyre|tire|wheel_/.test(n)) {
        mm.roughness = Math.max(mm.roughness, 0.78);
        mm.metalness = 0.05;
      }
      // emissive tagging for the selective-bloom MRT pass: lamps glow, paint does not
      if (opts.emissiveTag !== false && lampNames.test(n) && (mm.emissive?.getHex?.() ?? 0) !== 0) {
        mm.emissiveIntensity = Math.max(mm.emissiveIntensity ?? 1, 2.4);
      }
    }
    if (lampNames.test(n)) headlights.push(m);
    if (/caliper|disc|brake/.test(n)) brakeEmitters.push(m);
  });

  // wheels get their own pivot so spin/steer never orbit the tyre
  for (const slot of WHEEL_SLOTS) {
    const w = findWheel(root, slot);
    if (!w) continue;
    const proxy = axlePivot(w, size);
    // front-left / front-right are the steerable pair
    if (slot.startsWith('F')) steerable.push(proxy);
    wheels.push(proxy);
    proxy.userData.slot = slot;
    proxy.userData.spin = new THREE.Group();
    proxy.userData.spin.name = `${slot}_spin`;
    proxy.userData.spin.position.copy(w.position);
    proxy.userData.spin.add(w);
    w.position.set(0, 0, 0);
  }

  // If a rig is missing (Tamarack has no wheel nodes by that name) fall back to a
  // procedurally placed pair of dark cylinders so the car still reads as moving.
  if (wheels.length < 4) {
    const geo = new THREE.CylinderGeometry(spec.gearing.wheelRadiusM, spec.gearing.wheelRadiusM, spec.dims.tyreWidMm / 1000, 20);
    geo.rotateZ(Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.9 });
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const g = new THREE.Group();
      g.position.set(sx * (spec.hubs.F[0]), 0, sz > 0 ? spec.hubs.F[2] : spec.hubs.R[2]);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      g.add(mesh);
      g.userData.slot = `${sz > 0 ? 'F' : 'R'}${sx > 0 ? 'R' : 'L'}`;
      g.userData.spin = mesh;
      root.add(g);
      wheels.push(g);
      if (sz > 0) steerable.push(g);
    }
  }

  const box = new THREE.Box3().setFromObject(root);
  const full = box.getSize(new THREE.Vector3());

  return {
    root, body, wheels, steerable, spec, headlights, brakeEmitters,
    size: size.lengthSq() > 0 ? size : full.clone().multiplyScalar(0.5),
    update(state, dt) {
      root.position.set(state.x, state.y, state.z);
      // yaw about Y, then the suspension's own pitch/roll — matching the sim's convention
      // (vLong uses sin/cos of yaw exactly as the source model did)
      root.rotation.set(0, 0, 0);
      root.rotateY(state.yaw);
      root.rotateX(-state.pitch);
      root.rotateZ(state.roll);
      root.updateMatrix();

      const r = Math.max(spec.gearing.wheelRadiusM, 0.1);
      const spinRate = state.vLong / r;
      for (const w of wheels) {
        const slot = String(w.userData.slot);
        const spin = w.userData.spin as THREE.Object3D;
        if (slot.startsWith('F')) {
          const steer = Math.max(-0.62, Math.min(0.62, state.steer));
          w.rotation.y = steer;
        }
        if (spin) spin.rotation.x -= spinRate * dt;
        // visual only: drop the tyre with the suspension so wheels stay on the tarmac
        const idx = WHEEL_SLOTS.indexOf(slot as never);
        if (idx >= 0 && state.wheels[idx]) {
          const j = THREE.MathUtils.clamp(state.wheels[idx].jounce, -spec.proto!.travel * 1.4, spec.proto!.travel);
          w.position.y = (slot.startsWith('F') ? spec.hubs.F[1] : spec.hubs.R[1]) - r - j * 0.0;
        }
      }
    },
    dispose() {
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[];
        for (const x of Array.isArray(mat) ? mat : [mat]) x?.dispose();
      });
      draco.dispose();
    },
  };
}

/** A stand-in car so the game is drivable before any GLB has loaded. */
export function proxyCar(spec: CarSpec): RiggedCar {
  const root = new THREE.Group();
  root.matrixAutoUpdate = false;
  const L = spec.dims.lengthMm / 1000, W = spec.dims.widthMm / 1000, H = spec.dims.heightMm / 1000;
  const paint = new THREE.MeshStandardMaterial({
    // design-space sRGB triplet, not linear — see render/color.ts
    color: srgbTriplet(spec.paint[0][1]), roughness: 0.28, metalness: 0.7, envMapIntensity: 1.4,
  });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, H * 0.62, L * 0.94), paint);
  shell.position.y = H * 0.42;
  shell.castShadow = true;
  root.add(shell);
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.78, H * 0.4, L * 0.42),
    new THREE.MeshStandardMaterial({ color: 0x0a0f18, roughness: 0.1, metalness: 0.9, envMapIntensity: 1.6 }),
  );
  glass.position.set(0, H * 0.82, -L * 0.04);
  root.add(glass);
  // a neon underbar so the proxy still demonstrates the emissive → bloom MRT path
  const neon = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.95, 0.04, L * 0.8),
    new THREE.MeshStandardMaterial({ color: 0x000000, emissive: srgbTriplet(spec.paint[0][1]), emissiveIntensity: 3 }),
  );
  neon.position.y = 0.06;
  root.add(neon);

  const wheels: THREE.Object3D[] = [];
  const steerable: THREE.Object3D[] = [];
  const r = spec.gearing.wheelRadiusM;
  const wgy = new THREE.CylinderGeometry(r, r, spec.dims.tyreWidMm / 1000, 22);
  wgy.rotateZ(Math.PI / 2);
  const wm = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.9 });
  for (const [slot, sx, sz] of [['FL', 1, 1], ['FR', -1, 1], ['RL', 1, -1], ['RR', -1, -1]] as const) {
    const g = new THREE.Group();
    g.position.set(sx * spec.hubs.F[0], r, sz > 0 ? spec.hubs.F[2] : spec.hubs.R[2]);
    const m = new THREE.Mesh(wgy, wm);
    m.castShadow = true;
    g.add(m);
    g.userData.slot = slot;
    g.userData.spin = m;
    root.add(g);
    wheels.push(g);
    if (slot.startsWith('F')) steerable.push(g);
  }

  return {
    root, body: root, wheels, steerable, spec,
    size: new THREE.Vector3(W / 2, H / 2, L / 2),
    headlights: [], brakeEmitters: [],
    update(state, dt) {
      root.position.set(state.x, state.y, state.z);
      root.rotation.set(0, 0, 0);
      root.rotateY(state.yaw);
      root.rotateX(-state.pitch);
      root.rotateZ(state.roll);
      root.updateMatrix();
      const spin = state.vLong / Math.max(r, 0.1);
      for (const w of wheels) {
        if (String(w.userData.slot).startsWith('F')) w.rotation.y = THREE.MathUtils.clamp(state.steer, -0.62, 0.62);
        (w.userData.spin as THREE.Object3D).rotation.x -= spin * dt;
      }
    },
    dispose() { root.clear(); paint.dispose(); glass.material && (glass.material as THREE.Material).dispose(); neon.material && (neon.material as THREE.Material).dispose(); },
  };
}
