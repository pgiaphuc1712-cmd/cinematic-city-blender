/**
 * MIDNIGHT CIRCUIT — Phase-2 greybox entry point.
 *
 * Loop shape (this is the part that decides whether the game feels the same on every
 * machine): the simulation runs on a FIXED timestep and the renderer runs whenever the
 * browser gives us a frame. Render-rate coupling to physics is the classic arcade bug.
 *
 * TIME CUT scales the WORLD's clock, not the player's: the rival cars, particles and camera
 * ease out while your car keeps responding at full rate. That is what makes it a decision
 * instead of a pause button.
 */

import { BoxGeometry, Color, InstancedMesh, MathUtils, MeshStandardMaterial, Object3D, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import { CARS, CAR_IDS } from './core/cars.ts';
import { FIXED_DT, Vehicle, type CarState } from './core/physics.ts';
import { buildTestTrack, followIndex, type TestTrack } from './core/track.ts';
import { buildCity, ColliderWorld, createWorldSurface } from './core/world.ts';
import { buildCityView, buildTerrainMesh } from './render/cityView.ts';
import { loadCityModels } from './render/cityModels.ts';

const emptyColliders = () => new ColliderWorld();
import { createNightRenderer, buildNightRig, QualityPresets, type NightRenderer } from './render/renderer.ts';
import { loadCar, proxyCar, type RiggedCar } from './render/carModel.ts';
import { createInput } from './game/input.ts';
import { createCameraRig } from './game/camera.ts';
import { WEATHER, type WeatherId } from './game/weather.ts';
import { createWeatherFx, createNeonLightPool, type NeonAnchor } from './render/weatherFx.ts';
import { REAL_MODEL_RADIUS_M } from './core/realModels.ts';
import { createHud } from './ui/hud.ts';
import { createDiag } from './ui/diag.ts';
import { createCarAudio } from './game/audio.ts';
import { browserStore, createRecords } from './game/records.ts';
import { srgbTriplet } from './render/color.ts';
import { applyNightEnvironment } from './render/env.ts';
import { createRivalAI, rivalRoster } from './game/rivals.ts';
import { addEntry, createRace, results } from './game/race.ts';
import { bodyOf, resolveField, writeBack } from './game/contacts.ts';
import { createMinimap } from './ui/minimap.ts';
import { configFromSearch, configToSearch, createGarage, createPauseMenu } from './ui/menu.ts';
import { idleInput } from './core/types.ts';
import './style.css';

const ASSET_BASE = 'cars/';   // vite publicDir = game/assets

interface App {
  renderer: NightRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  track: TestTrack;
  car: RiggedCar;
  sim: Vehicle;
  input: ReturnType<typeof createInput>;
  camRig: ReturnType<typeof createCameraRig>;
  hud: ReturnType<typeof createHud>;
  weather: WeatherId;
  clock: { last: number; acc: number };
  timeOfDay: number;
  paused: boolean;
  fps: { v: number; acc: number; n: number };
}

let diagRef: ReturnType<typeof createDiag> | null = null;

async function boot() {
  const diag = createDiag();          // first thing: failures before this point are invisible
  diagRef = diag;
  const canvas = document.getElementById('stage') as HTMLCanvasElement | null;
  if (!canvas) throw new Error('#stage canvas missing');
  const status = document.getElementById('status')!;
  const setStatus = (txt: string) => { status.textContent = txt; };

  const params = new URLSearchParams(location.search);
  const carId = (params.get('car') as typeof CAR_IDS[number]) ?? 'vesper';
  const spec = CARS[carId] ?? CARS.vesper;
  // Records live outside the renderer: a failed `localStorage` access must not be able to throw
  // out of a lap-completion callback and take the session with it, so the store is injected and
  // every read inside is validated (see game/records.ts).
  const records = createRecords(browserStore());
  // a lap stops counting as clean the moment you touch a wall or put a wheel down off the road
  // for a moment — scraping a kerb is part of a fast lap, driving the grass is not
  let lapClean = true, offRoadFor = 0;

  const tier = (params.get('q') as keyof typeof QualityPresets) ?? 'high';

  const scene = new Scene();
  const renderer = createNightRenderer(canvas, tier, scene);
  setStatus('Waiting for the GPU…');
  await renderer.ready;               // three will not render until the backend is initialised
  // Car paint is 0.7 metal and the glass is 0.9, and a metal in three is nothing but a reflection:
  // with no environment those surfaces have nothing to reflect and the cars read as flat black
  // shapes at night no matter what lights are in the scene. PMREM needs the backend to be up, so
  // this sits after the await and degrades to a warning if a driver cannot produce one.
  applyNightEnvironment(renderer.renderer, scene, 1, (m) => diag.warn(m));
  renderer.onDegrade((reason) => {
    diag.warn(`Post-processing is disabled on this driver, so the picture is ungraded.\n${reason}`);
  });
  const rig = buildNightRig(scene, QualityPresets[tier]);

  setStatus('Building greybox circuit…');
  const track = buildTestTrack();
  scene.add(track.group);

  // ── the Nine Districts around the circuit ───────────────────────────────────────────
  // Terrain and districts are the authored generator (see core/world.ts provenance note);
  // the buildings are ours, and they are placed against the circuit so nothing can ever
  // spawn inside the racing corridor — clearance is queried per corner, not per centre.

  setStatus('Raising the nine districts…');
  const surface = createWorldSurface(track, { buildings: [], colliders: emptyColliders() });

  // ── the field ───────────────────────────────────────────────────────────────────────
  // Rivals drive the same Vehicle as the player, so they are beatable rather than scripted.
  // Grid slots are measured back along the centreline from the player's own start point and
  // alternated across the width, which is why nobody spawns inside anybody else.
  const nPts = track.pts.length;
  const gridFrom = 4;
  const profiles = rivalRoster(
    CAR_IDS.filter((c) => c !== carId),
    Object.fromEntries(CAR_IDS.map((c) => [c, CARS[c].name])),
    3,
    Object.fromEntries(CAR_IDS.map((c) => [c, { paint: CARS[c].paint }])),
  );
  const field = profiles.map((profile, i) => {
    const rs = CARS[profile.carId];
    // Slots run FORWARD from the line, so the player starts last and overtakes. Placing them the
    // other way (behind the line, which is what a real grid looks like) makes the first crossing
    // happen about a second after the lights and banks a full lap out of nothing.
    const slotIdx = (gridFrom + (i + 1) * 10) % nPts;
    const slot = track.pts[slotIdx];
    const off = (i % 2 === 0 ? 1 : -1) * track.width * 0.22;
    const sim = new Vehicle(rs);
    sim.reset(
      slot.x + slot.nx * off, slot.z + slot.nz * off,
      Math.atan2(slot.dirX, slot.dirZ), slot.y + rs.gearing.wheelRadiusM + 0.2,
    );
    const ai = createRivalAI(track, rs, profile, 1000 + i * 77);
    const view = proxyCar(rs);        // real model streams in below; a blank grid is not OK
    scene.add(view.root);
    return { profile, spec: rs, sim, ai, view, idx: slotIdx, lap: 0, t: 0 };
  });

  // The player's own GLB is already in; the rivals' arrive after, so the grid is never empty.
  for (const r of field) {
    loadCar(r.spec, `${ASSET_BASE}${r.spec.id}.glb`)
      .then((m) => { scene.remove(r.view.root); r.view = m; scene.add(m.root); })
      .catch(() => { /* the proxy stays */ });
  }
  let playerIdx = gridFrom;
  const bodies: ReturnType<typeof bodyOf>[] = [];

  // ── the session ─────────────────────────────────────────────────────────────────────
  // Laps and timing live in `race`, not scattered through the frame loop: one place decides who
  // crossed the line, and both the HUD and the results screen read the same answer.
  const totalLaps = Math.max(1, Number(params.get('laps') ?? 3));
  const race = createRace({ laps: totalLaps });
  addEntry(race, 'player', spec.name);
  for (const r of field) addEntry(race, r.profile.id, r.profile.name);

  // The countdown starts as the boot overlay fades, and any key or click will also arm it — a
  // player who loads the page and reads the HUD for ten seconds should not miss the start.
  let raceStarted = false;
  const startRace = () => {
    if (raceStarted || garage.visible) return;      // the countdown never runs behind the garage
    raceStarted = true;
    race.start();
    lapClean = true; offRoadFor = 0;
    hud.setBestLap(records.bestOf(carId), false);
  };
  // A URL that already names a car is a deliberate deep link — go straight in. Without one this is
  // a first visit, and the garage IS the title screen.
  const booted = new URLSearchParams(location.search).has('car');
  if (booted) setTimeout(startRace, 900);
  window.addEventListener('pointerdown', startRace);
  window.addEventListener('keydown', startRace);

  // Grid slots are needed again by R, so remember them instead of recomputing.
  const gridOf = new Map<string, { x: number; z: number; yaw: number; y: number }>();

  // ── minimap ─────────────────────────────────────────────────────────────────────────
  const minimap = createMinimap(190);
  minimap.setTrack(track.pts);
  document.body.appendChild(minimap.canvas);
  const city = buildCity({ clearance: surface.clearance, radius: 1750, cell: 78 });
  let cityView = buildCityView(city, scene);
  scene.add(buildTerrainMesh((x, z) => Math.max(0, surface.distRoad(x, z))));

  // a starter grid of emissive pylons: reference geometry close to the car is what sells
  // velocity (RESEARCH.md §2), so the straights are deliberately not empty
  // Their positions and colours double as the anchors for the pooled dynamic lights, so the
  // Dynamic Lights row has something real to ration.
  const neon: NeonAnchor[] = addRoadsideNeon(scene, track);
  let cityAnchors = cityView.anchors;
  for (const a of cityAnchors) neon.push(a);

  // The city first draws as procedural boxes; if `game/assets/city/` has been baked from the repo's own
  // Blender modules (tools/export_manhattan.py), the near buildings are swapped for that real geometry a
  // moment later. Loading happens AFTER the first frame is drawn rather than before it, because the
  // archives are ~7 MB and a menu that waits on them is a menu that feels broken. The neon anchors are
  // appended at the end of the array, so replacing them in place keeps the light pool's indices valid.
  if (typeof fetch === 'function') {
    void loadCityModels().then((models) => {
      if (!models) return;
      const next = buildCityView(city, scene, models, { modelRadius: REAL_MODEL_RADIUS_M });
      for (const a of cityAnchors) { const k = neon.indexOf(a); if (k >= 0) neon.splice(k, 1); }
      cityView.dispose();
      cityView = next;
      cityAnchors = next.anchors;
      for (const a of cityAnchors) neon.push(a);
    }).catch(() => { /* keep the procedural city */ });
  }
  const fx = createWeatherFx(scene);
  const lights = createNeonLightPool(scene, neon);

  setStatus(`Loading ${spec.name}…`);
  let car: RiggedCar;
  try {
    car = await loadCar(spec, `${ASSET_BASE}${spec.id}.glb`);
  } catch (err) {
    // Never a silent fallback: the overlay says which path ran, because a proxy car and a
    // real car feel completely different and I must not mistake one for the other.
    console.warn('[MidnightCircuit] GLB load failed, using proxy rig', err);
    car = proxyCar(spec);
    setStatus(`Proxy rig (${spec.name}) — asset failed to load`);
  }
  scene.add(car.root);

  // start on the grid, facing down the main straight
  const p0 = track.pts[2];
  const startYaw = Math.atan2(p0.dirX, p0.dirZ);
  const sim = new Vehicle(spec);
  sim.reset(p0.x, p0.z, startYaw, p0.y + spec.gearing.wheelRadiusM + 0.2);
  gridOf.set('player', { x: p0.x, z: p0.z, yaw: startYaw, y: p0.y + spec.gearing.wheelRadiusM + 0.2 });
  for (const r of field) {
    const s = r.sim.s;
    gridOf.set(r.profile.id, { x: s.x, z: s.z, yaw: s.yaw, y: s.y });
  }

  /**
   * Everything goes back: the player, the field, the timing and the lights. A restart that left the
   * clock running would make the next lap time a lie, and one that only reset the player would put
   * the rivals a lap ahead of a car standing on the grid.
   */
  const restartRace = () => {
    // the record row re-arms to the STORED best, not to the one you just set while stopped on the
    // grid, and the clean flag is cleared so a restarted lap cannot inherit a wall touch
    lapClean = true; offRoadFor = 0;
    hud.setBestLap(records.bestOf(carId), false);
    for (const [id, g] of gridOf) {
      const target = id === 'player' ? sim : field.find((r) => r.profile.id === id)?.sim;
      target?.reset(g.x, g.z, g.yaw, g.y);
    }
    // Tracker indices go back to the slots too: leaving them where the car stopped would make the
    // monotonic follower start from the wrong place, and it can only step a few points per frame.
    for (let i = 0; i < field.length; i++) {
      field[i].idx = (gridFrom + (i + 1) * 10) % nPts;
      field[i].t = field[i].idx / (nPts - 1);
    }
    playerIdx = gridFrom;
    lapStart = 0; prevT = 0;
    race.restart();
  };

  const camera = renderer.camera;
  const sprayAnchor = new Vector3();

  // Road where the road is, authored terrain beyond it — the real blend lives in core/world.ts
  // so the driving surface can be tested against the real circuit.
  const world = createWorldSurface(track, city);
  const worldGround = world.ground;
  const worldWalls = world.walls;
  const input = createInput();
  const camRig = createCameraRig();
  const hud = createHud();
  hud.setTier(tier);

  // Audio cannot start until the browser has had a user gesture, so it is armed on the first
  // key or click rather than at boot — and the game stays fully playable if it never arrives.
  const garage = createGarage(configFromSearch(location.search), { busy: !booted });
  garage.onStart((c) => {
    const next = configToSearch(c);
    if (next === location.search) { garage.hide(); startRace(); return; }
    location.search = next;          // car, weather, laps and tier all key the boot path
  });
  if (!booted) garage.show();

  const pauseMenu = createPauseMenu();
  pauseMenu.onResume(() => { app.paused = false; pauseMenu.hide(); });
  pauseMenu.onRestart(() => { restartRace(); pauseMenu.hide(); });
  pauseMenu.onGarage(() => { garage.show(); });

  const audio = createCarAudio(spec);
  const startAudio = () => { void audio.resume(); };
  window.addEventListener('keydown', startAudio);
  window.addEventListener('pointerdown', startAudio);
  hud.onAudio((on) => audio.enabled(on));          // the select must show what is actually running

  const app: App = {
    renderer, scene, camera, track, car, sim, input, camRig, hud,
    weather: (params.get('weather') as WeatherId) ?? 'nightRain',
    clock: { last: performance.now(), acc: 0 },
    timeOfDay: Number(params.get('tod') ?? 0.82),
    paused: false,
    fps: { v: 60, acc: 0, n: 0 },
  };

  fx.setWeather(app.weather, renderer.preset.particleBudget);
  lights.setCount(renderer.preset.maxDynamicLights);
  // the per-feature rows are part of the HUD, but they edit the renderer's preset, so they are
  // mounted and fed from here rather than having the HUD know about the renderer
  hud.mountSettings(renderer.preset);
  hud.onSettings((p) => {
    renderer.setQuality('custom', p);
    cityView.cull(0, 0, 2000 - p.lodBias * 520);
    fx.setBudget(renderer.preset.particleBudget);
    lights.setCount(renderer.preset.maxDynamicLights);
    cityView.cull(0, 0, 2000 - renderer.preset.lodBias * 520);
  });

  let gpuWarned = false;
  let devOn = false;
  let devEdge = false;
  diag.backend(renderer.stats().backend);
  document.getElementById('boot')?.classList.add('gone');
  setTimeout(() => document.getElementById('boot')?.remove(), 600);

  let bestLap = 0;
  let lapStart = 0;
  let prevT = 0;
  let hudAcc = 0;
  let lodAcc = 0;
  let drawn = 0;

  const frame = (now: number) => {
    let dt = (now - app.clock.last) / 1000;
    app.clock.last = now;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    // One variable freezes the world. Pausing used to run the sim with idle input, which let the
    // rivals drive past a stopped player and kept the lap clock ticking — so "pause" cost you the
    // race. Rendering, the camera and the HUD still get real dt, because a frozen frame that still
    // responds to the mouse is what a paused game should look like.
    const dtSim = app.paused ? 0 : dt;
    dt = Math.min(dt, 0.25);                 // tab-out guard: never simulate the gap

    app.fps.acc += dt; app.fps.n++;
    if (app.fps.acc > 0.5) { app.fps.v = app.fps.n / app.fps.acc; app.fps.acc = 0; app.fps.n = 0; }

    const me = race.entries.find((e) => e.id === 'player')!;
    const pos = race.positionOf('player');

    const edges = input.pollEdges();
    if (edges.has('camera')) camRig.cycle();
    if (edges.has('restart')) restartRace();

    if (edges.has('pause')) {
      app.paused = !app.paused;
      if (app.paused) pauseMenu.show({
        lap: me.lap, laps: race.laps, pos, field: race.entries.length, best: me.best,
      });
      else pauseMenu.hide();
    }
    if (devEdge) { devOn = !devOn; hud.setDev(devOn); }

    let inp = app.paused ? idleInput() : input.read();
    // The lights hold EVERYONE. A rival that crept away during the countdown would be unbeatable
    // rather than unfair-looking, and the player getting a jump is the same bug in reverse.
    if (race.locked) inp = { ...inp, throttle: 0, brake: 0, handbrake: 1, steer: 0 };

    // ── fixed-step physics, decoupled from the render rate ──────────────────────────
    app.clock.acc += dtSim;
    let steps = 0;
    let loudestImpact = 0;
    let loudestLanding = 0;
    let shiftDir: 0 | 1 | -1 = 0;
    const maxSteps = 12;                     // never let a stall cascade into a spiral
    const s0 = sim.s;
    let contact = 0;
    while (app.clock.acc >= FIXED_DT && steps < maxSteps) {
      sim.step(inp, FIXED_DT, {
        ground: worldGround,
        walls: worldWalls,
        wetness: WEATHER[app.weather].wetness,
        wind: WEATHER[app.weather].wind,
      });
      // TIME CUT scales the WORLD clock, which is what the brief asks for: the field, the rain
      // and the camera ease out while the player's own car keeps answering at full rate.
      const wdt = FIXED_DT * (1 - 0.72 * s0.timeCut);
      for (const r of field) {
        // The rest of the field, in the form the controller can reason about. Built ONCE per step for
      // everyone: a rival that cannot see the others treats them as air, accelerates into their rear
      // bumper, and the contact solver leaves the pair grinding nose to tail.
      const traffic = [
        { id: 'player', x: sim.s.x, z: sim.s.z, yaw: sim.s.yaw, speed: sim.s.speed },
        ...field.map((f) => ({ id: f.profile.id, x: f.sim.s.x, z: f.sim.s.z, yaw: f.sim.s.yaw, speed: f.sim.s.speed })),
      ];
      r.sim.step(race.locked
          ? { throttle: 0, brake: 0, steer: 0, handbrake: 1, boost: false, timeCut: false }
          : r.ai.step(r.sim.s, wdt, traffic), wdt, {
          ground: worldGround, walls: worldWalls,
          wetness: WEATHER[app.weather].wetness, wind: WEATHER[app.weather].wind,
        });
        r.idx = followIndex(track, r.idx, r.sim.s.x, r.sim.s.z);
        r.t = r.idx / (nPts - 1);
      }

      // ── car-to-car contact ────────────────────────────────────────────────────────
      // This is the one point in the frame where every hull position is current: the rivals were
      // just stepped and the player was stepped above. Doing it inside `sim` instead would have
      // meant putting the whole field into SimContext for one collision test.
      if (!race.locked) {
        bodies.length = 0;
        bodies.push(bodyOf(sim.s, spec));
        for (const r of field) bodies.push(bodyOf(r.sim.s, r.spec));
        if (resolveField(bodies).closing > 1.5) contact = 1;
        writeBack(bodies[0], sim.s);
        for (let i = 0; i < field.length; i++) writeBack(bodies[i + 1], field[i].sim.s);
      }

      const ev = sim.events;
      if (Math.abs(ev.impact) > loudestImpact) loudestImpact = Math.abs(ev.impact);
      if (ev.shifted) shiftDir = ev.shifted;
      if (ev.landed > loudestLanding) loudestLanding = ev.landed;
      app.clock.acc -= FIXED_DT;
      steps++;
    }
    if (steps === maxSteps) app.clock.acc = 0;

    // One-shots are reported per STEP and several steps can run inside one frame, so they are
    // accumulated inside the loop above — reading sim.events afterwards would only ever see
    // whichever step happened to run last, and a crash in an earlier step would be silent.
    if (loudestImpact > 0.05) audio.impact(Math.min(1, loudestImpact / 5));
    if (shiftDir) audio.shift(shiftDir);
    if (loudestLanding > 0.2) audio.land(Math.min(1, loudestLanding / 2.5));

    const s = sim.s;

    // Rear-tyre contact point for spray, from the car's real wheelbase rather than a magic
    // number — a long car has to throw spray from behind a long car.
    const halfWB = (spec.dims.wheelbaseMm / 1000) * 0.42;
    sprayAnchor.set(
      s.x - Math.sin(s.yaw) * halfWB,
      s.y - spec.gearing.wheelRadiusM * 0.6,
      s.z - Math.cos(s.yaw) * halfWB,
    );

    // ── lap timing on the centreline parameter: crossing t wrap == a lap ────────────
    // Monotonic index rather than progress(): the nearest-point search can report the OTHER arm
    // of a circuit that doubles back, which would fire a false lap.
    playerIdx = followIndex(track, playerIdx, s.x, s.z);
    race.step(Math.min(dtSim, 0.1), [
      { id: 'player', t: playerIdx / (nPts - 1) },
      ...field.map((r) => ({ id: r.profile.id, t: r.t })),
    ]);
    const prog = track.progress(s.x, s.z);
    if (prog.t < prevT - 0.7) {
      const lap = now / 1000 - lapStart;
      if (lapStart && (bestLap === 0 || lap < bestLap)) bestLap = lap;
      // The very first crossing only starts the clock: the car is still settling on the grid and
      // whatever it "did" from the lights to the line is not a lap worth keeping forever.
      if (lapStart) {
        const ms = Math.round(lap * 1000);
        const rec = { ms, at: Date.now(), weather: app.weather, clean: lapClean };
        const isNew = records.submit(carId, rec);
        hud.setBestLap(records.bestOf(carId), isNew);
      }
      lapClean = true; offRoadFor = 0;
      lapStart = now / 1000;
    }
    offRoadFor = s.surface.kind === 'road' || s.surface.kind === 'kerb' || s.surface.kind === 'pave'
      ? 0 : offRoadFor + dt;
    if (offRoadFor > 0.4 || loudestImpact > 0.05) lapClean = false;
    prevT = prog.t;

    // ── visuals ─────────────────────────────────────────────────────────────────────
    minimap.draw([
      { x: s.x, z: s.z, yaw: s.yaw, me: true },
      ...field.map((r) => ({
        x: r.sim.s.x, z: r.sim.s.z, yaw: r.sim.s.yaw,
        lapped: me.lap - (race.entries.find((e) => e.id === r.profile.id)?.lap ?? 0) > 0,
        color: r.profile.color,
      })),
    ]);

    car.update(s, dt);
    // the camera keeps easing while paused, but nothing in the world advances
    camRig.update(camera, s, dt, { timeCut: s.timeCut, speedMax: spec.proto!.vmax * 1.13 });
    followShadow(rig, s);

    const w = WEATHER[app.weather];
    // Fog goes through the renderer: it multiplies this density by the Volumetric Fog row, so
    // writing scene.fog directly would have made that settings row do nothing.
    audio.update({
      rpm: s.rpm, redline: spec.power.rpmRedline,
      throttle: inp.throttle, brake: inp.brake,
      slipAbs: Math.max(Math.abs(s.slipF), Math.abs(s.slipR)),
      grip: s.surface.grip, speed: s.speed,
      gripless: s.surface.kind !== 'road' && s.surface.kind !== 'kerb' && s.surface.kind !== 'pave',
      timeCut: s.timeCut, nitrous: inp.boost && s.nitrous > 0 ? 1 : 0,
      wet: Math.max(w.wetness, s.wetness),
    });

    renderer.setFogDensity(w.fogDensity);
    renderer.setFogColor(
      ((Math.round(w.fog[0] * 255) << 16) | (Math.round(w.fog[1] * 255) << 8) | Math.round(w.fog[2] * 255)) >>> 0,
    );
    (scene.background as Color).setRGB(w.sky[0], w.sky[1], w.sky[2]);

    // TIME CUT scales the WORLD clock, so the rain slows down with everything else.
    fx.update(dtSim * (1 - 0.72 * s.timeCut), {
      cam: camera.position,
      sprayFrom: s.speed > 7 ? [sprayAnchor] : [],
      wetness: Math.max(w.wetness, s.wetness),
      speed: s.speed,
      // 'salt' from surfaceOverride means a salted/flooded road, not a loose one — dust only
      // comes off dirt, sand and rock.
      loose: s.surface.kind === 'dirt' || s.surface.kind === 'sand' || s.surface.kind === 'rock',
    });
    lights.update(s.x, s.z, Math.sin(s.yaw), Math.cos(s.yaw), dt);

    lodAcc += dt;
    if (lodAcc > 0.25) {
      lodAcc = 0;
      // Detail Distance: lodBias 1.5 (Low) culls at ~1 400 m, -0.4 (Ultra) at ~2 200 m
      drawn = cityView.cull(camera.position.x, camera.position.z, 2000 - renderer.preset.lodBias * 520);
    }
    applyTimeOfDay(rig, app.timeOfDay, w);
    renderer.setGrade({
      wetness: Math.max(w.wetness, s.wetness),
      speedNorm: Math.min(1, s.speed / (spec.proto!.vmax * 1.13)),
      timeCut: s.timeCut,
      weatherDim: w.dim,
      weatherWhite: w.white,
    });
    for (const r of field) r.view.update(r.sim.s, dt);

    if (renderer.render()) {
      const st = renderer.stats();
      diag.tick(st.calls, st.tris);
    } else if (!gpuWarned) {
      gpuWarned = true;
      diag.warn('The GPU backend has not finished initialising, so nothing was drawn.');
    }

    hudAcc += dt;
    if (hudAcc > 1 / 24) {                    // HUD at 24 Hz: readable, and it cannot cost frames
      hudAcc = 0;
      const pb = records.bestOf(carId);
      hud.update({
        kmh: s.kmh, rpm: s.rpm, redline: spec.power.rpmRedline, gear: s.gear,
        nitrous: s.nitrous, timeCut: s.timeCut, timeCutCharge: s.timeCutCharge,
        drift: s.drift, slip: Math.abs(s.slipR), offTrack: prog.dist > track.width / 2 + 2.6,
        // live gap to the record — the number that decides whether this lap is worth finishing
        toPb: pb && lapStart > 0 ? now / 1000 - lapStart - pb.ms / 1000 : null,
        lap: me.best ?? 0, lapProgress: prog.t, fps: app.fps.v,
        camera: camRig.view, car: spec.name, weather: app.weather,
        position: { p: pos, n: race.entries.length },
        gapTo: race.gapTo('player', track.length),
        lapNumber: Math.min(race.laps, me.lap + 1), totalLaps, lapTime: me.lapTime,
        lights: race.lights, phase: race.phase, contact: contact > 0,
        results: race.phase === 'finished' ? results(race, track.length) : null,
        pad: input.padConnected, padName: input.padName, backend: renderer.stats().backend,
        tris: renderer.stats().tris, calls: renderer.stats().calls, drawn,
      });
    }
  };

  hud.onSelectWeather((w) => {
    app.weather = w;
    fx.setWeather(w, renderer.preset.particleBudget);
  });
  hud.onSelectCar((id) => { location.search = `?car=${id}&q=${tier}`; });
  hud.onQuality((q) => {
    renderer.setQuality(q, QualityPresets[q]);
    hud.syncSettings(renderer.preset);      // the rows must show what the tier actually set
    // Both budget rows re-apply against the tier the player just picked.
    fx.setBudget(renderer.preset.particleBudget);
    lights.setCount(renderer.preset.maxDynamicLights);
  });
  hud.onTimeOfDay((v) => { app.timeOfDay = v; });
  window.addEventListener('keydown', (e) => { if (e.code === 'Backquote') devEdge = true; });
  // Tab collapses the settings rail. It must NOT be swallowed while a form control has focus —
  // keyboard users tab between the selects, and hijacking that would make the rail unreachable.
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Tab') return;
    const tag = (e.target as HTMLElement | null)?.tagName ?? '';
    if (tag === 'SELECT' || tag === 'INPUT' || tag === 'BUTTON' || tag === 'TEXTAREA') return;
    e.preventDefault();
    hud.toggleRail();
  });

  // THE LOOP. requestAnimationFrame is one-shot by design: calling it once, as this used to,
  // renders a single frame and stops — which on the browser looked like a black screen with a
  // live HUD, because the HUD had been written once and nothing ever moved again. It has to
  // re-arm itself every frame, and a frame that throws must stop the reschedule rather than
  // storm the console at 60 Hz.
  const run = (now: number) => {
    try {
      frame(now);
    } catch (err) {
      diag.fatal(err);
      return;
    }
    requestAnimationFrame(run);
  };
  requestAnimationFrame(run);
}

