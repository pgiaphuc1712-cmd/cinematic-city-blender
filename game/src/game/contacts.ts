/**
 * Car-to-car contact.
 *
 * Why this is separate from the track barriers: `SimContext.walls` resolves ONE car against static
 * geometry, and it is called from inside the fixed-step integrator. A rival is not static — both
 * cars have to move, and the reaction has to be applied to the car that did NOT get stepped this
 * frame. So contact is resolved as a pass over the field after every simulation step, which also
 * makes it testable with hand-worked geometry instead of a browser.
 *
 * Each car is an oriented rectangle in the ground plane using its OWN sourced length and width.
 * This is deliberately 2D: the simulation is a planar vehicle model with a separately integrated
 * height, so a full 3D OBB solver would add nothing and cost a lot.
 */

export interface ContactBody {
  x: number; z: number; yaw: number;
  /** metres, from the sourced spec (length along the heading, width across it) */
  L: number; W: number;
  vx: number; vz: number; yawRate: number;
  mass: number;
  /** set by `resolvePair` when this body was hit this step */
  impact?: number;
}

/** Forward is (sin yaw, cos yaw) — the model's own convention, see the frame bridge in physics.ts. */
export function axesOf(yaw: number): [number, number, number, number] {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return [s, c, c, -s];       // forward, lateral(left)
}

export function cornersOf(b: ContactBody): number[][] {
  const [fx, fz, lx, lz] = axesOf(b.yaw);
  const hl = b.L / 2, hw = b.W / 2;
  const out: number[][] = [];
  for (const a of [1, -1]) {
    for (const d of [1, -1]) {
      out.push([b.x + fx * hl * a + lx * hw * d, b.z + fz * hl * a + lz * hw * d]);
    }
  }
  return out;
}

/** Penetrations at or below this are a graze, not a contact. */
export const FACE_EPS = 1e-3;

/**
 * The extreme point of the box in direction (dx,dz), averaged over ALL corners that share the
 * maximum. The averaging is the point: when a direction is perpendicular to a face, two corners tie,
 * and the face's midpoint is the honest contact location. Picking one arbitrarily would spin a car
 * that was hit dead-centre on the bumper — a bug no hand-worked test would catch, which is exactly
 * why this one is spelled out.
 */
export function supportPoint(b: ContactBody, dx: number, dz: number): [number, number] {
  const cs = cornersOf(b);
  let max = -Infinity;
  for (const p of cs) { const d = p[0] * dx + p[1] * dz; if (d > max) max = d; }
  let sx = 0, sz = 0, n = 0;
  for (const p of cs) {
    if (p[0] * dx + p[1] * dz >= max - 1e-6) { sx += p[0]; sz += p[1]; n++; }
  }
  return [sx / n, sz / n];
}

/** Half-extent of an oriented box projected onto a unit axis — its support distance. */
export function extentOf(b: ContactBody, nx: number, nz: number): number {
  const [fx, fz, lx, lz] = axesOf(b.yaw);
  return Math.abs(nx * fx + nz * fz) * (b.L / 2) + Math.abs(nx * lx + nz * lz) * (b.W / 2);
}

/**
 * Contact between two cars: the normal runs from b's centre to a's, and the depth is the shortfall
 * of the two support extents along it.
 *
 * This is NOT a shortcut around a real SAT solver — it is the right choice here, and the corner
 * version was tried first and rejected. For two same-width cars aligned nose to tail (the single
 * most common racing contact) the least-penetration face is genuinely ambiguous: a corner sits
 * exactly on the side faces at depth 0, and picking a "nearest face" returned a normal that slid one
 * car THROUGH the other instead of out of it. Support projection along the centre offset has no
 * such tie: it always separates them the way they actually hit, and it is exact along that axis.
 *
 * The contact point sits on the shared boundary, offset back by half the depth.
 */
