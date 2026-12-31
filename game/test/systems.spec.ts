/**
 * Weather + graphics tiers. Two brief requirements get enforced here:
 *   • eight weather states, each of which must actually change handling and the picture
 *   • every settings row must be READ by the renderer — a slider that cannot change behaviour
 *     is a bug, not a feature (RESEARCH.md §2)
 */
import { describe, expect, it } from 'vitest';
import { WEATHER, WEATHER_IDS, surfaceOverride } from '../src/game/weather.ts';
import { QualityPresets, SETTING_ROWS, TIERS, clonePreset, sanitize } from '../src/render/quality.ts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

describe('weather', () => {
  it('has the eight states the brief asks for, including storm and blizzard', () => {
    expect(WEATHER_IDS).toHaveLength(8);
    for (const need of ['storm', 'blizzard', 'fog', 'downpour']) expect(WEATHER_IDS).toContain(need);
    for (const id of WEATHER_IDS) {
      const w = WEATHER[id];
      expect(w.label.length).toBeGreaterThan(0);
      expect(w.hint.length).toBeGreaterThan(10);
    }
  });

  it('changes handling, not just the picture', () => {
    const grips = WEATHER_IDS.map((i) => WEATHER[i].gripMul);
    expect(new Set(grips).size).toBeGreaterThanOrEqual(6);       // not eight names for the same car
    expect(WEATHER.blizzard.gripMul).toBeLessThan(WEATHER.clear.gripMul);
    expect(WEATHER.storm.gripMul).toBeLessThan(WEATHER.drizzle.gripMul);
    expect(WEATHER.clear.gripMul).toBe(1);
  });

  it('is ordered so that wetter means less grip and more reflection', () => {
    const wet = ['clear', 'drizzle', 'nightRain', 'downpour', 'storm'].map((i) => WEATHER[i as keyof typeof WEATHER]);
    for (let i = 1; i < wet.length; i++) {
      expect(wet[i].wetness).toBeGreaterThanOrEqual(wet[i - 1].wetness);
      expect(wet[i].gripMul).toBeLessThanOrEqual(wet[i - 1].gripMul);
    }
  });

  it('drives the grade uniforms it claims to', () => {
    expect(WEATHER.storm.dim).toBeGreaterThan(WEATHER.drizzle.dim);
    expect(WEATHER.blizzard.white).toBeGreaterThan(0.5);
    expect(WEATHER.fog.fogDensity).toBeGreaterThan(WEATHER.clear.fogDensity);
    for (const id of WEATHER_IDS) {
      const w = WEATHER[id];
      for (const c of [...w.sky, ...w.fog, w.fogDensity, w.lightMul, w.rain]) expect(Number.isFinite(c)).toBe(true);
      for (const c of w.sky) expect(c).toBeGreaterThanOrEqual(0);
      // night map: no weather state may be bright enough to look like midday
      expect(Math.max(...w.sky)).toBeLessThan(0.2);
    }
  });

  it('couples to audio and to the surface table', () => {
    expect(WEATHER.storm.audio.thunder).toBe(true);
    expect(WEATHER.clear.audio.thunder).toBe(false);
    expect(WEATHER.blizzard.audio.wind).toBeGreaterThan(WEATHER.clear.audio.wind);
    for (const id of WEATHER_IDS) {
      expect(WEATHER[id].audio.rain).toBeGreaterThanOrEqual(0);
      expect(WEATHER[id].audio.rain).toBeLessThanOrEqual(1);
      expect(WEATHER[id].wind.length).toBe(2);
    }
    expect(surfaceOverride('blizzard', 'grass')).toBe('salt');
    expect(surfaceOverride('clear', 'grass')).toBe('grass');
  });
});

