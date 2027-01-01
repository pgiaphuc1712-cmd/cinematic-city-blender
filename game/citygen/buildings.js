import { rand, rr, rgb } from "./batcher.js";
import { beam, cyl } from "./parts.js";
/** local frame on one face: u along the wall, d outward */
function face(o, f) {
    const w = o.x1 - o.x0, d = o.z1 - o.z0;
    if (f === "s")
        return { len: w, ry: 0, at: (u, out) => [o.x0 + u, o.z1 + out] };
    if (f === "n")
        return { len: w, ry: Math.PI, at: (u, out) => [o.x1 - u, o.z0 - out] };
    if (f === "e")
        return { len: d, ry: Math.PI / 2, at: (u, out) => [o.x1 + out, o.z1 - u] };
    return { len: d, ry: -Math.PI / 2, at: (u, out) => [o.x0 - out, o.z0 + u] };
}
export function building(b, o) {
    (b.footprints ??= []).push([o.x0, o.x1, o.z0, o.z1]);
    const { x0, x1, z0, z1, h, style } = o;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    const fl = o.floor ?? 3.5;
    const glass = style === "glass";
    const mat = style === "brick" ? "brick" : glass ? "dark" : "concrete";
    const wall = () => rgb(o.color, 0.05);
    const trim = style === "brick" ? 0xc9b89d : glass ? 0x8f9193 : 0xd3cec2;
    b.box(mat, cx, (h - 0.1) / 2, cz, w, h - 0.1, d, glass ? rgb(0x15181c) : wall());
    // roof membrane
    b.box("roof", cx, h, cz, w - 0.5, 0.14, d - 0.5, rgb(style === "brick" ? 0x77706a : 0x8b8984, 0.12));
    const floors = Math.floor((h - 5) / fl);
    const top = 4.6 + floors * fl;
    for (const f of o.faces ?? "nsew") {
        const F = face(o, f);
        const bx = (u, y, out, sw, sh, sd, key, c) => {
            const [x, z] = F.at(u, out);
            b.box(key, x, y, z, sw, sh, sd, c, F.ry);
        };
        const bays = Math.max(1, Math.round(F.len / (o.bay ?? (glass ? 1.9 : 2.9))));
        const bw = F.len / bays;
        // ground floor shopfronts
        bx(F.len / 2, 4.5, 0.25, F.len + 0.5, 0.45, 0.5, "concrete", rgb(trim));
        for (let i = 0; i < Math.ceil(F.len / 4.5); i++) {
            const sw = F.len / Math.ceil(F.len / 4.5);
            const u = (i + 0.5) * sw;
            bx(u, 2, 0.05, sw - 0.6, 3.4, 0.1, rand() < 0.6 ? "lit" : "glass", rgb(0x6a7a85, 0.25));
            bx(u, 3.25, 0.12, sw - 0.5, 0.12, 0.1, "steel", rgb(0x222222));
            bx(u - sw / 2 + 0.15, 2.2, 0.18, 0.4, 4.4, 0.36, mat, wall());
            if (rand() < 0.35)
                bx(u, 3.55, 0.75, sw - 0.8, 0.14, 1.5, "cloth", rgb([0x8c2f25, 0x1f4d3a, 0x22395c, 0xb98b2f][Math.floor(rand() * 4)]));
        }
        if (glass) {
            for (let j = 0; j < floors; j++) {
                const y = 4.6 + j * fl;
                for (let i = 0; i < bays; i++) {
                    const u = (i + 0.5) * bw;
                    bx(u, y + fl * 0.62, 0.04, bw - 0.06, fl * 0.74, 0.08, rand() < 0.07 ? "litCool" : "glass", rgb(o.color, 0.1));
                }
                bx(F.len / 2, y + fl * 0.12, 0.08, F.len, fl * 0.24, 0.16, "metal2", rgb(0x3a3f45, 0.03));
                bx(F.len / 2, y + fl * 0.25, 0.2, F.len, 0.07, 0.12, "metal", rgb(trim));
            }
            for (let i = 0; i <= bays; i++) {
                const major = i % (o.pier ?? 4) === 0;
                bx(i * bw, (top + 4.6) / 2, major ? 0.3 : 0.2, major ? 0.42 : 0.1, top - 4.6, major ? 0.6 : 0.34, major ? "concrete" : "metal", rgb(major ? 0x9d9990 : trim, 0.04));
            }
        }
        else {
            const ww = bw * (style === "stone" ? 0.5 : 0.56), wh = fl * 0.62;
            for (let j = 0; j < floors; j++) {
                const y = 4.6 + j * fl + fl * 0.52;
                for (let i = 0; i < bays; i++) {
                    const u = (i + 0.5) * bw;
                    const r = rand();
                    const blind = rand();
                    bx(u, y, 0.03, ww, wh, 0.06, r < 0.22 ? "lit" : "glass", rgb(0x7b8c99, 0.35));
                    if (blind < 0.4) {
                        const bh = wh * rr(0.2, 0.65);
                        bx(u, y + (wh - bh) / 2, 0.065, ww - 0.1, bh, 0.02, "matte", rgb(0xcabd9f, 0.22));
                    }
                    const frame = rgb(style === "brick" ? 0x3b3029 : 0x4a4a48);
                    bx(u, y, 0.09, ww, 0.08, 0.08, "matte", frame);
                    bx(u, y, 0.09, 0.07, wh, 0.07, "matte", frame);
                    bx(u - ww / 2, y, 0.1, 0.1, wh, 0.14, "matte", frame);
                    bx(u + ww / 2, y, 0.1, 0.1, wh, 0.14, "matte", frame);
                    bx(u, y - wh / 2 - 0.09, 0.17, ww + 0.3, 0.18, 0.36, "concrete", rgb(trim, 0.1));
                    bx(u, y + wh / 2 + 0.12, 0.12, ww + 0.22, 0.24, 0.24, "concrete", rgb(trim, 0.12));
                    if (rand() < 0.08) {
                        bx(u + rr(-0.2, 0.2), y - wh / 2 + 0.25, 0.4, 0.75, 0.45, 0.65, "metal", rgb(0xb6b4ac, 0.15));
                    }
                }
            }
            // piers
            const every = o.pier ?? (style === "brick" ? 2 : 1);
            for (let i = 0; i <= bays; i += every)
                bx(Math.min(F.len - 0.35, Math.max(0.35, i * bw)), (top + 4.6) / 2, 0.24, Math.max(0.45, bw - ww - 0.35), top - 4.6, 0.48, mat, wall());
            for (let j = 4; j < floors; j += 7)
                bx(F.len / 2, 4.6 + j * fl, 0.38, F.len + 0.7, 0.28, 0.76, "concrete", rgb(trim));
        }
        // parapet and cornice
        bx(F.len / 2, h + 0.55, -0.18, F.len, 1.1, 0.36, mat, glass ? rgb(0x4b4e52) : wall());
        bx(F.len / 2, h + 1.17, -0.15, F.len + 0.1, 0.16, 0.56, "concrete", rgb(trim, 0.06));
        if (o.cornice) {
            bx(F.len / 2, h - 0.35, 0.45, F.len + 1.2, 0.4, 0.9, "concrete", rgb(trim));
            bx(F.len / 2, h - 0.75, 0.3, F.len + 0.6, 0.4, 0.6, "concrete", rgb(trim, 0.1));
            for (let u = 0.4; u < F.len; u += 0.8)
                bx(u, h - 1.15, 0.3, 0.3, 0.45, 0.5, "concrete", rgb(trim, 0.12));
        }
        if (o.rail) {
            for (let u = 0.3; u < F.len; u += 0.55)
                bx(u, h + 1.6, -0.15, 0.2, 0.7, 0.2, "concrete", rgb(0xbdb6a8));
            bx(F.len / 2, h + 2.03, -0.15, F.len, 0.18, 0.4, "concrete", rgb(0xc9c2b3));
        }
        if (o.escape?.includes(f))
            fireEscape(b, o, f, F.len * rr(0.25, 0.7), fl, floors);
    }
    // drain pipes
    if (!glass)
        for (const x of [x0 + 0.8, x1 - 0.8])
            cyl(b, "metal", x, h / 2, z1 + 0.55, 0.1, h, rgb(0x4b4640), true);
}
function fireEscape(b, o, f, uc, fl, floors) {
    const F = face(o, f);
    const c = rgb(0x231c18);
    const P = (u, y, out) => {
        const [x, z] = F.at(u, out);
        return [x, y, z];
    };
    const W = 4.4;
    for (let j = 1; j < floors; j++) {
        const y = 4.6 + j * fl + 0.35;
        for (let k = 0; k < 7; k++) {
            const p = P(uc, y, 0.55 + k * 0.18);
            b.box("steel", p[0], p[1], p[2], W, 0.05, 0.11, c, F.ry);
        }
        beam(b, "steel", P(uc - W / 2, y + 1, 1.75), P(uc + W / 2, y + 1, 1.75), 0.08, c);
        for (let u = -W / 2; u <= W / 2 + 0.01; u += 0.37)
            beam(b, "steel", P(uc + u, y, 1.75), P(uc + u, y + 1, 1.75), 0.04, c);
        const dir = j % 2 ? 1 : -1;
        if (j < floors - 1) {
            beam(b, "steel", P(uc - dir * 1.5, y, 1.1), P(uc + dir * 1.5, y + fl, 1.1), 0.09, c);
            beam(b, "steel", P(uc - dir * 1.5, y, 1.65), P(uc + dir * 1.5, y + fl, 1.65), 0.09, c);
            for (let t = 0.1; t < 1; t += 0.1)
                beam(b, "steel", P(uc + dir * (3 * t - 1.5), y + fl * t, 1.1), P(uc + dir * (3 * t - 1.5), y + fl * t, 1.65), 0.07, c);
        }
    }
}
