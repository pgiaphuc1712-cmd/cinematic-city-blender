/** Pools of coloured light on the pavement after dark: lamps, shopfronts and billboard spill. */
import * as THREE from "three";
import { mulberry } from "./builder";

export function streetGlow() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.4, "rgba(255,255,255,.35)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const r = mulberry(5);
  // x, y, radius x, radius y, colour, strength
  const spots: [number, number, number, number, number, number][] = [];
  for (let y = -150; y < 420; y += 27) for (const x of [-14, 11.6]) spots.push([x, y + 8, 9, 9, 0xffb25a, 0.55]);
  for (let y = -130; y < 300; y += 9) {
    spots.push([-18 - r() * 3, y, 5, 7, r() < 0.7 ? 0xffa850 : 0x9ac4ff, 0.28]);
    spots.push([15, y + 4, 4, 7, r() < 0.7 ? 0xffa850 : 0xff7ad0, 0.3]);
  }
  for (let x = -54; x < -20; x += 7) spots.push([x, 0, 7, 5, 0xffc27a, 0.4]);
  for (let y = -72; y < -14; y += 13) for (const x of [-50, -37]) spots.push([x, y, 8, 8, 0xffa04a, 0.25]);
  spots.push([-25, 8, 24, 20, 0xcfc4ff, 0.5], [5, 4, 22, 14, 0xff5a3a, 0.5], [8, -73, 11, 18, 0xffa020, 0.35], [-26, 50, 18, 14, 0x8fe8c8, 0.35], [6, 40, 10, 16, 0x4f78ff, 0.4], [-4, 130, 24, 60, 0xffa860, 0.22], [-4, -60, 18, 80, 0xff9a48, 0.16], [-40, -35.3, 7, 10, 0xbfe4ff, 0.55]);

  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, spots.length);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  spots.forEach(([x, y, rx, ry, hex, k], i) => {
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, 1.1 + r() * 0.1), new THREE.Quaternion(), new THREE.Vector3(rx, ry, 1)));
    mesh.setColorAt(i, col.set(hex).multiplyScalar(k));
  });
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}
