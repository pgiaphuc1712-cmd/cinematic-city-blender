/**
 * Camera rig invariants. Headless: the rig is pure maths over CarState, so it is fully
 * testable without a GPU. The WebGPU pipeline itself is NOT testable in this sandbox
 * (see PROGRESS.md — no /dev/dri), so it is verified by typecheck + build + browser run.
 */
import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { createCameraRig, CAMERA_VIEWS } from '../src/game/camera.ts';
import { newCarState } from '../src/core/physics.ts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const mk = () => new PerspectiveCamera(68, 16 / 9, 0.1, 1000);

function moving(over: Partial<ReturnType<typeof newCarState>> = {}) {
  const s = newCarState(0, 0, 0, 0.4);
  Object.assign(s, over);
  return s;
}

describe('camera rig', () => {
  it('offers at least the four driving views the brief requires', () => {
    expect(CAMERA_VIEWS.length).toBeGreaterThanOrEqual(4);
    const ids = CAMERA_VIEWS.map((c) => c.id);
    for (const need of ['chase', 'close', 'hood', 'orbit']) expect(ids).toContain(need);
    for (const c of CAMERA_VIEWS) expect(c.label.length).toBeGreaterThan(0);
  });

  it('every view produces a finite, non-degenerate camera pose', () => {
    for (const v of CAMERA_VIEWS) {
      const rig = createCameraRig();
      rig.set(v.id);
      const cam = mk();
      const s = moving({ speed: 44, vLong: 44, vz: 44, vx: 0, yaw: 0.7, yawRate: 0.3, pitch: 0.02, roll: -0.03 });
      for (let i = 0; i < 120; i++) rig.update(cam, s, 1 / 60, { timeCut: 0, speedMax: 90 });
      const p = cam.position;
      expect(Number.isFinite(p.x + p.y + p.z), `${v.id} position`).toBe(true);
      expect(cam.fov).toBeGreaterThan(20);
      expect(cam.fov).toBeLessThan(120);
      expect(p.distanceTo(new Vector3(s.x, s.y, s.z))).toBeGreaterThan(0.2);
      // the camera must never end up under the road
      expect(p.y).toBeGreaterThan(s.y - 0.6);
    }
  });

  it('chase pulls back and widens with speed — the free sense-of-speed cue', () => {
    const rig = createCameraRig();
    rig.set('chase');
    const slow = mk(), fast = mk();
    const a = moving({ speed: 4, vLong: 4, vz: 4 });
    const b = moving({ speed: 82, vLong: 82, vz: 82 });
    for (let i = 0; i < 200; i++) { rig.update(slow, a, 1 / 60, { timeCut: 0, speedMax: 90 }); rig.update(fast, b, 1 / 60, { timeCut: 0, speedMax: 90 }); }
    const dSlow = slow.position.distanceTo(new Vector3(a.x, a.y, a.z));
    const dFast = fast.position.distanceTo(new Vector3(b.x, b.y, b.z));
    expect(dFast).toBeGreaterThan(dSlow);
    expect(fast.fov).toBeGreaterThan(slow.fov);
  });

  it('TIME CUT closes the camera in and makes its sweep slower', () => {
    // Two separate design intents (see camera.ts): the shot gets more dramatic while the
    // car stays responsive. Assert each one on its own axis rather than mixing them.
    const settle = (cut: number) => {
      const rig = createCameraRig();
      rig.set('chase');
      const cam = mk();
      const s = moving({ speed: 40, vLong: 40, vz: 40 });
      for (let i = 0; i < 300; i++) rig.update(cam, s, 1 / 60, { timeCut: cut, speedMax: 90 });
      return { cam, s, rig };
    };
    const plain = settle(0), cut = settle(1);
    // 1. closer
    expect(plain.cam.position.distanceTo(new Vector3(plain.s.x, plain.s.y, plain.s.z)))
      .toBeGreaterThan(cut.cam.position.distanceTo(new Vector3(cut.s.x, cut.s.y, cut.s.z)));
    // 2. narrower FOV (tunnel vision, not a wider one)
    expect(cut.cam.fov).toBeLessThan(plain.cam.fov);
    // 3. slower sweep: jerk the car sideways and measure how far the camera itself moves
    const trail = (r: ReturnType<typeof settle>) => {
      const before = r.cam.position.clone();
      r.s.x += 14;
      for (let i = 0; i < 5; i++) r.rig.update(r.cam, r.s, 1 / 60, { timeCut: r.s === plain.s ? 0 : 1, speedMax: 90 });
      return r.cam.position.distanceTo(before);
    };
    expect(trail(cut)).toBeLessThan(trail(plain));
  });

  it('cycle() walks the views and wraps', () => {
    const rig = createCameraRig();
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) seen.add(rig.cycle());
    expect(seen.size).toBeGreaterThanOrEqual(3);
    expect(seen.has('cinematic')).toBe(false);      // not part of the driving cycle
  });
});

