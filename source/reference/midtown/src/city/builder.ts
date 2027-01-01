import * as THREE from "three";

export type V3 = [number, number, number];

export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rnd = mulberry(1337);
export const rr = (a: number, b: number) => a + (b - a) * rnd();
export const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
/** picks which pane material a window uses; some of them light up at night */
export const paneMat = (share = 0.3) => {
  const x = rnd();
  return x < share * 0.78 ? "winWarm" : x < share ? "winCool" : "glass";
};

class Batch {
  p: number[] = [];
  n: number[] = [];
  u: number[] = [];
  c: number[] = [];
  i: number[] = [];
}

const colorCache = new Map<number, THREE.Color>();
const lin = (hex: number) => {
  let c = colorCache.get(hex);
  if (!c) {
    c = new THREE.Color(hex);
    colorCache.set(hex, c);
  }
  return c;
};

/** Merged geometry per material. Z is up, units are metres (same frame as the reference Blender scene). */
export class Builder {
  batches = new Map<string, Batch>();
  /** per-part random brightness shift - nothing is ever quite the same twice */
  jitter = 0.12;

  private b(m: string) {
    let b = this.batches.get(m);
    if (!b) this.batches.set(m, (b = new Batch()));
    return b;
  }

  shade(hex: number, j = this.jitter): V3 {
    const c = lin(hex);
    const k = 1 + (rnd() - 0.5) * 2 * j;
    return [c.r * k, c.g * k, c.b * k];
  }

