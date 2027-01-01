/** Traffic with signals, walking crowds, gulls, spinning fans and rooftop steam. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry } from "./builder";
import { Fan } from "./props";

const r = mulberry(2024);
const rr = (a: number, b: number) => a + (b - a) * r();
const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color();
const place = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, ang: number, sx = 1, sy = 1, sz = 1) => {
  Q.setFromEuler(E.set(0, 0, ang));
  m.setMatrixAt(i, M.compose(V.set(x, y, z), Q, S.set(sx, sy, sz)));
};

/* ------------------------------------------------------------------ vehicles */
type Kind = { len: number; wid: number; h: number; paint: THREE.BufferGeometry; glass: THREE.BufferGeometry; dark: THREE.BufferGeometry; head: THREE.BufferGeometry; tail: THREE.BufferGeometry };

/** side profile (x along car, z up) extruded across the width */
function profile(pts: [number, number][], width: number, bevel = 0.09) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 });
  g.rotateX(Math.PI / 2);
  g.translate(0, (width - bevel * 2) / 2, 0);
  return g;
}
const boxG = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z).toNonIndexed();
const merge = (g: THREE.BufferGeometry[]) => mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)))!;

function wheels(len: number, wid: number, rad: number, axles: number[]) {
  const out: THREE.BufferGeometry[] = [];
  for (const a of axles)
    for (const s of [-1, 1]) {
      out.push(new THREE.CylinderGeometry(rad, rad, 0.28, 14).translate((a * len) / 2, rad, 0).rotateX(Math.PI / 2).translate(0, s * (wid / 2 - 0.14), 0).toNonIndexed());
    }
  return out;
}

function kinds(): Record<string, Kind> {
  const car = (len: number, wid: number, body: [number, number][], cabin: [number, number][], roof: [number, number][], h: number): Kind => ({
    len, wid, h,
    paint: merge([profile(body, wid), profile(roof, wid * 0.82, 0.05)]),
    glass: profile(cabin, wid * 0.86, 0.04),
    dark: merge([...wheels(len, wid, 0.36, [-0.62, 0.62]), boxG(0, 0, 0.35, len * 0.94, wid * 0.9, 0.2)]),
    head: merge([boxG(len / 2 + 0.07, wid * 0.32, 0.72, 0.06, 0.34, 0.14), boxG(len / 2 + 0.07, -wid * 0.32, 0.72, 0.06, 0.34, 0.14)]),
    tail: merge([boxG(-len / 2 - 0.07, wid * 0.33, 0.8, 0.06, 0.3, 0.14), boxG(-len / 2 - 0.07, -wid * 0.33, 0.8, 0.06, 0.3, 0.14)]),
  });
  const sedan = car(4.9, 1.92, [[-2.45, 0.38], [2.4, 0.38], [2.45, 0.72], [2.2, 0.9], [1.1, 1.0], [-1.7, 1.02], [-2.4, 0.95]], [[-1.65, 1.0], [1.15, 1.0], [0.45, 1.46], [-1.0, 1.46]], [[-1.02, 1.43], [0.48, 1.43], [0.3, 1.53], [-0.85, 1.53]], 1.53);
  const suv = car(4.9, 2.0, [[-2.45, 0.42], [2.4, 0.42], [2.45, 0.95], [1.3, 1.13], [-2.45, 1.16]], [[-2.4, 1.14], [1.35, 1.12], [0.75, 1.72], [-2.3, 1.72]], [[-2.33, 1.7], [0.78, 1.7], [0.6, 1.86], [-2.3, 1.86]], 1.86);
  const big = (len: number, wid: number, h: number, cab = true): Kind => ({
    len, wid, h,
    paint: merge([profile([[-len / 2, 0.55], [len / 2, 0.55], [len / 2, cab ? 1.5 : 1.35], [len / 2 - 0.5, cab ? 2.35 : 1.35], [len / 2 - (cab ? 2 : 0.1), cab ? 2.4 : 1.35], [len / 2 - (cab ? 2.1 : 0.1), h], [-len / 2, h]], wid, 0.12), ...(cab ? [] : [boxG(0, 0, h - 0.18, len - 0.1, wid - 0.05, 0.36)])]),
    glass: cab ? merge([boxG(len / 2 - 0.75, 0, 1.85, 0.9, wid + 0.05, 0.6)]) : merge([boxG(-0.2, 0, h - 1.05, len - 1.2, wid + 0.06, 1.0), boxG(len / 2 + 0.1, 0, h - 1.15, 0.08, wid * 0.86, 1.3)]),
    dark: merge([...wheels(len, wid, 0.5, [-0.66, 0.66, -0.42]), boxG(len / 2 + 0.1, 0, 0.75, 0.2, wid * 0.96, 0.24), boxG(len / 2 + 0.12, 0, 1.15, 0.05, wid * 0.5, 0.35),
      ...(cab ? [boxG(len / 2 - 2.15, 0, h * 0.55 + 0.3, 0.12, wid + 0.04, h - 0.8), ...[-0.3, -0.1, 0.1].map((f) => boxG(f * len, 0, h + 0.14, 0.12, wid - 0.1, 0.06)), boxG(len / 2 - 0.6, wid / 2 + 0.22, 1.7, 0.15, 0.18, 0.35), boxG(len / 2 - 0.6, -wid / 2 - 0.22, 1.7, 0.15, 0.18, 0.35)] : []), boxG(0, 0, 0.55, len * 0.96, wid * 0.88, 0.3), boxG(-len * 0.15, 0, h + 0.1, len * 0.25, wid * 0.6, 0.18)]),
    head: merge([boxG(len / 2 + 0.14, wid * 0.34, 0.9, 0.06, 0.3, 0.2), boxG(len / 2 + 0.14, -wid * 0.34, 0.9, 0.06, 0.3, 0.2)]),
    tail: merge([boxG(-len / 2 - 0.14, wid * 0.38, 1.1, 0.06, 0.2, 0.3), boxG(-len / 2 - 0.14, -wid * 0.38, 1.1, 0.06, 0.2, 0.3)]),
  });
  return { sedan, suv, van: big(6, 2.1, 2.7), truck: big(9.5, 2.5, 3.7), bus: big(12.4, 2.6, 3.3, false) };
}

