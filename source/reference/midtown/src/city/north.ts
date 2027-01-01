/** Everything beyond the first cross street: theatre block, LED billboards, burger building, dark towers. */
import { Builder, V3, paneMat, pick, rnd, rr } from "./builder";
import { block, parapet, wall } from "./facade";
import { Props } from "./props";

const W1: [number, number, number] = [1.1, 1.1, 1.1];

/** textured sign quad from bottom-left, bottom-right */
function sign(b: Builder, mat: string, a: [number, number], c: [number, number], z0: number, z1: number, uv = [0, 0, 1, 1], k = W1) {
  const [u0, v0, u1, v1] = uv;
  b.quad(mat, [a[0], a[1], z0], [c[0], c[1], z0], [c[0], c[1], z1], [a[0], a[1], z1], k, [u0, v0, u1, v0, u1, v1, u0, v1]);
}

function curved(b: Builder, mat: string, pts: [number, number][], z0: number, z1: number) {
  for (let i = 0; i < pts.length - 1; i++) sign(b, mat, pts[i], pts[i + 1], z0, z1, [i / (pts.length - 1), 0, (i + 1) / (pts.length - 1), 1]);
}

const bez = (a: number[], c: number[], d: number[], n = 20): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * c[k] + t * t * d[k]) as [number, number];
  });

