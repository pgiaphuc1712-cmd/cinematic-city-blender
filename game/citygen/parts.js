export const propColliders = [];
import * as THREE from "three";
import { rand, rr, rgb, pick } from "./batcher.js";
const V = THREE.Vector3;
const Q = new THREE.Quaternion();
const M = new THREE.Matrix4();
const UP = new V(0, 1, 0);
const one = new V(1, 1, 1);
const geo = {
    cyl: new THREE.CylinderGeometry(1, 1, 1, 24),
    cylLo: new THREE.CylinderGeometry(1, 1, 1, 10),
    ring: new THREE.CylinderGeometry(1, 1, 1, 24, 1, true),
    cone: new THREE.ConeGeometry(1, 1, 24, 1, true),
    sphere: new THREE.SphereGeometry(1, 16, 10),
    torus: new THREE.TorusGeometry(1, 0.012, 5, 40).rotateX(Math.PI / 2),
    leaf: new THREE.PlaneGeometry(1, 1),
};
export function put(b, key, g, x, y, z, sx, sy, sz, c, q) {
    M.compose(new V(x, y, z), q ?? Q.identity(), one.set(sx, sy, sz));
    b.add(key, g, M, c);
}
export const cyl = (b, key, x, y, z, r, h, c, lo = false) => put(b, key, lo ? geo.cylLo : geo.cyl, x, y, z, r, h, r, c);
/** square or round beam between two points */
export function beam(b, key, a, z, t, c, round = false) {
    const A = new V(...a);
    const B = new V(...z);
    const d = B.clone().sub(A);
    const len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
    const mid = A.add(B).multiplyScalar(0.5);
    if (round)
        put(b, key, geo.cylLo, mid.x, mid.y, mid.z, t / 2, len, t / 2, c, q);
    else {
        M.compose(mid, q, one.set(t, len, t));
        b.add(key, unitBox, M, c);
    }
}
const unitBox = new THREE.BoxGeometry(1, 1, 1);
export function pipe(b, pts, d, c, key = "metal") {
    for (let i = 0; i < pts.length - 1; i++)
        beam(b, key, pts[i], pts[i + 1], d, c, true);
    for (let i = 1; i < pts.length - 1; i++)
        put(b, key, geo.sphere, pts[i][0], pts[i][1], pts[i][2], d * 0.58, d * 0.58, d * 0.58, c);
}
export function waterTank(b, x, base, z, r, wood = true) {
    const legH = r * 1.15, h = r * 2.25;
    const steel = rgb(0x3d2a1f, 0.1);
    const l = r * 0.75;
    const corners = [[-l, -l], [l, -l], [l, l], [-l, l]];
    corners.forEach(([cx, cz], i) => {
        const [nx, nz] = corners[(i + 1) % 4];
        beam(b, "steel", [x + cx, base, z + cz], [x + cx, base + legH, z + cz], 0.24, steel);
        beam(b, "steel", [x + cx, base + 0.2, z + cz], [x + nx, base + legH, z + nz], 0.1, steel);
        beam(b, "steel", [x + nx, base + 0.2, z + nz], [x + cx, base + legH, z + cz], 0.1, steel);
        beam(b, "steel", [x + cx, base + legH, z + cz], [x + nx, base + legH, z + nz], 0.3, steel);
        b.box("concrete", x + cx, base + 0.18, z + cz, 0.6, 0.36, 0.6, rgb(0x8d877d));
    });
    for (let k = -3; k <= 3; k++)
        b.box("steel", x + (k * l) / 3, base + legH + 0.2, z, 0.18, 0.2, r * 1.9, steel);
    const y0 = base + legH + 0.3;
    const staves = 46;
    const tint = wood ? 0xb59470 : 0x777c7e;
    for (let i = 0; i < staves; i++) {
        const a = (i / staves) * Math.PI * 2;
        b.box(wood ? "wood" : "metal", x + Math.sin(a) * r, y0 + h / 2, z + Math.cos(a) * r, ((Math.PI * 2 * r) / staves) * 0.94, h, 0.14, rgb(tint, 0.2), a);
    }
    cyl(b, "dark", x, y0 + h / 2, z, r - 0.08, h - 0.05, rgb(0x1a120c));
    for (let t = 0.04; t < 1; t += 0.06 + t * 0.11)
        put(b, "steel", geo.torus, x, y0 + h * t, z, r + 0.09, r * 2.2, r + 0.09, rgb(0x17130f));
    const rh = r * 0.62;
    const roofC = wood ? rgb(0x93765c) : rgb(0x8a8e90);
    put(b, wood ? "wood" : "metal", geo.cone, x, y0 + h + rh / 2, z, r * 1.08, rh, r * 1.08, roofC);
    for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        beam(b, "steel", [x + Math.sin(a) * r * 1.09, y0 + h + 0.02, z + Math.cos(a) * r * 1.09], [x, y0 + h + rh + 0.03, z], 0.06, rgb(0x33241a));
    }
    cyl(b, "metal", x, y0 + h + rh + 0.12, z, 0.24, 0.3, rgb(0xcfd0cc), true);
    put(b, "metal", geo.sphere, x, y0 + h + rh + 0.3, z, 0.26, 0.18, 0.26, rgb(0xd8d8d4));
    // ladder
    for (const s of [-0.25, 0.25])
        beam(b, "steel", [x + s, base, z + r + 0.28], [x + s, y0 + h + 0.4, z + r + 0.28], 0.07, steel);
    for (let y = base + 0.4; y < y0 + h; y += 0.4)
        b.box("steel", x, y, z + r + 0.28, 0.5, 0.05, 0.05, steel);
}
export function fan(b, x, y, z, r) {
    const m = rgb(0xb9bbb8);
    put(b, "metal2", geo.ring, x, y + 0.25, z, r, 0.5, r, m);
    put(b, "metal2", geo.torus, x, y + 0.5, z, r, r * 4, r, m);
    cyl(b, "dark", x, y + 0.06, z, r * 0.97, 0.1, rgb(0x0c0d0e));
    const a0 = rand() * 6;
    for (let i = 0; i < 7; i++) {
        const a = a0 + (i / 7) * Math.PI * 2;
        b.box("metal", x + Math.cos(a) * r * 0.48, y + 0.25, z - Math.sin(a) * r * 0.48, r * 0.82, 0.05, r * 0.3, rgb(0xa9aca9), a);
    }
    cyl(b, "metal", x, y + 0.32, z, r * 0.2, 0.22, rgb(0x62666a), true);
    for (let i = 0; i < 3; i++)
        b.box("steel", x, y + 0.52, z, r * 2, 0.04, 0.04, rgb(0x333333), (i * Math.PI) / 3);
}
export function acUnit(b, x, y, z, w, d, h) {
    const c = rgb(pick([0xbfbdb6, 0x9ea3a4, 0xd4d1c8, 0x8a8d8c]), 0.05);
    for (const sx of [-1, 1])
        b.box("steel", x + sx * w * 0.4, y + 0.12, z, 0.15, 0.25, d, rgb(0x3a332d));
    b.box("metal", x, y + 0.25 + h / 2, z, w, h, d, c);
    for (let k = 0; k < Math.floor(h / 0.18); k++) {
        b.box("dark", x, y + 0.4 + k * 0.18, z + d / 2 + 0.01, w * 0.86, 0.07, 0.03, rgb(0x15171a));
        b.box("dark", x + w / 2 + 0.01, y + 0.4 + k * 0.18, z, 0.03, 0.07, d * 0.86, rgb(0x15171a));
    }
    const top = y + 0.25 + h;
    b.box("metal", x, top + 0.04, z, w + 0.12, 0.08, d + 0.12, c);
    const r = Math.min(w, d) * 0.22;
    if (r > 0.35) {
        const nx = Math.floor(w / (r * 2.3)), nz = Math.floor(d / (r * 2.3));
        for (let i = 0; i < nx; i++)
            for (let j = 0; j < nz; j++)
                fan(b, x - w / 2 + ((i + 0.5) * w) / nx, top + 0.06, z - d / 2 + ((j + 0.5) * d) / nz, r);
    }
}
export function turbineVent(b, x, y, z, r) {
    cyl(b, "metal", x, y + r * 0.6, z, r * 0.55, r * 1.2, rgb(0x9b9e9c), true);
    put(b, "metal2", geo.sphere, x, y + r * 1.55, z, r, r * 0.8, r, rgb(0xc9ccca));
    for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        b.box("steel", x + Math.sin(a) * r * 0.94, y + r * 1.55, z + Math.cos(a) * r * 0.94, 0.04, r, 0.08, rgb(0x55595a), a);
    }
}
export function antenna(b, x, y, z, h) {
    const c = rgb(0x52504c);
    const s = 1.1;
    const cs = [[-s, -s], [s, -s], [s, s], [-s, s]];
    const taper = (k) => 1 - 0.65 * k;
    const N = 9;
    cs.forEach(([ax, az], i) => {
        const [bx, bz] = cs[(i + 1) % 4];
        beam(b, "steel", [x + ax, y, z + az], [x + ax * 0.35, y + h, z + az * 0.35], 0.13, c);
        for (let k = 0; k < N; k++) {
            const t0 = taper(k / N), t1 = taper((k + 1) / N);
            beam(b, "steel", [x + ax * t0, y + (k * h) / N, z + az * t0], [x + bx * t1, y + ((k + 1) * h) / N, z + bz * t1], 0.06, c);
            beam(b, "steel", [x + ax * t1, y + ((k + 1) * h) / N, z + az * t1], [x + bx * t1, y + ((k + 1) * h) / N, z + bz * t1], 0.06, c);
        }
    });
    beam(b, "metal", [x, y + h, z], [x, y + h * 1.45, z], 0.16, rgb(0xcccccc), true);
    for (let i = 0; i < 9; i++) {
        const a = rand() * 6.28, yy = y + h * rr(0.45, 1);
        b.box("metal", x + Math.sin(a) * 0.9, yy, z + Math.cos(a) * 0.9, 0.35, 1.5, 0.14, rgb(0xd5d5d0), a);
    }
}
/** loose clutter, pipes, vents, units over a roof rectangle */
export function dressRoof(b, x0, x1, z0, z1, y, density = 1, blocked = []) {
    const w = x1 - x0, d = z1 - z0;
    const area = w * d;
    const used = [...blocked];
    const place = (sw, sd) => {
        for (let t = 0; t < 25; t++) {
            if (sw > w - 1.6 || sd > d - 1.6)
                return null;
            const x = rr(x0 + 0.8 + sw / 2, x1 - 0.8 - sw / 2), z = rr(z0 + 0.8 + sd / 2, z1 - 0.8 - sd / 2);
            if (used.every(([ux, uz, uw, ud]) => Math.abs(ux - x) > (uw + sw) / 2 || Math.abs(uz - z) > (ud + sd) / 2)) {
                used.push([x, z, sw, sd]);
                return [x, z];
            }
        }
        return null;
    };
    const big = Math.round((area / 130) * density);
    for (let i = 0; i < big; i++) {
        const sw = rr(1.8, 5), sd = rr(1.8, 4.5);
        const p = place(sw, sd);
        if (p)
            acUnit(b, p[0], y, p[1], sw, sd, rr(0.8, 2));
    }
    const small = Math.round((area / 28) * density);
    for (let i = 0; i < small; i++) {
        const p = place(1.1, 1.1);
        if (!p)
            continue;
        const k = rand();
        if (k < 0.22)
            turbineVent(b, p[0], y, p[1], rr(0.35, 0.6));
        else if (k < 0.4)
            fan(b, p[0], y, p[1], rr(0.4, 0.55));
        else if (k < 0.55) {
            cyl(b, "metal", p[0], y + 0.5, p[1], 0.18, 1, rgb(0x8e908c), true);
            cyl(b, "metal", p[0], y + 1.05, p[1], 0.34, 0.12, rgb(0x6f7270), true);
        }
        else if (k < 0.72) {
            b.box("metal", p[0], y + 0.35, p[1], rr(0.5, 1), 0.7, rr(0.5, 1), rgb(0x9c9a92, 0.2));
        }
        else if (k < 0.84) {
            b.box("glass", p[0], y + 0.3, p[1], 1, 0.4, 1, rgb(0x8fa6b5));
            b.box("metal", p[0], y + 0.1, p[1], 1.2, 0.2, 1.2, rgb(0x8c8c88));
        }
        else {
            for (let j = 0; j < 4; j++)
                b.box("wood", p[0] + rr(-0.4, 0.4), y + 0.05 + j * 0.06, p[1] + rr(-0.4, 0.4), rr(0.8, 2), 0.06, 0.2, rgb(0x9a7b55, 0.25), rr(-1, 1));
        }
    }
    // pipe runs and ducts
    for (let i = 0; i < Math.round(3 * density + area / 260); i++) {
        const ax = rr(x0 + 1, x1 - 1), az = rr(z0 + 1, z1 - 1), bx = rr(x0 + 1, x1 - 1), bz = rr(z0 + 1, z1 - 1);
        const duct = rand() < 0.3;
        const yy = y + (duct ? 0.5 : 0.18 + rand() * 0.1);
        pipe(b, [[ax, y, az], [ax, yy, az], [bx, yy, az], [bx, yy, bz], [bx, y, bz]], duct ? rr(0.45, 0.75) : rr(0.1, 0.2), rgb(pick([0xc2c4c0, 0x8a8c88, 0x7b4a2c, 0xa9a7a0])));
    }
    // grit
    for (let i = 0; i < area * 0.5 * density; i++)
        b.box("concrete", rr(x0 + 0.5, x1 - 0.5), y + 0.03, rr(z0 + 0.5, z1 - 0.5), rr(0.08, 0.35), rr(0.03, 0.1), rr(0.08, 0.35), rgb(pick([0x9b9488, 0x5d574e, 0xb8a78c, 0x6e4e36]), 0.2), rand() * 3);
}
export function tree(b, x, z, s = 1) {
    propColliders.push([x, z, 0.55]);
    cyl(b, "wood", x, 1.5 * s, z, 0.18 * s, 3 * s, rgb(0x4a3a2a), true);
    const cy = 4.2 * s;
    for (let i = 0; i < 5; i++)
        beam(b, "wood", [x, 2.4 * s, z], [x + rr(-1.4, 1.4) * s, cy + rr(-0.5, 1) * s, z + rr(-1.4, 1.4) * s], 0.09 * s, rgb(0x4a3a2a), true);
    foliage(b, x, cy, z, 2.4 * s, 1.8 * s, 2.4 * s, Math.round(750 * s), 0.46 * s);
}
export function foliage(b, x, y, z, rx, ry, rz, n, size) {
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    const base = pick([0x5d7c2c, 0x6a8a30, 0x4c6b28, 0x768f34]);
    for (let i = 0; i < n; i++) {
        let px = 0, py = 0, pz = 0;
        do {
            px = rr(-1, 1);
            py = rr(-1, 1);
            pz = rr(-1, 1);
        } while (px * px + py * py + pz * pz > 1);
        q.setFromEuler(e.set(-Math.PI / 2 + rr(-0.8, 0.8), rr(-0.8, 0.8), rr(0, 6)));
        const shade = 0.65 + (py + 1) * 0.28;
        const c = rgb(base, 0.25);
        put(b, "leaf", geo.leaf, x + px * rx, y + py * ry, z + pz * rz, size, size * 0.7, 1, [c[0] * shade, c[1] * shade, c[2] * shade], q);
    }
}
export function umbrella(b, x, z, c1) {
    cyl(b, "metal", x, 1.2, z, 0.05, 2.4, rgb(0xaaaaaa), true);
    const g = new THREE.ConeGeometry(1, 1, 12, 1, true).toNonIndexed();
    g.computeVertexNormals();
    const count = g.attributes.position.count;
    for (let seg = 0; seg < 12; seg++) {
        const slice = new THREE.BufferGeometry();
        for (const name of ["position", "normal"]) {
            const a = g.attributes[name].array;
            const per = (count / 12) * 3;
            slice.setAttribute(name, new THREE.BufferAttribute(a.slice(seg * per, (seg + 1) * per), 3));
        }
        put(b, "cloth", slice, x, 2.45, z, 1.6, 0.55, 1.6, rgb(seg % 2 ? c1 : 0xf2ede2));
    }
}
export function streetLamp(b, x, z, dir) {
    propColliders.push([x, z, 0.35]);
    const c = rgb(0x2d302f);
    cyl(b, "steel", x, 4.5, z, 0.13, 9, c, true);
    beam(b, "steel", [x, 8.9, z], [x + dir * 2.4, 9.4, z], 0.1, c, true);
    b.box("steel", x + dir * 2.6, 9.35, z, 0.8, 0.2, 0.4, c);
    b.box("lamp", x + dir * 2.6, 9.23, z, 0.6, 0.06, 0.3, [1, 0.72, 0.4]);
}
export function trafficLight(b, x, z, dx) {
    propColliders.push([x, z, 0.35]);
    const c = rgb(0x2b2d2c);
    cyl(b, "steel", x, 3.3, z, 0.14, 6.6, c, true);
    beam(b, "steel", [x, 6.3, z], [x + dx * 5.5, 6.3, z], 0.12, c, true);
    for (const o of [3, 5.3]) {
        b.box("steel", x + dx * o, 5.7, z, 0.42, 1.15, 0.42, rgb(0xb08a1c));
        const cols = [[1, 0.04, 0.02], [0.18, 0.1, 0], [0, 0.18, 0.08]];
        cols.forEach((col, i) => b.box("lamp", x + dx * o, 6.05 - i * 0.35, z + 0.22, 0.22, 0.22, 0.04, col));
    }
}
