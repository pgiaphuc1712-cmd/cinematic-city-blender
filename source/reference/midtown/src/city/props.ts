import { Builder, V3, pick, rnd, rr } from "./builder";

export type Fan = { x: number; y: number; z: number; r: number; speed: number };

export class Props {
  fans: Fan[] = [];
  steam: { p: V3; scale: number }[] = [];
  constructor(public b: Builder) {}

  fan(x: number, y: number, z: number, r: number) {
    const b = this.b;
    b.cyl("metal", x, y, z, z + 0.45, r * 1.12, r * 1.05, 0xa9adac, 20, false);
    b.ring("metal", x, y, z + 0.45, r * 1.06, 0.09, 0.08, 0xd0d2d0, 20);
    b.disc("dark", x, y, z + 0.08, r * 1.05, b.shade(0x0b0c0e), 20);
    b.beam("metal", [x - r, y, z + 0.48], [x + r, y, z + 0.48], 0.05, 0x777b7c);
    b.beam("metal", [x, y - r, z + 0.48], [x, y + r, z + 0.48], 0.05, 0x777b7c);
    b.ring("metal", x, y, z + 0.47, r * 0.55, 0.04, 0.04, 0x777b7c, 16);
    this.fans.push({ x, y, z: z + 0.28, r: r * 0.95, speed: rr(3, 8) * (rnd() > 0.5 ? 1 : -1) });
  }

  /** packaged rooftop AC unit with louvres and fans */
  ac(x: number, y: number, z: number, w: number, d: number, h: number, hex = 0xb9bbb6) {
    const b = this.b;
    b.box("metal", x + 0.1, y + 0.1, z, x + 0.3, y + d - 0.1, z + 0.2, 0x333333);
    b.box("metal", x + w - 0.3, y + 0.1, z, x + w - 0.1, y + d - 0.1, z + 0.2, 0x333333);
    b.box("metal", x, y, z + 0.2, x + w, y + d, z + h, hex, "");
    b.box("louvre", x + 0.15, y - 0.03, z + 0.4, x + w * 0.62, y, z + h - 0.15, 0x8f9493, "Y");
    b.box("louvre", x - 0.03, y + 0.2, z + 0.4, x, y + d - 0.2, z + h - 0.15, 0x7d8281, "X");
    b.box("metal", x - 0.04, y - 0.04, z + h, x + w + 0.04, y + d + 0.04, z + h + 0.07, 0xcfd0cc);
    const r = Math.min(d * 0.36, w * 0.2);
    const n = Math.max(1, Math.floor(w / (r * 2.6)));
    if (h > 0.8) for (let i = 0; i < n; i++) this.fan(x + ((i + 0.5) * w) / n, y + d / 2, z + h + 0.05, r);
  }

  vent(x: number, y: number, z: number, s = 1) {
    const b = this.b;
    b.cyl("metal", x, y, z, z + 0.9 * s, 0.22 * s, 0.22 * s, 0x9a9d9c, 10);
    b.cyl("metal", x, y, z + 0.9 * s, z + 1.15 * s, 0.45 * s, 0.1 * s, 0xc2c4c2, 12);
  }

  hatch(x: number, y: number, z: number, w = 1.4, d = 1.4) {
    this.b.box("concrete", x, y, z, x + w, y + d, z + 0.45, 0x77736c);
    this.b.box("metal", x - 0.08, y - 0.08, z + 0.45, x + w + 0.08, y + d + 0.08, z + 0.55, 0xaeb0ac);
  }

  duct(pts: V3[], r = 0.35, hex = 0xb4b7b6) {
    this.b.tube("metal", pts, r, hex, 10);
    for (const p of pts.slice(1, -1)) this.b.box("metal", p[0] - r * 1.2, p[1] - r * 1.2, p[2] - r * 1.2, p[0] + r * 1.2, p[1] + r * 1.2, p[2] + r * 1.2, 0x8d908f, "");
  }