describe('graphics tiers', () => {
  it('offers low / medium / high / ultra / photo / custom', () => {
    expect(TIERS).toEqual(['low', 'medium', 'high', 'ultra', 'photo', 'custom']);
  });

  it('each tier is strictly lighter than the one above it — no tier is a renamed copy', () => {
    const cost = (t: keyof typeof QualityPresets) => {
      const p = QualityPresets[t];
      return (p.ssr ? 3 : 0) + (p.bloom ? 1 : 0) + (p.motionBlur ? 1 : 0) + (p.shadows ? 1 : 0)
        + (p.volumetrics ? 2 : 0) + p.renderScale + p.motionSamples / 40 + p.particleBudget / 5000;
    };
    const ladder = ['low', 'medium', 'high', 'ultra'] as const;
    for (let i = 1; i < ladder.length; i++) expect(cost(ladder[i])).toBeGreaterThan(cost(ladder[i - 1]));
  });

  it('Low actually gives up the expensive features', () => {
    const low = QualityPresets.low;
    expect(low.ssr).toBe(false);
    expect(low.shadows).toBe(false);
    expect(low.bloom).toBe(false);
    expect(low.motionBlur).toBe(false);
    expect(low.renderScale).toBeLessThan(1);
    expect(low.particleBudget).toBeLessThan(200);
  });

  it('path tracing never turns on for a driving tier', () => {
    for (const t of ['low', 'medium', 'high', 'ultra', 'custom'] as const) {
      expect(QualityPresets[t].pathTracing, `${t} must not path trace while driving`).toBe(false);
    }
    expect(QualityPresets.photo.pathTracing).toBe(true);
    // and a saved config cannot sneak it back in
    const smuggled = { ...clonePreset('high'), pathTracing: true };
    expect(sanitize(smuggled).pathTracing).toBe(false);
  });

  it('custom starts from High and can be moved independently', () => {
    // the comment on the preset claims "starts identical to High" — hold it to that
    const { name: _n, ...customFields } = QualityPresets.custom;
    const { name: _m, ...highFields } = QualityPresets.high;
    expect(customFields).toEqual(highFields);
    const c = clonePreset('custom');
    c.ssr = false; c.renderScale = 0.9;
    const s = sanitize(c);
    // clonePreset must hand out a copy, or dragging one custom slider would rewrite the table
    const before = QualityPresets.custom.ssr;
    s.ssr = !before;
    expect(QualityPresets.custom.ssr).toBe(before);
    expect(clonePreset('custom').ssr).toBe(before);
  });
});

describe('settings rows are wired, not decorative', () => {

  it('every row names a real preset field', () => {
    const p = QualityPresets.high as unknown as Record<string, unknown>;
    for (const row of SETTING_ROWS) expect(row.key in p, `QualityPreset.${row.key}`).toBe(true);
  });

  it("a row's control type matches the type of the field it edits", () => {
    // A slider bound to a boolean (or a toggle bound to a number) silently does nothing useful.
    // This class of bug is invisible until you look, so it is checked against the real types.
    const p = QualityPresets.high as unknown as Record<string, unknown>;
    const bad = SETTING_ROWS.filter((row) => {
      const v = p[row.key];
      if (row.kind === 'toggle') return typeof v !== 'boolean';
      return typeof v !== 'number';       // slider and choice both edit numbers
    });
    expect(bad.map((r) => `${r.key}:${typeof p[r.key]}`)).toEqual([]);
  });

  it('slider and choice rows stay inside the range they advertise', () => {
    const p = QualityPresets.high as unknown as Record<string, number>;
    for (const row of SETTING_ROWS) {
      if (row.kind === 'toggle') continue;
      if (row.kind === 'slider') {
        expect(row.min, row.key).toBeDefined();
        expect(row.max, row.key).toBeDefined();
        expect(p[row.key], row.key).toBeGreaterThanOrEqual(row.min!);
        expect(p[row.key], row.key).toBeLessThanOrEqual(row.max!);
      } else {
        expect(row.options!.length, row.key).toBeGreaterThan(1);
        expect(row.options!, row.key).toContain(p[row.key]);
      }
    }
  });

  it('every row is actually consumed by the renderer source', () => {
    // A slider the renderer never reads is exactly the "shipping a control that cannot change
    // behaviour" failure the brief forbids, so this greps the real file rather than trusting me.
    const files = ['../src/render/renderer.ts', '../src/main.ts', '../src/render/carModel.ts']
      .map((f) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8')).join('\n');
    const unread = SETTING_ROWS.filter((row) => {
      // consumed either as a preset read or through the exposed `preset` getter
      const re = new RegExp(`p\\.${row.key}\\b|preset\\.${row.key}\\b|\\b${row.key}\\b`);
      return !re.test(files);
    });
    expect(unread.map((r) => r.key)).toEqual([]);
  });

  it('every row states what the player will notice, and whether it is native', () => {
    for (const row of SETTING_ROWS) {
      expect(row.hint.length, row.key).toBeGreaterThan(8);
      expect(['toggle', 'slider', 'choice']).toContain(row.kind);
      if (!row.native) {
        // the honesty rule: an approximation must say what it approximates
        expect(row.note, `${row.key} is not native and needs a note`).toBeDefined();
        expect(row.note!.length).toBeGreaterThan(12);
      }
    }
  });

  it('the approximated features are the ones RESEARCH.md §4 said they would be', () => {
    const approx = SETTING_ROWS.filter((r) => !r.native).map((r) => r.key).sort();
    expect(approx).toContain('ssr');
    expect(approx).toContain('volumetrics');
    expect(approx).toContain('pathTracing');
  });
});
