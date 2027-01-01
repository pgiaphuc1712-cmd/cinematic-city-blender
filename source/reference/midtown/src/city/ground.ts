/** Streets, markings, plaza, street furniture and trees. */
import { Builder, V3, pick, rnd, rr } from "./builder";
import { Props } from "./props";

export const CROSS: [number, number][] = [[-10.6, -0.6], [76, 92], [184, 196], [284, 296], [-230, -216]];
export const ROAD_X: [number, number] = [-15.5, 7.6];

export function ground(b: Builder, _pr: Props) {
  b.box("road", -700, -600, -1, 700, 1100, 0, 0x85837f, "zxXyY");
  // pavements between the streets
  const ys = [-600, -230, -216, -10.6, -0.6, 76, 92, 184, 196, 284, 296, 1100];
  const gaps = (a: number, c: number) => CROSS.some(([u, v]) => a === u && c === v);
  for (let i = 0; i < ys.length - 1; i++) {
    const a = ys[i], c = ys[i + 1];
    if (gaps(a, c)) continue;
    for (const [x0, x1] of [[-100, ROAD_X[0]], [ROAD_X[1] + 5.4, 104], [-700, -118], [122, 700]]) {
      b.box("pave", x0, a, 0, x1, c, 0.16, 0xb8b1a4);
      b.box("concrete", x0 - 0.18, a - 0.18, 0, x1 + 0.18, c + 0.18, 0.13, 0xb5b0a4);
    }
  }
  // pedestrian extension on the right of the avenue
  for (const [a, c] of [[-75, -10.6], [12, 70], [98, 180]]) b.box("pave", 7.6, a, 0, 13, c, 0.07, 0x8f8a84);

  const paint = (x0: number, y0: number, x1: number, y1: number, hex = 0xd9d6cc) => b.box("paint", x0, y0, 0, x1, y1, 0.012 + rnd() * 0.004, hex, "zxXyY");
  const inCross = (y: number) => CROSS.some(([u, v]) => y > u - 5 && y < v + 5);
  // lane lines
  for (let y = -320; y < 600; y += 5) {
    if (inCross(y)) continue;
    for (const x of [-11.2, -7.8, -0.9, 3.1]) if (rnd() > 0.05) paint(x - 0.07, y, x + 0.07, y + 2.6, 0xbfbcb2);
    paint(-4.75, y, -4.55, y + 5, 0xd9a62a);
    paint(-4.35, y, -4.15, y + 5, 0xd9a62a);
  }
  // crosswalks + stop lines
  for (const [u, v] of CROSS.slice(0, 4)) {
    for (const [a, c] of [[u - 4.6, u - 0.6], [v + 0.6, v + 4.6]])
      for (let x = ROAD_X[0] + 0.5; x < ROAD_X[1] - 0.5; x += 1.05) paint(x, a + rr(-0.05, 0.05), x + 0.52, c);
    paint(-4.3, u - 5.6, ROAD_X[1] - 0.2, u - 5.15);
    paint(ROAD_X[0] + 0.2, v + 5.15, -4.6, v + 5.6);
    for (const [a, c] of [[ROAD_X[0] - 4.6, ROAD_X[0] - 0.6], [ROAD_X[1] + 5.9, ROAD_X[1] + 9.9]])
      for (let y = u + 0.5; y < v - 0.5; y += 1.05) paint(a, y, c, y + 0.52);
    for (let x = -100; x < 100; x += 5) if (x < ROAD_X[0] - 7 || x > ROAD_X[1] + 12) paint(x, (u + v) / 2 - 0.08, x + 2.6, (u + v) / 2 + 0.08);
  }
  // tar patches, manholes
  for (let i = 0; i < 260; i++) {
    const x = rr(ROAD_X[0], ROAD_X[1] - 2), y = rr(-180, 330);
    b.box("road", x, y, 0, x + rr(0.5, 2.4), y + rr(0.8, 6), 0.004 + rnd() * 0.004, pick([0x6a6a6c, 0x98958f, 0x75757a]), "zxXyY");
  }
  for (let i = 0; i < 70; i++) b.disc("metal", rr(ROAD_X[0] + 1, ROAD_X[1] - 1), rr(-170, 300), 0.018, 0.45, b.shade(0x4a453f), 14);
  // litter and gum
  for (let i = 0; i < 2600; i++) {
    const x = rnd() > 0.5 ? rr(-24, -15.8) : rr(13.2, 18), y = rr(-150, 190);
    if (inCross(y)) continue;
    const s = rr(0.04, 0.16);
    b.box("paint", x, y, 0.16, x + s, y + s * 0.7, 0.175, pick([0x2c2a27, 0x33302c, 0xd5d0c2, 0x8a6a4a]), "zxXyY");
  }

  plaza(b);
  furniture(b);
}

