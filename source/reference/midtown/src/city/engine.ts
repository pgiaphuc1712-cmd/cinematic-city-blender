import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Builder } from "./builder";
import { context } from "./context";
import { streetGlow } from "./glow";
import { ground } from "./ground";
import { rightBlocks, tower } from "./hero";
import { birds, crowd, fanBlades, steam, traffic } from "./life";
import { makeMaterials } from "./materials";
import { north } from "./north";
import { Post } from "./post";
import { Props } from "./props";

export type Mode = "film" | "street" | "roofs" | "plan" | "free";
export type Look = "morning" | "golden" | "night";
export type Quality = "ultra" | "high" | "fast";
export type Stats = { tris: number; people: number; cars: number };

export const DURATION = 10;

const LOOKS = {
  morning: {
    sunDir: [-0.479, 0.751, 0.454], sun: 0xffdbb0, sunI: 7.2, sky: 0xc3d4ec, gnd: 0xa89178, hemi: 1.75, env: 1.0,
    fogSun: [1.9, 1.6, 1.25], fogAmb: [0.5, 0.54, 0.6], density: 0.0026, exposure: 1.22, bloom: 0.09, night: 0, sat: 0.98,
    zenith: 0x6f95c9, horizon: 0xe9dcc8,
  },
  golden: {
    sunDir: [-0.42, 0.84, 0.34], sun: 0xffb871, sunI: 8.5, sky: 0xa9bdec, gnd: 0xa87658, hemi: 1.9, env: 1.15,
    fogSun: [2.1, 1.15, 0.52], fogAmb: [0.28, 0.24, 0.34], density: 0.0026, exposure: 1.35, bloom: 0.15, night: 0.18, sat: 1.08,
    zenith: 0x5a6fae, horizon: 0xffb06a,
  },
  night: {
    sunDir: [-0.5, 0.35, 0.79], sun: 0x8fa9e0, sunI: 1.3, sky: 0x5f7cc4, gnd: 0xb87a48, hemi: 2.0, env: 0.9,
    fogSun: [0.06, 0.08, 0.16], fogAmb: [0.07, 0.055, 0.08], density: 0.0014, exposure: 1.4, bloom: 0.42, night: 1, sat: 1.08,
    zenith: 0x0d1632, horizon: 0x6a4a66,
  },
};

/** camera solved from the reference footage: three keyframes, quadratic through them */
const KEYS = [
  { t: 1, p: [-1.72, -215.97, 196.38], e: [50.41, 0.99, 1.96] },
  { t: 4, p: [-1.8, -192.46, 196.35], e: [45.68, 1.05, 1.96] },
  { t: 7.2, p: [-1.89, -166.89, 196.32], e: [40.53, 1.13, 1.94] },
];
const LENS_TAN = 18 / 31.881; // half horizontal field of view

function filmPose(time: number, cam: THREE.PerspectiveCamera) {
  const tr = 1 + 6 * (time / DURATION);
  const w = KEYS.map((k, i) => KEYS.reduce((a, o, j) => (i === j ? a : (a * (tr - o.t)) / (k.t - o.t)), 1));
  const mix = (f: (k: (typeof KEYS)[0]) => number) => KEYS.reduce((a, k, i) => a + f(k) * w[i], 0);
  const q = time;
  cam.position.set(
    mix((k) => k.p[0]) + 0.1 * Math.sin(q * 0.9 + 0.4),
    mix((k) => k.p[1]),
    mix((k) => k.p[2]) + 0.08 * Math.sin(q * 0.7 + 1.1)
  );
  const d = Math.PI / 180;
  cam.rotation.set(
    (mix((k) => k.e[0]) + 0.03 * Math.sin(q * 1.1)) * d,
    (mix((k) => k.e[1]) + 0.035 * Math.sin(q * 0.8 + 2)) * d,
    mix((k) => k.e[2]) * d,
    "ZYX"
  );
}

