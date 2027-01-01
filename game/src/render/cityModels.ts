/**
 * Real Midtown buildings, from the film's own Blender assets, instanced in the browser.
 *
 * `source/tools/export_manhattan.py` runs `source/assets/{mid,triple,tower}.py` headless and writes
 * `game/assets/city/*.glb` plus a manifest. Those GLBs are gitignored (the repo keeps every large binary
 * out of git, and they are regenerable from the committed script), so this loader treats them as
 * OPTIONAL: `loadCityModels()` resolves to `null` when nothing has been baked, and the caller keeps
 * drawing the procedural shells it drew before. Nothing here may assume the assets exist.
 *
 * What the loader does to a GLB, and why:
 *
 *  • COLLAPSES ~50-80 materials into TWO. An instanced mesh gets one draw call, which is the whole reason
 *    2,300 buildings are affordable; 80 materials per archetype would be 80 draws each. Instead every face
 *    is sorted into a lane by its material NAME (`../core/materials.ts`) and painted with a vertex colour.
 *  • KEEPS the material identity as colour, so `brick_loft` walls, `metal_galv` ductwork and `trim_cream`
 *    lintels stay distinguishable — that is the film's own art direction, not a guess.
 *  • SPLITS glazed/sign faces into a second geometry that is allowed to emit light. three multiplies
 *    `emissive` by `emissiveMap`, never by vertex colour, so per-window variety has to come through a
 *    texture: each pane face gets a flat UV into a small gate texture whose texels carry colour and gain.
 *    An unlit window picks the black texel and emits nothing; a lit one picks a warm level; an ad panel
 *    picks its own hue. This is the same mechanism the procedural window strips use (`windows.ts`).
 *  • DROPS the exported textures. The ad plates are 4K in the source and cost 16 MB per block for detail
 *    this game sees as a bright rectangle at 40 m.
 *
 * The result is left in the asset's own metre scale, sitting on y=0 and centred in x/z, so the caller can
 * place it on a lot and stretch only the height.
 */

import {
  BufferAttribute, BufferGeometry, Color, DataTexture, Float32BufferAttribute, Matrix3, Mesh, Material,
  MeshStandardMaterial, NearestFilter, Object3D, RGBAFormat, SRGBColorSpace, UnsignedByteType, Vector3,
} from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FLOOR_HEIGHT_M, WINDOW_DEFAULTS, hash01 } from './windows.ts';
import { CITY_MATERIALS, baseMaterialName, cityMaterialColour, guessLane } from '../core/materials.ts';

export interface CityModelAsset {
  name: string;
  /** which `ARCHETYPES[].kind` values this is allowed to stand in for */
  roles: readonly string[];
  /** albedo-only geometry */
  body: BufferGeometry;
  /** panes and signs, with flat UVs into the gate texture; absent if the asset has no glass */
  glow: BufferGeometry | null;
  tris: number;
  /** metres, measured from the baked geometry rather than trusted from the manifest */
  width: number;
  depth: number;
  height: number;
}

export interface CityModels {
  assets: CityModelAsset[];
  bodyMaterial: MeshStandardMaterial;
  glowMaterial: MeshStandardMaterial;
  dispose(): void;
}

/** emissiveIntensity on the glow lane: a lit window at night, not a searchlight. OURS. */
export const PANE_GAIN = 6.5;
const GATE_W = 8;
const GATE_H = 4;
/** gate rows: 0 = unlit, 1 = warm interior, 3 = signage */
const ROW_DARK = 0;
const ROW_WARM = 1;
const ROW_SIGN = 3;

/**
 * Gate texture for the glow lane. Column 0 is "nothing lit"; the warm row is the same ramp of interior
 * brightnesses `windowStrip()` uses; the sign row holds the ad palette. Byte values cap at 1.0, so the
 * push above white comes from `PANE_GAIN`, exactly as the strips lean on `emissiveIntensity: 9`.
 */