  rail(pts: [number, number][], z: number, h = 1.1, hex = 0x55585a, closed = true) {
    const P = closed ? [...pts, pts[0]] : pts;
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, ay] = P[i], [cx, cy] = P[i + 1];
      const L = Math.hypot(cx - ax, cy - ay), n = Math.max(1, Math.round(L / 1.4));
      this.b.beam("metal", [ax, ay, z + h], [cx, cy, z + h], 0.07, hex);
      this.b.beam("metal", [ax, ay, z + h * 0.55], [cx, cy, z + h * 0.55], 0.045, hex);
      for (let k = 0; k <= n; k++) {
        const x = ax + ((cx - ax) * k) / n, y = ay + ((cy - ay) * k) / n;
        this.b.beam("metal", [x, y, z], [x, y, z + h], 0.055, hex);
      }
    }
  }

  ladder(x: number, y: number, z0: number, z1: number, ang: number, hex = 0x4a4d4f) {
    const dx = Math.cos(ang) * 0.25, dy = Math.sin(ang) * 0.25;
    this.b.beam("metal", [x - dx, y - dy, z0], [x - dx, y - dy, z1], 0.06, hex);
    this.b.beam("metal", [x + dx, y + dy, z0], [x + dx, y + dy, z1], 0.06, hex);
    for (let z = z0 + 0.3; z < z1; z += 0.34) this.b.beam("metal", [x - dx, y - dy, z], [x + dx, y + dy, z], 0.035, hex);
  }

  /** braced steel stand */
  stand(x: number, y: number, z: number, half: number, h: number, hex = 0x2e2522) {
    const b = this.b;
    const c: [number, number][] = [[-half, -half], [half, -half], [half, half], [-half, half]];
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = c[i], [cx, cy] = c[(i + 1) % 4];
      b.beam("rust", [x + ax, y + ay, z], [x + ax, y + ay, z + h], 0.22, hex);
      b.beam("rust", [x + ax, y + ay, z + 0.2], [x + cx, y + cy, z + h - 0.2], 0.09, hex);
      b.beam("rust", [x + cx, y + cy, z + 0.2], [x + ax, y + ay, z + h - 0.2], 0.09, hex);
      b.beam("rust", [x + ax, y + ay, z + h * 0.52], [x + cx, y + cy, z + h * 0.52], 0.1, hex);
      b.beam("rust", [x + ax * 1.1, y + ay * 1.1, z + h], [x + cx * 1.1, y + cy * 1.1, z + h], 0.3, hex);
    }
    for (let k = -half; k <= half + 0.01; k += half / 3) b.beam("rust", [x + k, y - half * 1.15, z + h + 0.2], [x + k, y + half * 1.15, z + h + 0.2], 0.16, hex);
  }

  /** New York water tank: separate cedar staves, hoops closer near the bottom, cone roof */
  woodTank(x: number, y: number, z: number, r: number, h: number, leg: number, roof = 0x9a958a) {
    const b = this.b;
    this.stand(x, y, z, r * 0.78, leg);
    const z0 = z + leg + 0.35;
    b.disc("wood", x, y, z0, r, b.shade(0x5d442d), 28);
    const n = 44;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, c = ((i + 1) / n) * Math.PI * 2;
      const k = b.shade(pick([0xb08a58, 0xa47d4e, 0xbc9663, 0x977249, 0xa98555]), 0.14);
      const rr0 = r * (1 + (rnd() - 0.5) * 0.012);
      const p = (t: number, zz: number): V3 => [x + Math.cos(t) * rr0, y + Math.sin(t) * rr0, zz];
      b.quad("wood", p(a, z0), p(c, z0), p(c, z0 + h), p(a, z0 + h), k, [i * 0.11, 0, i * 0.11 + 0.1, 0, i * 0.11 + 0.1, h, i * 0.11, h]);
    }
    let zz = z0 + 0.18, gap = 0.28;
    while (zz < z0 + h - 0.1) {
      b.ring("metal", x, y, zz, r + 0.03, 0.06, 0.06, 0x35302b, 30);
      zz += gap;
      gap *= 1.2;
    }
    b.cyl("metal", x, y, z0 + h, z0 + h + 0.12, r * 1.07, r * 1.07, 0x6e6a62, 32, false);
    b.cyl("metal", x, y, z0 + h + 0.12, z0 + h + r * 0.55, r * 1.07, 0.18, roof, 32, false);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      b.beam("metal", [x + Math.cos(a) * r * 1.07, y + Math.sin(a) * r * 1.07, z0 + h + 0.15], [x, y, z0 + h + r * 0.56], 0.05, 0x77736a);
    }
    b.cyl("metal", x, y, z0 + h + r * 0.52, z0 + h + r * 0.75, 0.22, 0.14, 0x888880, 10);
    this.ladder(x + r * 0.35, y - r - 0.16, z, z0 + h + 0.4, 0.25);
    b.tube("metal", [[x, y - r * 0.4, z0], [x, y - r * 0.4, z + 0.8], [x - r, y - r * 1.2, z + 0.4]], 0.14, 0x5a5550);
  }

  steelTank(x: number, y: number, z: number, r: number, h: number, leg: number) {
    const b = this.b;
    this.stand(x, y, z, r * 0.8, leg, 0x4a4240);
    const z0 = z + leg + 0.35;
    const n = 72;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, c = ((i + 1) / n) * Math.PI * 2;
      const rad = r + (i % 2 ? 0.045 : 0);
      const radc = r + (i % 2 ? 0 : 0.045);
      const k = b.shade(0xa7acae, 0.07);
      b.quad("metal", [x + Math.cos(a) * rad, y + Math.sin(a) * rad, z0], [x + Math.cos(c) * radc, y + Math.sin(c) * radc, z0], [x + Math.cos(c) * radc, y + Math.sin(c) * radc, z0 + h], [x + Math.cos(a) * rad, y + Math.sin(a) * rad, z0 + h], k);
    }
    for (const f of [0.04, 0.09, 0.47, 0.52, 0.92, 0.97]) b.ring("metal", x, y, z0 + h * f, r + 0.07, 0.07, 0.09, 0xd5d8d8, 36);
    b.cyl("metal", x, y, z0 + h, z0 + h + r * 0.62, r * 1.06, 0.2, 0xb3b7b8, 40, false);
    b.cyl("metal", x, y, z0 + h + r * 0.58, z0 + h + r * 0.85, 0.28, 0.2, 0x8d9192, 12);
    this.ladder(x + r * 0.5, y - r - 0.2, z, z0 + h + 0.5, 0.45, 0xb0b3b3);
  }

  mast(x: number, y: number, z: number, h: number, w = 1.5) {
    const b = this.b;
    const c: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const at = (i: number, k: number): V3 => {
      const s = (w / 2) * (1 - (k / h) * 0.45);
      return [x + c[i][0] * s, y + c[i][1] * s, z + k];
    };
    for (let i = 0; i < 4; i++) {
      b.beam("metal", at(i, 0), at(i, h), 0.14, 0x8d8a82);
      for (let k = 0; k < h - 0.1; k += 1.4) {
        const k1 = Math.min(h, k + 1.4);
        b.beam("metal", at(i, k), at((i + 1) % 4, k1), 0.05, 0x8d8a82);
        b.beam("metal", at(i, k1), at((i + 1) % 4, k1), 0.06, 0x8d8a82);
      }
    }
    for (let k = h * 0.45; k < h; k += 2.6)
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + k, px = x + Math.cos(a) * w * 0.75, py = y + Math.sin(a) * w * 0.75;
        b.obox("paint", px, py, z + k, 0.18, 0.55, 2, a, 0xe4e4de);
        b.beam("metal", [x, y, z + k + 1], [px, py, z + k + 1], 0.07, 0x555555);
      }
    b.beam("metal", [x, y, z + h], [x, y, z + h + 5], 0.07, 0xc9c9c4);
    b.box("lamp", x - 0.14, y - 0.14, z + h + 5, x + 0.14, y + 0.14, z + h + 5.3, 0xff3020, "");
  }

  /** scatter a believable roof: units, vents, hatches, pipes, junk */
  clutter(x0: number, y0: number, x1: number, y1: number, z: number, density = 1, avoid: [number, number, number, number][] = []) {
    const used = [...avoid];
    const free = (a: number, c: number, w: number, d: number) =>
      a >= x0 && c >= y0 && a + w <= x1 && c + d <= y1 && !used.some((u) => a < u[2] && a + w > u[0] && c < u[3] && c + d > u[1]);
    const area = (x1 - x0) * (y1 - y0);
    const place = (n: number, wr: [number, number], dr: [number, number], f: (x: number, y: number, w: number, d: number) => void) => {
      for (let i = 0, tries = 0; i < n && tries < n * 8; tries++) {
        const w = rr(...wr), d = rr(...dr), x = rr(x0, x1 - w), y = rr(y0, y1 - d);
        if (!free(x, y, w, d)) continue;
        used.push([x - 0.3, y - 0.3, x + w + 0.3, y + d + 0.3]);
        f(x, y, w, d);
        i++;
      }
    };
    place(Math.ceil((area / 90) * density), [2, 4.6], [1.5, 3], (x, y, w, d) => this.ac(x, y, z, w, d, rr(0.9, 2), pick([0xb9bbb6, 0x9ea19c, 0xc9c6bb, 0x80847f])));
    place(Math.ceil((area / 130) * density), [1, 2], [1, 2], (x, y, w, d) => this.hatch(x, y, z, w, d));
    place(Math.ceil((area / 40) * density), [0.9, 1], [0.9, 1], (x, y) => this.vent(x + 0.5, y + 0.5, z, rr(0.6, 1.2)));
    place(Math.ceil((area / 120) * density), [1.6, 5], [0.9, 1.6], (x, y, w, d) => {
      this.b.box("metal", x, y, z + 0.35, x + w, y + d * 0.6, z + 0.9, 0xa6a9a8, "");
      for (let k = x + 0.2; k < x + w; k += 1.2) this.b.box("metal", k, y + 0.05, z, k + 0.12, y + d * 0.55, z + 0.35, 0x444444);
    });
    for (let i = 0; i < (area / 55) * density; i++) {
      const x = rr(x0, x1), y = rr(y0, y1), L = rr(2, 9), hz = rr(0.12, 0.3), along = rnd() > 0.5;
      this.b.beam("metal", [x, y, z + hz], [along ? Math.min(x1, x + L) : x, along ? y : Math.min(y1, y + L), z + hz], rr(0.08, 0.2), pick([0x8c8e8c, 0x5b4034, 0x3a3c3e, 0xa9a7a0]));
    }
    for (let i = 0; i < area * 0.08 * density; i++) {
      const x = rr(x0, x1), y = rr(y0, y1), s = rr(0.08, 0.45);
      this.b.obox("concrete", x, y, z, s, s * rr(0.4, 2), rr(0.04, 0.25), rr(0, 3), pick([0x6d675f, 0x3d3a36, 0x9b958a, 0x77523c]));
    }
    for (let i = 0; i < area / 70; i++) {
      const x = rr(x0 + 1, x1 - 4), y = rr(y0 + 1, y1 - 4);
      this.b.box("roof", x, y, z, x + rr(1.5, 4), y + rr(1.5, 4), z + 0.015 + rnd() * 0.02, pick([0x35332f, 0x8b867c, 0x5c5850]));
    }
  }
}
