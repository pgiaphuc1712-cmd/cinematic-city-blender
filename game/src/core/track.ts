/**
 * MIDNIGHT CIRCUIT — greybox test track.
 *
 * Phase 2 needs one thing from the world: a test surface that lets us judge driving feel.
 * Per RESEARCH.md §2 the highest-leverage rule is "put reference points close to the car:
 * roadside posts, tunnel walls, and low geometry whipping past sell velocity far more than
 * an empty plain at the same speed" — so this greybox is deliberately dense at the roadside
 * even though it is untextured.
 */

import { Group, Mesh, MeshStandardMaterial, BoxGeometry, CylinderGeometry, BufferGeometry,
  Float32BufferAttribute, Uint32BufferAttribute, InstancedMesh, Object3D, Color, Vector3 } from 'three';
import type { GroundSample, SurfaceInfo } from './types.ts';

const SURFACES: Record<string, SurfaceInfo> = {
  road: { kind: 'road', grip: 1, drag: 0, rumble: 0 },
  kerb: { kind: 'kerb', grip: 0.92, drag: 0.25, rumble: 0.8 },
  grass: { kind: 'grass', grip: 0.55, drag: 1.2, rumble: 0.55 },
  dirt: { kind: 'dirt', grip: 0.62, drag: 1.5, rumble: 0.9 },
};

export interface TrackPoint { x: number; z: number; y: number; dirX: number; dirZ: number; nx: number; nz: number; s: number }

export interface TestTrack {
  /** closed centreline */
  pts: TrackPoint[];
  width: number;
  /** length along the centreline, m */
  length: number;
  group: Group;
  sample(x: number, z: number, probeY: number): GroundSample;
  /** nearest centreline progress 0..1 and signed lateral offset */
  progress(x: number, z: number): { t: number; lat: number; dist: number };
  /** barrier push-out for a circle of `radius` at (x, z, y) */
  wallSample(x: number, z: number, y: number, radius: number): { depth: number; nx: number; nz: number };
}

/**
 * Catmull-Rom through closed control points, resampled to (approximately) uniform spacing.
 * Build-time only; runs once per track.
 */
function resample(ctrl: Vector3[], spacing: number): Vector3[] {
  const n = ctrl.length;
  const at = (t: number, out: Vector3) => {
    const f = t * n;
    const i = Math.floor(f) % n;
    const j = (i + 1) % n;
    const k = (i + 2) % n;
    const l = (i + n - 1) % n;
    const u = f - Math.floor(f);
    const P = [ctrl[l], ctrl[i], ctrl[j], ctrl[k]];
    for (const ax of ['x', 'y', 'z'] as const) {
      const a = P[0][ax], b = P[1][ax], c = P[2][ax], d = P[3][ax];
      out[ax] = 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u +
        (-a + 3 * b - 3 * c + d) * u * u * u);
    }
    return out;
  };
  const STEPS = 4000;
  const dense: Vector3[] = [];
  const cum: number[] = [0];
  let total = 0;
  const p = new Vector3();
  for (let i = 0; i <= STEPS; i++) {
    at(i / STEPS, p);
    const q = p.clone();
    if (i > 0) total += dense[i - 1].distanceTo(q);
    dense.push(q);
    cum.push(total);
  }
  const count = Math.max(8, Math.round(total / spacing));
  const out: Vector3[] = [];
  let seg = 0;
  for (let i = 0; i < count; i++) {
    const target = (i / count) * total;
    while (seg < STEPS - 1 && cum[seg + 1] < target) seg++;
    const span = cum[seg + 1] - cum[seg] || 1;
    out.push(dense[seg].clone().lerp(dense[seg + 1], (target - cum[seg]) / span));
  }
  return out;
}

/**
 * Build the Phase-2 test track: a flowing circuit with a long straight (top-speed test),
 * a heavy-braking hairpin, a fast sweeper and a chicane — the rhythm rule from
 * RESEARCH.md §2 ("a fast sweeper that rewards commitment, a tight hairpin that demands
 * heavy braking, a technical chicane that breaks flow").
 */