type Car = { kind: string; lane: number; s: number; v: number; v0: number; color: number; idx: number; parked?: [number, number, number] };
type Lane = { horizontal: boolean; fixed: number; dir: 1 | -1; from: number; to: number; stops: number[]; group: number };

export function traffic(scene: THREE.Scene, sunDir: THREE.Vector3) {
  const K = kinds();
  const lanes: Lane[] = [];
  const Y0 = -330, Y1 = 520;
  // avenue: x < -5 drives toward the camera, x > -4.5 away
  for (const x of [-9.5, -6.2]) lanes.push({ horizontal: false, fixed: x, dir: -1, from: Y1, to: Y0, stops: [297.5, 197.5, 98, 5], group: 0 });
  for (const x of [-2.6, 1.3, 4.9]) lanes.push({ horizontal: false, fixed: x, dir: 1, from: Y0, to: Y1, stops: [-16.5, 70, 178, 278], group: 0 });
  for (const [y, dir] of [[-8.2, 1], [-3.2, 1], [80.5, -1], [87.5, 1]] as [number, 1 | -1][])
    lanes.push({ horizontal: true, fixed: y, dir, from: -190 * dir, to: 190 * dir, stops: [dir > 0 ? -22 : 20], group: 1 });

  const cars: Car[] = [];
  const colorFor = (kind: string) => {
    if (kind === "bus") return pick([0xe8e8e4, 0x2a5ea8, 0xe8a415]);
    if (kind === "truck" || kind === "van") return pick([0xeeeeea, 0xdedcd4, 0xe4e4e0, 0xc8641a, 0x2a4a7a, 0x8e9499]);
    const x = r();
    return x < 0.34 ? 0xf2b106 : x < 0.52 ? 0xe9e9e5 : x < 0.68 ? 0x16181b : x < 0.8 ? 0x8d9297 : x < 0.9 ? 0xa81f1c : 0x1f3f77;
  };
  const randKind = () => {
    const x = r();
    return x < 0.56 ? "sedan" : x < 0.8 ? "suv" : x < 0.9 ? "van" : x < 0.95 ? "truck" : "bus";
  };
  lanes.forEach((l, li) => {
    const len = Math.abs(l.to - l.from);
    let s = rr(0, 12);
    while (s < len - 14) {
      const kind = l.horizontal ? (r() < 0.75 ? "sedan" : "suv") : randKind();
      cars.push({ kind, lane: li, s, v: 0, v0: rr(7, 11), color: colorFor(kind), idx: 0 });
      s += K[kind].len + (l.horizontal ? rr(5, 32) : r() < 0.35 ? rr(2, 6) : rr(8, 30));
    }
  });
  // parked rows
  for (let y = -165; y < 330; y += 6.2) {
    if ([[-18, 5], [68, 100], [178, 202], [278, 302]].some(([a, b]) => y > a && y < b)) continue;
    if (r() < 0.62) {
      const kind = r() < 0.7 ? "sedan" : "suv";
      cars.push({ kind, lane: -1, s: 0, v: 0, v0: 0, color: colorFor(kind), idx: 0, parked: [-13.6, y, -Math.PI / 2] });
    }
    if (y < -72 && r() < 0.5) cars.push({ kind: "sedan", lane: -1, s: 0, v: 0, v0: 0, color: colorFor("sedan"), idx: 0, parked: [10.8, y, Math.PI / 2] });
  }

  const paintM = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.35 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0x27333f, roughness: 0.06, metalness: 0.9 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.8 });
  const headM = new THREE.MeshBasicMaterial({ color: 0xcfd6da });
  const tailM = new THREE.MeshBasicMaterial({ color: 0x8a0e0a });

  const meshes: Record<string, THREE.InstancedMesh[]> = {};
  for (const [name, k] of Object.entries(K)) {
    const list = cars.filter((c) => c.kind === name);
    list.forEach((c, i) => (c.idx = i));
    const mk = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const im = new THREE.InstancedMesh(g, m, list.length);
      im.frustumCulled = false;
      im.receiveShadow = true;
      scene.add(im);
      return im;
    };
    meshes[name] = [mk(k.paint, paintM), mk(k.glass, glassM), mk(k.dark, darkM), mk(k.head, headM), mk(k.tail, tailM)];
    list.forEach((c, i) => meshes[name][0].setColorAt(i, C.set(c.color)));
    // taxi roof signs share the paint colour
  }
  const taxis = cars.filter((c) => c.color === 0xf2b106 && (c.kind === "sedan" || c.kind === "suv"));
  const signs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.85, 0.22), new THREE.MeshBasicMaterial({ color: 0xfff1c4 }), taxis.length);
  signs.frustumCulled = false;
  scene.add(signs);

  // sun-stretched contact shadows (the static shadow map does not move with the cars)
  const shadowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    g.filter = "blur(5px)";
    g.fillStyle = "#000";
    g.beginPath();
    g.roundRect(8, 8, 48, 48, 10);
    g.fill();
    return new THREE.CanvasTexture(c);
  })();
  const sh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.25, 1.35), new THREE.MeshBasicMaterial({ map: shadowTex, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), cars.length);
  sh.frustumCulled = false;
  sh.renderOrder = 1;
  scene.add(sh);

  // headlight pools for the night look
  const poolTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "#fff");
    gr.addColorStop(1, "#000");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(9, 3.6), new THREE.MeshBasicMaterial({ map: poolTex, color: 0xffd8a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }), cars.length);
  pools.frustumCulled = false;
  scene.add(pools);

  let time = 0;
  const signal = () => {
    const p = time % 36;
    return { avenue: p < 19, cross: p >= 22 && p < 33 };
  };
  const byLane = lanes.map((_, i) => cars.filter((c) => c.lane === i).sort((a, b) => a.s - b.s));

  function step(dt: number) {
    time += dt;
    const sig = signal();
    byLane.forEach((list, li) => {
      const l = lanes[li], L = Math.abs(l.to - l.from);
      const green = l.group === 0 ? sig.avenue : sig.cross;
      for (const c of list) {
        const len = K[c.kind].len;
        let gap = 1e4;
        for (const o of list) {
          if (o === c) continue;
          let d = o.s - c.s;
          if (d <= 0) d += L;
          gap = Math.min(gap, d - (len + K[o.kind].len) / 2);
        }
        if (!green)
          for (const st of l.stops) {
            const d = (st - l.from) * l.dir - c.s - len / 2;
            if (d > -0.6 && (d > (c.v * c.v) / 14 || c.v < 1)) gap = Math.min(gap, Math.max(d, 0) + 1.2);
          }
        const want = Math.max(0, Math.min(c.v0, (gap - 1.4) * 0.9));
        c.v += Math.max(-9 * dt, Math.min(2.6 * dt, want - c.v));
        c.s = (c.s + c.v * dt) % L;
      }
    });
  }

  const sx = sunDir.x, sy = sunDir.y; // direction the shadows fall (ground plane)
  const sl = Math.hypot(sx, sy), shAng = Math.atan2(sy, sx);
  function write() {
    cars.forEach((c, ci) => {
      let x: number, y: number, a: number;
      if (c.parked) [x, y, a] = c.parked;
      else {
        const l = lanes[c.lane], u = l.from + c.s * l.dir;
        x = l.horizontal ? u : l.fixed;
        y = l.horizontal ? l.fixed : u;
        a = l.horizontal ? (l.dir > 0 ? 0 : Math.PI) : (l.dir * Math.PI) / 2;
      }
      for (const m of meshes[c.kind]) place(m, c.idx, x, y, 0, a);
      const k = K[c.kind];
      const reach = k.h * 1.5;
      // footprint, then stretched away from the sun
      const ca = Math.cos(a - shAng), sa = Math.sin(a - shAng);
      const ex = Math.abs(ca) * k.len + Math.abs(sa) * k.wid, ey = Math.abs(sa) * k.len + Math.abs(ca) * k.wid;
      place(sh, ci, x + (sx / sl) * reach * 0.42, y + (sy / sl) * reach * 0.42, 0.03, shAng, ex + reach * 0.8, ey * 0.95);
      place(pools, ci, x + Math.cos(a) * (k.len / 2 + 4), y + Math.sin(a) * (k.len / 2 + 4), 0.06, a, c.parked ? 0 : 1, c.parked ? 0 : 1);
    });
    taxis.forEach((c, i) => {
      meshes[c.kind][0].getMatrixAt(c.idx, M);
      V.setFromMatrixPosition(M);
      Q.setFromRotationMatrix(M);
      signs.setMatrixAt(i, M.compose(V.setZ(K[c.kind].h + 0.14), Q, S.set(1, 1, 1)));
    });
    for (const list of Object.values(meshes)) for (const m of list) m.instanceMatrix.needsUpdate = true;
    sh.instanceMatrix.needsUpdate = signs.instanceMatrix.needsUpdate = pools.instanceMatrix.needsUpdate = true;
  }

  for (let i = 0; i < 160; i++) step(0.1);
  time = 2;
  write();

  return {
    count: cars.length,
    update(dt: number) {
      step(dt);
      write();
    },
    night(n: number) {
      headM.color.set(0xcfd6da).multiplyScalar(1 + n * 7);
      tailM.color.set(0x8a0e0a).multiplyScalar(1 + n * 7);
      (pools.material as THREE.MeshBasicMaterial).opacity = n * 0.22;
      (sh.material as THREE.MeshBasicMaterial).opacity = 0.55 - n * 0.3;
    },
  };
}

