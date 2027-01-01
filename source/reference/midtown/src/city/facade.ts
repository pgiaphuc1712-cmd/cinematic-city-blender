import { Builder, V3, paneMat, pick, rnd } from "./builder";

export type WallOpts = {
  mat?: string;
  hex: number;
  bay?: number;
  floor?: number;
  ww?: number;
  wh?: number;
  recess?: number;
  sill?: number;
  frame?: number;
  cornice?: number;
  corniceHex?: number;
  ac?: number;
  margin?: number;
  glass?: number;
};

/**
 * A masonry wall with real recessed windows. From (ax,ay) to (bx,by), the outside is on the right-hand side
 * of that direction (so walk a footprint counter-clockwise).
 */
export function wall(b: Builder, ax: number, ay: number, bx: number, by: number, z0: number, z1: number, o: WallOpts) {
  const L = Math.hypot(bx - ax, by - ay);
  const dx = (bx - ax) / L, dy = (by - ay) / L;
  const nx = dy, ny = -dx; // outward
  const P = (u: number, z: number, out = 0): V3 => [ax + dx * u + nx * out, ay + dy * u + ny * out, z];
  const mat = o.mat ?? "brick";
  const bay = o.bay ?? 3.2, fl = o.floor ?? 3.5, ww = o.ww ?? 1.5, wh = o.wh ?? 2.1, rec = o.recess ?? 0.32;
  const margin = o.margin ?? 0.8;
  const col = b.shade(o.hex, 0.04);
  const q = (u0: number, u1: number, a: number, c: number, k: V3 = col, m = mat, out = 0) => {
    if (u1 - u0 < 0.01 || c - a < 0.01) return;
    b.quad(m, P(u0, a, out), P(u1, a, out), P(u1, c, out), P(u0, c, out), k);
  };
  const n = Math.floor((L - margin * 2) / bay);
  const nf = Math.floor((z1 - z0 - 1) / fl);
  if (n < 1 || nf < 1) {
    q(0, L, z0, z1);
    return;
  }
  const start = (L - n * bay) / 2;
  const top = z1 - 1.0; // window rows hang from the top so the parapet always reads right
  const base = top - nf * fl;
  q(0, L, z0, base);
  q(0, L, top, z1);
  const sash = o.frame ?? 0x2b2a28;
  for (let f = 0; f < nf; f++) {
    const fz = base + f * fl;
    const s = fz + (fl - wh) * 0.55, h = s + wh;
    q(0, L, fz, s);
    q(0, L, h, fz + fl);
    let u = 0;
    for (let i = 0; i < n; i++) {
      const c = start + (i + 0.5) * bay, a = c - ww / 2, e = c + ww / 2;
      q(u, a, s, h);
      u = e;
      const rv = b.shade(o.hex, 0.05);
      // reveals
      b.quad(mat, P(a, s), P(a, s, -rec), P(a, h, -rec), P(a, h), rv);
      b.quad(mat, P(e, s, -rec), P(e, s), P(e, h), P(e, h, -rec), rv);
      b.quad(mat, P(a, h), P(a, h, -rec), P(e, h, -rec), P(e, h), rv);
      b.quad("concrete", P(a, s, -rec), P(a, s), P(e, s), P(e, s, -rec), rv);
      // glass: each pane tilted very slightly so reflections never repeat
      const roll = rnd();
      const jx = (rnd() - 0.5) * 0.09, jz = (rnd() - 0.5) * 0.09;
      const nrm: V3 = [nx + dx * jx, ny + dy * jx, jz];
      const pane = (m: string, k: V3, za: number, zb: number, out: number) =>
        b.quad(m, P(a, za, out), P(e, za, out), P(e, zb, out), P(a, zb, out), k, undefined, m === "lit" || m === "paint" ? undefined : nrm);
      if (roll < 0.035) pane("lit", b.shade(pick([0xffc97a, 0xffdca8, 0xd9c08c]), 0.15), s, h, -rec);
      else {
        pane(paneMat(0.34), b.shade(o.glass ?? pick([0x1d2a36, 0x26333d, 0x18222b, 0x34424c]), 0.3), s, h, -rec);
        if (roll > 0.6) pane("paint", b.shade(pick([0xbdb39c, 0x8d8a83, 0xd3cbb8, 0x6c5a48]), 0.15), h - wh * (0.15 + rnd() * 0.5), h, -rec + 0.015);
      }
      // sash
      const fr = b.shade(sash, 0.15);
      const bar = (u0: number, u1: number, za: number, zb: number) => q(u0, u1, za, zb, fr, "paint", -rec + 0.04);
      bar(a, e, s, s + 0.09);
      bar(a, e, h - 0.09, h);
      bar(a, e, s + wh * 0.52, s + wh * 0.52 + 0.08);
      bar(a, a + 0.08, s, h);
      bar(e - 0.08, e, s, h);
      if (ww > 1.3) bar(c - 0.03, c + 0.03, s, h);
      // sill + lintel
      if (o.sill !== 0) {
        const sl = b.shade(o.corniceHex ?? 0xb9ae99, 0.12);
        const ledge = (za: number, zb: number) => {
          q(a - 0.12, e + 0.12, za, zb, sl, "concrete", 0.14);
          b.quad("concrete", P(a - 0.12, zb), P(a - 0.12, zb, 0.14), P(e + 0.12, zb, 0.14), P(e + 0.12, zb), sl);
        };
        ledge(s - 0.16, s);
        ledge(h, h + 0.24);
      }
      if (rnd() < (o.ac ?? 0.12)) {
        const au = c - 0.42;
        const k = b.shade(0x9d9c96, 0.2);
        q(au, au + 0.84, s, s + 0.5, k, "louvre", 0.35);
        b.quad("metal", P(au, s + 0.5, -rec), P(au, s + 0.5, 0.35), P(au + 0.84, s + 0.5, 0.35), P(au + 0.84, s + 0.5, -rec), k);
        b.quad("metal", P(au, s, -rec), P(au, s, 0.35), P(au, s + 0.5, 0.35), P(au, s + 0.5, -rec), k);
        b.quad("metal", P(au + 0.84, s, 0.35), P(au + 0.84, s, -rec), P(au + 0.84, s + 0.5, -rec), P(au + 0.84, s + 0.5, 0.35), k);
      }
    }
    q(u, L, s, h);
    if (o.cornice && f > 0 && (nf - f) % o.cornice === 0) band(b, ax, ay, bx, by, fz - 0.1, 0.42, 0.34, o.corniceHex ?? 0xc9bda4);
  }
}