function followShadow(rig: { moon: import('three/webgpu').DirectionalLight }, s: CarState) {
  // the shadow frustum must travel with the car or the shadow map runs out of world
  rig.moon.target.position.set(s.x, s.y, s.z);
  rig.moon.position.set(s.x - 60, s.y + 100, s.z + 40);
  rig.moon.target.updateMatrixWorld();
}

/**
 * Time of day on a night map: instead of a sun, we move the moon's colour and intensity and
 * lift the sky toward dawn. 0 = deep night, 1 = pre-dawn blue. RESEARCH.md §2 took this
 * progression straight from Underground 2's dusk→pre-dawn arc.
 */
function applyTimeOfDay(rig: { moon: import('three/webgpu').DirectionalLight; ambient: import('three/webgpu').HemisphereLight }, tod: number, w: typeof WEATHER[WeatherId]) {
  const k = MathUtils.clamp(tod, 0, 1);
  rig.moon.intensity = 0.16 + k * 0.85;
  rig.moon.color.setRGB(
    MathUtils.lerp(0.42, 0.78, k) * w.lightMul,
    MathUtils.lerp(0.52, 0.82, k) * w.lightMul,
    MathUtils.lerp(0.72, 0.98, k) * w.lightMul,
  );
  rig.ambient.intensity = 0.24 + k * 0.6;
}

