/** The foreground: the finned slab tower on the left and the art-deco brick blocks on the right. */
import { Builder, V3, paneMat, pick, rnd, rr } from "./builder";
import { band, block, parapet, wall } from "./facade";
import { Props } from "./props";

export function tower(b: Builder, pr: Props) {
  const X0 = -100, X1 = -49.5, Y0 = -132, Y1 = -19.9, ZL = 9.2, H = 5.93, NF = 18;
  const ZLEDGE = ZL + NF * H, ZROOF = 120.5, ZTOP = 126.3;
  const CON = 0x9b958a, PALE = 0xbcb5a6;

  // face: origin, direction (u), outward normal
  const faces: { o: [number, number]; d: [number, number]; L: number; bay: number; n: number }[] = [
    { o: [X1 - 0.9, Y0 + 0.9], d: [0, 1], L: Y1 - Y0 - 1.8, bay: 6.15, n: 18 },
    { o: [X0 + 0.9, Y0 + 0.9], d: [1, 0], L: X1 - X0 - 1.8, bay: 6.85, n: 7 },
    { o: [X1 - 0.9, Y1 - 0.9], d: [-1, 0], L: X1 - X0 - 1.8, bay: 6.85, n: 7 },
    { o: [X0 + 0.9, Y1 - 0.9], d: [0, -1], L: Y1 - Y0 - 1.8, bay: 6.15, n: 18 },
  ];
  for (const f of faces) {
    const [dx, dy] = f.d, nx = dy, ny = -dx;
    const P = (u: number, out: number, z: number): V3 => [f.o[0] + dx * u + nx * out, f.o[1] + dy * u + ny * out, z];
    const bay = f.L / f.n;
    /** box in face space */
    const fb = (m: string, u0: number, u1: number, o0: number, o1: number, z0: number, z1: number, hex: number) => {
      const k = b.shade(hex, 0.07);
      b.quad(m, P(u0, o1, z0), P(u1, o1, z0), P(u1, o1, z1), P(u0, o1, z1), k);
      b.quad(m, P(u0, o0, z0), P(u0, o1, z0), P(u0, o1, z1), P(u0, o0, z1), k);
      b.quad(m, P(u1, o1, z0), P(u1, o0, z0), P(u1, o0, z1), P(u1, o1, z1), k);
      b.quad(m, P(u0, o1, z1), P(u1, o1, z1), P(u1, o0, z1), P(u0, o0, z1), k);
    };
    for (let i = 0; i < f.n; i++) {
      const u0 = i * bay, u1 = u0 + bay;
      for (let s = 0; s < NF; s++) {
        const z = ZL + s * H;
        // three panes per bay, each slightly out of true
        for (let w = 0; w < 3; w++) {
          const a = u0 + 0.5 + (w * (bay - 1)) / 3, e = u0 + 0.5 + ((w + 1) * (bay - 1)) / 3;
          const j = (rnd() - 0.5) * 0.07, jz = (rnd() - 0.5) * 0.07;
          const nrm: V3 = [nx + dx * j, ny + dy * j, jz];
          const lit = rnd() < 0.018;
          b.quad(lit ? "lit" : paneMat(0.2), P(a, 0.15, z + 0.9), P(e, 0.15, z + 0.9), P(e, 0.15, z + 4.5), P(a, 0.15, z + 4.5), b.shade(lit ? 0xcfae78 : pick([0x2a4468, 0x223858, 0x355078]), 0.18), undefined, lit ? undefined : nrm);
          fb("metal", a, a + 0.09, 0.15, 0.27, z + 0.9, z + 4.5, 0x35383b);
          if (rnd() < 0.22) {
            const blind = z + 4.5 - rr(0.3, 2);
            b.quad("paint", P(a + 0.1, 0.17, blind), P(e - 0.05, 0.17, blind), P(e - 0.05, 0.17, z + 4.5), P(a + 0.1, 0.17, z + 4.5), b.shade(0x6e7072, 0.2));
          }
        }
        fb("metal", u0 + 0.45, u1 - 0.45, 0.1, 0.3, z + 3.45, z + 3.55, 0x44474a);
        // spandrel with a dark recess and a pale sill
        fb("concrete", u0 + 0.45, u1 - 0.45, 0, 0.22, z + 4.5, z + H + 0.5, 0x34363a);
        fb("stone", u0 + 0.45, u1 - 0.45, 0, 0.3, z + 0.7, z + 0.9, 0x8b877d);
        fb("concrete", u0 + 0.45, u1 - 0.45, 0, 0.18, z, z + 0.7, 0x3f4042);
      }
      // louvred plant band
      fb("louvre", u0 + 0.5, u1 - 0.5, 0, 0.18, 116.7, 124.7, 0x565753);
      fb("metal", u0 + bay / 2 - 0.08, u0 + bay / 2 + 0.08, 0.18, 0.3, 116.7, 124.7, 0x6a6b68);
      // lobby glazing
      b.quad("glass", P(u0 + 0.5, -0.3, 0.2), P(u1 - 0.5, -0.3, 0.2), P(u1 - 0.5, -0.3, ZL - 0.6), P(u0 + 0.5, -0.3, ZL - 0.6), b.shade(0x4a5560, 0.2));
    }
    // sculpted fins: wide shoulder + narrow nose, one stone per storey
    for (let i = 0; i <= f.n; i++) {
      const u = i * bay;
      for (let s = -1; s <= NF + 1; s++) {
        const za = s < 0 ? 0 : s >= NF ? ZLEDGE + (s - NF) * 5.2 : ZL + s * H;
        const zb = s < 0 ? ZL : s >= NF ? Math.min(ZTOP, za + 5.2) : za + H;
        fb("stone", u - 0.49, u + 0.49, 0, 0.6, za + 0.02, zb - 0.02, CON);
        fb("stone", u - 0.23, u + 0.23, 0.6, 0.92, za + 0.02, zb - 0.02, PALE);
      }
    }
    fb("stone", -0.6, f.L + 0.6, 0, 1.02, ZLEDGE - 0.3, ZLEDGE + 0.72, PALE);
    fb("stone", -0.5, f.L + 0.5, 0, 0.75, ZL - 0.8, ZL, CON);
    // parapet
    fb("stone", -0.9, f.L + 0.9, -1.05, 0.5, ZTOP - 1.5, ZTOP - 0.25, CON);
    for (let u = -0.9; u < f.L + 0.8; u += 1.55) fb("stone", u, Math.min(f.L + 0.9, u + 1.52), -1.1, 0.98, ZTOP - 0.25, ZTOP + 0.06, PALE);
    // inner wall of the roof well
    b.quad("concrete", P(f.L, -1.05, ZROOF), P(0, -1.05, ZROOF), P(0, -1.05, ZTOP - 0.25), P(f.L, -1.05, ZTOP - 0.25), b.shade(0x6d6a63));
    // window-cleaning rail
    for (let u = 0; u < f.L; u += 2.4) b.beam("metal", P(u, -0.4, ZTOP), P(u, -0.4, ZTOP + 0.35), 0.1, 0x777777);
    b.beam("metal", P(0, -0.4, ZTOP + 0.35), P(f.L, -0.4, ZTOP + 0.35), 0.12, 0x9a9a96);
  }
  // corner piers
  for (const [x, y] of [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]]) {
    const sx = x === X0 ? 1 : -1, sy = y === Y0 ? 1 : -1;
    for (let z = 0; z < ZTOP - 0.3; z += H) b.box("stone", x, y, z + 0.02, x + sx * 1.23, y + sy * 1.23, Math.min(ZTOP - 0.25, z + H - 0.02), PALE);
  }

  // ---- roof well
  const Z = ZROOF;
  b.box("roof", X0 + 1.9, Y0 + 1.9, Z - 0.4, X1 - 1.9, Y1 - 1.9, Z, 0x3d3c39);
  pr.steelTank(-59.3, -118.1, Z, 3.55, 8.6, 3.9);
  // fan banks
  const bank = (x0: number, y0: number, x1: number, y1: number, h: number) => {
    b.box("metal", x0, y0, Z + 1.1, x1, y1, Z + h, 0x6f7270, "");
    b.box("louvre", x0 + 0.2, y0 - 0.05, Z + 1.3, x1 - 0.2, y0, Z + h - 0.25, 0x565a59, "Y");
    for (let x = x0 + 0.2; x < x1; x += 2.4) {
      b.beam("metal", [x, y0 + 0.2, Z], [x, y0 + 0.2, Z + 1.1], 0.16, 0x44474a);
      b.beam("metal", [x, y1 - 0.2, Z], [x, y1 - 0.2, Z + 1.1], 0.16, 0x44474a);
    }
  };
  bank(-77, -129, -58.2, -124.6, 4.2);
  for (const x of [-60.5, -65.3, -70, -74.7]) pr.fan(x, -126.8, Z + 4.2, 1.9);
  bank(-66.4, -109.4, -51.8, -103.3, 3.6);
  for (const x of [-54.1, -58.9, -63.7]) pr.fan(x, -106.3, Z + 3.6, 2.05);
  pr.fan(-63, -99.2, Z + 1.8, 1.7);
  b.box("metal", -65, -101.2, Z, -61, -97.2, Z + 1.8, 0x5d6062);
  // white pipe portal
  for (const x of [-59.7, -58.9]) pr.duct([[x, -110.5, Z], [x, -110.5, 132.6], [x, -101.3, 132.6], [x, -101.3, Z]], 0.28, 0xd8d8d2);
  pr.duct([[-52.6, -103, Z + 0.6], [-52.6, -103, Z + 6.6], [-57, -103, Z + 6.6], [-57, -110, Z + 5.5]], 0.38);
  pr.duct([[-52, -118, Z + 0.5], [-52, -90, Z + 0.5], [-56, -87, Z + 0.5], [-70, -87, Z + 0.5]], 0.45, 0x8f9291);
  pr.mast(-55, -98.2, Z, 17, 1.7);
  pr.mast(-55.8, -77.25, Z, 13, 1.4);
  // steel grid at parapet level
  for (const x of [-71.6, -68.2, -64.6]) pr.duct([[x, -92, ZTOP], [x, Y1 - 2, ZTOP]], 0.17, 0x7b7e7e);
  for (let y = -88; y < -24; y += 6.15) b.beam("metal", [-74, y, ZTOP - 0.2], [X1 - 1.4, y, ZTOP - 0.2], 0.24, 0x55585a);
  // long plant house with deck
  b.box("metal", -85, -88.7, Z, -77, -72, 125.4, 0x55585a);
  b.box("louvre", -76.98, -87.5, Z + 0.8, -76.92, -73, 124.4, 0x484c4e, "x");
  pr.clutter(-84.6, -88.4, -77.4, -72.3, 125.4, 1.3);
  pr.rail([[-85, -88.7], [-77, -88.7], [-77, -72], [-85, -72]], 125.4);
  // cooling towers
  for (const [x, y, w, d, h] of [[-80.6, -63.2, 8.2, 7.6, 6.2], [-68, -52, 6.1, 11.2, 4.2], [-59, -44, 5, 10.8, 4.8], [-82, -38, 8, 10, 4.4]]) {
    b.box("louvre", x - w / 2, y - d / 2, Z + 0.4, x + w / 2, y + d / 2, Z + h, 0x686b69);
    b.box("metal", x - w / 2 - 0.15, y - d / 2 - 0.15, Z + h, x + w / 2 + 0.15, y + d / 2 + 0.15, Z + h + 0.2, 0x8b8e8c);
    pr.fan(x, y + (d - w) * 0.25, Z + h + 0.2, Math.min(w, d) * 0.36);
    pr.rail([[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]], Z + h + 0.2, 1);
  }
  pr.clutter(-97, -129, -78, -92, Z, 1.6);
  pr.clutter(-97, -70, -52, -23, Z, 1.2, [[-86, -68, -75, -58], [-72, -58, -64, -46], [-62, -50, -56, -38], [-87, -44, -77, -32]]);
  pr.clutter(-76, -124, -52, -74, Z, 1, [[-65, -124, -53, -112], [-68, -111, -51, -96]]);
  pr.steam.push({ p: [-76, -95, Z + 3], scale: 0.8 });
}