/** projecting horizontal moulding */
export function band(b: Builder, ax: number, ay: number, bx: number, by: number, z: number, h: number, out: number, hex: number, mat = "concrete") {
  const L = Math.hypot(bx - ax, by - ay);
  const dx = (bx - ax) / L, dy = (by - ay) / L;
  const nx = dy, ny = -dx;
  const n = Math.max(1, Math.round(L / 1.6));
  for (let i = 0; i < n; i++) {
    const u0 = (L * i) / n + 0.012 - (i === 0 ? out : 0), u1 = (L * (i + 1)) / n - 0.012 + (i === n - 1 ? out : 0);
    const P = (u: number, zz: number, o: number): V3 => [ax + dx * u + nx * o, ay + dy * u + ny * o, zz];
    const k = b.shade(hex, 0.1);
    b.quad(mat, P(u0, z, out), P(u1, z, out), P(u1, z + h, out), P(u0, z + h, out), k);
    b.quad(mat, P(u0, z + h, out), P(u1, z + h, out), P(u1, z + h, -0.1), P(u0, z + h, -0.1), k);
    b.quad(mat, P(u0, z, 0), P(u1, z, 0), P(u1, z, out), P(u0, z, out), k);
    b.quad(mat, P(u1, z, out), P(u1, z, 0), P(u1, z + h, 0), P(u1, z + h, out), k);
    b.quad(mat, P(u0, z, 0), P(u0, z, out), P(u0, z + h, out), P(u0, z + h, 0), k);
  }
}

/** rectangular block with windows, roof slab and parapet */
export function block(b: Builder, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, o: WallOpts & { roofHex?: number; parapet?: number; sides?: string }) {
  const sides = o.sides ?? "SENW";
  const w = (on: string, ax: number, ay: number, bx: number, by: number) => {
    if (sides.includes(on)) wall(b, ax, ay, bx, by, z0, z1, o);
    else b.quad(o.mat ?? "brick", [ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z1], b.shade(o.hex, 0.03));
  };
  w("S", x0, y0, x1, y0);
  w("E", x1, y0, x1, y1);
  w("N", x1, y1, x0, y1);
  w("W", x0, y1, x0, y0);
  b.box("roof", x0, y0, z1 - 0.3, x1, y1, z1, o.roofHex ?? 0x6a665e, "zxXyY");
  const ph = o.parapet ?? 1.0;
  if (ph > 0) parapet(b, x0, y0, x1, y1, z1, ph, o.hex, o.corniceHex, o.mat);
}

export function parapet(b: Builder, x0: number, y0: number, x1: number, y1: number, z: number, h: number, hex: number, cap = 0xbdb2a0, mat = "brick") {
  const t = 0.35;
  b.box(mat, x0, y0, z, x1, y0 + t, z + h, hex);
  b.box(mat, x0, y1 - t, z, x1, y1, z + h, hex);
  b.box(mat, x0, y0 + t, z, x0 + t, y1 - t, z + h, hex);
  b.box(mat, x1 - t, y0 + t, z, x1, y1 - t, z + h, hex);
  band(b, x0, y0, x1, y0, z + h, 0.16, 0.1, cap);
  band(b, x1, y0, x1, y1, z + h, 0.16, 0.1, cap);
  band(b, x1, y1, x0, y1, z + h, 0.16, 0.1, cap);
  band(b, x0, y1, x0, y0, z + h, 0.16, 0.1, cap);
  b.box("concrete", x0, y0, z + h, x1, y0 + t, z + h + 0.15, cap);
  b.box("concrete", x0, y1 - t, z + h, x1, y1, z + h + 0.15, cap);
  b.box("concrete", x0, y0 + t, z + h, x0 + t, y1 - t, z + h + 0.15, cap);
  b.box("concrete", x1 - t, y0 + t, z + h, x1, y1 - t, z + h + 0.15, cap);
}
