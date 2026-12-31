import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Color, EquirectangularReflectionMapping, LinearSRGBColorSpace, Scene, SRGBColorSpace } from 'three';
import { CARS, CAR_IDS } from '../src/core/cars.ts';
import { linearTriplet, srgbTriplet, tripletToCss, type Triplet } from '../src/render/color.ts';
import { NIGHT_SKY_DEFAULTS, applyNightEnvironment, nightEquirect, nightSkyTexture } from '../src/render/env.ts';
import { NEON_PEAK_CD, candelaToIlluminance, neonPoolIntensity } from '../src/render/weatherFx.ts';

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const lum = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const cssChannels = (css: string) => css.match(/\d+/g)!.map(Number);

describe('authored colours are treated as sRGB', () => {
  it('converts where the naive constructor does not', () => {
    const naive = new Color(0.5, 0.5, 0.5);                    // writes 0.5 into LINEAR space
    const proper = srgbTriplet([0.5, 0.5, 0.5]);               // converts sRGB -> linear
    expect(naive.r).toBeCloseTo(0.5, 5);
    expect(proper.r).toBeCloseTo(0.214, 3);
    expect(lum(naive)).toBeGreaterThan(lum(proper) * 2);
  });

  it('matters most for the dark liveries this game is full of', () => {
    // 0.09 is a mid-dark purple in the paint table; read as linear it is over ten times too bright,
    // which is the chalky, washed-out look that "the colours are wrong" was describing.
    const t: Triplet = [0.09, 0.02, 0.45];
    expect(new Color(...t).r / srgbTriplet(t).r).toBeGreaterThan(10);
  });

  it('agrees with the garage swatch for every car and every livery', () => {
    // The garage draws CSS, which is sRGB. The car used to be drawn from the same numbers treated
    // as linear, so the car you selected and the car you drove were two different colours.
    for (const id of CAR_IDS) {
      for (const [name, tri] of CARS[id].paint) {
        const fromThree = cssChannels(srgbTriplet(tri).getStyle());
        const fromCss = cssChannels(tripletToCss(tri));
        expect(fromThree.length, `${id}/${name}`).toBe(3);
        for (let i = 0; i < 3; i++) {
          expect(Math.abs(fromThree[i] - fromCss[i]), `${id}/${name} ch${i}`).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('hand-rolled linear conversion matches three, so the env buffer is on the same curve', () => {
    for (const v of [0, 0.01, 0.04045, 0.2, 0.5, 0.9, 1]) {
      const three = new Color().setRGB(v, v, v, SRGBColorSpace);
      expect(linearTriplet([v, v, v])[0]).toBeCloseTo(three.r, 4);
    }
  });
});

describe('the night sky used for reflections', () => {
  const sky = nightEquirect();

  it('is byte-identical every boot', () => {
    const again = nightEquirect();
    expect(Array.from(again.data)).toEqual(Array.from(sky.data));
  });

  it('puts the light at the horizon, not overhead', () => {
    const { width: w, height: h, data, horizonRow } = sky;
    const rowLuma = (y: number) => {
      let sum = 0;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      }
      return sum / w;
    };
    const rows = Array.from({ length: h }, (_, y) => rowLuma(y));
    const peak = rows.indexOf(Math.max(...rows));
    expect(Math.abs(peak - horizonRow)).toBeLessThanOrEqual(1);
    expect(rows[horizonRow]).toBeGreaterThan(rows[0] * 5);        // sky above stays near black
    expect(rows[horizonRow]).toBeGreaterThan(rows[h - 1]);       // street bounce is dimmer still
    expect(rows[0]).toBeLessThan(0.05);
  });

  it('carries hot, coloured streaks so metal catches a highlight instead of a smear', () => {
    const { width: w, data, horizonRow } = sky;
    let peak = 0, reds = 0, blues = 0;
    for (let y = horizonRow - 2; y <= horizonRow + 2; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        peak = Math.max(peak, data[i], data[i + 1], data[i + 2]);
        if (data[i] > data[i + 2]) reds++;
        if (data[i + 2] > data[i]) blues++;
      }
    }
    expect(peak).toBeGreaterThanOrEqual(1.5);      // >1 linear is what makes a specular hit look hot
    expect(reds).toBeGreaterThan(4);               // both hue families present
    expect(blues).toBeGreaterThan(4);
  });

  it('is finite, opaque and linear', () => {
    const { data, height: h, width: w } = sky;
    expect(data.length).toBe(w * h * 4);
    for (let i = 0; i < data.length; i += 4) {
      expect(Number.isFinite(data[i] + data[i + 1] + data[i + 2])).toBe(true);
      expect(data[i + 3]).toBe(1);
    }
    expect(Math.max(...Array.from(data))).toBeLessThan(64);
    expect(sky.height).toBe(NIGHT_SKY_DEFAULTS.height);
  });

  it('is flagged linear so the renderer does not encode it a second time', () => {
    const tex = nightSkyTexture(sky);
    expect(tex.mapping).toBe(EquirectangularReflectionMapping);
    expect(tex.colorSpace).toBe(LinearSRGBColorSpace);
    expect(tex.generateMipmaps).toBe(false);
  });

  it('installs as the scene environment', () => {
    const scene = new Scene();
    const fakeTex = {} as never;
    const rt = { texture: fakeTex };
    const renderer = { getPMREMGenerator: () => ({ fromEquirectangular: () => rt }) };
    expect(applyNightEnvironment(renderer, scene, 1.25)).toBe(fakeTex);
    expect(scene.environment).toBe(fakeTex);
    expect(scene.environmentIntensity).toBeCloseTo(1.25);
  });

  it('degrades to a warning when a driver cannot prefilter', () => {
    const scene = new Scene();
    const warned: string[] = [];
    const broken = { getPMREMGenerator: () => { throw new Error('no storage textures here'); } };
    expect(() => applyNightEnvironment(broken, scene, 1, (m) => warned.push(m))).not.toThrow();
    expect(scene.environment).toBeNull();
    expect(warned.join(' ')).toMatch(/no storage textures here/);
    // and a renderer object with no PMREM accessor at all must not throw either
    expect(applyNightEnvironment({}, new Scene(), 1)).toBeNull();
  });
});

describe('neon pool lights are in candela', () => {
  const ambient = 0.55;   // the hemisphere term in buildNightRig

  it('beats the ambient where the car is driving through it', () => {
    expect(candelaToIlluminance(neonPoolIntensity(6), 6)).toBeGreaterThan(ambient * 3);
  });

  it('fades to a tint rather than vanishing at distance', () => {
    const far = candelaToIlluminance(neonPoolIntensity(20), 20);
    expect(far).toBeGreaterThan(ambient * 0.2);
    expect(far).toBeLessThan(ambient * 0.6);
  });

  it('falls off monotonically and reaches zero at the reach', () => {
    const at = (d: number) => neonPoolIntensity(d);
    expect(at(4)).toBeGreaterThan(at(10));
    expect(at(10)).toBeGreaterThan(at(30));
    expect(at(60)).toBe(0);
    expect(NEON_PEAK_CD).toBeGreaterThan(20);
    // the replaced value was a third of what this needs
    expect(candelaToIlluminance(9, 8, 1.7)).toBeLessThan(ambient);
  });
});

describe('the fixes are wired into what actually draws', () => {
  const car = src('../src/render/carModel.ts');
  const main = src('../src/main.ts');
  const fx = src('../src/render/weatherFx.ts');

  it('no paint or neon colour is built from a raw triplet any more', () => {
    expect(car).not.toMatch(/new THREE\.Color\(\.\.\.spec\.paint/);
    expect(car).toMatch(/srgbTriplet\(spec\.paint\[0\]\[1\]\)/);
    expect(main).not.toMatch(/new Color\(\.\.\.c\)/);
    expect(main).toMatch(/srgbTriplet\(c\)/);
    expect(fx).toMatch(/setRGB\(a\.r, a\.g, a\.b, SRGBColorSpace\)/);
  });

  it('metallic paint and glass ask the environment for a reflection', () => {
    expect(car.match(/envMapIntensity/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it('the sky is applied once, after the backend is up, and the neon uses candela', () => {
    expect(main).toMatch(/await renderer\.ready[\s\S]{0,700}applyNightEnvironment\(renderer\.renderer, scene/);
    expect(fx).toMatch(/p\.light\.intensity = neonPoolIntensity\(d\);/);
    expect(fx).not.toMatch(/intensity = Math\.max\(0, 1 - d \/ 60\)/);
  });
});