export function contactPair(a: ContactBody, b: ContactBody): { depth: number; nx: number; nz: number; cx: number; cz: number } | null {
  let nx = a.x - b.x, nz = a.z - b.z;
  const len = Math.hypot(nx, nz);
  if (len < 1e-4) {                       // dead-centre stack: fall back to a's own heading
    const [fx, fz] = axesOf(a.yaw);
    nx = fx; nz = fz;
  } else { nx /= len; nz /= len; }

  const extA = extentOf(a, nx, nz), extB = extentOf(b, nx, nz);
  const gap = (a.x - b.x) * nx + (a.z - b.z) * nz;
  const depth = extA + extB - gap;
  if (depth <= FACE_EPS) return null;

  // The contact sits on the interface between the two facing faces. Averaging the supporting
  // corners (see `supportPoint`) is what makes a shunt behave: an aligned hit resolves to the
  // CENTRE of the rear bumper and produces no torque, while a quarter hit resolves to the corner
  // that actually touched and rotates the car.
  const [ax, az] = supportPoint(a, -nx, -nz);
  const [bx, bz] = supportPoint(b, nx, nz);
  return { depth, nx, nz, cx: (ax + bx) / 2, cz: (az + bz) / 2 };
}

/**
 * Resolve one pair. Both bodies are mutated, both receive their share of the impulse so the
 * reaction is equal and opposite — a rival cannot be nudged without the player being nudged back,
 * which is what makes side-by-side racing feel real instead of like driving through fog.
 *
 * Returns the closing speed of the hit (m/s), 0 if nothing was in contact.
 */
export function resolvePair(a: ContactBody, b: ContactBody, opts: { restitution?: number; spin?: number } = {}): number {
  const hit = contactPair(a, b);
  if (!hit || hit.depth <= 1e-6) return 0;

  const e = opts.restitution ?? 0.22;
  const invA = 1 / Math.max(1, a.mass), invB = 1 / Math.max(1, b.mass);
  const invSum = invA + invB;
  const nx = hit.nx, nz = hit.nz;

  // Positional correction, split by inverse mass, with a slop so resting contact does not jitter.
  const slop = 0.004;
  const push = Math.max(0, hit.depth - slop);
  a.x += nx * push * (invA / invSum); a.z += nz * push * (invA / invSum);
  b.x -= nx * push * (invB / invSum); b.z -= nz * push * (invB / invSum);

  // The sim's yaw IS a right-handed rotation about +y (forward = (sin yaw, cos yaw) is exactly
  // that rotation applied to +z), so the velocity at the contact point is v + ω × r with
  // ω × r = (ωy·rz, −ωy·rx). Getting this sign wrong is the mirrored-steering bug all over again,
  // and it shows up as cars that spin apart when they touch.
  const vaX = a.vx, vaZ = a.vz;
  const vbX = b.vx, vbZ = b.vz;

  const relN = (vaX - vbX) * nx + (vaZ - vbZ) * nz;
  if (relN >= 0) return 0;                       // separating: no impulse, position already fixed

  const j = (-(1 + e) * relN) / invSum;
  const jx = nx * j, jz = nz * j;
  a.vx += jx * invA; a.vz += jz * invA;
  b.vx -= jx * invB; b.vz -= jz * invB;

  // Spin. A real rigid body would take torque from the contact arm, but that arm cannot be used
  // here: this resolver's normal runs along the line joining the two centres, so any contact point
  // derived from it is collinear with the impulse and its cross product is identically zero. (A
  // corner-based MTV does produce torque — and also pushes one car THROUGH the other when two
  // same-width cars meet dead-ahead, which is the commonest contact in racing.)
  //
  // So the rotation is driven by the physically meaningful part: how far off the struck car's own
  // centreline the impact landed. Measured on each car's LATERAL axis, so
  //   • dead-ahead contact ⇒ zero spin,
  //   • a hit on the left spins one way, the same hit on the right spins the other,
  //   • a heavier car is thrown less (its inertia is in the denominator).
  // `spin` softens the whole response, because in this model yaw is really governed by tyre forces
  // and a full rigid-body kick throws cars into spins a keyboard driver could not recover from.
  const spin = opts.spin ?? 0.4;
  const [, , alx, alz] = axesOf(a.yaw);
  const [, , blx, blz] = axesOf(b.yaw);
  const offA = (b.x - a.x) * alx + (b.z - a.z) * alz;      // struck off a's centreline by this much
  const offB = (a.x - b.x) * blx + (a.z - b.z) * blz;
  const ia = Math.max(1, (a.mass * (a.L * a.L + a.W * a.W)) / 12);
  const ib = Math.max(1, (b.mass * (b.L * b.L + b.W * b.W)) / 12);
  a.yawRate += (offA * j / ia) * spin;
  b.yawRate -= (offB * j / ib) * spin;                      // the arm and the force both flip

  const closing = Math.min(1, -relN / 18);
  a.impact = Math.max(a.impact ?? 0, closing);
  b.impact = Math.max(b.impact ?? 0, closing);
  return -relN;
}