export function buildGateTexture(): DataTexture {
  const data = new Uint8Array(GATE_W * GATE_H * 4);
  const put = (x: number, y: number, r: number, g: number, b: number) => {
    const i = (y * GATE_W + x) * 4;
    data[i] = Math.round(r * 255); data[i + 1] = Math.round(g * 255); data[i + 2] = Math.round(b * 255);
    data[i + 3] = 255;
  };
  put(0, ROW_DARK, 0, 0, 0);
  put(1, ROW_DARK, 0.012, 0.013, 0.017);      // dark but occupied
  put(2, ROW_DARK, 0.022, 0.024, 0.03);       // street light spilling in
  for (let x = 0; x < GATE_W; x++) {
    const level = 0.4 + 0.6 * (x / (GATE_W - 1));
    put(x, ROW_WARM, level, level * 0.74, level * 0.46);
  }
  put(3, ROW_DARK, 0.02, 0.03, 0.05);
  // signage hues, from the ad colours in ../core/materials.ts
  const sign = [[0.8, 0.1, 0.08], [0.05, 0.3, 0.85], [0.9, 0.5, 0.12], [0.85, 0.86, 0.88],
    [0.06, 0.62, 0.7], [0.55, 0.9, 0.95], [0.75, 0.2, 0.55], [0.95, 0.92, 0.8]];
  sign.forEach((c, x) => put(x, ROW_SIGN, c[0], c[1], c[2]));
  const tex = new DataTexture(data, GATE_W, GATE_H, RGBAFormat, UnsignedByteType);
  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;      // no interpolation: a face must not blend between levels
  tex.needsUpdate = true;
  return tex;
}

/** Texel centre for a gate cell. Half-texel offsets matter because the filter is Nearest. */
export function gateUv(level: number, row: number): [number, number] {
  return [(level + 0.5) / GATE_W, (row + 0.5) / GATE_H];
}

/** Accumulates non-indexed triangle soup for one lane. */
class FaceSink {
  pos: number[] = [];
  nrm: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  tris = 0;

  tri(
    p: [number, number, number][], n: [number, number, number][],
    rgb: readonly [number, number, number], uv: [number, number] | null,
  ): void {
    for (let i = 0; i < 3; i++) {
      this.pos.push(p[i][0], p[i][1], p[i][2]);
      this.nrm.push(n[i][0], n[i][1], n[i][2]);
      this.col.push(rgb[0], rgb[1], rgb[2]);
      if (uv) this.uv.push(uv[0], uv[1]);
    }
    this.tris++;
  }

  build(withUv: boolean): BufferGeometry | null {
    if (!this.tris) return null;
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new Float32BufferAttribute(this.nrm, 3));
    geo.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    if (withUv && this.uv.length) geo.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    geo.computeBoundingSphere();
    return geo;
  }
}

/**
 * Which gate cell a pane face gets. Two decisions, both deliberate:
 *  - a stable hash of the pane's rough position, so windows light in ROWS and columns the way the
 *    procedural strips do rather than as confetti, and a building looks the same every frame;
 *  - signage gets its own row, because a light box is never unlit.
 */
export function paneLevel(
  u: number, floor: number, lane: 'pane' | 'sign', seed: number, litFraction: number = WINDOW_DEFAULTS.litFraction,
): { row: number; level: number } {
  if (lane === 'sign') return { row: ROW_SIGN, level: Math.floor(hash01(seed + Math.floor(u) * 13) * GATE_W) % GATE_W };
  const key = (Math.floor(u * 8.3) * 2654435761 + floor * 40503 + seed * 7919) >>> 0;
  const h = hash01(key);
  if (h >= litFraction) return { row: ROW_DARK, level: h > 0.9 ? 2 : 1 };
  return { row: ROW_WARM, level: Math.floor(hash01(key + 977) * GATE_W) };
}

const _v = new Vector3();
const _n = new Vector3();

/**
 * Which generated archetype each exported block may replace. Deliberately not read from the manifest: the
 * manifest says what the Blender module *is*, this says what the *game* can use it for, and a 16 m shopfront
 * wall is not a substitute for a 170 m curtain-wall tower no matter what its material names say.
 */
export const ROLES_BY_ASSET: Record<string, readonly string[]> = {
  shopfront: ['retail', 'kiosk'],
  brickblock: ['deco', 'step'],
  tower: ['slab', 'curtain'],
  r1: ['deco', 'step'],
};

