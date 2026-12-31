/**
 * Greybox track invariants — the Phase-2 test surface. If ground sampling or the barrier
 * collider are wrong, every driving-feel judgement made in the browser is wrong too.
 */
import { describe, expect, it } from 'vitest';
import { buildTestTrack } from '../src/core/track.ts';

const track = buildTestTrack();

describe('centreline', () => {
  it('is a closed loop of finite length with continuous direction', () => {
    expect(track.pts.length).toBeGreaterThan(50);
    expect(track.length).toBeGreaterThan(800);
    const a = track.pts[track.pts.length - 1];
    const b = track.pts[0];
    // last point must join the first (gapless loop) and the heading must not jump
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(12);
    const dot = a.dirX * b.dirX + a.dirZ * b.dirZ;
    expect(dot).toBeGreaterThan(0.9);
    for (const p of track.pts) {
      expect(Number.isFinite(p.x + p.z + p.y + p.dirX + p.dirZ)).toBe(true);
      expect(Math.hypot(p.dirX, p.dirZ)).toBeCloseTo(1, 6);
    }
  });

  it('advances arclength monotonically', () => {
    for (let i = 1; i < track.pts.length; i++) expect(track.pts[i].s).toBeGreaterThan(track.pts[i - 1].s);
    expect(track.pts[track.pts.length - 1].s).toBeLessThan(track.length + 12);
  });
});

describe('ground sampling', () => {
  it('returns road dead-centre and grass well off it', () => {
    // Only stations on open road: inside a hairpin the 9 m verge really IS next to the other
    // arm of the loop, so 'off the road' is not a well-defined claim there. That is a fact
    // about closed circuits, not a sampling bug — the unambiguous ordering case below owns it.
    const n = track.pts.length;
    let probed = 0;
    for (let i = 8; i < n - 8; i++) {
      const a = track.pts[i - 8], b = track.pts[i + 8];
      if (a.dirX * b.dirX + a.dirZ * b.dirZ < 0.995) continue;
      const p = track.pts[i];
      probed++;
      const on = track.sample(p.x, p.z, 1);
      expect(on.surface.kind).toBe('road');
      expect(on.y).toBeCloseTo(p.y, 6);
      const probe = { x: p.x + p.nx * 9, z: p.z + p.nz * 9 };
      const pr = track.progress(probe.x, probe.z);
      // Skip where the loop passes near itself: 9 m off station i can genuinely be nearer
      // another arm, and then 'off-road' is the wrong claim to make about that point.
      if (Math.abs(pr.lat) < 8) continue;
      const off = track.sample(probe.x, probe.z, 1);
      expect(off.surface.kind).not.toBe('road');
      expect(off.y).toBeLessThan(p.y + 0.001);
      // sample() and progress() must agree about where the car is
      expect(Math.abs(pr.lat)).toBeGreaterThan(track.width / 2);
    }
    expect(probed).toBeGreaterThan(20);
  });

  it('lays road, kerb and verge in the right order on a straight', () => {
    // a straight is the one place a fixed lateral offset is unambiguous
    let straight = 0;
    for (let i = 4; i < track.pts.length - 4; i++) {
      const a = track.pts[i - 4], b = track.pts[i + 4];
      if (a.dirX * b.dirX + a.dirZ * b.dirZ > 0.9995) { straight = i; break; }
    }
    expect(straight).toBeGreaterThan(0);
    const p = track.pts[straight];
    const at = (lat: number) => track.sample(p.x + p.nx * lat, p.z + p.nz * lat, 1);
    expect(at(0).surface.kind).toBe('road');
    expect(at(track.width / 2 - 1.5).surface.kind).toBe('road');
    expect(at(track.width / 2 + 0.3).surface.kind).toBe('kerb');
    const verge = at(track.width / 2 + 2);
    expect(verge.surface.kind).toBe('grass');
    expect(verge.y).toBeLessThan(p.y);            // verges fall away from the crown
    expect(at(0).surface.grip).toBe(1);
    expect(verge.surface.grip).toBeLessThan(1);
  });

  it('gives road full grip and off-road less, with the surfaces ordered sensibly', () => {
    expect(track.sample(track.pts[0].x, track.pts[0].z, 1).surface.grip).toBe(1);
    const p = track.pts[0];
    expect(track.sample(p.x + p.nx * 40, p.z + p.nz * 40, 1).surface.grip).toBeLessThan(1);
  });

  it('never returns a non-finite height anywhere on or off the track', () => {
    for (let x = -400; x <= 400; x += 37) {
      for (let z = -400; z <= 400; z += 41) {
        const g = track.sample(x, z, 1);
        expect(Number.isFinite(g.y)).toBe(true);
        expect(Number.isFinite(g.surface.grip)).toBe(true);
        expect(g.surface.grip).toBeGreaterThan(0);
      }
    }
  });
});

describe('progress and collisions', () => {
  it('reports 0 progress at the line and wraps at the end of the lap', () => {
    const start = track.progress(track.pts[0].x, track.pts[0].z);
    expect(Math.abs(start.t)).toBeLessThan(0.01);
    expect(Math.abs(start.lat)).toBeLessThan(0.6);
    const far = track.pts[Math.floor(track.pts.length * 0.75)];
    expect(track.progress(far.x, far.z).t).toBeGreaterThan(0.6);
  });

  it('pushes the car back out of a barrier and never through it', () => {
    const p = track.pts[20];
    const off = track.width / 2 + 3.6;
    // deep in the barrier line
    const hit = track.wallSample(p.x + p.nx * off, p.z + p.nz * off, 0.4, 0.9);
    expect(hit.depth).toBeGreaterThan(0);
    expect(Math.hypot(hit.nx, hit.nz)).toBeGreaterThan(0.5);
    // out in the open it must not fire
    expect(track.wallSample(p.x, p.z, 0.4, 0.9).depth).toBe(0);
  });

  it('leaves the whole racing surface free of collision', () => {
    for (let i = 0; i < track.pts.length; i += 3) {
      const p = track.pts[i];
      for (let lat = -track.width / 2 + 1; lat <= track.width / 2 - 1; lat += 1.5) {
        expect(track.wallSample(p.x + p.nx * lat, p.z + p.nz * lat, 0.4, 0.9).depth).toBe(0);
      }
    }
  });
});

describe('scene assembly', () => {
  it('builds renderable geometry with no degenerate instances', () => {
    let meshes = 0, instanced = 0, tris = 0;
    track.group.traverse((o) => {
      const m = o as unknown as { isMesh?: boolean; isInstancedMesh?: boolean; count?: number;
        geometry?: { index?: { count: number } | null; attributes?: { position?: { count: number } } } };
      if (m.isInstancedMesh) { instanced++; expect(m.count!).toBeGreaterThan(0); }
      if (m.isMesh) {
        meshes++;
        const idx = m.geometry?.index?.count ?? m.geometry?.attributes?.position?.count ?? 0;
        tris += idx / 3;
      }
    });
    expect(meshes).toBeGreaterThan(1);
    expect(instanced).toBeGreaterThanOrEqual(3);          // kerbs, studs, posts, barriers
    expect(tris).toBeGreaterThan(1000);
  });
});
