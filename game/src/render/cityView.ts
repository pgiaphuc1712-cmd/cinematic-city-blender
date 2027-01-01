/**
 * The city, drawn. Buildings are one instanced box mesh plus one instanced emissive band, and
 * the terrain is a single vertex-coloured grid — two draw calls for the whole skyline, because
 * draw calls are the budget that bites on an iGPU (RESEARCH.md §8).
 *
 * LOD discipline: the `Detail Distance` row (`lodBias`) sets a cull radius. Surviving instances
 * are re-packed into the front of the buffer and `mesh.count` is lowered, so a culled block
 * costs nothing at all — scaling it to zero would still pay for its vertices.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, InstancedMesh, MathUtils, Mesh,
  ClampToEdgeWrapping, CylinderGeometry, DataTexture, LinearSRGBColorSpace, LinearMipmapLinearFilter,
  MeshStandardMaterial, NearestFilter, Object3D, RepeatWrapping, RGBAFormat, Scene, SRGBColorSpace,
  UnsignedByteType,
} from 'three/webgpu';
import { surfaceAt, terrainHeight, type City } from '../core/world.ts';

/** ground colour per surface kind — the wedges must read differently at night */
const SURFACE_TINT: Record<string, number> = {
  grass: 0x1c2a1e, salt: 0x37342d, sand: 0x3d3226,
  pave: 0x242a35, rock: 0x2a2f3a, grid: 0x232833, kerb: 0x2e3440,
};

/**
 * Surfaces whose albedo comes from `source/lib/mats/base.py` instead of being authored here. The
 * values are already LINEAR scene-referred, so they are used directly rather than through
 * `setHex`, which would treat them as sRGB.
 *
 * Road albedo is lighting-independent, so the daylight ramp stop is the right value at midnight
 * too: how bright the tarmac looks is the grade's job, not the material's.
 */
const SOURCED_LINEAR_TINT: Record<string, readonly number[]> = {
  road: ASPHALT.ramp[1].rgb,        // the .42 stop — the tone a worn traffic lane reads as
};

import { ASPHALT, BRICK_ROUGHNESS, RUBBER_BLACK, WOOD_TANK, facadeColour } from '../core/manhattan.ts';
import { roofDetails } from './rooftops.ts';
import { REAL_MODEL_RADIUS_M, selectRealModels, type RealModelPlacement } from '../core/realModels.ts';
import type { CityModels } from './cityModels.ts';
import { FLOOR_HEIGHT_M, MIN_HEIGHT_FOR_WINDOWS, litFloors, windowStrip } from './windows.ts';

export interface NeonAnchor { x: number; z: number; r: number; g: number; b: number }

export interface CityView {
  group: Object3D;
  /** one anchor per neon band, for the pooled dynamic lights */
  anchors: NeonAnchor[];
  /** distance-cull against the camera; returns the number of blocks drawn */
  cull(camX: number, camZ: number, radius: number): number;
  readonly lastRadius: number;
  /** instances of exported geometry drawn by the last `cull()` */
  readonly realCount: number;
  /** buildings that HAVE an exported asset available, drawn or not */
  readonly modelCount: number;
  dispose(): void;
}

const _o = new Object3D();

/**
 * One grid for the whole ±2100 m map. Density is uniform because the authored terrain flattens
 * itself along the roads (`smoothstep(4,44,distRoad)` in `K2`), so the corridor where detail
 * would matter is by construction the smoothest part of the field.
 */