export function buildTestTrack(opts: { width?: number } = {}): TestTrack {
  const width = opts.width ?? 14;
  const ctrl = [
    new Vector3(0, 0, -180), new Vector3(0, 0, -60), new Vector3(0, 0, 60), new Vector3(0, 0, 170),
    new Vector3(60, 0.4, 230), new Vector3(150, 0.8, 235), new Vector3(215, 0.9, 180),
    new Vector3(225, 0.6, 90), new Vector3(170, 0.2, 20), new Vector3(80, 0, -10),
    new Vector3(20, 0.5, -60), new Vector3(60, 1.1, -130), new Vector3(30, 0.9, -200),
    new Vector3(-60, 0.3, -235), new Vector3(-150, 0, -215), new Vector3(-195, 0, -150),
    new Vector3(-180, 0, -70), new Vector3(-120, 0, -20), new Vector3(-90, 0, 40),
    new Vector3(-110, 0, 110), new Vector3(-170, 0, 150), new Vector3(-215, 0, 100),
    new Vector3(-205, 0, 10), new Vector3(-150, 0, -80), new Vector3(-110, 0, -140),
  ];
  const SP = 4;
  const line = resample(ctrl, SP);

  const pts: TrackPoint[] = [];
  let length = 0;
  for (let i = 0; i < line.length; i++) {
    const p = line[i];
    const q = line[(i + 1) % line.length];
    const r = line[(i + line.length - 1) % line.length];
    let dx = q.x - r.x, dz = q.z - r.z;
    const dl = Math.hypot(dx, dz) || 1;
    dx /= dl; dz /= dl;
    if (i > 0) length += Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z);
    pts.push({ x: p.x, z: p.z, y: p.y, dirX: dx, dirZ: dz, nx: -dz, nz: dx, s: i * SP });
  }

  /* ── ribbon geometry for the road surface ── */
  const group = new Group();
  group.name = 'testTrack';
  const roadMat = new MeshStandardMaterial({ color: 0x15171b, roughness: 0.62, metalness: 0.08 });
  roadMat.name = 'asphalt';
  const kerbMat = new MeshStandardMaterial({ color: 0x8a1620, roughness: 0.5 });
  const groundMat = new MeshStandardMaterial({ color: 0x0a0d11, roughness: 0.95 });
  const postMat = new MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.4, metalness: 0.6 });
  const studMat = new MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.25, emissive: new Color(0.18, 0.19, 0.22), emissiveIntensity: 1 });
  const wallMat = new MeshStandardMaterial({ color: 0x3b414c, roughness: 0.55, metalness: 0.35 });

  // road + verges as a single merged-ish ribbon
  const roadGeo = ribbon(pts, width);
  group.add(new Mesh(roadGeo, roadMat));
  group.add(new Mesh(ribbon(pts, width + 26, -0.06), groundMat));

  // kerbs: alternating red/white blocks at the apexes
  const kerbCount = Math.floor(pts.length / 2);
  const kerbGeo = new BoxGeometry(SP * 1.05, 0.1, 0.85);
  const kerbL = new InstancedMesh(kerbGeo, kerbMat, kerbCount);
  kerbL.name = 'kerbs';
  const tmp = new Object3D();
  let ki = 0;
  for (let i = 0; i < pts.length; i += 2) {
    const p = pts[i];
    for (const side of [1, -1]) {
      const curve = turnRate(pts, i);
      if (Math.abs(curve) < 0.008) continue;
      if (Math.sign(curve) !== side) continue;
      const off = width / 2 + 0.45;
      tmp.position.set(p.x + p.nx * off * side, p.y + 0.05, p.z + p.nz * off * side);
      tmp.rotation.set(0, Math.atan2(p.dirX, p.dirZ), 0);
      tmp.updateMatrix();
      if (ki < kerbCount) kerbL.setMatrixAt(ki++, tmp.matrix);
    }
  }
  kerbL.count = ki;
  kerbL.instanceMatrix.needsUpdate = true;
  group.add(kerbL);

  // cat's-eyes down the centreline: the wet-road + navigation trick (RESEARCH §2)
  const studGeo = new CylinderGeometry(0.11, 0.14, 0.05, 6);
  const studs = new InstancedMesh(studGeo, studMat, Math.floor(pts.length / 1));
  studs.name = 'roadStuds';
  let si = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i];
    tmp.position.set(p.x, p.y + 0.03, p.z);
    tmp.rotation.set(0, 0, 0);
    tmp.updateMatrix();
    studs.setMatrixAt(si++, tmp.matrix);
  }
  studs.count = si;
  studs.instanceMatrix.needsUpdate = true;
  group.add(studs);

  // roadside posts every 12 m on both sides — the reference geometry that sells speed
  const postGeo = new BoxGeometry(0.16, 1.15, 0.16);
  const nPost = Math.floor(pts.length / 3) * 2;
  const posts = new InstancedMesh(postGeo, postMat, nPost);
  posts.name = 'roadsidePosts';
  let pi = 0;
  for (let i = 0; i < pts.length; i += 3) {
    const p = pts[i];
    for (const side of [1, -1]) {
      const off = width / 2 + 2.4;
      tmp.position.set(p.x + p.nx * off * side, p.y + 0.58, p.z + p.nz * off * side);
      tmp.rotation.set(0, Math.atan2(p.dirX, p.dirZ), 0);
      tmp.updateMatrix();
      if (pi < nPost) posts.setMatrixAt(pi++, tmp.matrix);
    }
  }
  posts.count = pi;
  posts.instanceMatrix.needsUpdate = true;
  group.add(posts);

  // barrier walls just outside the posts: collision + more near-field motion
  const barrierGeo = new BoxGeometry(SP * 1.02, 0.85, 0.3);
  const nb = pts.length * 2;
  const barriers = new InstancedMesh(barrierGeo, wallMat, nb);
  barriers.name = 'barriers';
  let bi = 0;
  const collider: Barrier[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    for (const side of [1, -1]) {
      const off = width / 2 + 3.6;
      const bx = p.x + p.nx * off * side, bz = p.z + p.nz * off * side;
      tmp.position.set(bx, p.y + 0.42, bz);
      tmp.rotation.set(0, Math.atan2(p.dirX, p.dirZ), 0);
      tmp.updateMatrix();
      barriers.setMatrixAt(bi++, tmp.matrix);
      collider.push({ x: bx, z: bz, hx: (SP * 1.02) / 2, hz: 0.15 + 0.6, dirX: p.dirX, dirZ: p.dirZ, top: p.y + 0.85, bot: p.y - 0.2 });
    }
  }
  barriers.count = bi;
  barriers.instanceMatrix.needsUpdate = true;
  group.add(barriers);

  // start gantry so the lap has a readable line
  const gantry = new Group();
  const g0 = pts[0];
  const leg = new BoxGeometry(0.5, 5.4, 0.5);
  for (const side of [1, -1]) {
    const m = new Mesh(leg, postMat);
    m.position.set(g0.x + g0.nx * (width / 2 + 1) * side, g0.y + 2.7, g0.z + g0.nz * (width / 2 + 1) * side);
    gantry.add(m);
  }
  const beam = new Mesh(new BoxGeometry(width + 3.4, 0.7, 0.4), postMat);
  beam.position.set(g0.x, g0.y + 5.5, g0.z);
  beam.rotation.y = Math.atan2(g0.dirX, g0.dirZ);
  gantry.add(beam);
  gantry.name = 'startGantry';
  group.add(gantry);

  /* ─────────────────────────────────────────────── spatial query helpers */
  const cell = 24;
  const grid = new Map<number, number[]>();
  const key = (a: number, c: number) => a * 100000 + c;
  pts.forEach((p, i) => {
    const a = Math.floor(p.x / cell), c = Math.floor(p.z / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const k = key(a + dx, c + dz);
      const arr = grid.get(k) ?? [];
      arr.push(i);
      grid.set(k, arr);
    }
  });

  function nearest(x: number, z: number) {
    const a = Math.floor(x / cell), c = Math.floor(z / cell);
    const cand = grid.get(key(a, c));
    let best = -1, bd = Infinity, lat = 0;
    if (cand) for (const i of cand) {
      const p = pts[i];
      const px = x - p.x, pz = z - p.z;
      const along = px * p.dirX + pz * p.dirZ;
      const side = px * p.nx + pz * p.nz;
      if (Math.abs(along) > SP * 2.2) continue;
      const d = px * px + pz * pz;
      if (d < bd) { bd = d; best = i; lat = side; }
    }
    if (best < 0) { // fall back to a wider scan
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const d = (x - p.x) ** 2 + (z - p.z) ** 2;
        if (d < bd) { bd = d; best = i; lat = (x - p.x) * p.nx + (z - p.z) * p.nz; }
      }
    }
    return { i: best, d: Math.sqrt(bd), lat };
  }

  const face = width / 2 + 3.6 - 0.15;   // inner face of the barrier line

  function sample(x: number, z: number, _probeY: number): GroundSample {
    const n = nearest(x, z);
    const p = pts[n.i];
    const halfW = width / 2;
    const absLat = Math.abs(n.lat);
    let surface = SURFACES.grass;
    let y = p.y - 0.02 - Math.min(2.2, Math.max(0, absLat - halfW) * 0.035);
    if (absLat <= halfW - 0.6) { surface = SURFACES.road; y = p.y; }
    else if (absLat <= halfW + 0.9) { surface = SURFACES.kerb; y = p.y + 0.06; }
    return { y, surface, wet: 0 };
  }

  function walls(x: number, z: number, y: number, radius: number) {
    // The barrier is a wall along the track normal at |lat| == face, so penetration is
    // measured in the car's OWN signed lateral coordinate. Deriving the push direction from
    // the offset from the barrier's instance centre gave a zero vector dead-centre on it.
    const n = nearest(x, z);
    let depth = 0, nx = 0, nz = 0;
    for (let k = Math.max(0, n.i - 5); k <= Math.min(pts.length - 1, n.i + 5); k++) {
      const p = pts[k];
      const dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx * p.dirX + dz * p.dirZ) > SP * 1.2) continue;
      if (y > p.y + 1.4) continue;                       // cars fly over the wall
      const lat = dx * p.nx + dz * p.nz;
      const pen = Math.abs(lat) - (face - radius);
      if (pen > depth) {
        depth = pen;
        const side = Math.sign(lat) || 1;
        nx = -side * p.nx;
        nz = -side * p.nz;
      }
    }
    return { depth, nx, nz };
  }

  return {
    pts, width, length, group, sample,
    wallSample: walls,
    progress: (x, z) => { const n = nearest(x, z); return { t: pts[n.i].s / length, lat: n.lat, dist: n.d }; },
  };
}