function plaza(b: Builder) {
  const Z = 0.22;
  b.box("brick", -58, -118, 0.16, -24.4, -10.9, Z, 0xa2634f, "zxXyY");
  // paving as flat brick-red flags with pale inlays
  for (let x = -58; x < -24.5; x += 2.1)
    for (let y = -116; y < -12; y += 2.1)
      b.box("pave", x, y, Z, x + 2.07, y + 2.07, Z + 0.006, pick([0xa96b56, 0x9c604d, 0xb0735c, 0x935a4a]), "zxXyY");
  for (let y = -112; y < -14; y += 12.6) b.box("pave", -58, y, Z, -31, y + 0.45, Z + 0.015, 0xc9bca8, "zxXyY");
  // pale bench strip beside the hedge
  b.box("stone", -31.6, -51.5, Z, -30.5, -16.5, 0.72, 0xc9c0ae);
  // raised hedge bed
  b.box("stone", -30.5, -50, Z, -25.4, -16.2, 0.95, 0xa58f7c);
  b.box("dark", -30.15, -49.7, 0.95, -25.75, -16.5, 0.98, 0x241c14);
  for (let i = 0; i < 900; i++) bush(b, rr(-29.7, -26.2), rr(-49.2, -17), 0.9, rr(0.5, 0.85));
  // wedge planters / ramps (the angled brick triangles)
  const wedge = (ax: number, ay: number, bx: number, by: number, w: number, h: number) => {
    const L = Math.hypot(bx - ax, by - ay), nx = (-(by - ay) / L) * w, ny = ((bx - ax) / L) * w;
    const A: V3 = [ax, ay, Z + 0.1], B: V3 = [bx, by, Z + h], C: V3 = [bx + nx, by + ny, Z + h], D: V3 = [ax + nx, ay + ny, Z + 0.1];
    b.quad("brick", A, B, C, D, b.shade(0xb26e58));
    b.quad("brick", [ax, ay, Z], [bx, by, Z], B, A, b.shade(0x8c5040));
    b.quad("brick", [bx + nx, by + ny, Z], [ax + nx, ay + ny, Z], D, C, b.shade(0x8c5040));
    b.quad("brick", [bx, by, Z], [bx + nx, by + ny, Z], C, B, b.shade(0x7c4537));
    b.beam("stone", A, B, 0.3, 0xcbbfa8);
    b.beam("stone", D, C, 0.3, 0xcbbfa8);
  };
  wedge(-44, -27, -33, -15, 2.4, 1.7);
  wedge(-53, -17, -45, -27, 2.2, 1.4);
  wedge(-40, -62, -27, -53, 2.6, 1.8);
  wedge(-55, -80, -36, -73, 3, 1.4);
  // oval glass kiosk
  const ov = (z: number, rx: number, ry: number, hex: number, m: string) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pts.push([-40.2 + Math.sign(c) * Math.abs(c) ** 0.8 * rx, -35.3 + Math.sign(s) * Math.abs(s) ** 0.6 * ry]);
    }
    b.poly(m, pts, z, hex);
    return pts;
  };
  const p = ov(3.9, 2.2, 3.6, 0xe6e4de, "paint");
  ov(3.93, 1.55, 2.9, 0x35383c, "metal");
  p.forEach(([x, y], i) => {
    const [x2, y2] = p[(i + 1) % p.length];
    b.quad("paint", [x, y, 3.4], [x2, y2, 3.4], [x2, y2, 3.9], [x, y, 3.9], b.shade(0xe6e4de));
    const s = (v: number, c: number) => c + (v - c) * 0.82;
    b.quad("glass", [s(x, -40.2), s(y, -35.3), Z], [s(x2, -40.2), s(y2, -35.3), Z], [s(x2, -40.2), s(y2, -35.3), 3.4], [s(x, -40.2), s(y, -35.3), 3.4], b.shade(0x86a3ae));
  });
  // two striped news stands
  for (const y of [-34.3, -44.3]) {
    b.box("glass", -47, y - 3, Z, -43.6, y + 3, 2.8, 0x5c6f7c);
    for (let k = -3.2; k < 3.2; k += 0.5) b.box("paint", -47.3, y + k, 2.8, -43.3, y + k + 0.46, 3.05, Math.round(k * 2) % 2 ? 0xdcdad3 : 0x8f969c, "");
  }
}