/**
 * The animation loop, guarded at the source level. A `requestAnimationFrame` that is not
 * re-armed renders exactly one frame and stops — which in a browser looks like a black canvas
 * with a perfectly healthy HUD, and there is no headless GPU to catch it. So the invariant is
 * asserted against the file itself: the loop must arm once and re-arm itself.
 */
describe('animation loop', () => {
  const src = readFileSync(fileURLToPath(new URL('../src/main.ts', import.meta.url)), 'utf8');

  it('re-arms requestAnimationFrame instead of running a single frame', () => {
    const arms = (src.match(/requestAnimationFrame\(/g) ?? []).length;
    expect(arms).toBeGreaterThanOrEqual(2);          // start + re-arm
    expect(src).toMatch(/const run = \(now: number\) => \{[\s\S]*?requestAnimationFrame\(run\);/);
  });

  it('a throwing frame surfaces on screen instead of dying silently', () => {
    expect(src).toMatch(/catch \(err\) \{[\s\S]{0,120}diag\.fatal\(err\);[\s\S]{0,60}return;/);
  });
});

describe('chase camera sits behind the car', () => {
  it('is on the trailing side of the car, so steering is not mirrored', () => {
    // A camera in front of the car makes left read as right no matter how correct the physics is.
    const rig = createCameraRig();
    rig.set('chase');
    const cam = mk();
    const s = moving({ speed: 55, vLong: 55, vz: 55, vx: 0 });
    for (let i = 0; i < 240; i++) rig.update(cam, s, 1 / 60, { timeCut: 0, speedMax: 90 });
    const fwd = new Vector3(Math.sin(s.yaw), 0, Math.cos(s.yaw));
    const toCam = cam.position.clone().sub(new Vector3(s.x, s.y, s.z)).setY(0);
    expect(toCam.dot(fwd)).toBeLessThan(-1);     // strictly behind
  });
});

/**
 * Wiring guards. These read the shipped source rather than the runtime, because the failure they
 * protect against is "a call silently stopped happening", which no headless GPU test would catch.
 */
describe('race wiring in main.ts', () => {
  const src = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');

  it('the lights hold the player AND the field', () => {
    // locking only the player would be worse than not locking at all: the rivals would take a free
    // lap while the countdown runs, and the race would be decided before it started.
    expect(src).toMatch(/if \(race\.locked\) inp = \{ \.\.\.inp, throttle: 0/);
    expect(src).toMatch(/r\.sim\.step\(race\.locked/);
  });

  it('car contact is written back into the states it came from', () => {
    // resolveField mutates copies unless writeBack runs; copies mean cars pass through each other
    // while every number in the solver is perfectly correct.
    expect(src).toMatch(/resolveField\(bodies\)/);
    expect(src).toMatch(/writeBack\(bodies\[0\], sim\.s\)/);
    expect(src).toMatch(/writeBack\(bodies\[i \+ 1\], field\[i\]\.sim\.s\)/);
  });

  it('laps are counted by the race object, not by ad-hoc comparisons', () => {
    expect(src).toMatch(/race\.step\(/);
    // the old hand-rolled wrap test must be gone: it existed twice (player + field) and disagreed
    // with the race object about what a lap was.
    expect(src).not.toMatch(/if \(r\.t > 0\.85 && rt < 0\.15\) r\.lap\+\+/);
  });

  it('restart returns the whole field and the clock, not just the player', () => {
    // Restart lives in one function now, so the guard checks the function body AND that every entry
    // point calls it — a menu button that half-restarts (cars back, clock running) is the bug.
    const fn = src.slice(src.indexOf('const restartRace = () =>'), src.indexOf('const restartRace = () =>').valueOf() + 1400);
    expect(fn).toMatch(/for \(const \[id, g\] of gridOf\)/);
    expect(fn).toMatch(/race\.restart\(\)/);
    expect(fn).toMatch(/playerIdx = gridFrom/);
    expect(fn).toMatch(/field\[i\]\.idx = \(gridFrom \+ \(i \+ 1\) \* 10\) % nPts/);
    for (const site of ["edges.has('restart')) restartRace()", 'pauseMenu.onRestart(() => { restartRace()']) {
      expect(src, site).toContain(site);
    }
  });

  it('pausing freezes the world instead of coasting through it', () => {
    // dtSim is the one switch: physics, the field, the race clock and the weather all take it, while
    // the camera and HUD keep real dt so the pause screen still feels alive.
    expect(src).toMatch(/const dtSim = app\.paused \? 0 : dt/);
    expect(src).toMatch(/app\.clock\.acc \+= dtSim/);
    expect(src).toMatch(/race\.step\(Math\.min\(dtSim, 0\.1\)/);
    expect(src).toMatch(/fx\.update\(dtSim \* \(1 - 0\.72 \* s\.timeCut\)/);
  });

  it('only advertises controls that exist', () => {
    // The pause card and garage text promise keys. This once claimed `Tab` opened the settings rail
    // when no such binding existed — a menu that lies about the controls is worse than no menu.
    const hud = readFileSync(new URL('../src/ui/hud.ts', import.meta.url), 'utf8');
    const keys = readFileSync(new URL('../src/game/input.ts', import.meta.url), 'utf8');
    for (const code of ['KeyW', 'Space', 'ShiftLeft', 'KeyE', 'KeyC', 'KeyR', 'Escape']) {
      expect(keys, code).toContain(code);
    }
    for (const code of ['Tab', 'Backquote']) expect(src, code).toContain(code);
    expect(hud).toContain('toggleRail');
    expect(src).toContain('hud.toggleRail()');
    // and Tab must be left alone while a control has focus, or the rail cannot be reached by keyboard
    expect(src).toMatch(/tag === 'SELECT' \|\| tag === 'INPUT'/);
  });

  it('the countdown never runs behind the garage', () => {
    expect(src).toMatch(/if \(raceStarted \|\| garage\.visible\) return/);
    expect(src).toMatch(/if \(booted\) setTimeout\(startRace, 900\)/);
    expect(src).toMatch(/if \(!booted\) garage\.show\(\)/);
  });

  it('the minimap is mounted and redrawn every frame', () => {
    expect(src).toMatch(/minimap\.setTrack\(track\.pts\)/);
    expect(src).toMatch(/document\.body\.appendChild\(minimap\.canvas\)/);
    expect(src).toMatch(/minimap\.draw\(\[/);
  });

  it('nobody spawns behind the start line', () => {
    // a grid behind the line crosses it about a second after the lights and banks a fake lap
    expect(src).toMatch(/const slotIdx = \(gridFrom \+ \(i \+ 1\) \* 10\)/);
  });
});

describe('menu markup', () => {
  const menu = readFileSync(new URL('../src/ui/menu.ts', import.meta.url), 'utf8');

  it('has no duplicate element ids across the whole UI', () => {
    const hud = readFileSync(new URL('../src/ui/hud.ts', import.meta.url), 'utf8');
    // Concatenate the SOURCES. Spreading two strings (`[...hud, ...menu]`) yields an array of
    // characters, and joining that back inserts newlines between every pair — the scan then finds
    // nothing at all and the test passes by measuring zero, which is the worst way for an assertion
    // to be green.
    const all = hud + '\n' + menu;
    const ids = [
      ...[...all.matchAll(/\bid="([a-z0-9-]+)"/gi)].map((m) => m[1]),
      ...[...all.matchAll(/\bel\(\s*'([a-z0-9-]+)'/g)].map((m) => m[1]),
      ...[...all.matchAll(/\.id\s*=\s*'([a-z0-9-]+)'/g)].map((m) => m[1]),
    ];
    const dupes = ids.filter((v, i) => ids.indexOf(v) !== i);
    expect([...new Set(dupes)]).toEqual([]);
    expect(ids.length).toBeGreaterThan(25);
  });

  it('exposes every control the boot path needs', () => {
    for (const id of ['g-spec', 'g-weather', 'g-laps', 'g-tod', 'g-q', 'g-start', 'g-close', 'p-info', 'p-resume', 'p-restart', 'p-garage']) {
      expect(menu, id).toContain(`id="${id}"`);
    }
    // the garage must offer every car and every weather, not a hand-picked subset
    expect(menu).toMatch(/CAR_IDS\.map/);
    expect(menu).toMatch(/WEATHER_IDS\.map/);
    expect(menu).toMatch(/TIERS\.map/);
  });
});

describe('hud.ts markup', () => {
  const hud = readFileSync(new URL('../src/ui/hud.ts', import.meta.url), 'utf8');

  it('has no duplicate element ids', () => {
    // `hud-lap` was used for both a container and a <b>, so getElementById returned the container and
    // `lapEl.textContent = …` deleted the lap block — including the elements updated right after it.
    // Both ways the HUD assigns an id must be scanned: inline `id="…"` in a template AND the
    // `el('hud-lap', …)` helper, which sets d.id from its first argument. Scanning only the literal
    // attributes would miss a collision between a helper id and an inline one — which is exactly how
    // this bug happened in the first place.
    const ids = [
      ...[...hud.matchAll(/\bid="([a-z0-9-]+)"/gi)].map((m) => m[1]),
      ...[...hud.matchAll(/\bel\(\s*'([a-z0-9-]+)'/g)].map((m) => m[1]),
      ...[...hud.matchAll(/\.id\s*=\s*'([a-z0-9-]+)'/g)].map((m) => m[1]),
    ];
    const dupes = ids.filter((v, i) => ids.indexOf(v) !== i);
    expect([...new Set(dupes)]).toEqual([]);
    expect(ids.length).toBeGreaterThan(20);
  });

  it('the race fields it renders actually exist in the markup', () => {
    for (const id of ['hud-lapno', 'hud-cur', 'hud-pos', 'hud-gap', 'hud-lap', 'hud-prog']) {
      expect(hud, id).toContain(`id="${id}"`);
    }
  });
});
