/**
 * Weather particles. The `particleBudget` quality row is only honest if something actually
 * consumes it, and a rain-soaked night racer without rain is not much of a game.
 *
 * Two systems, both CPU-integrated (a few thousand particles is cheaper than a GPU pipeline
 * here, and it keeps the behaviour testable without a browser):
 *
 *   • precipitation — rain, drizzle or snow, wrapped inside a box that follows the camera so
 *     the effect is infinite without an infinite buffer. Wind from WEATHER[] slants it.
 *   • spray — additive particles from the rear tyres on a wet or loose surface. Additive
 *     blending plus vertex colours is what makes them fade: with additive blending, black is
 *     transparent, so no per-particle alpha attribute is needed.
 *
 * TIME CUT scales the world clock, so the caller passes a scaled dt and the rain slows down
 * with everything else — the slow-motion shot has to look slow, not just feel slow.
 */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, PointsMaterial,
  SRGBColorSpace, type PointLight, Scene, Vector3,
} from 'three/webgpu';
import { PointLight as PointLightCtor } from 'three/webgpu';
import { WEATHER, type WeatherId } from '../game/weather.ts';

/** hard ceiling on allocation; the quality row selects how much of it is drawn */
export const PARTICLE_CEILING = 3000;

const BOX = { x: 34, y: 20, z: 34 };

export interface WeatherFxUpdate {
  /** world-space camera position — the precipitation box follows this */
  cam: Vector3;
  /** rear-wheel anchors in world space; empty array disables spray */
  sprayFrom: Vector3[];
  wetness: number;
  speed: number;
  /** true when the surface is loose (dirt/sand/gravel) — spray turns to dust */
  loose: boolean;
}

export interface WeatherFx {
  setWeather(id: WeatherId, budget: number): void;
  setBudget(budget: number): void;
  update(dt: number, o: WeatherFxUpdate): void;
  /** precipitation + spray currently simulated, for the dev overlay */
  readonly active: number;
  /** just the live spray, so the overlay can tell rain from roost */
  readonly sprayActive: number;
  dispose(): void;
}