/**
 * Exported but deliberately not downloaded.
 *
 * `r1` used to live here. Its footprint is 56 x 87 m and measured against the generated grid only 2 of 1,814
 * lots could host it without squashing a facade past the plan limit — 4.7 MB on a boot-time load for two
 * buildings. The authored district map (`core/districtMap.ts`) changed that verdict: the film's own R1 parcel
 * is 48.6 x 78 m at 95.5 m, which the asset matches to within the export margin, so it is placed by name and
 * the download is worth it. This set is now the escape hatch for a future asset that no parcel asks for.
 */
export const SKIP_ASSETS = new Set<string>();

async function loadGlb(loader: GLTFLoader, url: string): Promise<Object3D | null> {
  try {
    const gltf = await loader.loadAsync(url);
    return gltf.scene;
  } catch {
    return null;             // not baked yet, or the file is mid-copy: caller stays procedural
  }
}

/**
 * Convert one exported scene into instancable geometry. Exported for the tests: hand it a small scene and
 * assert the triangle counts, the lane split and the y=0 anchor without touching the network.
 */
export function bakeAsset(
  root: Object3D,
  opts: { name: string; roles: readonly string[]; seed?: number; litFraction?: number; maxTris?: number },
): CityModelAsset | null {
  const seed = opts.seed ?? 0;
  const body = new FaceSink();
  const glow = new FaceSink();
  const linear = new Color();
  const tintCache = new Map<string, readonly [number, number, number]>();

  root.updateMatrixWorld(true);

  // Scratch for one triangle: three corners, three normals, reused for every face in the file.
  const P: [number, number, number][] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const N: [number, number, number][] = [[0, 1, 0], [0, 1, 0], [0, 1, 0]];
  const normalMatrix = new Matrix3();

  root.traverse((obj) => {
    const mesh = obj as Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const geometry = mesh.geometry;
    const position = geometry.getAttribute('position') as BufferAttribute | undefined;
    if (!position) return;
    const index = geometry.index;
    const attrNormal = geometry.getAttribute('normal') as BufferAttribute | undefined;
    const materialList = (Array.isArray(mesh.material) ? mesh.material : null) as Material[] | null;
    const single = (materialList ? materialList[0] : mesh.material) as Material | undefined;
    // A GLTF mesh with several primitives arrives as one geometry plus material groups. Note that a
    // *single-material* mesh can still carry groups — three's own BoxGeometry has six, one per side, all
    // pointing at material indices 0..5 against one material. Reading `materialList[i]` there returns
    // undefined, which fell through to the unknown-material colour and quietly tinted every facade the
    // same concrete grey. The lane tests caught it as a numeric mismatch.
    const groups = geometry.groups.length
      ? geometry.groups
      : [{ start: 0, count: index ? index.count : position.count, materialIndex: 0 }];
    normalMatrix.getNormalMatrix(mesh.matrixWorld);

    for (const group of groups) {
      const matName = (materialList ? materialList[group.materialIndex ?? 0] : single)?.name ?? '';
      const key = baseMaterialName(matName);
      const lane = CITY_MATERIALS[key]?.lane ?? guessLane(key);
      const emits = lane === 'pane' || lane === 'sign';
      const sink = emits ? glow : body;

      let rgb = tintCache.get(key);
      if (!rgb) {
        linear.setRGB(...cityMaterialColour(key), SRGBColorSpace);
        rgb = [linear.r, linear.g, linear.b] as const;
        tintCache.set(key, rgb);
      }

      for (let f = group.start; f + 2 < group.start + group.count; f += 3) {
        // Checked per face, not per group: a 45 k-triangle primitive is one group, and testing the budget
        // only at its start let the whole thing through.
        if (opts.maxTris && sink.tris >= opts.maxTris) break;
        for (let i = 0; i < 3; i++) {
          const vi = index ? index.getX(f + i) : f + i;
          _v.fromBufferAttribute(position, vi).applyMatrix4(mesh.matrixWorld);
          P[i][0] = _v.x; P[i][1] = _v.y; P[i][2] = _v.z;
          if (attrNormal) {
            _n.fromBufferAttribute(attrNormal, vi).applyMatrix3(normalMatrix).normalize();
          } else {
            const ax = P[1][0] - P[0][0], ay = P[1][1] - P[0][1], az = P[1][2] - P[0][2];
            const bx = P[2][0] - P[0][0], by = P[2][1] - P[0][1], bz = P[2][2] - P[0][2];
            const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
            const len = Math.hypot(nx, ny, nz) || 1;
            _n.set(nx / len, ny / len, nz / len);
          }
          N[i][0] = _n.x; N[i][1] = _n.y; N[i][2] = _n.z;
        }
        const cx = (P[0][0] + P[1][0] + P[2][0]) / 3;
        const cy = (P[0][1] + P[1][1] + P[2][1]) / 3;
        const cz = (P[0][2] + P[1][2] + P[2][2]) / 3;
        if (emits) {
          // Pick the facade's horizontal axis from the face normal, so panes hash into columns along the
          // wall instead of along whichever world axis happens to be U.
          const nx = Math.abs(N[0][0]), nz = Math.abs(N[0][2]);
          const u = nx >= nz ? cx : cz;
          const pick = paneLevel(u, Math.round(cy / FLOOR_HEIGHT_M), lane === 'sign' ? 'sign' : 'pane',
            seed, opts.litFraction);
          const [gu, gv] = gateUv(pick.level, pick.row);
          // A lit pane is drawn by emission, so its albedo must not also double it: the glow mesh gets a
          // near-black base and the gate texture supplies colour and gain.
          sink.tri(P, N, lane === 'sign' ? [0.06, 0.06, 0.07] : [0.03, 0.035, 0.045], [gu, gv]);
        } else {
          sink.tri(P, N, rgb, null);
        }
      }
    }
  });

  const bodyGeo = body.build(false);
  if (!bodyGeo && !glow.tris) return null;
  const glowGeo = glow.build(true);

  // Sit on the ground, centred in plan, measured in the engine's axes (three is Y-up; the manifest's
  // "meters" are Blender Z-up, which is why the bounds are re-measured here rather than read from it).
  const source = bodyGeo ?? glowGeo!;
  source.computeBoundingBox();
  const bb = source.boundingBox!;
  const shift = new Vector3(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  for (const geo of [bodyGeo, glowGeo]) {
    if (!geo) continue;
    geo.translate(shift.x, shift.y, shift.z);
    geo.computeBoundingBox();
  }
  const box = (bodyGeo ?? glowGeo)!.boundingBox!;

  return {
    name: opts.name, roles: opts.roles,
    body: bodyGeo ?? new BufferGeometry(), glow: glowGeo,
    tris: body.tris + glow.tris,
    width: box.max.x - box.min.x, depth: box.max.z - box.min.z, height: box.max.y - box.min.y,
  };
}

/**
 * Load `game/assets/city/` if it has been baked. Resolves `null` when the manifest or every GLB is
 * missing, which is the normal state for a fresh clone — see the header.
 */
export async function loadCityModels(base = 'city/'): Promise<CityModels | null> {
  let manifest: Record<string, { file: string; role?: string }>;
  try {
    const res = await fetch(`${base}manifest.json`);
    if (!res.ok) return null;
    manifest = await res.json();
  } catch {
    return null;
  }
  const loader = new GLTFLoader();
  const assets: CityModelAsset[] = [];
  let index = 0;
  for (const [name, entry] of Object.entries(manifest)) {
    if (SKIP_ASSETS.has(name)) continue;
    const scene = await loadGlb(loader, `${base}${entry.file}`);
    index++;
    if (!scene) continue;
    const baked = bakeAsset(scene, {
      name, roles: ROLES_BY_ASSET[name] ?? [entry.role ?? 'slab'], seed: 1013 * index, maxTris: 120000,
    });
    scene.traverse((o) => { (o as Mesh).geometry?.dispose?.(); });
    if (baked) assets.push(baked);
  }
  if (!assets.length) return null;

  const gate = buildGateTexture();
  const bodyMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04 });
  const glowMaterial = new MeshStandardMaterial({
    vertexColors: true, roughness: 0.18, metalness: 0.1,
    emissive: new Color(1, 1, 1), emissiveMap: gate, emissiveIntensity: PANE_GAIN,
  });
  return {
    assets,
    bodyMaterial,
    glowMaterial,
    dispose() {
      for (const a of assets) { a.body.dispose(); a.glow?.dispose(); }
      gate.dispose();
      bodyMaterial.dispose();
      glowMaterial.dispose();
    },
  };
}