export function buildTerrainMesh(
  distRoad: (x: number, z: number) => number,
  opts: { half?: number; divisions?: number } = {},
): Mesh {
  const half = opts.half ?? 2100;
  const div = opts.divisions ?? 150;
  const n = div + 1;
  const pos = new Float32Array(n * n * 3);
  const col = new Float32Array(n * n * 3);
  const idx = new Uint32Array(div * div * 6);
  const tint = new Color();

  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const x = (ix / div) * 2 * half - half;
      const z = (iz / div) * 2 * half - half;
      const d = distRoad(x, z);
      const y = terrainHeight(x, z, d);
      const k = (iz * n + ix) * 3;
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
      const src = SOURCED_LINEAR_TINT[surfaceAt(x, z, d)];
      const lift = MathUtils.clamp(0.6 + y / 260, 0.45, 1.7);
      if (src) {
        col[k] = src[0] * lift; col[k + 1] = src[1] * lift; col[k + 2] = src[2] * lift;
      } else {
        tint.setHex(SURFACE_TINT[surfaceAt(x, z, d)] ?? 0x2a2f3a);
        col[k] = tint.r * lift; col[k + 1] = tint.g * lift; col[k + 2] = tint.b * lift;
      }
    }
  }
  let t = 0;
  for (let iz = 0; iz < div; iz++) {
    for (let ix = 0; ix < div; ix++) {
      const a = iz * n + ix, b = a + 1, c = a + n, d = a + n + 1;
      idx[t++] = a; idx[t++] = c; idx[t++] = b;
      idx[t++] = b; idx[t++] = c; idx[t++] = d;
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('color', new BufferAttribute(col, 3));
  geo.setIndex(new BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  const mesh = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 0.98, metalness: 0.02 }));
  mesh.name = 'world.terrain';
  mesh.receiveShadow = true;
  return mesh;
}