interface Barrier { x: number; z: number; hx: number; hz: number; dirX: number; dirZ: number; top: number; bot: number }

function turnRate(pts: TrackPoint[], i: number) {
  const a = pts[(i + pts.length - 4) % pts.length];
  const b = pts[(i + 4) % pts.length];
  const cross = a.dirX * b.dirZ - a.dirZ * b.dirX;
  const dot = a.dirX * b.dirX + a.dirZ * b.dirZ;
  return Math.atan2(cross, dot) / (8 * 4);
}

/**
 * Which centreline index is a moving object ACTUALLY on, given where it was last frame.
 *
 * `progress()` finds the nearest point in the whole circuit, which is the wrong question on a
 * track that doubles back: at a hairpin the other arm of the circuit is genuinely nearer than the
 * point you are driving past, so its lateral offset and its progress read as nonsense (this
 * measured a phantom 9.4 m "off track" for a car sitting on the tarmac). Searching forward from
 * the previous index is both correct and cheaper, and it is what lap counting needs — a progress
 * value that can jump arms would fire a false lap.
 *
 * The window is tight on purpose (±4 points ≈ ±16 m). At 1/120 s a car at 90 m/s moves 0.75 m, so
 * a wide window buys nothing and costs everything: at a hairpin the other arm of the circuit is
 * inside 50 m, and a loose window happily switches to it.
 */