export interface FieldResolution {
  /** strongest closing speed this step, m/s — what a "did I get hit" cue should key off */
  closing: number;
  /** how many pairs were actually in contact, whether or not they were still approaching */
  touching: number;
}

/**
 * All pairs, repeatedly. A single pass is not enough for a stack: separating cars 1–2 pushes car 1
 * into car 3, which is the classic one-iteration contact bug. Three relaxation passes converge on a
 * grid and a four-car pile-up, and 11 cars is 55 pairs, so it is free.
 *
 * It reports two numbers because they answer different questions and a single value conflated them:
 * a car resting against another after the impulse has been applied IS in contact but has no closing
 * speed, so keying everything off the impulse made "are these two cars touching" unobservable — a
 * test of the chase scenario reported zero contacts while the solver was separating hulls on 34
 * consecutive frames.
 */
export function resolveField(bodies: ContactBody[], maxDistance = 12, iterations = 3): FieldResolution {
  let closing = 0, touching = 0;
  for (let pass = 0; pass < iterations; pass++) {
    let touched = 0;
    for (let i = 0; i < bodies.length; i++) {
      for (let k = i + 1; k < bodies.length; k++) {
        const a = bodies[i], b = bodies[k];
        const dx = a.x - b.x, dz = a.z - b.z;
        if (dx * dx + dz * dz > maxDistance * maxDistance) continue;
        const before = contactPair(a, b);
        if (!before) continue;
        touched++;
        const hit = resolvePair(a, b);
        if (pass === iterations - 1 && hit > closing) closing = hit;
      }
    }
    if (pass === iterations - 1) touching = touched;
  }
  return { closing, touching };
}

/** A physics body as a contact body, reading the fields both share. */
/**
 * Bridge a live simulation state to a contact body. The write-back matters: `resolvePair` mutates
 * position, velocity and yaw rate, and those have to land on the state the integrator owns, not on
 * a copy that is thrown away — a copy would make cars pass through each other with perfect physics.
 */
export function bodyOf(s: { x: number; z: number; yaw: number; vx: number; vz: number; yawRate: number }, spec: { dims: { lengthMm: number; widthMm: number }; power: { massKg: number } }): ContactBody {
  return {
    x: s.x, z: s.z, yaw: s.yaw, vx: s.vx, vz: s.vz, yawRate: s.yawRate,
    L: spec.dims.lengthMm / 1000,
    W: spec.dims.widthMm / 1000,
    mass: spec.power.massKg,
  };
}

/** and back again */
export function writeBack(b: ContactBody, s: { x: number; z: number; yaw: number; vx: number; vz: number; yawRate: number }): void {
  s.x = b.x; s.z = b.z; s.vx = b.vx; s.vz = b.vz; s.yawRate = b.yawRate;
}