export async function createEngine(host: HTMLElement, onProgress: (p: number, label: string) => void) {
  const step = async (p: number, label: string) => {
    onProgress(p, label);
    await new Promise((r) => setTimeout(r, 30));
  };
  await step(0.05, "Starting renderer");
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  host.appendChild(renderer.domElement);
  renderer.domElement.style.display = "block";

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(27, 2.388, 2, 4000);
  camera.up.set(0, 0, 1);

  await step(0.1, "Painting brick, asphalt and billboards");
  const { mats, signs, facadeTex } = makeMaterials();
  const b = new Builder();
  const props = new Props(b);
  const flush = (label: string) => {
    const out = b.meshes(mats, ["lit", "lamp", "glass", "winWarm", "winCool"]);
    out.meshes.forEach((m) => {
      m.name = label + ":" + m.name;
      scene.add(m);
    });
  };
  await step(0.2, "Casting concrete fins on the slab tower");
  tower(b, props);
  flush("tower");
  await step(0.34, "Laying brick and raising water tanks");
  rightBlocks(b, props);
  flush("right");
  await step(0.5, "Switching on the billboards");
  north(b, props);
  flush("north");
  await step(0.64, "Paving streets and planting trees");
  ground(b, props);
  flush("ground");
  await step(0.76, "Raising the rest of Manhattan");
  const ctx = context(facadeTex);
  scene.add(ctx.group);

  await step(0.86, "Waking up traffic and crowds");
  const sunVec = new THREE.Vector3();
  const sunDir = new THREE.Vector3(...(LOOKS.morning.sunDir as [number, number, number])).normalize();
  const fall = sunDir.clone().multiplyScalar(-1);
  const cars = traffic(scene, fall);
  const people = crowd(scene, fall);
  const gulls = birds(scene);
  const fans = fanBlades(scene, props.fans);
  const smoke = steam(scene, props.steam);

  const glow = streetGlow();
  scene.add(glow);

  // ---------------- lights, sky, reflections
  const sun = new THREE.DirectionalLight(0xffffff, 5);
  sun.castShadow = true;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.12;
  const sc = sun.shadow.camera;
  sc.left = -270;
  sc.right = 270;
  sc.bottom = -270;
  sc.top = 270;
  sc.near = 10;
  sc.far = 1200;
  sun.target.position.set(-5, 0, 40);
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight();
  hemi.position.set(0, 0, 1);
  scene.add(hemi);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uZ: { value: new THREE.Color() }, uH: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() } },
    vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vD; uniform vec3 uZ,uH,uSun,uSunCol;
