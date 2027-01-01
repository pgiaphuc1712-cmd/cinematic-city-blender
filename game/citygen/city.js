/*
 * Generated city files — do not edit by hand.
 * Transpiled from the uploaded "cinematic-city-map" project
 * (see city_new/ in the Drive download, gitignored locally)
 * with two patches: building footprints + prop positions are
 * recorded for collision (footprints/propColliders).
 * Regenerate: tsc-transpile city_new/src/city/*.ts, rewrite
 * relative imports to .js, re-apply the patches.
 */
import * as THREE from "three";
import { Batcher, rand, rr, rgb, pick } from "./batcher.js";
import { building } from "./buildings.js";
import * as P from "./parts.js";
import { facade, signs, surface } from "./textures.js";
export function buildCity(scene) {
    const tx = {
        brick: surface("brick"), stucco: surface("stucco"), asphalt: surface("asphalt"), roof: surface("roof"),
        paver: surface("paver"), walk: surface("walk"), wood: surface("wood"), metal: surface("metal"),
    };
    const std = (p) => new THREE.MeshStandardMaterial({ vertexColors: true, ...p });
    const bumpy = (map, bumpScale, roughness = 0.9) => std({ map, bumpMap: map, bumpScale, roughness });
    const mats = {
        brick: bumpy(tx.brick, 2.2), concrete: bumpy(tx.stucco, 1.4), asphalt: bumpy(tx.asphalt, 1, 0.82),
        roof: bumpy(tx.roof, 2), paver: bumpy(tx.paver, 2), walk: bumpy(tx.walk, 1.5), wood: bumpy(tx.wood, 1.5, 0.75),
        metal: std({ map: tx.metal, roughness: 0.48, metalness: 0.4 }),
        metal2: std({ map: tx.metal, roughness: 0.34, metalness: 0.65, side: THREE.DoubleSide }),
        steel: std({ roughness: 0.65, metalness: 0.35 }),
        dark: std({ roughness: 0.6 }),
        matte: std({ roughness: 0.8 }),
        paint: std({ map: tx.stucco, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }),
        cloth: std({ roughness: 0.85, side: THREE.DoubleSide }),
        leaf: std({ roughness: 0.75, side: THREE.DoubleSide }),
        glass: std({ roughness: 0.07, metalness: 0.88 }),
        lit: std({ roughness: 0.15, metalness: 0.6, emissive: new THREE.Color(1, 0.6, 0.26), emissiveIntensity: 0 }),
        litCool: std({ roughness: 0.1, metalness: 0.8, emissive: new THREE.Color(0.55, 0.75, 1), emissiveIntensity: 0 }),
        lamp: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }),
    };
    // lamps glow in their own vertex colour
    mats.lamp.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = vColor.rgb * emissive.r;");
    };
    mats.lamp.emissive.setRGB(1, 1, 1);
    const b = new Batcher({ brick: 2.4, concrete: 6, asphalt: 22, roof: 9, paver: 4, walk: 7, wood: 2.5, metal: 3, paint: 3 });
    const screens = [];
    const steam = [];
    const screenMat = (map) => {
        const m = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.4 });
        screens.push(m);
        return m;
    };
    const panel = (map, x, y, z, w, h, ry = 0) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMat(map));
        m.position.set(x, y, z);
        m.rotation.y = ry;
        m.receiveShadow = true;
        scene.add(m);
        const nx = Math.sin(ry), nz = Math.cos(ry);
        b.box("steel", x - nx * 0.22, y, z - nz * 0.22, w + 0.6, h + 0.6, 0.36, rgb(0x222426), ry);
    };
    const curved = (map, x, y, z, r, h, arc) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 48, 1, true, -arc / 2, arc), screenMat(map));
        m.position.set(x, y, z);
        m.castShadow = true;
        scene.add(m);
        for (const yy of [y - h / 2 - 0.4, y + h / 2 + 0.4]) {
            const g = new THREE.CylinderGeometry(r + 0.4, r + 0.4, 0.8, 48, 1, false, -arc / 2 - 0.04, arc + 0.08);
            b.add("metal", g, new THREE.Matrix4().makeTranslation(x, yy, z), rgb(0x55595c));
        }
    };
    /* ------------------------------------------------------------ ground */
    b.box("asphalt", 0, -0.5, -350, 2400, 1, 2400, rgb(0x55565a, 0));
    const avenues = [-262, -132, 9, 168, 300];
    const streets = [-955, -811, -667, -523, -379, -235, -91, 53, 197, 341];
    const HALF_A = 13, HALF_S = 9;
    // sidewalks (raised slabs between the streets); the avenue stays open past the hero block
    const xs = [-520, ...avenues.flatMap((a) => [a - HALF_A, a + HALF_A]), 540];
    const zs = [-1100, ...streets.flatMap((s) => [s - HALF_S, s + HALF_S]), 460];
    for (let i = 0; i < xs.length; i += 2)
        for (let j = 0; j < zs.length; j += 2) {
            const ax = xs[i], bx = xs[i + 1], az = zs[j], bz = zs[j + 1];
            // mid-block stretch of the hero area has no cross street at z=-91
            b.box("walk", (ax + bx) / 2, 0.1, (az + bz) / 2, bx - ax, 0.2, bz - az, rgb(0x8f8a83, 0.05));
            b.box("concrete", (ax + bx) / 2, 0.11, bz - 0.15, bx - ax, 0.24, 0.3, rgb(0xb5aea2));
            b.box("concrete", ax + 0.15, 0.11, (az + bz) / 2, 0.3, 0.24, bz - az, rgb(0xb5aea2));
            b.box("concrete", bx - 0.15, 0.11, (az + bz) / 2, 0.3, 0.24, bz - az, rgb(0xb5aea2));
        }
    /* ------------------------------------------------------------ road paint */
    const white = () => rgb(0xd9d7cf, 0.12);
    const yellow = () => rgb(0xd8a21e, 0.12);
    const paint = (x, z, w, d, c = white()) => b.box("paint", x, 0.012, z, w, 0.02, d, c);
    for (const a of avenues) {
        const main = a === 9;
        for (let j = 0; j < zs.length; j += 2) {
            const z0 = zs[j] + 7, z1 = zs[j + 1] - 7;
            for (let z = z0; z < z1; z += 7)
                for (const o of [-6.5, 0, 6.5])
                    paint(a + o, z + 1.5, 0.18, Math.min(3, z1 - z));
            paint(a - 10.4, (z0 + z1) / 2, 0.18, z1 - z0);
            paint(a + 10.4, (z0 + z1) / 2, 0.18, z1 - z0);
            if (main)
                for (let z = z0 + 10; z < z1 - 8; z += 34) {
                    // turn arrows
                    paint(a - 3.2, z, 0.35, 3.4);
                    for (let k = 0; k < 4; k++)
                        paint(a - 3.2, z - 1.9 - k * 0.28, 1.3 - k * 0.32, 0.28);
                }
        }
    }
    for (const s of streets) {
        for (let x = -500; x < 520; x += 6)
            if (avenues.every((a) => Math.abs(x - a) > 20))
                paint(x, s, 3, 0.18, yellow());
        for (const a of avenues) {
            for (let o = -HALF_A + 1; o < HALF_A; o += 1.5) {
                paint(a + o, s - HALF_S - 2.8, 0.7, 4.4);
                paint(a + o, s + HALF_S + 2.8, 0.7, 4.4);
            }
            for (let o = -HALF_S + 1; o < HALF_S; o += 1.5) {
                paint(a - HALF_A - 2.8, s + o, 4.4, 0.7);
                paint(a + HALF_A + 2.8, s + o, 4.4, 0.7);
            }
            paint(a + 6, s + HALF_S + 6.2, 11, 0.5);
            paint(a - 6, s - HALF_S - 6.2, 11, 0.5);
        }
    }
    // tar patches and manholes
    for (let i = 0; i < 240; i++) {
        const x = 9 + rr(-12, 12), z = rr(-520, 20);
        b.box("asphalt", x, 0.004, z, rr(0.5, 3), 0.01, rr(1, 7), rgb(pick([0x404146, 0x606166, 0x4b4c50]), 0.1));
        if (i % 4 === 0)
            P.cyl(b, "steel", x + rr(-1, 1), 0.012, z + rr(-2, 2), 0.55, 0.02, rgb(0x3a3835));
    }
    /* ------------------------------------------------------------ left tower */
    building(b, { x0: -100, x1: -38, z0: -185, z1: -68, h: 99, style: "glass", color: 0x8ea6bc, floor: 3.7, bay: 1.9, pier: 5 });
    {
        const y = 99;
        // raised plant floor
        building(b, { x0: -94, x1: -62, z0: -150, z1: -108, h: y + 4, style: "stucco", color: 0x67696b, faces: "" });
        P.waterTank(b, -51.5, y, -83, 3.6, false);
        P.antenna(b, -50, y, -106, 17);
        P.antenna(b, -74, y + 4, -130, 12);
        for (let i = 0; i < 3; i++)
            for (let j = 0; j < 2; j++)
                P.acUnit(b, -46 - j * 5, y, -118 - i * 6, 4, 4.6, 1.6);
        for (let i = 0; i < 4; i++) {
            P.pipe(b, [[-62 + i * 1.1, y, -72 - i], [-62 + i * 1.1, y + 2.2 + i * 0.3, -72 - i], [-44 - i, y + 2.2 + i * 0.3, -72 - i], [-44 - i, y + 2.2 + i * 0.3, -96 - i * 3], [-44 - i, y, -96 - i * 3]], 0.55, rgb(0xb7bab6));
        }
        for (let x = -97; x < -40; x += 6)
            for (let z = -182; z < -70; z += 40) {
                P.beam(b, "steel", [x, y, z], [x, y + 6, z], 0.25, rgb(0x2c2c2c));
                P.beam(b, "steel", [x, y + 6, z], [x + 6, y + 6, z], 0.2, rgb(0x2c2c2c));
            }
        P.dressRoof(b, -99, -39, -184, -69, y + 0.1, 1.2, [[-51.5, -83, 10, 10], [-50, -106, 4, 4], [-78, -129, 33, 43], [-48.5, -124, 12, 20]]);
        steam.push([-70, 104, -112, 1.4], [-85, 101, -80, 1.2]);
    }
    /* ------------------------------------------------------------ right side rooftops */
    // R1 – twin water tank roof
    building(b, { x0: 29, x1: 44, z0: -91, z1: -64, h: 89, style: "stucco", color: 0xa29c92, cornice: true, rail: true, escape: "s", floor: 3.6 });
    P.waterTank(b, 34.2, 89, -73, 2.15);
    P.waterTank(b, 39.4, 89, -73, 2.15);
    b.box("concrete", 33.5, 91.2, -85, 6, 4.4, 7, rgb(0xc2bcae));
    b.box("metal", 33.5, 93.5, -85, 6.4, 0.2, 7.4, rgb(0xb2b0a8));
    b.add("metal", new THREE.ConeGeometry(2, 1.5, 4), new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(34, 94.3, -83.5), rgb(0xa8a6a0));
    for (let i = 0; i < 3; i++)
        for (let j = 0; j < 2; j++)
            P.fan(b, 38 + i * 1.9, 89.9, -87 + j * 2.2, 0.85);
    b.box("metal", 39.9, 89.4, -86, 5.8, 0.8, 4.6, rgb(0x8f918e));
    P.turbineVent(b, 38.5, 89, -81, 0.7);
    P.turbineVent(b, 40.3, 89, -81, 0.7);
    P.turbineVent(b, 39.4, 89, -79.5, 0.6);
    P.pipe(b, [[30.5, 89, -88], [30.5, 96, -88], [30.5, 96, -84], [32, 95, -84]], 0.8, rgb(0xc5c6c0));
    P.dressRoof(b, 29.6, 43.4, -90, -64.6, 89.1, 0.7, [[36.8, -73, 11, 6], [33.5, -85, 7, 8], [39.5, -85, 7, 7]]);
    steam.push([42.5, 91, -86, 1]);
    // R2 – far right roof with big tank
    building(b, { x0: 45.5, x1: 66, z0: -103, z1: -62, h: 81, style: "brick", color: 0x705040, escape: "s" });
    P.waterTank(b, 51.5, 81, -91, 2.7);
    {
        // corrugated vault
        const g = new THREE.CylinderGeometry(2.4, 2.4, 11, 24).rotateX(Math.PI / 2);
        b.add("metal", g, new THREE.Matrix4().makeTranslation(55, 82.2, -72), rgb(0xc4c5c0));
        const t = new THREE.TorusGeometry(2.45, 0.09, 6, 32);
        for (let z = -77.4; z <= -66.4; z += 0.9)
            b.add("metal", t, new THREE.Matrix4().makeTranslation(55, 82.2, z), rgb(0xd0d1cc));
        P.pipe(b, [[51, 81, -66], [51, 82, -66], [51, 82, -80], [48, 82, -82], [48, 81, -82]], 0.4, rgb(0xcfd0ca));
    }
    P.dressRoof(b, 46, 65.5, -102.5, -62.5, 81.1, 0.9, [[51.5, -91, 7.5, 7.5], [55, -72, 6, 13]]);
    // R3 – nearest roof
    building(b, { x0: 29.5, x1: 46, z0: -63, z1: -40, h: 73, style: "stone", color: 0x8f8578, cornice: true });
    P.dressRoof(b, 30, 45.5, -62.5, -40.5, 73.1, 1.3);
    // avenue wings with deep brick piers
    building(b, { x0: 27, x1: 33, z0: -62, z1: -44, h: 62, style: "brick", color: 0xb9814f, bay: 2.6, pier: 1, faces: "wsn" });
    P.dressRoof(b, 27.3, 32.7, -61.5, -44.5, 62.1, 1);
    for (const [za, zb, hh, c] of [[-88, -64, 68, 0xae7547], [-112, -89, 63, 0xba8a58]]) {
        building(b, { x0: 27.5, x1: 40, z0: za, z1: zb - 1, h: hh, style: "brick", color: c, bay: 2.7, pier: 1, cornice: false });
        for (let z = za + 2; z < zb - 2; z += 5.4)
            b.box("brick", 26.9, hh / 2 + 1, z, 1.1, hh + 2, 1.5, rgb(c, 0.08));
        P.dressRoof(b, 28, 39.5, za + 0.5, zb - 1.5, hh + 0.1, 1.1);
    }
    building(b, { x0: 41, x1: 60, z0: -112, z1: -104, h: 70, style: "stone", color: 0x9a8c78 });
    P.dressRoof(b, 41.5, 59.5, -111.5, -104.5, 70.1, 1);
    // R5 – steel dunnage roof with a water tank
    building(b, { x0: 31, x1: 58, z0: -137, z1: -114, h: 56, style: "brick", color: 0x6d4535, cornice: true, escape: "s" });
    {
        const rust = () => rgb(0x6a3f28, 0.15);
        for (let x = 34; x <= 55; x += 5.25)
            for (let z = -134; z <= -117; z += 5.6)
                P.beam(b, "steel", [x, 56, z], [x, 65, z], 0.35, rust());
        for (const y of [61, 65]) {
            for (let x = 34; x <= 55; x += 5.25)
                P.beam(b, "steel", [x, y, -134], [x, y, -117.2], 0.3, rust());
            for (let z = -134; z <= -117; z += 5.6)
                P.beam(b, "steel", [34, y, z], [55, y, z], 0.3, rust());
        }
        for (let x = 34; x < 55; x += 5.25)
            P.beam(b, "steel", [x, 56, -117], [x + 5.25, 65, -117], 0.16, rust());
        P.waterTank(b, 47, 65, -126, 2.8);
        P.dressRoof(b, 31.5, 57.5, -136.5, -114.5, 56.1, 1);
    }
    // R4 – steam roofs
    building(b, { x0: 34, x1: 66, z0: -168, z1: -139, h: 66, style: "brick", color: 0x8a6244, cornice: true });
    b.box("concrete", 42, 69, -158, 9, 6, 10, rgb(0xb7ae9c));
    b.box("brick", 57, 68.5, -151, 8, 5, 9, rgb(0x9a7150));
    P.acUnit(b, 42, 72, -158, 6, 7, 1.6);
    P.waterTank(b, 61, 66, -164, 2);
    P.dressRoof(b, 34.5, 65.5, -167.5, -139.5, 66.1, 1.3, [[42, -158, 10, 11], [57, -151, 9, 10], [61, -164, 5, 5]]);
    steam.push([40, 75, -161, 2.2], [50, 68, -148, 2.6], [58, 72, -153, 2.4], [62, 68, -162, 1.6]);
    // lower block with roof billboard
    building(b, { x0: 31, x1: 62, z0: -224, z1: -170, h: 36, style: "stone", color: 0xa89a82, cornice: true });
    P.dressRoof(b, 32, 61, -223, -171, 36.1, 1);
    building(b, { x0: 31, x1: 44, z0: -186, z1: -170, h: 47, style: "brick", color: 0xa66f48 });
    P.dressRoof(b, 31.5, 43.5, -185.5, -170.5, 47.1, 1);
    {
        const z = -162, x = 30.2;
        panel(signs.sunburst(), x, 60, z, 24, 16, -Math.PI / 2 + 0.28);
        for (let o = -10; o <= 10; o += 4) {
            P.beam(b, "steel", [x + 2, 45, z + o], [x + 2, 69, z + o], 0.25, rgb(0x2b2b2b));
            P.beam(b, "steel", [x + 2, 69, z + o], [x + 6, 45, z + o], 0.15, rgb(0x2b2b2b));
            if (o < 10)
                for (let y = 47; y < 68; y += 7)
                    P.beam(b, "steel", [x + 2, y, z + o], [x + 2, y + 7, z + o + 4], 0.1, rgb(0x2b2b2b));
        }
    }
    // tall dark backdrop towers, right
    building(b, { x0: 72, x1: 112, z0: -176, z1: -132, h: 122, style: "glass", color: 0x4a4e52, floor: 3.8, faces: "sw", bay: 2.2, pier: 3 });
    building(b, { x0: 70, x1: 120, z0: -224, z1: -184, h: 104, style: "glass", color: 0x57504a, floor: 3.8, faces: "swn", bay: 2.4, pier: 2 });
    building(b, { x0: 68, x1: 104, z0: -126, z1: -62, h: 66, style: "brick", color: 0x5f4436, faces: "swn" });
    P.dressRoof(b, 69, 103, -125, -63, 66.1, 1);
    P.waterTank(b, 80, 66, -100, 2.6);
    building(b, { x0: 122, x1: 152, z0: -160, z1: -50, h: 90, style: "stone", color: 0x857865, faces: "swn" });
    building(b, { x0: 48, x1: 100, z0: -60, z1: -20, h: 58, style: "brick", color: 0x76503c });
    P.dressRoof(b, 49, 99, -59, -21, 58.1, 0.8);
    P.waterTank(b, 60, 58, -44, 2.6);
    // behind left tower
    building(b, { x0: -118, x1: -62, z0: -224, z1: -192, h: 58, style: "stone", color: 0x9b8f7c });
    P.dressRoof(b, -117, -63, -223, -193, 58.1, 1);
    building(b, { x0: -118, x1: -102, z0: -184, z1: -104, h: 70, style: "brick", color: 0x73503d });
    building(b, { x0: -80, x1: -38, z0: -62, z1: -24, h: 66, style: "stone", color: 0x8d857a, cornice: true });
    P.dressRoof(b, -79, -39, -61, -25, 66.1, 1.2);
    P.waterTank(b, -50, 66, -42, 2.8);
    /* ------------------------------------------------------------ plaza */
    b.box("paver", -29, 0.24, -187, 34, 0.1, 74, rgb(0x93503c, 0));
    for (let z = -222; z < -152; z += 11)
        b.box("paver", -29, 0.25, z, 34, 0.11, 0.9, rgb(0xb5a28c));
    for (let k = 0; k < 2; k++)
        b.box("paver", -31 + k * 2, 0.26, -192, 0.7, 0.11, 62, rgb(0x4a302a), k ? 0.35 : -0.35);
    // hedge planter
    b.box("concrete", -17, 0.65, -199, 6.4, 0.9, 43, rgb(0x8b5a47));
    b.box("dark", -17, 1.13, -199, 5.6, 0.1, 42, rgb(0x2a1e14));
    for (let z = -219; z < -179; z += 1.5)
        for (const x of [-18.4, -16.9, -15.5])
            P.foliage(b, x + rr(-0.3, 0.3), 1.6, z + rr(-0.3, 0.3), 0.9, 0.65, 0.9, 85, 0.34);
    // angled seat walls
    for (const [x, z, len, a] of [[-34, -214, 16, 0.75], [-27, -163, 13, -0.7], [-40, -175, 10, 0.2]]) {
        b.box("concrete", x, 0.65, z, len, 0.85, 1.1, rgb(0xa8705a), a);
        b.box("wood", x, 1.12, z, len, 0.1, 1.2, rgb(0x8a6038), a);
    }
    // round subway skylight
    P.cyl(b, "concrete", -28, 0.8, -190, 4, 1.2, rgb(0xcfc9bc));
    P.cyl(b, "glass", -28, 1.45, -190, 3.2, 0.2, rgb(0x87a7bd));
    for (let i = 0; i < 6; i++)
        b.box("steel", -28, 1.58, -190, 6.4, 0.08, 0.1, rgb(0x333333), (i * Math.PI) / 6);
    // subway entrances
    for (const [x, z] of [[-37, -198], [-37, -184]]) {
        b.box("metal", x, 2.9, z, 4, 0.2, 7, rgb(0x707880));
        for (let k = -3; k <= 3; k += 1)
            b.box("glass", x, 3.03, z + k, 3.8, 0.08, 0.8, rgb(0x9db4c2));
        for (const ox of [-1.8, 1.8])
            for (const oz of [-3.2, 3.2])
                P.cyl(b, "steel", x + ox, 1.5, z + oz, 0.1, 2.8, rgb(0x2b3a31), true);
    }
    for (const [x, z, s] of [[-37, -222, 1], [-12.5, -224, 1.2], [-8.5, -219, 1.3], [-9.5, -231 + 60, 0.9], [-14, -156, 1.15], [-42, -160, 0.9]])
        P.tree(b, x, z, s);
    /* ------------------------------------------------------------ street furniture */
    const lampSpots = [];
    for (let z = -640; z < 60; z += 24) {
        if (streets.some((s) => Math.abs(z - s) < 13))
            continue;
        P.streetLamp(b, -5.2, z, 1);
        P.streetLamp(b, 23.2, z + 12, -1);
        lampSpots.push([-2.6, z], [20.6, z + 12]);
    }
    for (const s of streets.filter((s) => s > -700))
        for (const a of [-132, 9, 168]) {
            P.trafficLight(b, a - 14, s + 10.5, 1);
            P.trafficLight(b, a + 14, s - 10.5, -1);
        }
    for (let z = -222; z < -60; z += 8) {
        const x = 24.5;
        const k = rand();
        if (k < 0.16)
            P.tree(b, x + 0.6, z, 0.75);
        else if (k < 0.34)
            P.umbrella(b, x + 0.5, z, pick([0xc6332a, 0x1d5fa8, 0x2c7a4b]));
        else if (k < 0.5) {
            b.box("metal", x + 0.8, 1.5, z, 2.4, 2.6, 3.4, rgb(pick([0x2f5140, 0x777d80, 0x8a3a2a])));
            b.box("metal", x + 0.8, 2.9, z, 3, 0.18, 4, rgb(0xb9b9b2));
            b.box("lit", x - 0.43, 1.7, z, 0.06, 1.2, 2.6, rgb(0x8b9ca5));
        }
        else if (k < 0.7) {
            P.cyl(b, "metal", x - 0.6, 0.65, z, 0.28, 0.9, rgb(0xa42a1f), true);
        }
        else
            for (let i = 0; i < 5; i++)
                P.cyl(b, "steel", x - 1, 0.65, z + i * 1.2, 0.14, 0.9, rgb(0x333536), true);
    }
    // sidewalk shed along the right side
    b.box("metal", 25, 4.2, -122, 4, 0.35, 56, rgb(0xbdbab2));
    for (let z = -148; z <= -96; z += 4) {
        b.box("concrete", 25, 4.45, z, 3.8, 0.12, 3.4, rgb(0xa5a198, 0.15));
        for (const x of [23.3, 26.7])
            P.cyl(b, "steel", x, 2.1, z, 0.08, 4, rgb(0x3a4a42), true);
    }
    /* ------------------------------------------------------------ billboard district */
    // low shop with SUPERDRIP fascia
    building(b, { x0: -46, x1: -6, z0: -272, z1: -249, h: 10, style: "stone", color: 0xc4a678 });
    panel(signs.banner("SUPERDRIP", "#1746a8", "#ffffff"), -17, 5.7, -248.1, 19, 3.2);
    panel(signs.banner("NOODLE BAR", "#1b1b1b", "#ffb43a"), -36, 5.7, -248.1, 13, 2.6);
    P.dressRoof(b, -45, -18, -271, -250, 10.1, 1.5);
    // solar array
    for (let z = -300; z < -276; z += 3)
        b.box("glass", -36, 14.6, z, 16, 0.12, 2.2, rgb(0x35507c));
    building(b, { x0: -46, x1: -26, z0: -304, z1: -274, h: 14, style: "stucco", color: 0xbab4a8 });
    // flatiron screen tower
    building(b, { x0: -18, x1: -6, z0: -288, z1: -269, h: 36, style: "stucco", color: 0x8d8a84 });
    curved(signs.inspired(), -12, 23, -270, 8.4, 25, 2.1);
    panel(signs.banner("VR WORLD", "#101014", "#5ff0d0"), -12, 7, -259, 11, 2.6);
    building(b, { x0: -22, x1: -6, z0: -330, z1: -300, h: 46, style: "stucco", color: 0x77746f });
    curved(signs.general(), -14, 34, -310, 10.5, 20, 1.9);
    curved(signs.banner("BREAKING · MARKETS UP · SUNNY 72°", "#0a0a0c", "#ff8a1e"), -14, 20.5, -310, 10.7, 2.4, 2);
    P.dressRoof(b, -21, -7, -329, -301, 46.1, 1);
    // triple cheese building
    building(b, { x0: 31, x1: 66, z0: -292, z1: -260, h: 58, style: "brick", color: 0x8c5a3f, cornice: true });
    panel(signs.cheese(), 44, 20, -259.2, 25, 25);
    panel(signs.banner("FINANCE", "#1552b5", "#fff"), 41, 5.6, -258.8, 13, 2.5);
    P.dressRoof(b, 32, 65, -291, -261, 58.1, 1.2);
    P.waterTank(b, 55, 58, -280, 2.6);
    panel(signs.vertical("SUPERDRIP", "#1746a8", "#fff"), 28, 31, -295, 4, 30);
    building(b, { x0: 31, x1: 66, z0: -348, z1: -296, h: 40, style: "stucco", color: 0xb3aa9a });
    P.dressRoof(b, 32, 65, -347, -297, 40.1, 1);
    panel(signs.vertical("HOTEL LUNA", "#7b1626", "#ffe2a8"), 27.6, 24, -336, 3.6, 24);
    panel(signs.vertical("FITNESS", "#121212", "#fff"), -26, 30, -372, 3.6, 22);
    building(b, { x0: -50, x1: -24, z0: -366, z1: -322, h: 30, style: "brick", color: 0x8d6a52 });
    building(b, { x0: 76, x1: 118, z0: -320, z1: -252, h: 72, style: "stone", color: 0x93877a, faces: "swn" });
    building(b, { x0: -116, x1: -56, z0: -300, z1: -252, h: 44, style: "brick", color: 0x815a44, faces: "sen" });
    P.dressRoof(b, -115, -57, -299, -253, 44.1, 0.8);
    const tris1 = b.build(scene, mats);
    /* ------------------------------------------------------------ surrounding city */
    const far = [0, 1, 2].map((i) => {
        const f = facade(i);
        return new THREE.MeshStandardMaterial({
            map: f.map, emissiveMap: f.emissive, emissive: 0xffffff, emissiveIntensity: 0,
            vertexColors: true, roughness: i === 2 ? 0.18 : 0.88, metalness: i === 2 ? 0.65 : 0,
        });
    });
    far.forEach((m, i) => (mats["far" + i] = m));
    const fb = new Batcher({ far0: 26, far1: 24, far2: 28, roof: 9, concrete: 6, metal: 3, wood: 2.5 });
    fb.footprints = [];
    // hand-modelled lots
    const hero = [[-120, -38, 30, -226], [27, 154, 0, -226], [-118, -6, -250, -372], [26, 120, -250, -350], [-85, -38, -20, -70]];
    const taken = (ax, bx, az, bz) => hero.some(([hx0, hx1, za, zb]) => ax < hx1 && bx > hx0 && az < Math.max(za, zb) && bz > Math.min(za, zb));
    const wallTint = [0xd0a688, 0xb07a5c, 0xe8d9bc, 0xbcb7b0, 0x9a8070, 0xd8c7a8, 0x8e6a58];
    for (let i = 0; i < xs.length; i += 2)
        for (let j = 0; j < zs.length; j += 2) {
            let x = xs[i] + 4;
            const xe = xs[i + 1] - 4;
            while (x < xe - 10) {
                let w = rr(16, 36);
                if (xe - x - w < 14)
                    w = xe - x;
                const za = zs[j] + 4, zb = zs[j + 1] - 4;
                const mid = (za + zb) / 2 + rr(-10, 10);
                const parts = zb - za > 60 ? [[za, mid - 0.5], [mid + 0.5, zb]] : [[za, zb]];
                for (const [a, c] of parts) {
                    const ax = x, bx = x + w - 1;
                    if (c - a < 8 || taken(ax, bx, a, c))
                        continue;
                    fb.footprints.push([ax, bx, a, c]);
                    const dist = Math.hypot((ax + bx) / 2, (a + c) / 2 + 300);
                    let h = rr(18, 62) + (rand() < 0.13 ? rr(30, 100) : 0) + Math.max(0, dist - 350) * rand() * 0.18;
                    if (a > -60 && Math.abs(ax) < 150)
                        h = Math.min(h, 60);
                    if (bx > -40 && ax < 60 && a < -340)
                        h = Math.min(h, 75);
                    const st = h > 75 && rand() < 0.65 ? 2 : rand() < 0.6 ? 0 : 1;
                    const tint = st === 2 ? pick([0xc8d6e4, 0xa8b0b8, 0xd0c4b0]) : pick(wallTint);
                    const tiers = h > 55 && rand() < 0.55 ? 2 : 1;
                    let [x0, x1, z0, z1, y] = [ax, bx, a, c, 0];
                    for (let t = 0; t < tiers; t++) {
                        const top = t === tiers - 1 ? h : h * 0.68;
                        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
                        fb.box("far" + st, cx, (y + top) / 2, cz, x1 - x0, top - y, z1 - z0, rgb(tint, 0.1));
                        fb.box("roof", cx, top + 0.15, cz, x1 - x0 - 0.2, 0.3, z1 - z0 - 0.2, rgb(pick([0x77736d, 0x9a968d, 0x5d5a57, 0xb5b0a6]), 0.1));
                        for (const [px, pz, sx, sz] of [[cx, z0, x1 - x0, 0.5], [cx, z1, x1 - x0, 0.5], [x0, cz, 0.5, z1 - z0], [x1, cz, 0.5, z1 - z0]])
                            fb.box("concrete", px, top + 0.5, pz, sx + 0.3, 1, sz + 0.3, rgb(0xb8b0a2, 0.15));
                        y = top;
                        x0 += 3;
                        x1 -= 3;
                        z0 += 3;
                        z1 -= 3;
                    }
                    x0 -= 3;
                    x1 += 3;
                    z0 -= 3;
                    z1 += 3;
                    for (let k = 0; k < 7; k++)
                        fb.box("metal", rr(x0 + 2, x1 - 2), h + 1, rr(z0 + 2, z1 - 2), rr(1.5, 5), rr(0.8, 3), rr(1.5, 4), rgb(0xb0b0aa, 0.25));
                    if (rand() < 0.4 && h < 80 && dist < 600)
                        P.waterTank(fb, rr(x0 + 4, x1 - 4), h + 0.2, rr(z0 + 4, z1 - 4), rr(1.8, 2.6));
                }
                x += w;
            }
        }
    const tris2 = fb.build(scene, mats);
    // light pools under the street lamps (shown after dark)
    for (let x = -480; x < 520; x += 22)
        for (const s of streets)
            if (avenues.every((a) => Math.abs(x - a) > 16))
                lampSpots.push([x, s - 6], [x + 11, s + 6]);
    for (const a of avenues.filter((a) => a !== 9))
        for (let z = -700; z < 200; z += 24)
            lampSpots.push([a - 10, z], [a + 10, z + 12]);
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const g = cv.getContext("2d");
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,190,110,.55)");
    gr.addColorStop(0.4, "rgba(255,150,70,.22)");
    gr.addColorStop(1, "rgba(255,130,50,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), lampSpots.length);
    const mm = new THREE.Matrix4();
    lampSpots.forEach(([x, z], i) => pools.setMatrixAt(i, mm.makeTranslation(x, 0.32, z)));
    pools.visible = false;
    scene.add(pools);
    return { mats, screens, far, steam, pools, tris: Math.round(tris1 + tris2), colliders: [...(b.footprints || []), ...fb.footprints], props: P.propColliders };
}
