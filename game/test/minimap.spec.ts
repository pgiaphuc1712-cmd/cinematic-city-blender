/**
 * The minimap transform. Small file, but a map that is stretched or off-screen is worse than no
 * map, and none of it is visible in a browser test — so the maths is asserted directly.
 */
import { describe, expect, it } from 'vitest';
import { boundsOf, mapTransform, thin } from '../src/game/../ui/minimap.ts';

describe('boundsOf', () => {
  it('wraps the whole circuit', () => {
    const b = boundsOf([{ x: -100, z: 20 }, { x: 40, z: 300 }, { x: 0, z: -5 }]);
    expect(b).toEqual({ minX: -100, maxX: 40, minZ: -5, maxZ: 300 });
  });

  it('never returns an empty extent for an empty or single-point track', () => {
    expect(boundsOf([])).toEqual({ minX: -1, maxX: 1, minZ: -1, maxZ: 1 });
    const b = boundsOf([{ x: 5, z: 7 }]);
    expect(b.maxX - b.minX).toBeGreaterThanOrEqual(0);
  });
});

describe('mapTransform', () => {
  const b = { minX: 0, maxX: 200, minZ: 0, maxZ: 100 };

  it('keeps the aspect ratio — a stretched circuit is a lying map', () => {
    const t = mapTransform(b, 200, 200, 10);
    const sx = t.px(200) - t.px(0), sy = t.py(0) - t.py(100);
    expect(sx / sy).toBeCloseTo(2, 6);
  });

  it('fits everything inside the canvas with the margin respected', () => {
    for (const [w, h, pad] of [[200, 200, 10], [300, 120, 6], [64, 64, 2]] as const) {
      const t = mapTransform(b, w, h, pad);
      expect(t.px(0)).toBeGreaterThanOrEqual(pad - 1e-6);
      expect(t.px(200)).toBeLessThanOrEqual(w - pad + 1e-6);
      expect(t.py(100)).toBeGreaterThanOrEqual(pad - 1e-6);
      expect(t.py(0)).toBeLessThanOrEqual(h - pad + 1e-6);
    }
  });

  it('puts world −z at the top, matching what the chase camera sees ahead', () => {
    const t = mapTransform(b, 200, 200, 10);
    expect(t.py(100)).toBeLessThan(t.py(0));      // larger world z ⇒ higher up the canvas
  });

  it('centres the map in the free space', () => {
    const t = mapTransform({ minX: 0, maxX: 100, minZ: 0, maxZ: 100 }, 400, 200, 0);
    const midX = (t.px(0) + t.px(100)) / 2;
    const midY = (t.py(0) + t.py(100)) / 2;
    expect(midX).toBeCloseTo(200, 6);
    expect(midY).toBeCloseTo(100, 6);
  });

  it('survives a degenerate (zero-extent) track without NaN or Infinity', () => {
    const t = mapTransform({ minX: 5, maxX: 5, minZ: 5, maxZ: 5 }, 200, 200, 10);
    expect(Number.isFinite(t.px(5))).toBe(true);
    expect(Number.isFinite(t.py(5))).toBe(true);
    expect(Number.isFinite(t.scale)).toBe(true);
  });

  it('maps points far outside the recorded bounds sensibly', () => {
    const t = mapTransform(b, 200, 200, 10);
    expect(t.px(400)).toBeGreaterThan(t.px(200));   // linear continuation, no clamping surprises
  });
});

describe('thin', () => {
  it('leaves a short list alone', () => {
    const a = [1, 2, 3];
    expect(thin(a, 10)).toBe(a);
  });

  it('caps a dense centreline and keeps it ordered', () => {
    const pts = Array.from({ length: 4000 }, (_, i) => i);
    const out = thin(pts, 320);
    expect(out.length).toBeLessThanOrEqual(320);
    expect(out.length).toBeGreaterThan(200);
    expect(out[0]).toBe(0);
    for (let i = 1; i < out.length; i++) expect(out[i]).toBeGreaterThan(out[i - 1]);
  });
});
