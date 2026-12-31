/**
 * Weather particles and the pooled neon lights — the two systems that justify the
 * `particleBudget` and `maxDynamicLights` settings rows. If either ignored its budget or
 * wandered out of its box, the row would be decorative, which these tests forbid.
 */
import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three/webgpu';
import { PARTICLE_CEILING, createNeonLightPool, createWeatherFx, type NeonAnchor } from '../src/render/weatherFx.ts';
import { WEATHER_IDS } from '../src/game/weather.ts';

const cam = new Vector3(0, 1.6, 0);
const upd = (over: Partial<Record<string, unknown>> = {}) => ({
  cam, sprayFrom: [new Vector3(0, 0, 0)], wetness: 0.8, speed: 40, loose: false, ...over,
} as never);

describe('precipitation', () => {
  it('clear skies draw nothing and a storm draws a lot', () => {
    const fx = createWeatherFx(new Scene());
    fx.setWeather('clear', 3000);
    expect(fx.active).toBe(0);
    fx.setWeather('downpour', 3000);
    expect(fx.active).toBeGreaterThan(500);
  });

  it('never exceeds the particle budget, for any weather', () => {
    const fx = createWeatherFx(new Scene());
    for (const budget of [120, 350, 900, 1800, 3000]) {
      for (const id of WEATHER_IDS) {
        fx.setWeather(id, budget);
        const spray = new Vector3(0, 0, 0);
        for (let i = 0; i < 12; i++) fx.update(1 / 60, upd({ sprayFrom: [spray] }));
        expect(fx.active, `${id} @ ${budget}`).toBeLessThanOrEqual(budget);
        expect(fx.active).toBeLessThanOrEqual(PARTICLE_CEILING);
      }
    }
  });

  it('wetter weather gets more of the same budget', () => {
    const fx = createWeatherFx(new Scene());
    fx.setWeather('drizzle', 2000);
    fx.update(1 / 60, upd());
    const drizzle = fx.active;
    fx.setWeather('storm', 2000);
    fx.update(1 / 60, upd());
    expect(fx.active).toBeGreaterThan(drizzle);
  });

  it('keeps every particle inside the box that follows the camera, even after a long drive', () => {
    // A wrap bug is the classic failure here: the car drives off and the rain stays behind, so
    // the sky goes clear the moment you leave the first checkpoint. Read the real buffer.
    const scene = new Scene();
    const fx = createWeatherFx(scene);
    fx.setWeather('downpour', 2000);
    const moving = new Vector3(0, 1.6, 0);
    for (let i = 0; i < 600; i++) {
      moving.z -= 1.4; moving.x += 0.3;         // ~290 m of travel
      fx.update(1 / 60, upd({ cam: moving }));
    }
    // drawRange lives on the geometry, not the Points object
    const pts = scene.getObjectByName('weather.precipitation') as unknown as {
      geometry: { getAttribute(n: string): { array: Float32Array }; drawRange: { count: number } };
    };
    const geo = pts.geometry;
    const arr = geo.getAttribute('position').array;
    expect(geo.drawRange.count).toBeGreaterThan(100);
    let maxDx = 0, maxDy = 0, maxDz = 0;
    for (let i = 0; i < geo.drawRange.count; i++) {
      const dx = Math.abs(arr[i * 3] - moving.x);
      const dy = Math.abs(arr[i * 3 + 1] - moving.y);
      const dz = Math.abs(arr[i * 3 + 2] - moving.z);
      expect(Number.isFinite(dx) && Number.isFinite(dy) && Number.isFinite(dz), `particle ${i}`).toBe(true);
      maxDx = Math.max(maxDx, dx); maxDy = Math.max(maxDy, dy); maxDz = Math.max(maxDz, dz);
    }
    expect(maxDx).toBeLessThanOrEqual(17 + 1);    // BOX.x / 2 + one frame of wind
    expect(maxDy).toBeLessThanOrEqual(10 + 1);    // BOX.y / 2 + one frame of fall
    expect(maxDz).toBeLessThanOrEqual(17 + 1);
  });
});