export function followIndex(track: TestTrack, prev: number, x: number, z: number, maxStep = 4): number {
  const pts = track.pts;
  const n = pts.length;
  let best = ((prev % n) + n) % n;
  let bestD = Infinity;
  for (let k = -maxStep; k <= maxStep; k++) {
    const i = (((prev + k) % n) + n) % n;
    const dx = pts[i].x - x, dz = pts[i].z - z;
    const d = dx * dx + dz * dz;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/** signed lateral offset of (x,z) from the centreline point at `idx` */
export function latTo(track: TestTrack, idx: number, x: number, z: number): number {
  const p = track.pts[idx];
  return (x - p.x) * p.nx + (z - p.z) * p.nz;
}

function ribbon(pts: TrackPoint[], w: number, yOff = 0) {
  const g = new BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= pts.length; i++) {
    const p = pts[i % pts.length];
    const l = (i / pts.length) * 40;
    pos.push(p.x + p.nx * (w / 2), p.y + yOff, p.z + p.nz * (w / 2));
    pos.push(p.x - p.nx * (w / 2), p.y + yOff, p.z - p.nz * (w / 2));
    uv.push(0, l); uv.push(1, l);
    if (i < pts.length) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(new Uint32BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

/** a dead-flat infinite plane so the camera always has something under it */
export function makeGroundDisc(radius = 2600) {
  const m = new Mesh(
    new CylinderGeometry(radius, radius, 0.5, 64, 1),
    new MeshStandardMaterial({ color: 0x070a0e, roughness: 1 }),
  );
  m.position.y = -0.25;
  m.name = 'groundDisc';
  return m;
}