export function bush(b: Builder, x: number, y: number, z: number, r: number) {
  for (let i = 0; i < 16; i++) {
    const a = rr(0, 6.28), t = rr(0, 1.4), R = r * rr(0.6, 1);
    leafCard(b, [x + Math.cos(a) * Math.sin(t) * R, y + Math.sin(a) * Math.sin(t) * R, z + Math.cos(t) * R], r * 0.5, pick([0x3f6b2c, 0x4f7d33, 0x335a27, 0x5d8a3a]));
  }
}

function leafCard(b: Builder, p: V3, s: number, hex: number) {
  const a = rr(0, 6.28), t = rr(-0.7, 0.7);
  const u: V3 = [Math.cos(a) * s, Math.sin(a) * s, 0];
  const v: V3 = [-Math.sin(a) * Math.cos(t) * s, Math.cos(a) * Math.cos(t) * s, Math.sin(t) * s];
  b.quad("leaf", [p[0] - u[0], p[1] - u[1], p[2]], [p[0] - v[0], p[1] - v[1], p[2] - v[2]], [p[0] + u[0], p[1] + u[1], p[2]], [p[0] + v[0], p[1] + v[1], p[2] + v[2]], b.shade(hex, 0.2));
}

export function tree(b: Builder, x: number, y: number, h = 7) {
  b.cyl("wood", x, y, 0.1, h * 0.55, 0.22, 0.13, 0x5c4a38, 8);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    b.beam("wood", [x, y, h * 0.45], [x + Math.cos(a) * h * 0.2, y + Math.sin(a) * h * 0.2, h * 0.75], 0.09, 0x5c4a38);
  }
  for (let i = 0; i < 1100; i++) {
    const a = rr(0, 6.28), c = rr(-1, 1), R = Math.cbrt(rnd()) * h * 0.38, s = Math.sqrt(1 - c * c);
    leafCard(b, [x + Math.cos(a) * s * R, y + Math.sin(a) * s * R, h * 0.76 + c * R * 0.75], rr(0.14, 0.3), pick([0x6f9a38, 0x86ab42, 0x5a8530, 0x97b94d]));
  }
  b.box("rust", x - 0.8, y - 0.8, 0.16, x + 0.8, y + 0.8, 0.2, 0x3a2e26);
}

export function umbrella(b: Builder, x: number, y: number, r: number, c1: number, c2 = 0xeeeae0, z = 2.5) {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, c = ((i + 1) / 8) * Math.PI * 2;
    const A: V3 = [x + Math.cos(a) * r, y + Math.sin(a) * r, z], B: V3 = [x + Math.cos(c) * r, y + Math.sin(c) * r, z], T: V3 = [x, y, z + r * 0.38];
    b.quad("paint", A, B, T, T, b.shade(i % 2 ? c1 : c2, 0.05));
  }
  b.beam("metal", [x, y, 0.2], [x, y, z + r * 0.4], 0.06, 0x999999);
}

