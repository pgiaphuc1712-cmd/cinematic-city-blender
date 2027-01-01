/** The rest of Manhattan: textured massing with roof furniture, out to the haze. */
import * as THREE from "three";
import { mulberry } from "./builder";

export function context(facades: { map: THREE.Texture; emissiveMap: THREE.Texture }[]) {
  const r = mulberry(99);
  const rr = (a: number, b: number) => a + (b - a) * r();
  const mats = facades.map(
    (f) => new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, roughness: 0.7, metalness: 0.1 })
  );
  const roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const data = [0, 1, 2, 3].map(() => ({ p: [] as number[], n: [] as number[], u: [] as number[], c: [] as number[] }));
  const col = new THREE.Color();

  const box = (k: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: number) => {
    col.set(hex).multiplyScalar(rr(0.85, 1.12));
    const d = data[k], rd = data[3];
    const face = (t: typeof d, pts: number[][], n: number[], uv: number[][], f = 1) => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        t.p.push(...pts[i]);
        t.n.push(...n);
        t.u.push(...uv[i]);
        t.c.push(col.r * f, col.g * f, col.b * f);
      }
    };
    const w = x1 - x0, l = y1 - y0;
    const uv = (a: number) => [[0, z0], [a, z0], [a, z1], [0, z1]];
    face(d, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], uv(w));
    face(d, [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0], uv(l));
    face(d, [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], [0, 1, 0], uv(w));
    face(d, [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], [-1, 0, 0], uv(l));
    face(rd, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], uv(1), 0.55);
  };

  const tanks: number[][] = [];
  const tints = [0xb59a7a, 0x9a6a50, 0xc9bda6, 0x8a8580, 0xa7a29a, 0x6d7580, 0xd0c6b4, 0x7c5a48];
  const xs = [[-560, -480], [-466, -390], [-376, -300], [-286, -218], [-204, -122], [-100, -20], [19, 100], [122, 204], [218, 286], [300, 376], [390, 466]];
  const ys = [[-560, -480], [-466, -390], [-376, -320], [-306, -232], [-214, -178], [-172, -14], [2, 72], [96, 182], [198, 282], [298, 380], [394, 470], [486, 560], [576, 660], [676, 760], [776, 880], [896, 1000]];
  for (const [xa, xb] of xs)
    for (const [ya, yb] of ys) {
      const heroX = xa >= -100 && xb <= 100, heroY = ya >= -172 && yb <= 282;
      if (heroX && heroY) continue;
      let y = ya;
      while (y < yb - 10) {
        const d = Math.min(yb - y, rr(18, 46));
        let x = xa;
        while (x < xb - 10) {
          const w = Math.min(xb - x, rr(18, 44));
          const dist = Math.hypot((xa + xb) / 2, (ya + yb) / 2);
          let h = rr(18, 70) + (r() < 0.12 ? rr(40, 120) : 0) + Math.max(0, dist - 300) * 0.06;
          // keep the camera side and the sun side open so the shot keeps its light
          if (ya < -170 && Math.abs(x) < 130) h = Math.min(h, 85);
          if (x < -100 && x > -300 && ya > -180 && ya < 190) h = Math.min(h, 62);
          const k = Math.floor(r() * 3), hex = tints[Math.floor(r() * tints.length)];
          box(k, x, y, 0, x + w - 0.6, y + d - 0.6, h, hex);
          if (h > 50 && r() < 0.5) box(k, x + w * 0.2, y + d * 0.2, h, x + w * 0.75, y + d * 0.75, h + rr(5, 24), hex);
          for (let i = 0; i < 5; i++) {
            const bx = x + rr(1, w - 6), by = y + rr(1, d - 6);
            box(3, bx, by, h, bx + rr(1.5, 5), by + rr(1.5, 5), h + rr(0.8, 3), 0x8d8a83);
          }
          // roof rim
          const rim = 0x9d978b, X1 = x + w - 0.6, Y1 = y + d - 0.6;
          box(3, x, y, h, X1, y + 0.5, h + 1, rim);
          box(3, x, Y1 - 0.5, h, X1, Y1, h + 1, rim);
          box(3, x, y, h, x + 0.5, Y1, h + 1, rim);
          box(3, X1 - 0.5, y, h, X1, Y1, h + 1, rim);
          if (r() < 0.3) tanks.push([x + rr(4, w - 4), y + rr(4, d - 4), h]);
          x += w;
        }
        y += d;
      }
    }

  const group = new THREE.Group();
  data.forEach((d, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(d.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(d.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(d.u, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(d.c, 3));
    const m = new THREE.Mesh(g, i < 3 ? mats[i] : roofMat);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  });
  const steel = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.9, 1.9, 4, 14).rotateX(Math.PI / 2).translate(0, 0, 5), new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9 }), tanks.length);
  const cone = new THREE.InstancedMesh(new THREE.ConeGeometry(2.1, 1.5, 14).rotateX(Math.PI / 2).translate(0, 0, 7.75), new THREE.MeshStandardMaterial({ color: 0x8f8c85, roughness: 0.6, metalness: 0.4 }), tanks.length);
  const legs = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.5, 1.8, 3, 4, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.5), new THREE.MeshStandardMaterial({ color: 0x2b2422, roughness: 0.8, side: THREE.DoubleSide }), tanks.length);
  const m4 = new THREE.Matrix4();
  tanks.forEach(([x, y, z], i) => {
    m4.makeTranslation(x, y, z);
    for (const m of [steel, cone, legs]) m.setMatrixAt(i, m4);
  });
  for (const m of [steel, cone, legs]) {
    m.castShadow = m.receiveShadow = true;
    m.computeBoundingSphere();
    group.add(m);
  }

  return { group, mats };
}