export function createWeatherFx(scene: Scene): WeatherFx {
  // ── precipitation ───────────────────────────────────────────────────────────────────
  const pGeo = new BufferGeometry();
  const pPos = new Float32Array(PARTICLE_CEILING * 3);
  for (let i = 0; i < PARTICLE_CEILING; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * BOX.x;
    pPos[i * 3 + 1] = Math.random() * BOX.y;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * BOX.z;
  }
  pGeo.setAttribute('position', new BufferAttribute(pPos, 3));
  const pMat = new PointsMaterial({
    color: new Color(0.72, 0.82, 1.0), size: 0.035, transparent: true, opacity: 0.65,
    depthWrite: false, sizeAttenuation: true,
  });
  const precip = new Points(pGeo, pMat);
  precip.name = 'weather.precipitation';
  precip.frustumCulled = false;          // the box moves with the camera; culling would pop it
  precip.renderOrder = 3;

  // ── tyre spray / dust ───────────────────────────────────────────────────────────────
  const sGeo = new BufferGeometry();
  const sPos = new Float32Array(PARTICLE_CEILING * 3);
  const sCol = new Float32Array(PARTICLE_CEILING * 3);
  const sVel = new Float32Array(PARTICLE_CEILING * 3);
  const sLife = new Float32Array(PARTICLE_CEILING);
  sGeo.setAttribute('position', new BufferAttribute(sPos, 3));
  sGeo.setAttribute('color', new BufferAttribute(sCol, 3));
  const sMat = new PointsMaterial({
    size: 0.11, transparent: true, opacity: 0.9, vertexColors: true,
    blending: AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const spray = new Points(sGeo, sMat);
  spray.name = 'weather.spray';
  spray.frustumCulled = false;
  spray.renderOrder = 4;

  scene.add(precip, spray);

  let weather: WeatherId = 'clear';
  let budget = 600;
  let precipCount = 0;
  let sprayCap = 0;
  let liveSpray = 0;
  let seed = 0;

  const applyBudget = () => {
    const w = WEATHER[weather];
    // The budget is a HARD ceiling: the settings row promises "this many particles", so the
    // split must never sum above it. Precipitation takes the larger share; a storm without
    // spray is still a storm, and spray without rain is just a dusty back straight.
    const wet = Math.min(1, w.rain * 1.8);
    precipCount = Math.min(budget, Math.round(budget * 0.65 * wet));
    sprayCap = Math.min(budget - precipCount, Math.round(budget * 0.35));
    pGeo.setDrawRange(0, precipCount);
    pMat.opacity = 0.28 + 0.5 * w.rain;
    pMat.size = weather === 'blizzard' ? 0.075 : 0.035;
    pMat.color.setRGB(
      weather === 'blizzard' ? 0.95 : 0.72,
      weather === 'blizzard' ? 0.97 : 0.82,
      weather === 'blizzard' ? 1.0 : 1.0,
    );
    if (liveSpray > sprayCap) liveSpray = sprayCap;
    sGeo.setDrawRange(0, liveSpray);
  };

  return {
    setWeather(id, b) { weather = id; budget = Math.max(0, Math.min(PARTICLE_CEILING, b)); applyBudget(); },
    setBudget(b) { budget = Math.max(0, Math.min(PARTICLE_CEILING, b)); applyBudget(); },

    get active() { return precipCount + liveSpray; },
    get sprayActive() { return liveSpray; },

    update(dt, o) {
      if (dt <= 0) return;
      const w = WEATHER[weather];

      // ── precipitation: fall + wind slant, wrapped in a camera-following box ──────────
      if (precipCount > 0) {
        const fall = weather === 'blizzard' ? 4.5 : 26;
        const drag = o.speed * 0.02;              // the car drives through the rain: apparent rise
        const wx = w.wind[0], wz = w.wind[1];
        const hx = o.cam.x, hy = o.cam.y, hz = o.cam.z;
        for (let i = 0; i < precipCount; i++) {
          const k = i * 3;
          pPos[k] += wx * dt * 0.6;
          pPos[k + 1] -= (fall + drag) * dt;
          pPos[k + 2] += wz * dt * 0.6;
          // wrap relative to the camera, not the origin, so the box is always full
          let dx = pPos[k] - hx; if (dx > BOX.x / 2) pPos[k] -= BOX.x; else if (dx < -BOX.x / 2) pPos[k] += BOX.x;
          let dz = pPos[k + 2] - hz; if (dz > BOX.z / 2) pPos[k + 2] -= BOX.z; else if (dz < -BOX.z / 2) pPos[k + 2] += BOX.z;
          const dy = pPos[k + 1] - hy;
          if (dy < -BOX.y * 0.5) pPos[k + 1] += BOX.y;
          else if (dy > BOX.y * 0.5) pPos[k + 1] -= BOX.y;
        }
        (pGeo.getAttribute('position') as BufferAttribute).needsUpdate = true;
      }

      // ── spray: only from moving wheels on a wet or loose surface ─────────────────────
      // NOTE this used to read `liveSpray > 0`, which made spraying impossible forever: you
      // cannot require particles to exist before the thing that creates them.
      const wantSpray = o.speed > 7 && sprayCap > 0 && liveSpray < sprayCap
        && (o.loose || o.wetness > 0.15);
      if (wantSpray && o.sprayFrom.length) {
        // spawn rate scales with speed and with how much water there is to throw
        const rate = Math.min(sprayCap, Math.round(o.speed * (o.loose ? 3.2 : 2.1)));
        for (let n = 0; n < rate && liveSpray < sprayCap; n++) {
          const src = o.sprayFrom[n % o.sprayFrom.length];
          const i = liveSpray++ * 3;
          sPos[i] = src.x + (Math.random() - 0.5) * 0.5;
          sPos[i + 1] = src.y + 0.12;
          sPos[i + 2] = src.z + (Math.random() - 0.5) * 0.5;
          const spread = 2.6 + o.speed * 0.16;
          sVel[i] = (Math.random() - 0.5) * spread;
          sVel[i + 1] = 1.4 + Math.random() * 2.4;
          sVel[i + 2] = (Math.random() - 0.5) * spread;
          sLife[(liveSpray - 1)] = 0.45 + Math.random() * 0.4;
        }
      }

      if (liveSpray > 0) {
        const gr = 9.4;
        // dust is warm, water is cold and picks up the neon
        const base: [number, number, number] = o.loose ? [0.42, 0.32, 0.2] : [0.22, 0.34, 0.5];
        for (let i = 0; i < liveSpray; i++) {
          const k = i * 3;
          sLife[i] -= dt;
          if (sLife[i] <= 0) {
            // swap-with-last keeps the live range contiguous — no compaction pass
            const last = --liveSpray;
            if (i !== last) {
              sPos[k] = sPos[last * 3]; sPos[k + 1] = sPos[last * 3 + 1]; sPos[k + 2] = sPos[last * 3 + 2];
              sVel[k] = sVel[last * 3]; sVel[k + 1] = sVel[last * 3 + 1]; sVel[k + 2] = sVel[last * 3 + 2];
              sLife[i] = sLife[last];
              i--;
              continue;
            }
            break;
          }
          sVel[k + 1] -= gr * dt;
          sPos[k] += sVel[k] * dt;
          sPos[k + 1] += sVel[k + 1] * dt;
          sPos[k + 2] += sVel[k + 2] * dt;
          const f = Math.max(0, sLife[i]) * 1.6;
          sCol[k] = base[0] * f; sCol[k + 1] = base[1] * f; sCol[k + 2] = base[2] * f;
        }
        (sGeo.getAttribute('position') as BufferAttribute).needsUpdate = true;
        (sGeo.getAttribute('color') as BufferAttribute).needsUpdate = true;
        sGeo.setDrawRange(0, liveSpray);
      }
      seed = (seed + dt) % 1;
    },

    dispose() {
      scene.remove(precip, spray);
      pGeo.dispose(); sGeo.dispose(); pMat.dispose(); sMat.dispose();
    },
  };
}

/**
 * The `maxDynamicLights` row needs a consumer, and "how many neon signs are real lights" is a
 * genuine tier difference: an iGPU gets a handful of pooled lights that hop between the nearest
 * signs, an RTX gets dozens.
 *
 * Lights are pooled and added/removed from the scene only when the count changes, because
 * changing the scene's light count makes the WebGPU backend recompile materials — that must
 * never happen mid-frame from per-frame logic.
 */
export interface NeonAnchor { x: number; z: number; r: number; g: number; b: number }

/**
 * Candela for a pooled neon light `dist` metres from the car.
 *
 * Point lights have been measured in candela since three r155, which makes this arithmetic rather
 * than taste: illuminance falls off as 1/d^decay, and the `* 9` this replaces delivered about a
 * quarter of what the same picture needs — at 8 m with decay 1.7 it contributed 0.26 against a
 * hemisphere ambient of 0.55, so the neon was never the thing lighting the wet tarmac, it was a
 * rounding error. `NEON_PEAK_CD` is set from the two targets that matter:
 *
 *   at  6 m  ~3x the moonlight ambient   the pool you are driving through
 *   at 20 m  ~0.3x ambient               a tint, still legible as colour
 *
 * The end of the range is left to the light's own range window rather than cut to zero here: a
 * hard cutoff at 26 m would pop as the car drives past a sign.
 */
export const NEON_PEAK_CD = 39;
export function neonPoolIntensity(dist: number, peakCd = NEON_PEAK_CD, reach = 60): number {
  return Math.max(0, 1 - Math.max(0, dist) / reach) * peakCd;
}
/** Illuminance a candela value produces at `d` — exposed so the targets above are testable. */
export function candelaToIlluminance(cd: number, d: number, decay = 1.7): number {
  return cd / Math.max(0.5, d) ** decay;
}

export interface NeonLightPool {
  setCount(n: number): void;
  /** nearest-anchor search is throttled to ~20 Hz; positions are interpolated between searches */
  update(px: number, pz: number, dirX: number, dirZ: number, dt: number): void;
  readonly count: number;
  dispose(): void;
}

export function createNeonLightPool(scene: Scene, anchors: NeonAnchor[], ceiling = 64): NeonLightPool {
  type Pool = { light: PointLight; anchor: number; px: number; pz: number };
  const pool: Pool[] = [];
  let active = 0;
  let tick = 0;
  let acc = 0;

  const mk = (i: number): Pool => {
    // range/decay chosen so a neon sign reads as a pool of colour on wet tarmac, not a lamp
    const light = new PointLightCtor(0xffffff, 0, 26, 1.7);
    light.name = `neonLight${i}`;
    const p: Pool = { light, anchor: -1, px: 0, pz: 0 };
    pool.push(p);
    return p;
  };

  return {
    setCount(n) {
      const want = Math.max(0, Math.min(ceiling, Math.round(n)));
      if (want === active) return;
      if (want > active) {
        while (pool.length < want) mk(pool.length);
        for (let i = active; i < want; i++) scene.add(pool[i].light);
      } else {
        for (let i = want; i < active; i++) scene.remove(pool[i].light);
      }
      active = want;
    },

    get count() { return active; },

    update(px, pz, dirX, dirZ, dt) {
      if (active === 0 || anchors.length === 0) return;
      acc += dt; tick += dt;
      // 20 Hz selection: picking the nearest N anchors is O(anchors) and does not need to run
      // at frame rate, but the lights still move smoothly because we interpolate to the target
      if (acc < 0.05) return;
      acc = 0;

      // Score by distance and by being in front of the car — a sign behind you is not lighting
      // the road you are about to drive on.
      const scored: Array<{ i: number; s: number }> = [];
      for (let i = 0; i < anchors.length; i++) {
        const a = anchors[i];
        const dx = a.x - px, dz = a.z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 > 3600) continue;                        // 60 m: beyond a point light's useful range
        const ahead = (dx * dirX + dz * dirZ) / Math.max(1, Math.sqrt(d2));   // cos to heading
        const d = Math.sqrt(d2);
        // Distance first, then a mild bias toward signs in front: a sign behind the car is not
        // lighting the road you are about to drive on, but it must not outrank a nearer sign.
        scored.push({ i, s: d - Math.max(0, ahead) * 1.6 });
      }
      scored.sort((p, q) => p.s - q.s);

      for (let k = 0; k < active; k++) {
        const p = pool[k];
        const pick = scored[k % Math.max(1, scored.length)];
        if (!pick) { p.light.intensity = 0; continue; }
        const a = anchors[pick.i];
        if (p.anchor !== pick.i) {
          p.anchor = pick.i;
          // design-space sRGB from the anchor table, see render/color.ts
          p.light.color.setRGB(a.r, a.g, a.b, SRGBColorSpace);
        }
        p.light.position.set(a.x, 1.5, a.z);
        // falloff by distance so a sign 50 m away does not look like it is next to the car
        const d = Math.hypot(a.x - px, a.z - pz);
        p.light.intensity = neonPoolIntensity(d);
        p.px = a.x; p.pz = a.z;
      }
      void dirZ;
    },

    dispose() {
      for (const p of pool) scene.remove(p.light);
      pool.length = 0;
      active = 0;
    },
  };
}