void main(){ vec3 d=normalize(vD); vec3 c=mix(uH,uZ,pow(clamp(d.z,0.,1.),.5)); c=mix(c,uH*.35,smoothstep(0.,-.25,d.z));
float s=max(dot(d,uSun),0.); c+=uSunCol*(pow(s,900.)*14.+pow(s,8.)*.35); gl_FragColor=vec4(c,1.); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 32, 16), skyMat);
  scene.add(sky);

  // reflection environment: sky plus a ring of neighbouring towers, so glass has something to mirror
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat);
  envScene.add(envSky);
  const towerMat = new THREE.MeshBasicMaterial();
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + Math.sin(i * 7) * 0.06;
    const h = 60 + ((i * 97) % 230);
    const box = new THREE.Mesh(new THREE.BoxGeometry(26 + ((i * 31) % 34), 30, h), towerMat);
    box.position.set(Math.cos(a) * 240, Math.sin(a) * 240, h / 2 - 110);
    box.rotation.z = a + Math.PI / 2;
    envScene.add(box);
  }
  let envRT: THREE.WebGLRenderTarget | null = null;

  const post = new Post(renderer);
  let look: Look = "morning";
  let quality: Quality = "high";

  function applyLook(name: Look) {
    look = name;
    const L = LOOKS[name];
    sunVec.set(L.sunDir[0], L.sunDir[1], L.sunDir[2]).normalize();
    sun.position.copy(sun.target.position).addScaledVector(sunVec, 600);
    sun.color.set(L.sun);
    sun.intensity = L.sunI;
    hemi.color.set(L.sky);
    hemi.groundColor.set(L.gnd);
    hemi.intensity = L.hemi;
    skyMat.uniforms.uZ.value.set(L.zenith);
    skyMat.uniforms.uH.value.set(L.horizon);
    skyMat.uniforms.uSun.value.copy(sunVec);
    skyMat.uniforms.uSunCol.value.set(L.sun).multiplyScalar(name === "night" ? 0.25 : 1);
    towerMat.color.set(L.horizon).multiplyScalar(0.16);
    envRT?.dispose();
    envRT = pmrem.fromScene(envScene, 0.02, 1, 2000);
    scene.environment = envRT.texture;
    scene.environmentIntensity = L.env;
    const v = post.mat.vol.uniforms;
    v.uSunDir.value.copy(sunVec);
    v.uSunCol.value.setRGB(...(L.fogSun as [number, number, number]));
    v.uAmbCol.value.setRGB(...(L.fogAmb as [number, number, number]));
    v.uDensity.value = L.density;
    const f = post.mat.final.uniforms;
    f.uExposure.value = L.exposure;
    f.uBloom.value = L.bloom;
    f.uSat.value = L.sat;
    const n = L.night;
    (mats.lit as THREE.MeshBasicMaterial).color.setScalar(0.55 + n * 2.6);
    (mats.lamp as THREE.MeshBasicMaterial).color.setScalar(0.6 + n * 5);
    for (const [k, m] of Object.entries(mats)) if (k.startsWith("s") && m instanceof THREE.MeshBasicMaterial) m.color.setScalar(0.92 + n * 0.42);
    const dusk = Math.max(0, n - 0.1);
    ctx.mats.forEach((m) => (m.emissiveIntensity = dusk * 1.25));
    (mats.winWarm as THREE.MeshStandardMaterial).emissiveIntensity = dusk * 1.5;
    (mats.winCool as THREE.MeshStandardMaterial).emissiveIntensity = dusk * 1.0;
    glow.material.opacity = n < 0.5 ? n * 0.3 : 1;
    glow.visible = n > 0;
    cars.night(n);
    smoke.mat.uniforms.uLight.value.set(L.sun).lerp(new THREE.Color(1, 1, 1), 0.6).multiplyScalar(name === "night" ? 0.25 : 1.7);
    renderer.shadowMap.needsUpdate = true;
  }

  // ---------------- camera modes
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enabled = false;
  controls.enableDamping = true;
  controls.minDistance = 12;
  controls.maxDistance = 900;
  controls.maxPolarAngle = Math.PI * 0.495;
  let mode: Mode = "film";
  let fovTan = LENS_TAN;
  const VIEWS = {
    street: { p: [-22, -104, 38], t: [-6, 10, 8], tan: 0.62 },
    roofs: { p: [-12, -178, 152], t: [40, -100, 98], tan: 0.52 },
    plan: { p: [-4, -75, 520], t: [-4, -55, 0], tan: 0.45 },
    free: { p: [210, -300, 250], t: [-5, -20, 40], tan: 0.55 },
  } as const;

  function setProjection() {
    const a = camera.aspect;
    // keep the film's horizontal framing on wide screens; on tall screens keep enough height instead
    const t = fovTan / Math.max(a, 1.5);
    camera.fov = (Math.atan(t) * 360) / Math.PI;
    camera.updateProjectionMatrix();
  }

  function setMode(m: Mode) {
    mode = m;
    controls.enabled = m !== "film";
    if (m === "film") {
      fovTan = LENS_TAN;
    } else {
      const v = VIEWS[m];
      camera.position.set(...(v.p as unknown as [number, number, number]));
      controls.target.set(...(v.t as unknown as [number, number, number]));
      fovTan = v.tan;
      controls.autoRotate = false;
      controls.update();
    }
    setProjection();
  }

  function setQuality(q: Quality) {
    quality = q;
    const size = q === "ultra" ? 8192 : q === "high" ? 4096 : 2048;
    const s = Math.min(size, renderer.capabilities.maxTextureSize);
    if (sun.shadow.mapSize.x !== s) {
      sun.shadow.mapSize.set(s, s);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    post.samples = q === "fast" ? 0 : 4;
    post.mat.vol.uniforms.uSteps.value = q === "ultra" ? 56 : q === "high" ? 36 : 22;
    renderer.shadowMap.needsUpdate = true;
    resize();
  }

  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    const dpr = window.devicePixelRatio || 1;
    let ratio = quality === "ultra" ? Math.max(dpr, 1.5) : quality === "high" ? Math.min(dpr, 1.5) : Math.min(dpr, 1) * 0.75;
    const budget = quality === "ultra" ? 8.3e6 : quality === "high" ? 3.7e6 : 1.4e6;
    ratio = Math.min(ratio, Math.sqrt(budget / (w * h)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    post.setSize(size.x, size.y);
    camera.aspect = w / h;
    setProjection();
  }

  await step(0.93, "Baking the morning light");
  applyLook("morning");
  setQuality("high");
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  // ---------------- loop
  let playing = true;
  let filmTime = 0;
  let world = 0;
  let last = performance.now();
  let raf = 0;
  let onTick: (t: number) => void = () => {};
  // slow GPU guard: sample a few seconds, drop to the fast preset once if the frame rate is poor
  let auto = true, frames = 0, slowSum = 0;
  let onAuto: (q: Quality) => void = () => {};

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    if (auto && !document.hidden && ++frames > 20) {
      slowSum += Math.min(250, now - last);
      if (frames >= 80) {
        auto = false;
        if (slowSum / 60 > 42) {
          setQuality("fast");
          onAuto("fast");
        }
      }
    }
    last = now;
    if (playing) {
      world += dt;
      cars.update(dt);
      people.update(dt);
      gulls(dt);
      fans(dt);
      smoke.update(world);
      signs.update(world);
    }
    let fade = 1;
    if (mode === "film") {
      if (playing) filmTime = (filmTime + dt) % DURATION;
      filmPose(filmTime, camera);
      fade = Math.min(1, 0.15 + filmTime / 0.45, 0.15 + (DURATION - filmTime) / 0.45);
      if (!playing) fade = 1;
      onTick(filmTime);
    } else controls.update();
    camera.updateMatrixWorld();
    post.mat.final.uniforms.uTime.value = world;
    post.mat.final.uniforms.uFade.value = fade;
    post.render(scene, camera, sun);
  }

  await step(0.97, "First frame");
  gulls(0.1);
  fans(0.1);
  smoke.update(0);
  filmPose(filmTime, camera);
  renderer.compile(scene, camera);
  raf = requestAnimationFrame(frame);
  onProgress(1, "Ready");

  // count everything in the scene, instances included
  let total = 0;
  scene.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.isMesh || m === (sky as unknown)) return;
    const g = m.geometry;
    const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
    const inst = m.isInstancedMesh ? m.count : (g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry ? (g as THREE.InstancedBufferGeometry).instanceCount : 1;
    total += n * inst;
  });
  const stats: Stats = { tris: Math.round(total), people: people.count, cars: cars.count };

  return {
    stats,
    setMode,
    setLook: applyLook,
    setQuality(q: Quality) {
      auto = false;
      setQuality(q);
    },
    onAutoQuality(f: (q: Quality) => void) {
      onAuto = f;
    },
    get look() {
      return look;
    },
    setPlaying(v: boolean) {
      playing = v;
    },
    seek(t: number) {
      filmTime = Math.max(0, Math.min(DURATION - 0.001, t));
    },
    onTick(f: (t: number) => void) {
      onTick = f;
    },
    snapshot() {
      const a = document.createElement("a");
      a.download = "cinematic-city.png";
      a.href = renderer.domElement.toDataURL("image/png");
      a.click();
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      post.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export type Engine = Awaited<ReturnType<typeof createEngine>>;