export function rightBlocks(b: Builder, pr: Props) {
  const BR = 0xb08a5e, LS = 0xcdbd9c, TC = 0xa86f4a, CREAM = 0xd6c8a8;
  // ---------------- R1: art-deco block with piers and terraces
  const PIERS: [number, number][] = [[-96.8, -99.2], [-102.5, -104.9], [-106.4, -108.2], [-111.7, -114.1], [-116.9, -119.1], [-121.5, -123.6], [-125.5, -127.7], [-129.4, -131.6]];
  for (let i = 0; i < 9; i++) PIERS.push([-134.1 - 4.6 * i, -136.3 - 4.6 * i]);
  const XB = 23.45;
  const opt = { hex: BR, bay: 2.35, floor: 3.52, ww: 1.4, wh: 2.35, cornice: 3, corniceHex: CREAM, ac: 0.16 };
  wall(b, XB, -97, XB, -175, 0, 95.5, { ...opt, bay: 2.5 });
  wall(b, XB, -97, 47.6, -97, 0, 95.5, opt);
  wall(b, 47.6, -175, 72, -175, 0, 95.5, opt);
  wall(b, 72, -175, 72, -97, 0, 95.5, opt);
  wall(b, 72, -97, 47.6, -97, 0, 95.5, opt);
  // projecting piers with stepped crowns
  PIERS.forEach(([ya, yb], i) => {
    const y0 = Math.min(ya, yb), y1 = Math.max(ya, yb);
    const tall = [0, 2, 6, 10].includes(i);
    for (let z = 0; z < 84.5; z += 10.55) b.box("brick", 22.1, y0 + 0.35, z, XB, y1 - 0.35, Math.min(84.5, z + 10.55), i % 2 ? BR : 0xba9366);
    b.box("brick", 21.7, y0 + 0.75, 0, 22.1, y1 - 0.75, 80, 0xbd9a6d);
    for (let z = 10.55; z < 80; z += 10.55) b.box("concrete", 21.55, y0 + 0.2, z - 0.15, XB, y1 - 0.2, z + 0.25, CREAM, "");
    b.box("stone", 21.5, y0 + 0.2, 80, 22.8, y1 - 0.2, 81.2, LS, "");
    b.box("brick", 22.5, y0 + 0.3, 84.5, XB, y1 - 0.3, tall ? 98.6 : 96.4, 0xc39d6c);
    b.box("stone", 22.3, y0 + 0.15, tall ? 98.6 : 96.4, XB + 0.3, y1 - 0.15, (tall ? 98.6 : 96.4) + 0.5, LS, "");
    if (tall) b.box("stone", 22.65, y0 + 0.6, 99.1, XB, y1 - 0.6, 100.2, TC);
  });
  // terraces
  for (const [x, z] of [[20.6, 75], [21.5, 84.5]]) {
    b.box("roof", x, -175, z - 0.5, XB, -98.6, z, 0x57514a, "");
    for (let y = -175; y < -99; y += 1.6) {
      b.box("stone", x, y, z + 0.95, x + 0.28, y + 1.57, z + 1.12, LS, "");
      for (let k = 0; k < 3; k++) b.box("stone", x + 0.07, y + k * 0.5 + 0.1, z, x + 0.22, y + k * 0.5 + 0.28, z + 0.95, CREAM);
    }
  }
  b.box("brick", 18.1, -96.4, 0, 22.1, -90, 75, BR);
  wall(b, 18.1, -90, 18.1, -96.4, 0, 75, { ...opt, bay: 2.8 });
  wall(b, 18.1, -96.4, 22.1, -96.4, 0, 75, { ...opt, margin: 0.3 });
  parapet(b, 18.1, -96.4, 22.1, -90, 75, 1, BR, CREAM);
  pr.clutter(18.8, -96, 21.8, -90.5, 75, 1.4);
  // main roof + parapet
  b.box("roof", XB, -175, 95.2, 72, -97, 95.5, 0x77716a, "zxXyY");
  parapet(b, XB, -175, 72, -97, 95.5, 0.85, BR, CREAM);
  pr.rail([[24.6, -139], [24.6, -122]], 95.5, 1.05, 0x2f3032, false);

  // trestle with the steel plant box on it
  for (let y = -118; y <= -106; y += 3) {
    for (const x of [28.7, 32.2]) b.beam("rust", [x, y, 95.5], [x, y, 103], 0.24, 0x4a3228);
    b.beam("rust", [28.7, y, 95.5], [32.2, y, 103], 0.1, 0x4a3228);
    b.beam("rust", [28.7, y, 99.2], [32.2, y, 99.2], 0.14, 0x4a3228);
    if (y < -106) {
      b.beam("rust", [28.7, y, 95.5], [28.7, y + 3, 103], 0.1, 0x4a3228);
      b.beam("rust", [28.7, y + 3, 95.5], [28.7, y, 103], 0.1, 0x4a3228);
      b.beam("rust", [28.7, y, 99.2], [28.7, y + 3, 99.2], 0.14, 0x4a3228);
    }
  }
  b.box("metal", 28.4, -118.2, 103, 32.6, -106.1, 103.4, 0x3c3e40, "");
  b.box("stone", 28.9, -117.6, 103.4, 32.2, -106.6, 106.4, 0xd3cfc4);
  parapet(b, 28.9, -117.6, 32.2, -106.6, 106.4, 0.35, 0xc9c5ba, 0xe0ddd2, "stone");
  pr.ac(29.6, -114.2, 106.4, 2.2, 5.8, 1.1, 0xb4b6b2);
  pr.rail([[28.5, -118.1], [32.5, -118.1], [32.5, -106.2], [28.5, -106.2]], 103.4);
  pr.ladder(28.4, -110, 95.5, 103.4, Math.PI / 2);

  // stucco penthouse P1 with two cedar tanks
  block(b, 32.85, -121.1, 44.75, -107.55, 95.5, 112, { mat: "concrete", hex: 0xbfb8aa, bay: 3.8, floor: 4.2, ww: 1.3, wh: 2, sill: 0, ac: 0.35, parapet: 0.7 });
  band(b, 32.85, -121.1, 44.75, -121.1, 108.4, 0.5, 0.45, 0xd5cfc0);
  band(b, 32.85, -107.55, 32.85, -121.1, 108.4, 0.5, 0.45, 0xd5cfc0);
  pr.woodTank(36.25, -118.2, 112, 1.82, 3.75, 2.7);
  pr.woodTank(41.61, -118.0, 112, 1.8, 3.72, 2.35);
  pr.rail([[33.2, -120.8], [44.4, -120.8], [44.4, -108], [33.2, -108]], 112.85, 0.9, 0x6d6b66);
  pr.ac(34, -113.5, 112, 4.5, 4.4, 2.6, 0xbab8ae);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) pr.fan(40.3 + i * 1.5, -110.6 + j * 1.6, 112.4, 0.65);
  b.box("metal", 39.4, -111.5, 112, 44.1, -108.2, 112.4, 0x8a8c88);
  block(b, 31.55, -107.55, 47.5, -107, 95.5, 100, { hex: BR, parapet: 0.4, sides: "" });
  // fire escape on the penthouse face
  for (const z of [98.5, 102, 105.5]) {
    b.box("metal", 33.5, -122.4, z, 42, -121.1, z + 0.12, 0x6d685f, "");
    pr.rail([[33.5, -122.35], [42, -122.35]], z + 0.12, 1, 0x4a463f, false);
    for (let s = 0; s < 12; s++) b.box("metal", 34 + s * 0.42, -122.2, z + s * 0.29, 34.4 + s * 0.42, -121.2, z + s * 0.29 + 0.07, 0x4a453f, "");
  }
  // annexes
  block(b, 31.95, -129, 46.3, -123.4, 95.5, 98.6, { hex: 0x8c7c68, bay: 3, floor: 2.4, wh: 1.2, ww: 1, parapet: 0.5 });
  block(b, 38.2, -133.5, 42.9, -129, 95.5, 97.75, { hex: 0x77736a, mat: "concrete", parapet: 0.35, sides: "" });
  pr.clutter(32.6, -128.6, 45.8, -123.8, 98.6, 2);
  pr.ac(38.9, -132.8, 97.75, 3.4, 3, 1, 0xc4c5c0);
  // P2 with the big cedar tank
  block(b, 47.7, -128.5, 57.9, -106, 95.5, 112, { hex: 0x9a8a78, bay: 2.7, floor: 3.6, wh: 1.9, ww: 1.2, parapet: 0.8, corniceHex: 0x9d968a });
  pr.woodTank(50.9, -111.26, 112, 2.22, 4.7, 3.2, 0xc6c8c4);
  pr.clutter(48.2, -128, 57.4, -116, 112, 1.5);
  pr.duct([[53, -127, 112.6], [53, -118, 112.6], [56, -117, 112.6], [56, -108, 112.8]], 0.5);
  // ribbed vault hood in the corner
  for (let k = 0; k < 14; k++) {
    const y = -135 + k * 0.55;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI, c = ((i + 1) / 10) * Math.PI, R = k % 2 ? 2.5 : 2.62;
      const p = (t: number, yy: number): V3 => [55 - Math.cos(t) * R, yy, 96.4 + Math.sin(t) * R];
      b.quad("metal", p(c, y), p(a, y), p(a, y + 0.55), p(c, y + 0.55), b.shade(0xc3c6c6, 0.06));
    }
  }
  pr.fan(55, -131.5, 98.6, 1.5);
  // south tank + service yard
  pr.woodTank(44.7, -142.95, 95.5, 2.15, 4.4, 3.1);
  pr.clutter(25, -175, 71, -134, 95.5, 1.2, [[41.5, -146, 48, -139.5], [51.5, -136, 58.5, -127]]);
  pr.clutter(58.5, -133, 71, -98, 95.5, 1.5);
  pr.clutter(24.2, -106, 28.4, -98, 95.5, 2);
  pr.clutter(46, -106, 71, -98, 95.5, 1.5);
  pr.clutter(24.2, -133, 31.5, -119, 95.5, 1.6);
  pr.steam.push({ p: [57, -108, 113.5], scale: 1.15 }, { p: [61, -126, 97], scale: 0.8 });

  // ---------------- R2: mid block with the rust frame and billboard
  const r2 = { hex: 0xa88660, bay: 2.9, floor: 3.6, ww: 1.5, wh: 2.2, cornice: 4, corniceHex: CREAM };
  wall(b, 18.8, -51, 18.8, -88, 0, 84.6, r2);
  wall(b, 18.8, -88, 58, -88, 0, 76, r2);
  wall(b, 58, -51, 18.8, -51, 0, 57.5, r2);
  wall(b, 24.6, -51, 18.8, -51, 57.5, 84.6, r2);
  b.box("roof", 18.8, -85, 78, 24.6, -60, 78.3, 0x625c52, "zxXyY");
  b.box("roof", 24.6, -88, 75.7, 57.9, -60, 76, 0x2e2a26, "zxXyY");
  b.box("brick", 18.8, -88, 76, 58, -85, 78.3, 0x8c6c4c);
  b.box("brick", 53.8, -85, 60, 58, -51, 84.6, 0x8c7358);
  block(b, 24.6, -60.5, 53.8, -51, 57.5, 84.6, { hex: 0x77614c, bay: 3, parapet: 0.9 });
  pr.clutter(25.2, -60, 53, -51.6, 84.6, 1.7);
  pr.clutter(19.6, -82, 23.8, -62, 78.3, 1);
  // plant room + fan slab
  b.box("brick", 28.8, -69.2, 76, 38.7, -63.7, 88.9, 0xa98257);
  parapet(b, 28.8, -69.2, 38.7, -63.7, 88.9, 0.6, 0xa98257, CREAM);
  pr.clutter(29.3, -68.8, 38.2, -64.1, 88.9, 2);
  b.box("concrete", 40.8, -71, 76, 50.4, -64.4, 88.4, 0x8b877f);
  b.box("metal", 40.6, -71.2, 88.4, 50.6, -64.2, 89, 0xa9aba7, "");
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) pr.fan(42.1 + i * 2.35, -69.3 + j * 3.1, 89, 1.05);
  // open rust frame over the pit
  const FX = [27, 30.2, 33.9, 37.4, 40.4, 44.2, 48.6, 52.2];
  for (const x of FX) {
    for (const y of [-85, -74.5]) b.beam("rust", [x, y, 76], [x, y, 85], 0.35, 0x6b3a26);
    b.beam("rust", [x, -85, 85], [x, -69.5, 85], 0.3, 0x7a4129, 0.6);
    b.beam("rust", [x, -85, 76.2], [x, -74.5, 84.6], 0.14, 0x5c3222);
  }
  for (const y of [-85, -79.7, -74.5, -69.8]) b.beam("rust", [25, y, 84.8], [53.8, y, 84.8], 0.35, 0x74402a, 0.7);
  for (const y of [-85, -74.5]) for (const z of [80.5, 85.2]) b.beam("rust", [25, y, z], [53.8, y, z], 0.2, 0x63372a);
  b.box("wood", 33, -80.5, 87.6, 40, -73, 88.2, 0x6d5138, "");
  for (const x of [33.5, 39.5]) for (const y of [-80, -73.5]) b.beam("rust", [x, y, 85], [x, y, 87.6], 0.3, 0x5c3222);
  pr.steelTank(36.4, -76.9, 87.9, 2.6, 5.4, 0.4);
  pr.duct([[45, -84, 77], [45, -78, 77], [50, -76, 77], [50, -70, 82]], 0.8, 0x7d807e);
  pr.clutter(25.5, -84, 53, -71, 76, 1.5);
  pr.steam.push({ p: [46, -70, 91], scale: 1.5 }, { p: [34, -64, 90], scale: 1.2 }, { p: [50, -54, 88], scale: 1 });
  // the billboard facing the avenue
  b.box("metal", 19.1, -84.6, 84.7, 19.7, -65.6, 95.3, 0x25272a, "");
  b.quad("sSunny", [19.08, -65.8, 85], [19.08, -84.4, 85], [19.08, -84.4, 95], [19.08, -65.8, 95], [1.15, 1.15, 1.15], [0, 0, 1, 0, 1, 1, 0, 1]);
  for (let y = -84; y <= -66; y += 3) {
    b.beam("metal", [19.8, y, 84.6], [19.8, y, 95.4], 0.16, 0x44474a);
    b.beam("metal", [19.8, y, 95], [24, y, 78.3], 0.14, 0x44474a);
    b.beam("metal", [19.8, y, 88], [22, y, 88], 0.1, 0x44474a);
  }
  for (const z of [84.8, 88, 91.5, 95.4]) b.beam("metal", [19.9, -84.4, z], [19.9, -65.8, z], 0.12, 0x55585a);

  // rear roofs down to the cross street
  block(b, 46.6, -51, 76, -17.4, 0, 59.3, { hex: 0x8a7663, bay: 3.2, sides: "NE", parapet: 1.1 });
  block(b, 18.6, -51, 46.6, -17.4, 0, 57.5, { hex: 0xb29068, bay: 2.8, sides: "WN", cornice: 4, parapet: 1.1, corniceHex: CREAM });
  pr.clutter(20, -50, 45.5, -18.5, 57.5, 1.4);
  pr.clutter(47.6, -50, 75, -18.5, 59.3, 1.2, [[63, -45, 77, -20]]);
  block(b, 64, -44, 76, -30, 59.3, 72, { hex: 0x9b8570, bay: 3 });
  pr.woodTank(70, -37, 72, 2.1, 4.2, 2.8);
  pr.woodTank(52, -30, 59.3, 2, 4, 3);
  // pale steel canopy over the sidewalk
  for (let y = -58; y < -8; y += 1.15) {
    const t = (y + 58) / 50;
    const xa = 13.4 + t * 0.4;
    b.box("paint", xa, y, 7.6, 18.6, y + 0.8, 7.9, 0xcfccc2, "");
  }
  for (let y = -57; y < -8; y += 7) b.beam("metal", [14, y, 0], [14, y, 7.7], 0.3, 0x55585a);

  // tall masonry neighbours at the right edge
  block(b, 60, -97, 86, -64, 0, 100, { hex: 0x6e5a48, bay: 3.1, floor: 3.6, sides: "SW", cornice: 5 });
  pr.clutter(61, -96, 85, -65, 100, 0.7);
  block(b, 78, -64, 108, -30, 0, 112, { hex: 0x7b6552, bay: 3, sides: "SW", cornice: 6 });
  block(b, 82, -60, 104, -34, 112, 122, { hex: 0x7b6552, bay: 3 });
  pr.clutter(83, -59, 103, -35, 122, 0.8);
  pr.woodTank(94, -46, 122, 2.4, 4.6, 3);
  block(b, 74, -128, 104, -99, 0, 90, { hex: 0x665444, bay: 3.2, sides: "SW" });
  pr.clutter(75, -127, 103, -100, 90, 0.7);
  pr.woodTank(84, -110, 90, 2.3, 4.4, 3.4);
}