describe('tyre spray', () => {
  it('does not appear below a walking pace', () => {
    const fx = createWeatherFx(new Scene());
    fx.setWeather('clear', 3000);        // dry-ish day, but the road can still be wet from a car
    fx.update(1 / 60, upd({ speed: 2, sprayFrom: [new Vector3(0, 0, 0)] }));
    expect(fx.active).toBe(0);
  });

  it('appears on a wet road at speed and settles once you stop', () => {
    const fx = createWeatherFx(new Scene());
    fx.setWeather('nightRain', 3000);
    const src = new Vector3(0, 0, 0);
    for (let i = 0; i < 20; i++) fx.update(1 / 60, upd({ speed: 45, sprayFrom: [src], wetness: 0.9 }));
    const spraying = fx.sprayActive;
    expect(spraying).toBeGreaterThan(0);
    for (let i = 0; i < 90; i++) fx.update(1 / 60, upd({ speed: 0, sprayFrom: [], wetness: 0.9 }));
    // lives expire — a spray system that only grows is a leak, not a particle effect
    expect(fx.sprayActive).toBe(0);
  });

  it('a dry road at speed throws no water', () => {
    const fx = createWeatherFx(new Scene());
    fx.setWeather('clear', 3000);
    for (let i = 0; i < 30; i++) fx.update(1 / 60, upd({ speed: 50, wetness: 0, sprayFrom: [new Vector3()] }));
    expect(fx.sprayActive).toBe(0);
  });
});

describe('neon light pool', () => {
  const anchors: NeonAnchor[] = [
    { x: 0, z: 10, r: 1, g: 0, b: 0.4 },
    { x: 0, z: 30, r: 0, g: 0.6, b: 1 },
    { x: 0, z: 90, r: 0, g: 0.6, b: 1 },     // out of range
    { x: 6, z: 4, r: 0.6, g: 0, b: 1 },
    { x: -6, z: 2, r: 0, g: 0.9, b: 0.7 },
  ];

  it('adds exactly the requested number of lights, and removes them again', () => {
    const scene = new Scene();
    const pool = createNeonLightPool(scene, anchors);
    expect(scene.children.length).toBe(0);
    pool.setCount(6);
    expect(scene.children.length).toBe(6);
    pool.setCount(2);
    expect(scene.children.length).toBe(2);
    pool.setCount(0);
    expect(scene.children.length).toBe(0);
    expect(pool.count).toBe(0);
  });

  it('lighting the road means lighting the NEAREST signs, not the first ones in the list', () => {
    const scene = new Scene();
    const pool = createNeonLightPool(scene, anchors);
    pool.setCount(2);
    pool.update(0, 0, 0, 1, 0.1);
    const lit = scene.children.map((c) => Math.hypot(c.position.x, c.position.z)).sort((a, b) => a - b);
    const nearestTwo = anchors.map((a) => Math.hypot(a.x, a.z)).sort((a, b) => a - b).slice(0, 2);
    // compared against the anchor set rather than numbers I invented, so the test says what it
    // means: the pool lit the two closest signs
    expect(lit[0]).toBeCloseTo(nearestTwo[0], 6);
    expect(lit[1]).toBeCloseTo(nearestTwo[1], 6);
    expect(lit[1]).toBeLessThan(20);                // the 90 m sign is not in here
  });

  it('ignores signs beyond a point light useful range', () => {
    const scene = new Scene();
    const pool = createNeonLightPool(scene, [anchors[2]]);   // the one 90 m away
    pool.setCount(1);
    pool.update(0, 0, 0, 1, 0.1);
    const light = scene.children[0] as unknown as { intensity: number };
    expect(light.intensity).toBe(0);
  });

  it('does not churn the light count when setCount repeats, because that recompiles shaders', () => {
    const scene = new Scene();
    const pool = createNeonLightPool(scene, anchors);
    pool.setCount(4);
    const refs = scene.children.slice();
    pool.setCount(4);
    expect(scene.children).toEqual(refs);
  });
});