export function buildCityView(
  city: City, scene: Scene,
  models: CityModels | null = null,
  opts: { modelRadius?: number; share?: number } = {},
): CityView {
  const group = new Object3D();
  group.name = 'world.city';
  scene.add(group);

  const b = city.buildings;
  const boxGeo = new BoxGeometry(1, 1, 1);

  // ---- real exported blocks, the near LOD ---------------------------------------
  // `source/assets/*.py` geometry replaces a WHOLE lot, not one setback tier, so the generated boxes are
  // first grouped by `Building.lot`: the first box of a run is the street wall (which owns the footprint)
  // and the tallest is the parapet the asset has to reach.
  const modelRadius = opts.modelRadius ?? REAL_MODEL_RADIUS_M;
  const lotRuns: Array<{ anchor: number; idx: number[]; maxH: number } | undefined> = [];
  for (let i = 0; i < b.length; i++) {
    const id = b[i].lot;
    if (id === undefined) continue;
    let run = lotRuns[id];
    if (!run) { run = { anchor: i, idx: [], maxH: 0 }; lotRuns[id] = run; }
    run.idx.push(i);
    if (b[i].h > run.maxH) run.maxH = b[i].h;
  }
  const candidates = lotRuns.filter(Boolean).map((run) => {
    const p = b[run!.anchor];
    return { bi: run!.anchor, kind: p.kind ?? 'slab', hx: p.hx, hz: p.hz, h: run!.maxH, asset: p.asset };
  });
  const placements: RealModelPlacement[] = models
    ? selectRealModels(candidates, models.assets, { seed: city.seed ?? 0, share: opts.share })
    : [];

  const modelScale = new Float32Array(b.length * 3);
  const modelRot = new Float32Array(b.length);
  /** building index -> the lot's anchor building, so one distance test moves a whole block together. */
  const anchorOf = new Int32Array(b.length).fill(-1);
  for (let id = 0; id < lotRuns.length; id++) {
    const run = lotRuns[id];
    if (!run) continue;
    for (const i of run.idx) anchorOf[i] = run.anchor;
  }
  for (const pl of placements) {
    modelScale[pl.bi * 3] = pl.sx;
    modelScale[pl.bi * 3 + 1] = pl.sy;
    modelScale[pl.bi * 3 + 2] = pl.sz;
    modelRot[pl.bi] = pl.rot ? Math.PI / 2 : 0;
  }
  /** which lots are inside the model radius right now — recomputed by `cull`, one entry per anchor. */
  const drawReal = new Uint8Array(b.length);
  /** Every tier of a modelled lot is marked, so the whole block disappears when its asset is drawn —
   *  leaving the procedural street wall standing inside the exported one is the failure this prevents. */
  const replaced = new Uint8Array(b.length);
  for (const pl of placements) {
    const run = lotRuns[b[pl.bi].lot ?? -1];
    if (!run) continue;
    for (const i of run.idx) replaced[i] = 1;
  }

  interface ModelTier {
    body: InstancedMesh;
    glow: InstancedMesh | null;
    base: Float32Array;
    owners: number[];
  }
  const tiers: ModelTier[] = [];
  if (models) {
    models.assets.forEach((asset, ai) => {
      const owners = placements.filter((pl) => pl.asset === ai).map((pl) => pl.bi);
      const cap = Math.max(1, owners.length);
      const body = new InstancedMesh(asset.body, models.bodyMaterial, cap);
      body.name = `city.model.${asset.name}`;
      body.castShadow = true;
      body.receiveShadow = true;
      // The pane/sign lane emits, so it must not also cast: lit windows would print their own
      // silhouette into the street below.
      const glow = asset.glow ? new InstancedMesh(asset.glow, models.glowMaterial, cap) : null;
      if (glow) glow.name = `city.glow.${asset.name}`;
      const base = new Float32Array(cap * 16);
      owners.forEach((bi, j) => {
        const p = b[bi];
        _o.position.set(p.x, 0, p.z);
        _o.rotation.set(0, p.yaw + modelRot[bi], 0);
        _o.scale.set(modelScale[bi * 3], modelScale[bi * 3 + 1], modelScale[bi * 3 + 2]);
        _o.updateMatrix();
        _o.matrix.toArray(base, j * 16);
      });
      body.count = 0;
      if (glow) glow.count = 0;
      tiers.push({ body, glow, base, owners });
    });
  }

  const shell = new InstancedMesh(
    boxGeo,
    // Roughness is the source material's, not a guess: `bricks()` finishes at `.84 + d*.1`.
    new MeshStandardMaterial({ color: 0xffffff, roughness: BRICK_ROUGHNESS, metalness: 0.12 }),
    Math.max(1, b.length),
  );
  shell.name = 'city.blocks';

  // Per-building masonry from `source/lib/mats/base.py`. One shared material meant all ~1,500
  // instanced blocks were the same flat blue-grey; a brick ramp has five stops precisely so that a
  // street is not one colour. These are LINEAR scene-referred values, so they go in with
  // LinearSRGBColorSpace — converting them as if they were sRGB would brighten every facade.
  //
  // There used to be a SECOND write of this colour further down the function (a district tint painted
  // over the top) which silently erased all of it, and the guard test stayed green because it only
  // asked whether a facade colour was set somewhere. The district cast now rides on the masonry in
  // the single place the shell colour is decided.
  const facade = new Color();
  for (let i = 0; i < b.length; i++) {
    const p = b[i];
    const v = ((i * 2654435761) % 1000) / 1000;
    const [r, g, bl] = facadeColour(p.kind ?? '', v);
    facade.setRGB(r, g, bl, LinearSRGBColorSpace);
    facade.r *= 0.78 + p.r * 0.22; facade.g *= 0.78 + p.g * 0.22; facade.b *= 0.8 + p.b * 0.22;
    shell.setColorAt(i, facade);
  }
  if (shell.instanceColor) shell.instanceColor.needsUpdate = true;
  shell.castShadow = true;
  shell.receiveShadow = true;

  // Lit floors, not one glowing cornice. `backdrop.py` lights 2.2% of its windows because the film
  // is a daytime shot; at midnight the honest number is much higher, and one rim per building reads
  // as a halo rather than as occupancy. Bands sit on a real floor pitch and are capped per building,
  // which is what keeps this in the thousands of instances instead of ~45,000.
  const bands: Array<{ bi: number; y: number; crown: boolean; hx?: number; hz?: number; real?: boolean }> = [];
  for (let i = 0; i < b.length; i++) {
    // A lot that has an exported asset uses the model-sized bands added below instead, so its procedural
    // tiers never double up with them.
    if (replaced[i] || b[i].h < MIN_HEIGHT_FOR_WINDOWS) continue;
    const floors = litFloors(b[i].h, 0, { seed: i * 977 + 7 });
    floors.forEach((y, k) => bands.push({ bi: i, y, crown: k === floors.length - 1 }));
  }
  // Real blocks keep the game's own lit floors. The exported window recesses do NOT survive decimation —
  // measured: 2% of the baked triangles carry a glazed material, against a quarter of the source faces —
  // so lighting a real building still needs the strip mesh, sized to the asset's plan rather than the
  // lot's. This is the honest part of "load real buildings": they bring massing and roof plant, not glass.
  if (models) {
    for (const pl of placements) {
      const asset = models.assets[pl.asset];
      const floors = litFloors(asset.height * pl.sy, 0, { seed: pl.bi * 977 + 7 });
      floors.forEach((y, k) => bands.push({
        bi: pl.bi, y, crown: k === floors.length - 1, real: true,
        hx: asset.width * pl.sx, hz: asset.depth * pl.sz,
      }));
    }
  }

  const strip = windowStrip();
  const stripTex = new DataTexture(strip.data, strip.width, strip.height, RGBAFormat, UnsignedByteType);
  stripTex.colorSpace = SRGBColorSpace;      // authored image values, decoded like any emissive map
  stripTex.wrapS = RepeatWrapping;
  stripTex.wrapT = ClampToEdgeWrapping;
  stripTex.repeat.set(3, 1);                 // ~72 panes across a face
  stripTex.magFilter = NearestFilter;        // crisp panes, not a smear
  stripTex.minFilter = LinearMipmapLinearFilter;
  stripTex.generateMipmaps = true;
  stripTex.needsUpdate = true;

  const band = new InstancedMesh(
    boxGeo,
    new MeshStandardMaterial({
      color: 0x03040a, emissive: new Color(1, 1, 1), emissiveMap: stripTex, emissiveIntensity: 9,
    }),
    Math.max(1, bands.length),
  );
  band.name = 'city.neon';

  // Roof furniture. The brief keeps describing it — P1 has "2 wooden tanks", P2 a "tank + cooling
  // unit on roof" — and water tanks on legs are the most Midtown thing that happens on a roof. The
  // film models them as assets; the game drew a flat slab. Sizes are real-world (the tanks are
  // off-camera in the shot, so the brief never dimensions them); the wood colour is sourced.
  const roofs = [] as Array<{ bi: number; dx: number; dz: number; raise: number; hx: number; hz: number; hy: number; tank: boolean }>;
  for (let i = 0; i < b.length; i++) {
    for (const d of roofDetails(b[i].hx, b[i].hz, i * 7919 + 3)) {
      roofs.push({ bi: i, dx: d.dx, dz: d.dz, raise: d.raise, hx: d.hx, hz: d.hz, hy: d.hy, tank: d.kind === 'tank' });
    }
  }
  const tanks = roofs.filter((r) => r.tank);
  const coolers = roofs.filter((r) => !r.tank);
  const tankGeo = new CylinderGeometry(1, 1, 1, 10, 1);
  const tank = new InstancedMesh(
    tankGeo,
    new MeshStandardMaterial({ color: new Color().setRGB(...WOOD_TANK.ramp[1] as [number, number, number], LinearSRGBColorSpace), roughness: WOOD_TANK.roughness, metalness: 0.04 }),
    Math.max(1, tanks.length),
  );
  tank.name = 'city.tanks';
  const cooler = new InstancedMesh(
    boxGeo,
    new MeshStandardMaterial({ color: new Color().setRGB(...(RUBBER_BLACK.rgb as [number, number, number]), LinearSRGBColorSpace), roughness: RUBBER_BLACK.roughness, metalness: 0.35 }),
    Math.max(1, coolers.length),
  );
  cooler.name = 'city.coolers';

  const shellBase = new Float32Array(b.length * 16);
  const bandBase = new Float32Array(bands.length * 16);
  const anchorByLot = new Map<number, NeonAnchor>();
  const visible = new Uint8Array(b.length);

  for (let i = 0; i < b.length; i++) {
    const p = b[i];
    _o.position.set(p.x, p.h / 2, p.z);
    _o.rotation.set(0, p.yaw, 0);
    _o.scale.set(p.hx * 2, p.h, p.hz * 2);
    _o.updateMatrix();
    _o.matrix.toArray(shellBase, i * 16);
  }
  bands.forEach((entry, j) => {
    const p = b[entry.bi];
    _o.position.set(p.x, entry.y, p.z);
    _o.rotation.set(0, p.yaw, 0);
    // 0.7 m proud of the facade and two thirds of a floor tall: flush with the wall it z-fights, and
    // a full-height band is a lit box rather than a storey of windows.
    _o.scale.set(entry.hx ?? p.hx * 2 + 0.7, FLOOR_HEIGHT_M * 0.66, entry.hz ?? p.hz * 2 + 0.7);
    _o.updateMatrix();
    _o.matrix.toArray(bandBase, j * 16);
    // Only the top band seeds a pooled light: every lit floor would put thousands of anchors in the
    // nearest-sign search and pull the street pools onto windows instead of signage. And only ONE band per
    // LOT — a block with three setback tiers is one building standing on one intersection, and stacking a
    // light per tier tripled its glow on the pavement. The tallest tier wins because it is the one the
    // street actually sees. Tiers of a big parcel sit metres apart in plan, so matching them by position
    // (which is what this used to rely on) only works while blocks are small.
    if (entry.crown) anchorByLot.set(p.lot ?? -1 - entry.bi, { x: p.x, z: p.z, r: p.r, g: p.g, b: p.b });
  });

  const tankBase = new Float32Array(Math.max(1, tanks.length) * 16);
  tanks.forEach((r, j) => {
    const p = b[r.bi];
    _o.position.set(p.x + r.dx, p.h + r.raise + r.hy, p.z + r.dz);
    _o.rotation.set(0, 0, 0);
    _o.scale.set(r.hx, r.hy, r.hz);
    _o.updateMatrix();
    _o.matrix.toArray(tankBase, j * 16);
  });
  const coolerBase = new Float32Array(Math.max(1, coolers.length) * 16);
  coolers.forEach((r, j) => {
    const p = b[r.bi];
    _o.position.set(p.x + r.dx, p.h + r.hy, p.z + r.dz);
    _o.rotation.set(0, p.yaw, 0);
    _o.scale.set(r.hx * 2, r.hy * 2, r.hz * 2);
    _o.updateMatrix();
    _o.matrix.toArray(coolerBase, j * 16);
  });

  if (shell.instanceColor) shell.instanceColor.needsUpdate = true;
  group.add(shell, band, tank, cooler);
  for (const tier of tiers) {
    group.add(tier.body);
    if (tier.glow) group.add(tier.glow);
  }

  let radius = 1900;

  const write = (target: Float32Array, src: Float32Array, from: number, slot: number) => {
    for (let k = 0; k < 16; k++) target[slot * 16 + k] = src[from * 16 + k];
  };

  const cull = (camX: number, camZ: number, r: number) => {
    radius = r;
    visible.fill(0);
    // Decide the LOD BEFORE the shell pass: the shell loop reads `drawReal` to know which lots are being
    // replaced, so computing it afterwards hid nothing (it saw the previous frame's zeros) and every
    // modelled block drew both its own geometry and its procedural box.
    if (tiers.length) {
      drawReal.fill(0);
      for (const tier of tiers) {
        for (const owner of tier.owners) {
          const p = b[owner];
          const dx = p.x - camX, dz = p.z - camZ;
          drawReal[owner] = dx * dx + dz * dz <= modelRadius * modelRadius ? 1 : 0;
        }
      }
    }
    const shellArr = shell.instanceMatrix.array as Float32Array;
    let sn = 0;
    for (let i = 0; i < b.length; i++) {
      const p = b[i];
      const reach = r + Math.hypot(p.hx, p.hz);      // by extent, so a big block does not vanish at its own edge
      const dx = p.x - camX, dz = p.z - camZ;
      if (dx * dx + dz * dz > reach * reach) continue;
      // Two-level LOD: inside `modelRadius` an exported block is drawn as itself, and none of its
      // procedural parts (shell, window bands, roof tanks, coolers) may be drawn — the asset carries
      // its own glazing and its own roof plant. Outside it, the shell path takes over unchanged.
      // The whole lot is judged from its anchor: judging each tier by its own distance would let a
      // setback pop back to a box while the block under it is still the exported one.
      if (replaced[i] === 1 && drawReal[anchorOf[i]] === 1) continue;
      visible[i] = 1;
      write(shellArr, shellBase, i, sn++);
    }
    shell.count = sn;
    shell.instanceMatrix.needsUpdate = true;

    const bandArr = band.instanceMatrix.array as Float32Array;
    let bn = 0;
    for (let j = 0; j < bands.length; j++) {
      // a floating cornice with no block under it is worse than no cornice: bands follow their
      // own building's visibility, not the band index range. Model bands follow the LOT's LOD decision
      // instead, so they switch over with the geometry they sit on.
      const entry = bands[j];
      if (entry.real ? !drawReal[entry.bi] : !visible[entry.bi]) continue;
      write(bandArr, bandBase, j, bn++);
    }
    band.count = bn;
    band.instanceMatrix.needsUpdate = true;

    // Roof pieces follow their own building too — a tank floating over a culled block is worse than
    // no tank, and it is the same mistake the cornice band used to make.
    const tankArr = tank.instanceMatrix.array as Float32Array;
    let tn = 0;
    for (let j = 0; j < tanks.length; j++) {
      if (!visible[tanks[j].bi]) continue;
      write(tankArr, tankBase, j, tn++);
    }
    tank.count = tn;
    tank.instanceMatrix.needsUpdate = true;
    for (const tier of tiers) {
      const bodyArr = tier.body.instanceMatrix.array as Float32Array;
      const glowArr = tier.glow ? tier.glow.instanceMatrix.array as Float32Array : null;
      let mn = 0;
      for (let j = 0; j < tier.owners.length; j++) {
        if (!drawReal[tier.owners[j]]) continue;
        write(bodyArr, tier.base, j, mn);
        // The glow lane must land in the same slot as its building's body, so it gets the identical
        // matrix rather than a second compulsion of the transform.
        if (glowArr) write(glowArr, tier.base, j, mn);
        mn++;
      }
      tier.body.count = mn;
      tier.body.instanceMatrix.needsUpdate = true;
      if (tier.glow) {
        tier.glow.count = mn;
        tier.glow.instanceMatrix.needsUpdate = true;
      }
    }
    const coolArr = cooler.instanceMatrix.array as Float32Array;
    let cn = 0;
    for (let j = 0; j < coolers.length; j++) {
      if (!visible[coolers[j].bi]) continue;
      write(coolArr, coolerBase, j, cn++);
    }
    cooler.count = cn;
    cooler.instanceMatrix.needsUpdate = true;
    return sn;
  };

  cull(0, 0, radius);

  return {
    group,
    anchors: [...anchorByLot.values()],
    cull,
    get lastRadius() { return radius; },
    get realCount() { return tiers.reduce((n, tier) => n + tier.body.count, 0); },
    modelCount: placements.length,
    dispose() {
      scene.remove(group);
      shell.dispose();
      band.dispose();
      stripTex.dispose();
      tankGeo.dispose();
      boxGeo.dispose();
      // The InstancedMeshes are disposed, the geometries and materials they point at are NOT: they belong
      // to `models`, which the caller owns and disposes once for every view.
      for (const tier of tiers) { tier.body.dispose(); tier.glow?.dispose(); }
    },
  };
}