function furniture(b: Builder) {
  // street trees
  for (const [x, y] of [[-19.4, -57], [-19.2, -17.5], [-19.6, -22.5], [-19.2, -27], [16.3, 38], [16, -76], [16.2, 60], [-21, 108], [-20.6, 118], [-20.8, 128], [16, 108], [16.4, 120], [-20, 150], [-20, 162], [16, 150], [-19.5, -92], [-53, -14], [-55, -62]]) tree(b, x, y, rr(6, 8));
  for (let x = -96; x < -62; x += 9) tree(b, x, -14, 6);
  // cafe umbrellas + tables
  for (const [x, y] of [[-44, -48.6], [-41.6, -46.8], [-39.6, -49.2], [-46.9, -49.3], [-42.2, -55.6], [-46.1, -57.2], [-44.6, -61.8], [-39.9, -63.4], [-47.4, -66.4], [-43.6, -68.5], [-36.2, -56.5], [-35.6, -66.2], [-50, -88], [-44, -94]]) {
    b.cyl("paint", x, y, 0.95, 1.0, 0.55, 0.55, pick([0x2f6a4a, 0xa83a2c]), 10);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + rr(0, 1);
      b.box("metal", x + Math.cos(a) - 0.22, y + Math.sin(a) - 0.22, 0.22, x + Math.cos(a) + 0.22, y + Math.sin(a) + 0.22, 0.68, 0x3b3b3b);
    }
  }
  for (const [x, y, c] of [[-19.5, -37, 0xc22d22], [10.2, 22, 0xc22d22], [10.4, 31, 0x2f7d59], [10, 50, 0xc22d22], [10.6, 60, 0x2a5fb0], [10.2, -20, 0xc22d22], [15.5, -70, 0xc22d22], [-20, 66, 0xe6b12a], [10, 110, 0xc22d22], [-19, 103, 0x2a5fb0]]) {
    umbrella(b, x, y, 1.5, c);
    b.box("metal", x - 0.5, y - 0.9, 0.16, x + 0.5, y + 0.9, 1.25, 0xaaada8);
  }
  for (const y of [19, 22.4, 25.8, 29.2, 36, 39.4, 50.5, 53.9, 57.3, -30, -26, -42]) {
    b.cyl("stone", 8.6, y, 0.07, 0.9, 0.65, 0.8, 0xb9b1a0, 12);
    bush(b, 8.6, y, 0.8, 0.75);
  }
  const bollard = (x: number, y: number) => b.cyl("metal", x, y, 0.1, 1.05, 0.11, 0.11, 0xc5c8c6, 8);
  for (let y = -72; y < -57; y += 1.9) bollard(-23.4, y);
  for (let y = 14; y < 66; y += 2.6) bollard(7.7, y);
  for (let y = -70; y < -14; y += 2.6) bollard(7.7, y);
  // lamp posts + traffic signals
  for (let y = -150; y < 320; y += 27) {
    for (const [x, d] of [[-16.2, 1], [13.8, -1]]) {
      b.cyl("metal", x, y + 8, 0, 8.6, 0.14, 0.09, 0x3c4044, 8);
      b.beam("metal", [x, y + 8, 8.5], [x + d * 2.4, y + 8, 8.9], 0.1, 0x3c4044);
      b.box("metal", x + d * 2.1, y + 7.75, 8.7, x + d * 2.9, y + 8.25, 8.95, 0x2b2e31, "");
      b.box("lamp", x + d * 2.2, y + 7.8, 8.66, x + d * 2.8, y + 8.2, 8.7, 0xffd9a0, "");
    }
  }
  for (const [u, v] of CROSS.slice(0, 3))
    for (const [x, y, d] of [[-16.4, u - 1, 1], [8.4, v + 1, -1]]) {
      b.cyl("metal", x, y, 0, 6.2, 0.16, 0.12, 0x2b2d2f, 8);
      b.beam("metal", [x, y, 6.1], [x + d * 7, y, 6.3], 0.14, 0x2b2d2f);
      for (const k of [3.5, 6.6]) {
        b.box("paint", x + d * k - 0.2, y - 0.25, 5.1, x + d * k + 0.2, y + 0.25, 6.2, 0xc99a1c, "");
        b.box("lamp", x + d * k - 0.12, y - 0.29, 5.8, x + d * k + 0.12, y - 0.25, 6.05, 0xff3b25, "");
      }
    }
  // bins, mailboxes, hydrants, cabinets
  for (let i = 0; i < 260; i++) {
    const left = rnd() > 0.5;
    const x = left ? rr(-17.2, -16.3) : rr(13.5, 14.3), y = rr(-140, 260);
    if (CROSS.some(([u, v]) => y > u - 2 && y < v + 2)) continue;
    b.box("metal", x, y, 0.16, x + rr(0.4, 0.8), y + rr(0.4, 1), rr(0.7, 1.4), pick([0x2f4a3a, 0x1f4f9a, 0xa42a20, 0x55585a, 0x8b8d89]));
  }
  // road works
  for (const [x, y] of [[-12.5, -47.4], [-12.2, -46.3], [-12.4, -45.1], [-13.6, -44.6], [-13.7, -48], [6.4, 127.8], [6.1, 129.6], [6.3, 131.6]]) {
    b.cyl("paint", x, y, 0, 0.75, 0.22, 0.05, 0xff6a13, 8);
    b.ring("paint", x, y, 0.45, 0.13, 0.06, 0.09, 0xf2f0ea, 8);
  }
  // sidewalk sheds on the far avenue
  for (let y = 176; y < 196; y += 3) for (const x of [-16.7, 12.2]) b.box("wood", x, y, 3.2, x + 2.6, y + 2.9, 3.6, 0x3c5a49, "");
}
