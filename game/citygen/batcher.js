import * as THREE from "three";
let s = 12345;
export const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
export const rr = (a, b) => a + rand() * (b - a);
export const pick = (a) => a[Math.floor(rand() * a.length)];
const colCache = new Map();
export function rgb(hex, jitter = 0.07) {
    let c = colCache.get(hex);
    if (!c) {
        const k = new THREE.Color(hex);
        c = [k.r, k.g, k.b];
        colCache.set(hex, c);
    }
    const j = 1 + (rand() - 0.5) * 2 * jitter;
    return [c[0] * j, c[1] * j, c[2] * j];
}
class Buf {
    pos = [];
    nor = [];
    uv = [];
    col = [];
    idx = [];
}
// unit box faces: normal, and 4 corners
const FACES = [
    [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
    [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
    [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
    [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
    [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
    [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
];
const v = new THREE.Vector3();
const n = new THREE.Vector3();
const nm = new THREE.Matrix3();
/** merges every small part into one mesh per material (and per map sector, for culling) */
export class Batcher {
    tile;
    bufs = new Map();
    constructor(tile) {
        this.tile = tile;
    }
    buf(key, x, z) {
        const id = `${key}|${Math.floor(x / 160)}|${Math.floor((z + 40) / 160)}`;
        let b = this.bufs.get(id);
        if (!b)
            this.bufs.set(id, (b = new Buf()));
        return b;
    }
    /** axis aligned box (optionally rotated around Y) by centre and size */
    box(key, cx, cy, cz, sx, sy, sz, c, ry = 0) {
        const b = this.buf(key, cx, cz);
        const t = this.tile[key] ?? 4;
        const co = Math.cos(ry), si = Math.sin(ry);
        for (let f = 0; f < 6; f++) {
            if (f === 3 && cy - sy / 2 < 0.5)
                continue;
            const [fn, corners] = FACES[f];
            const base = b.pos.length / 3;
            const nx = fn[0] * co + fn[2] * si, nz = -fn[0] * si + fn[2] * co;
            for (const q of corners) {
                const lx = (q[0] * sx) / 2, ly = (q[1] * sy) / 2, lz = (q[2] * sz) / 2;
                const x = cx + lx * co + lz * si, y = cy + ly, z = cz - lx * si + lz * co;
                b.pos.push(x, y, z);
                b.nor.push(nx, fn[1], nz);
                if (fn[1])
                    b.uv.push(x / t, z / t);
                else
                    b.uv.push((fn[0] ? lz : lx) / t + (cx + cz) * 0.137, y / t);
                // soft darkening towards street level
                const ao = fn[1] === 1 ? 1 : 0.74 + 0.26 * Math.min(1, Math.max(0, y / 22));
                b.col.push(c[0] * ao, c[1] * ao, c[2] * ao);
            }
            b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
    }
    /** arbitrary geometry with transform */
    add(key, g, m, c) {
        const e = m.elements;
        const b = this.buf(key, e[12], e[14]);
        const t = this.tile[key] ?? 4;
        const p = g.attributes.position, q = g.attributes.normal;
        nm.getNormalMatrix(m);
        const base = b.pos.length / 3;
        for (let i = 0; i < p.count; i++) {
            v.fromBufferAttribute(p, i).applyMatrix4(m);
            n.fromBufferAttribute(q, i).applyMatrix3(nm).normalize();
            b.pos.push(v.x, v.y, v.z);
            b.nor.push(n.x, n.y, n.z);
            const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
            if (ay > ax && ay > az)
                b.uv.push(v.x / t, v.z / t);
            else
                b.uv.push((ax > az ? v.z : v.x) / t, v.y / t);
            b.col.push(c[0], c[1], c[2]);
        }
        if (g.index)
            for (let i = 0; i < g.index.count; i++)
                b.idx.push(base + g.index.getX(i));
        else
            for (let i = 0; i < p.count; i++)
                b.idx.push(base + i);
    }
    build(scene, mats) {
        let tris = 0;
        for (const [id, b] of this.bufs) {
            const key = id.split("|")[0];
            const g = new THREE.BufferGeometry();
            g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
            g.setAttribute("normal", new THREE.Float32BufferAttribute(b.nor, 3));
            g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
            g.setAttribute("color", new THREE.Float32BufferAttribute(b.col, 3));
            g.setIndex(new THREE.Uint32BufferAttribute(b.idx, 1));
            g.computeBoundingSphere();
            tris += b.idx.length / 3;
            const mesh = new THREE.Mesh(g, mats[key]);
            mesh.castShadow = key !== "paint";
            mesh.receiveShadow = true;
            mesh.matrixAutoUpdate = false;
            scene.add(mesh);
        }
        this.bufs.clear();
        return tris;
    }
}