/** instanced emissive pylons along the barrier line — cheap, and the single best speed cue */
function addRoadsideNeon(scene: Scene, track: TestTrack): NeonAnchor[] {
  const geo = new BoxGeometry(0.22, 2.6, 0.22);
  // the palette below is design-space sRGB, so it goes through srgbTriplet — the material default
  // here used to be a raw triplet, i.e. a cyan at 2x its intended brightness
  const mat = new MeshStandardMaterial({ color: 0x05070d, emissive: srgbTriplet([0.05, 0.6, 1.0]), emissiveIntensity: 4.2 });
  const count = Math.floor(track.pts.length / 6) * 2;
  const mesh = new InstancedMesh(geo, mat, count);
  mesh.name = 'neonPylons';
  const t = new Object3D();
  let i = 0;
  const palette: Array<[number, number, number]> = [[0.05, 0.6, 1.0], [1.0, 0.08, 0.42], [0.62, 0.05, 1.0], [0.02, 0.9, 0.7]];
  const anchors: NeonAnchor[] = [];
  for (let k = 0; k < track.pts.length; k += 6) {
    const p = track.pts[k];
    for (const side of [1, -1]) {
      if (i >= count) break;
      const off = track.width / 2 + 4.4;
      t.position.set(p.x + p.nx * off * side, p.y + 1.3, p.z + p.nz * off * side);
      t.rotation.set(0, Math.atan2(p.dirX, p.dirZ), 0);
      t.updateMatrix();
      mesh.setMatrixAt(i, t.matrix);
      const c = palette[(Math.floor(k / 6) + (side > 0 ? 0 : 2)) % palette.length];
      mesh.setColorAt(i, srgbTriplet(c));
      anchors.push({ x: t.position.x, z: t.position.z, r: c[0], g: c[1], b: c[2] });
      i++;
    }
  }
  mesh.count = i;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
  return anchors;
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('status');
  if (el) el.textContent = `Failed to start: ${String(err)}`;
  // Same visible surface as a frame failure: an init error must not be console-only.
  diagRef?.fatal(err);
});