/* ------------------------------------------------------------------ people */
export function crowd(scene: THREE.Scene, sunDir: THREE.Vector3) {
  const part = (g: THREE.BufferGeometry, limb: number, tint: number, col: number) => {
    const n = g.toNonIndexed();
    const c = new THREE.Color(col), count = n.attributes.position.count;
    n.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [c.r, c.g, c.b]).flat(), 3));
    n.setAttribute("aLimb", new THREE.Float32BufferAttribute(new Array(count).fill(limb), 1));
    n.setAttribute("aTint", new THREE.Float32BufferAttribute(new Array(count).fill(tint), 1));
    n.deleteAttribute("uv");
    return n;
  };
  const geo = mergeGeometries([
    part(new THREE.CylinderGeometry(0.22, 0.18, 0.66, 7).rotateX(Math.PI / 2).scale(0.75, 1.1, 1).translate(0, 0, 1.18), 0, 1, 0xffffff),
    part(new THREE.IcosahedronGeometry(0.135, 1).translate(0, 0, 1.68), 0, 0, 0x8a634c),
    part(new THREE.IcosahedronGeometry(0.14, 0).scale(1, 1, 0.65).translate(-0.02, 0, 1.75), 0, 0, 0x201813),
    part(new THREE.BoxGeometry(0.17, 0.14, 0.86).translate(0, 0.1, 0.43), 1, 0, 0x22252c),
    part(new THREE.BoxGeometry(0.17, 0.14, 0.86).translate(0, -0.1, 0.43), -1, 0, 0x22252c),
    part(new THREE.BoxGeometry(0.1, 0.1, 0.66).translate(0, 0.31, 1.15), -0.7, 1, 0xcccccc),
    part(new THREE.BoxGeometry(0.1, 0.1, 0.66).translate(0, -0.31, 1.15), 0.7, 1, 0xcccccc),
  ])!;

  type P = { x0: number; y0: number; x1: number; y1: number; t: number; v: number; s: number; z: number; L: number };
  const people: P[] = [];
  const add = (n: number, ax: [number, number], ay: [number, number], along: "x" | "y", z = 0.17, walk = 26) => {
    for (let i = 0; i < n; i++) {
      const x = rr(...ax), y = rr(...ay);
      const idle = r() < 0.16;
      const d = idle ? 0.01 : rr(walk * 0.4, walk);
      let x1 = x, y1 = y;
      if (along === "y") y1 = Math.min(ay[1], Math.max(ay[0], y + (r() < 0.5 ? -d : d)));
      else x1 = Math.min(ax[1], Math.max(ax[0], x + (r() < 0.5 ? -d : d)));
      const L = Math.hypot(x1 - x, y1 - y) || 0.01;
      people.push({ x0: x, y0: y, x1, y1, t: r() * 2, v: idle ? 0 : rr(0.9, 1.6), s: rr(0.93, 1.1), z, L });
    }
  };
  add(260, [-23.8, -16.6], [-150, -11.5], "y");
  add(190, [-56, -32], [-80, -12], "x", 0.23, 12);
  add(170, [-52, -31], [-100, -14], "y", 0.23, 18);
  add(130, [13.4, 17.6], [-100, -11.5], "y");
  add(90, [9, 12.8], [12, 68], "y", 0.09);
  add(80, [13.4, 17.6], [0, 72], "y");
  add(60, [-23, -16.6], [0, 74], "y");
  add(70, [-56, -18], [0.4, 3], "x");
  add(220, [-23, -16.6], [99, 260], "y");
  add(200, [13.4, 17.6], [99, 260], "y");
  add(70, [-96, -24], [-14, -11.4], "x");
  add(50, [18.5, 95], [0.2, 5], "x");
  for (const y of [-13.2, 2, 73.4, 94.6]) add(34, [-16, 13], [y - 1.5, y + 1.5], "x", 0.02, 30);

  const n = people.length;
  const phase = new Float32Array(n);
  for (let i = 0; i < n; i++) phase[i] = r() * 6.28;
  geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 1));
  const uTime = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aLimb, aTint, aPhase; uniform float uTime;")
      .replace("#include <color_vertex>", "#include <color_vertex>\nif(aTint<.5) vColor.rgb = color.rgb;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
float pivot = abs(aLimb) > .9 ? .86 : 1.45;
if(aLimb != 0.){ float a = sin(uTime*7.+aPhase)*.48*aLimb; vec2 q = vec2(transformed.x, transformed.z - pivot);
transformed.x = q.x*cos(a) - q.y*sin(a); transformed.z = pivot + q.x*sin(a) + q.y*cos(a); }`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  const coats = [0x1b1d22, 0x2b2f3a, 0x15161a, 0x51545c, 0x8c2a26, 0x1f4a7c, 0xd8d3c8, 0x7a6247, 0x2f5a46, 0xc98a2b, 0x222222, 0x3a3a44];
  for (let i = 0; i < n; i++) mesh.setColorAt(i, C.set(pick(coats)));
  scene.add(mesh);

  const sh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.5, 8), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), n);
  sh.frustumCulled = false;
  scene.add(sh);
  const sl = Math.hypot(sunDir.x, sunDir.y), sx = sunDir.x / sl, sy = sunDir.y / sl, ang = Math.atan2(sy, sx);

  let time = 0;
  function update(dt: number) {
    time += dt;
    uTime.value = time;
    people.forEach((p, i) => {
      // ping-pong along the segment
      let u = p.v ? (p.t + (time * p.v) / p.L) % 2 : 0;
      const back = u > 1;
      if (back) u = 2 - u;
      const x = p.x0 + (p.x1 - p.x0) * u, y = p.y0 + (p.y1 - p.y0) * u;
      const a = Math.atan2(p.y1 - p.y0, p.x1 - p.x0) + (back ? Math.PI : 0);
      place(mesh, i, x, y, p.z, a, p.s, p.s, p.s);
      place(sh, i, x + sx * 1.3, y + sy * 1.3, p.z + 0.012, ang, 3.1, 0.55);
    });
    mesh.instanceMatrix.needsUpdate = sh.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return { count: n, update };
}

/* ------------------------------------------------------------------ gulls, fans */
export function birds(scene: THREE.Scene) {
  const g = new THREE.BufferGeometry();
  // two swept wings and a body
  const v = [0.25, 0, 0, -0.15, 0, 0, -0.05, 0.9, 0, 0.25, 0, 0, -0.05, -0.9, 0, -0.15, 0, 0, 0.42, 0, 0.02, -0.45, 0.1, 0, -0.45, -0.1, 0];
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  const n = 46;
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xf1efe8, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x222222 }), n);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const flocks = [[-22, -12, 38], [-8, -40, 78], [-36, -28, 24], [4, 30, 52]];
  const b = Array.from({ length: n }, (_, i) => ({ f: flocks[i % 4], R: rr(3, 20), a: rr(0, 6.28), w: rr(0.18, 0.4), z: rr(-6, 6), p: rr(0, 6.28) }));
  let time = 0;
  return (dt: number) => {
    time += dt;
    b.forEach((k, i) => {
      const a = k.a + time * k.w;
      const flap = 0.45 + 0.75 * Math.abs(Math.sin(time * 5.5 + k.p));
      place(mesh, i, k.f[0] + Math.cos(a) * k.R, k.f[1] + Math.sin(a) * k.R * 1.4, k.f[2] + k.z + Math.sin(time + k.p), a + Math.PI / 2, 0.85, flap, 1);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}

export function fanBlades(scene: THREE.Scene, fans: Fan[]) {
  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) blades.push(new THREE.BoxGeometry(0.78, 0.3, 0.03).rotateX(0.35).translate(0.55, 0, 0).rotateZ((i / 6) * Math.PI * 2).toNonIndexed());
  blades.push(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 10).rotateX(Math.PI / 2).toNonIndexed());
  const mesh = new THREE.InstancedMesh(mergeGeometries(blades)!, new THREE.MeshStandardMaterial({ color: 0x8f9596, metalness: 0.6, roughness: 0.4 }), fans.length);
  mesh.frustumCulled = false;
  scene.add(mesh);
  let time = 0;
  return (dt: number) => {
    time += dt;
    fans.forEach((f, i) => place(mesh, i, f.x, f.y, f.z, time * f.speed, f.r, f.r, f.r));
    mesh.instanceMatrix.needsUpdate = true;
  };
}

/* ------------------------------------------------------------------ steam */
export function steam(scene: THREE.Scene, sources: { p: [number, number, number]; scale: number }[]) {
  const PER = 34;
  const n = sources.length * PER;
  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute("position", quad.attributes.position);
  geo.setAttribute("uv", quad.attributes.uv);
  const src = new Float32Array(n * 4), seed = new Float32Array(n * 2);
  sources.forEach((s, k) => {
    for (let i = 0; i < PER; i++) {
      src.set([...s.p, s.scale], (k * PER + i) * 4);
      seed.set([(i + r() * 0.6) / PER, r()], (k * PER + i) * 2);
    }
  });
  geo.setAttribute("aSrc", new THREE.InstancedBufferAttribute(src, 4));
  geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 2));
  geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uLight: { value: new THREE.Color(1, 0.94, 0.86) } },
    vertexShader: `
attribute vec4 aSrc; attribute vec2 aSeed; uniform float uTime; varying vec2 vUv; varying float vA; varying vec2 vS;
void main(){
  float life = fract(aSeed.x + uTime*.13);
  float s = aSrc.w;
  vec3 wind = vec3(.93,.36,0.);
  vec3 c = aSrc.xyz + wind*life*life*13.*s + vec3(0.,0.,(1.-exp(-life*3.))*5.5*s);
  c += vec3(sin(aSeed.y*40.+life*7.), cos(aSeed.y*71.+life*5.), sin(aSeed.y*23.))*life*1.3*s;
  float size = (1.1 + life*5.)*s;
  vec4 mv = viewMatrix*vec4(c,1.);
  mv.xy += position.xy*size;
  gl_Position = projectionMatrix*mv;
  vUv = uv; vS = aSeed;
  vA = smoothstep(0.,.08,life)*pow(1.-life,1.4);
}`,
    fragmentShader: `
uniform vec3 uLight; uniform float uTime; varying vec2 vUv; varying float vA; varying vec2 vS;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 q = vUv-.5;
  vec2 o = vS*37.;
  float t = n(vUv*4.+o+uTime*.2)*.6 + n(vUv*9.+o-uTime*.3)*.4;
  float d = smoothstep(.5,.08, length(q) + (t-.5)*.34);
  float a = d*vA*.62*(.55+t*.7);
  if(a<.004) discard;
  vec3 col = uLight * mix(.52, 1.12, clamp(.5 - q.x*.6 + q.y*.9 + (t-.5), 0., 1.));
  gl_FragColor = vec4(col, a);
}`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  scene.add(mesh);
  return {
    mat,
    update(time: number) {
      mat.uniforms.uTime.value = time;
    },
  };
}