  /** quad a,b,c,d counter-clockwise seen from the front */
  quad(m: string, a: V3, b: V3, c: V3, d: V3, col: V3, uv?: number[], nrm?: V3) {
    const t = this.b(m);
    const s = t.p.length / 3;
    let nx: number, ny: number, nz: number;
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2];
    const vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    nx = uy * vz - uz * vy;
    ny = uz * vx - ux * vz;
    nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    for (const q of [a, b, c, d]) {
      t.p.push(q[0], q[1], q[2]);
      if (nrm) t.n.push(nrm[0], nrm[1], nrm[2]);
      else t.n.push(nx, ny, nz);
      t.c.push(col[0], col[1], col[2]);
    }
    if (uv) t.u.push(...uv);
    else {
      for (const q of [a, b, c, d]) {
        if (Math.abs(nz) > 0.7) t.u.push(q[0], q[1]);
        else if (Math.abs(nx) > Math.abs(ny)) t.u.push(q[1], q[2]);
        else t.u.push(q[0], q[2]);
      }
    }
    t.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }

  /** axis aligned box. skip: any of xXyYzZ (lower case = min side) */
  box(m: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: number, skip = "z", col?: V3) {
    if (x1 < x0) [x0, x1] = [x1, x0];
    if (y1 < y0) [y0, y1] = [y1, y0];
    const k = col ?? this.shade(hex);
    if (!skip.includes("x")) this.quad(m, [x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], k);
    if (!skip.includes("X")) this.quad(m, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], k);
    if (!skip.includes("y")) this.quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], k);
    if (!skip.includes("Y")) this.quad(m, [x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], k);
    if (!skip.includes("Z")) this.quad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], k);
    if (!skip.includes("z")) this.quad(m, [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], k);
  }

  /** box by centre of base + size, rotated about Z */
  obox(m: string, cx: number, cy: number, z0: number, sx: number, sy: number, sz: number, ang: number, hex: number) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const P = (x: number, y: number, z: number): V3 => [cx + x * c - y * s, cy + x * s + y * c, z];
    const hx = sx / 2, hy = sy / 2, z1 = z0 + sz;
    const k = this.shade(hex);
    this.quad(m, P(-hx, hy, z0), P(-hx, -hy, z0), P(-hx, -hy, z1), P(-hx, hy, z1), k);
    this.quad(m, P(hx, -hy, z0), P(hx, hy, z0), P(hx, hy, z1), P(hx, -hy, z1), k);
    this.quad(m, P(-hx, -hy, z0), P(hx, -hy, z0), P(hx, -hy, z1), P(-hx, -hy, z1), k);
    this.quad(m, P(hx, hy, z0), P(-hx, hy, z0), P(-hx, hy, z1), P(hx, hy, z1), k);
    this.quad(m, P(-hx, -hy, z1), P(hx, -hy, z1), P(hx, hy, z1), P(-hx, hy, z1), k);
  }

  /** square-section beam between two points */
  beam(m: string, a: V3, b: V3, w: number, hex: number, h = w) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const up = Math.abs(d.z) > 0.99 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    const x = new THREE.Vector3().crossVectors(up, d).normalize().multiplyScalar(w / 2);
    const y = new THREE.Vector3().crossVectors(d, x).normalize().multiplyScalar(h / 2);
    const P = (o: V3, sx: number, sy: number): V3 => [o[0] + x.x * sx + y.x * sy, o[1] + x.y * sx + y.y * sy, o[2] + x.z * sx + y.z * sy];
    const k = this.shade(hex);
    const r: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) {
      const [p, q] = [r[i], r[(i + 1) % 4]];
      this.quad(m, P(a, ...p), P(a, ...q), P(b, ...q), P(b, ...p), k);
    }
    this.quad(m, P(b, -1, -1), P(b, 1, -1), P(b, 1, 1), P(b, -1, 1), k);
  }

  /** vertical (or any axis) cylinder / cone */
  cyl(m: string, x: number, y: number, z0: number, z1: number, r0: number, r1: number, hex: number, seg = 16, cap = true) {
    const k = this.shade(hex);
    const t = this.b(m);
    const s = t.p.length / 3;
    const sl = (r0 - r1) / Math.max(z1 - z0, 1e-4);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const l = Math.hypot(1, sl);
      t.p.push(x + c * r0, y + sn * r0, z0, x + c * r1, y + sn * r1, z1);
      t.n.push(c / l, sn / l, sl / l, c / l, sn / l, sl / l);
      t.u.push(a * r0, z0, a * r0, z1);
      t.c.push(...k, ...k);
    }
    for (let i = 0; i < seg; i++) {
      const v = s + i * 2;
      t.i.push(v, v + 2, v + 3, v, v + 3, v + 1);
    }
    if (cap && r1 > 0.01) this.disc(m, x, y, z1, r1, k, seg);
  }

  disc(m: string, x: number, y: number, z: number, r: number, col: V3, seg = 16) {
    const t = this.b(m);
    const s = t.p.length / 3;
    t.p.push(x, y, z);
    t.n.push(0, 0, 1);
    t.u.push(x, y);
    t.c.push(...col);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      t.p.push(px, py, z);
      t.n.push(0, 0, 1);
      t.u.push(px, py);
      t.c.push(...col);
    }
    for (let i = 0; i < seg; i++) t.i.push(s, s + 1 + i, s + 2 + i);
  }

  ring(m: string, x: number, y: number, z: number, r: number, w: number, h: number, hex: number, seg = 24) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
      this.beam(m, [x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x + Math.cos(b) * r, y + Math.sin(b) * r, z], w, hex, h);
    }
  }

  tube(m: string, pts: V3[], r: number, hex: number, seg = 8) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.08);
    const g = new THREE.TubeGeometry(curve, pts.length * 8, r, seg, false);
    const t = this.b(m);
    const s = t.p.length / 3;
    const k = this.shade(hex);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      t.p.push(p.getX(i), p.getY(i), p.getZ(i));
      t.n.push(n.getX(i), n.getY(i), n.getZ(i));
      t.u.push(p.getX(i) + p.getY(i), p.getZ(i));
      t.c.push(...k);
    }
    for (const i of g.index!.array) t.i.push(s + i);
    g.dispose();
  }

  /** flat polygon (convex) at height z */
  poly(m: string, pts: [number, number][], z: number, hex: number) {
    const t = this.b(m);
    const s = t.p.length / 3;
    const k = this.shade(hex);
    for (const [x, y] of pts) {
      t.p.push(x, y, z);
      t.n.push(0, 0, 1);
      t.u.push(x, y);
      t.c.push(...k);
    }
    for (let i = 1; i < pts.length - 1; i++) t.i.push(s, s + i, s + i + 1);
  }

  meshes(mats: Record<string, THREE.Material>, noCast: string[] = []) {
    const out: THREE.Mesh[] = [];
    let tris = 0;
    for (const [name, b] of this.batches) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(b.u, 2));
      g.setAttribute("color", new THREE.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i);
      g.computeBoundingSphere();
      const mat = mats[name];
      if (!mat) console.warn("missing material", name);
      const mesh = new THREE.Mesh(g, mat);
      mesh.name = name;
      mesh.castShadow = !noCast.includes(name);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      tris += b.i.length / 3;
      out.push(mesh);
    }
    this.batches.clear();
    return { meshes: out, tris };
  }
}