export function north(b: Builder, pr: Props) {
  // ---------------- MID: low theatre / retail block
  const low = { mat: "concrete", hex: 0xc79f63, bay: 3.4, floor: 4, ww: 2.2, wh: 2.4, parapet: 0.8 };
  block(b, -57, 3.6, -25.4, 66, 0, 8.4, { ...low, sides: "W" });
  block(b, -25.4, 3.6, -18, 66, 0, 8.4, { ...low, mat: "stone", hex: 0xcfc6b2, sides: "E" });
  b.box("roof", -56.6, 4, 8.4, -18.4, 65.6, 8.5, 0x9d998f, "zxXyY");
  for (let x = -56; x < -20; x += 4) {
    b.box("glass", x, 3.45, 0.3, x + 3.4, 3.6, 4.2, 0x5b6a76);
    sign(b, "sShops", [x, 3.38], [x + 3.4, 3.38], 4.4, 5.5, [(Math.abs(x) % 6) / 6, 0, (Math.abs(x) % 6) / 6 + 1 / 6, 1]);
  }
  b.box("metal", -51.2, 3.1, 5.7, -34, 3.6, 8.1, 0x1a2f6e);
  sign(b, "sDrip", [-51, 3.06], [-34.2, 3.06], 5.85, 7.95);
  b.box("paint", -30, 2.2, 4.4, -20, 3.6, 4.8, 0x2a2a2e, "");
  sign(b, "sTheatre", [-29.6, 2.15], [-20.4, 2.15], 4.9, 6.6);
  pr.clutter(-56, 30, -36, 65, 8.5, 1.8);
  pr.clutter(-56, 5, -36, 20, 8.5, 1.5);
  pr.clutter(-35, 5, -19, 14, 8.5, 2);
  pr.clutter(-35, 30, -19, 52, 8.5, 2.2);
  // solar / skylight field
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 9; j++) b.box("glass", -55 + i * 3, 17 + j * 1.4, 8.6, -52.4 + i * 3, 18 + j * 1.4, 9.1 + 0.02 * j, 0x6f87a8, "z");

  // ---------------- BB1: curved LED tower with GET INSPIRED
  const front = bez([-31, 16.9], [-24.8, 16.3], [-18.2, 22.6]);
  curved(b, "sInspire", front, 11, 35.6);
  const shell = (pts: [number, number][], z0: number, z1: number, hex: number) => {
    for (let i = 0; i < pts.length - 1; i++)
      b.quad("metal", [pts[i][0], pts[i][1], z0], [pts[i + 1][0], pts[i + 1][1], z0], [pts[i + 1][0], pts[i + 1][1], z1], [pts[i][0], pts[i][1], z1], b.shade(hex));
  };
  shell([[-34.1, 28.2], [-31, 16.9]], 10.3, 36.1, 0x8d9092);
  shell([[-18.2, 22.6], [-17.9, 29], [-34.1, 28.2]], 10.3, 36.1, 0x77797b);
  sign(b, "sSide", [-33.9, 27], [-31.3, 17.5], 11.3, 35.2);
  b.poly("roof", [...front, [-17.9, 29], [-34.1, 28.2]], 35.7, 0x55554f);
  for (const z of [10.6, 36.1])
    for (let i = 0; i < front.length - 1; i++) b.beam("paint", [front[i][0], front[i][1] - 0.5, z], [front[i + 1][0], front[i + 1][1] - 0.5, z], 1, 0xd8d8d4, 0.35);
  for (let k = 0; k < 9; k++) b.box("dark", -31.6 + k * 0.72, 25.6, 35.7, -31.05 + k * 0.72, 27, 36.6, 0x17181a);
  pr.clutter(-31, 20, -20, 25, 35.7, 1.4);
  for (const [x, y] of [[-30.2, 18.6], [-25, 19.4], [-19.4, 23.6], [-19.2, 28], [-32.8, 27.2]]) b.beam("metal", [x, y, 8], [x, y, 10.4], 0.45, 0x888b8c);

  // ---------------- BB2: flat LED tower behind
  const f2: [number, number][] = Array.from({ length: 13 }, (_, i) => [-34.2 + (14 * i) / 12, 57.2 - 0.45 * Math.sin((Math.PI * i) / 12)]);
  curved(b, "sGeneral", f2, 10.4, 34);
  curved(b, "sTicker", f2.map(([x, y]) => [x, y - 0.25]), 34.2, 35.9);
  b.box("metal", -34.75, 56, 36, -20.15, 56.6, 39.7, 0x55585c);
  sign(b, "sTicker", [-34.6, 55.96], [-20.3, 55.96], 36.2, 39.5, [0.3, 0, 0.75, 1]);
  shell([[-36.9, 66.2], [-34.2, 57.2]], 9.6, 38.3, 0x8d9092);
  shell([[-20.2, 57.2], [-18.3, 57.9], [-21, 65], [-31.8, 66.4], [-36.9, 66.2]], 9.6, 38.3, 0x74767a);
  sign(b, "sSide", [-36.6, 64.5], [-34.5, 57.8], 10.6, 29.6);
  b.poly("roof", [[-34.2, 57.2], [-20.2, 57.2], [-18.3, 57.9], [-21, 65], [-31.8, 66.4], [-36.9, 66.2]], 37.6, 0x9a9a94);
  pr.clutter(-33, 58.5, -22, 64, 37.6, 1.8);
  for (const [x, y] of [[-33, 58.2], [-20, 58.6], [-22.5, 62.5], [-35.6, 65]]) b.beam("metal", [x, y, 8], [x, y, 10], 0.45, 0x777777);

  // ---------------- TRIPLE: brick loft with the wrap-around burger ad
  const loft = { hex: 0x9a6b48, bay: 2.9, floor: 3.9, ww: 1.8, wh: 2.6, corniceHex: 0xcdbd9c, cornice: 5 };
  wall(b, 14.6, 8.5, 46.7, 8.5, 5, 66.5, loft);
  wall(b, 14.6, 28.6, 14.6, 8.5, 5, 66.5, loft);
  wall(b, 46.7, 8.5, 46.7, 28.6, 0, 66.5, loft);
  wall(b, 46.7, 28.6, 14.6, 28.6, 0, 66.5, loft);
  b.box("roof", 14.6, 8.5, 66.2, 46.7, 28.6, 66.5, 0x4f4a43, "zxXyY");
  parapet(b, 14.6, 8.5, 46.7, 28.6, 66.5, 1.4, 0x8d6242, 0xcdbd9c);
  pr.clutter(15.5, 9.5, 45.5, 27.5, 67, 1.6);
  pr.woodTank(40, 22, 66.5, 2, 4, 3);
  b.box("metal", 14, 7.5, 14, 38, 8.4, 41.8, 0x2a2a2c, "");
  sign(b, "sTriple", [14.2, 7.4], [33, 7.4], 14.3, 41.5);
  sign(b, "sTriple", [33.2, 7.4], [37.8, 7.4], 14.3, 41.5, [0, 0, 0.3, 1]);
  sign(b, "sTriple", [13.4, 22], [13.4, 7.8], 14.3, 41.5);
  b.box("metal", 13.5, 7.8, 14, 14.5, 22, 41.8, 0x2a2a2c, "x");
  b.box("dark", 13.6, 7.6, 0, 46.7, 8.5, 5, 0x222021);
  sign(b, "sVR", [13.75, 7.3], [19.6, 7.3], 8.95, 13);
  sign(b, "sRed", [13.65, 7.3], [19.4, 7.3], 5.2, 8.7);
  b.box("metal", 13.1, 5.6, 2.4, 21.4, 7.6, 4.95, 0x222427, "");
  sign(b, "sFinance", [13.2, 5.56], [21.3, 5.56], 2.5, 4.85);
  for (let x = 23; x < 45; x += 4.4) sign(b, "sShops", [x, 7.55], [x + 4, 7.55], 3.6, 4.8, [(Math.round(x) % 6) / 6, 0, (Math.round(x) % 6) / 6 + 1 / 6, 1]);

  // sister building + blade sign
  block(b, 14.6, 31.8, 46.7, 60, 0, 46, { ...loft, hex: 0x86725f });
  pr.clutter(15.5, 33, 45.5, 59, 46, 1.4);
  pr.woodTank(26, 48, 46, 2, 3.8, 3);
  b.box("metal", 12, 38.6, 14.5, 14.2, 39.4, 47.5, 0x14307a, "");
  sign(b, "sDripV", [12.05, 38.55], [14.15, 38.55], 15, 47);
  for (const z of [16, 30, 45]) b.beam("metal", [14, 39, z], [14.6, 39, z], 0.25, 0x333333);
  block(b, 15, 62, 44, 70, 0, 26, { ...loft, hex: 0xa88a70 });

  // ---------------- dark curtain-wall towers (top right)
  const curtain = (x0: number, y0: number, x1: number, y1: number, h: number, bay: number, fl: number, rib: number) => {
    const faces: [number, number, number, number][] = [[x0, y0, x1, y0], [x0, y1, x0, y0], [x1, y0, x1, y1], [x1, y1, x0, y1]];
    for (const [ax, ay, cx, cy] of faces) {
      const L = Math.hypot(cx - ax, cy - ay), dx = (cx - ax) / L, dy = (cy - ay) / L, nx = dy, ny = -dx;
      const n = Math.round(L / bay), w = L / n;
      const P = (u: number, z: number, o = 0): V3 => [ax + dx * u + nx * o, ay + dy * u + ny * o, z];
      for (let z = 0; z < h; z += fl) {
        for (let i = 0; i < n; i++) {
          const lit = rnd() < 0.012;
          b.quad(lit ? "lit" : paneMat(0.16), P(i * w, z + 0.9), P((i + 1) * w, z + 0.9), P((i + 1) * w, z + fl), P(i * w, z + fl), b.shade(lit ? 0xd9b47a : 0x34465c, 0.22), undefined,
            lit ? undefined : [nx + rr(-0.03, 0.03), ny + rr(-0.03, 0.03), rr(-0.03, 0.03)]);
        }
        b.quad("metal", P(0, z, 0.05), P(L, z, 0.05), P(L, z + 0.9, 0.05), P(0, z + 0.9, 0.05), b.shade(0x2a2c2f));
      }
      for (let i = 0; i <= n; i++) b.beam("metal", P(i * w, 0, rib / 2), P(i * w, h, rib / 2), 0.18, rib > 0.3 ? 0x55534e : 0x3c3f43, rib);
    }
    b.box("roof", x0, y0, h - 0.2, x1, y1, h, 0x35332f, "zxXyY");
    parapet(b, x0, y0, x1, y1, h, 1.2, 0x3a3b3d, 0x66676a, "metal");
    pr.clutter(x0 + 1, y0 + 1, x1 - 1, y1 - 1, h, 0.5);
  };
  curtain(47.3, -12, 79, 24, 150, 2.4, 3.55, 0.45);
  curtain(80.5, -8, 116, 28, 132, 1.5, 4.3, 0.25);
  curtain(48, 34, 84, 68, 72, 2.6, 3.8, 0.35);

  // ---------------- blocks past the second cross street
  const styles = [0xa98a6c, 0x8b5c44, 0xc4b59c, 0x6f6259, 0x9c9488, 0xb08a5e, 0x7d4f3c, 0xcfc4b0];
  const row = (x0: number, x1: number, y0: number, y1: number, hMin: number, hMax: number, side: string) => {
    let y = y0;
    while (y < y1 - 8) {
      const d = Math.min(y1 - y, rr(14, 30)), h = rr(hMin, hMax), hex = pick(styles);
      block(b, x0, y, x1, y + d - 0.4, 0, h, { hex, mat: rnd() < 0.5 ? "brick" : "stone", bay: rr(2.8, 3.8), floor: rr(3.6, 4.4), ww: 1.7, wh: 2.3, sides: "S" + side, ac: 0.05 });
      pr.clutter(x0 + 0.5, y + 0.5, x1 - 0.5, y + d - 1, h, 0.6);
      if (rnd() < 0.35) pr.woodTank((x0 + x1) / 2 + rr(-5, 5), y + d / 2, h, 2, 3.8, 2.8);
      y += d;
    }
  };
  row(-52, -20, 99, 182, 14, 34, "E");
  row(-95, -53, 99, 182, 24, 70, "E");
  row(15, 48, 99, 182, 30, 82, "W");
  row(50, 100, 99, 182, 40, 110, "W");
  row(-50, -19, 198, 282, 25, 75, "E");
  row(15, 50, 198, 282, 30, 90, "W");
  row(-98, -52, 198, 282, 30, 90, "E");
  row(52, 100, 198, 282, 30, 90, "W");
  // big ads up the avenue
  sign(b, "sRed", [-40, 98.9], [-24, 98.9], 8, 20);
  sign(b, "sSunny", [20, 98.9], [40, 98.9], 12, 23);
  sign(b, "sFitness", [-49, 98.9], [-45, 98.9], 6, 28);
  sign(b, "sFinance", [17, 197.9], [45, 197.9], 20, 27);
  sign(b, "sVR", [-42, 197.9], [-24, 197.9], 14, 27);

  // west of the theatre block, toward the tower side
  block(b, -96, 6, -60, 36, 0, 30, { hex: 0x9c9488, mat: "stone", sides: "SE", bay: 3.4 });
  block(b, -96, 38, -66, 68, 0, 22, { hex: 0x8b5c44, sides: "SE" });
  pr.clutter(-95, 7, -61, 35, 30, 1);
  pr.clutter(-95, 39, -67, 67, 22, 1);
  pr.steam.push({ p: [-45, 40, 10], scale: 0.7 }, { p: [-13.3, -46.2, 0.5], scale: 0.4 }, { p: [7.1, 129.8, 0.5], scale: 0.5 });
}
