/**
 * MIDNIGHT CIRCUIT — WebGPU night renderer.
 *
 * APIs verified against the installed three r188 (not from memory):
 *   • `new THREE.RenderPipeline( renderer )` + `pipeline.outputNode` + `pipeline.render()`.
 *     The WebGL-era EffectComposer/Pass stack does not exist on this backend.
 *   • `pass( scene, camera )` → PassNode with `.getTextureNode( name )`, `.getViewZNode()`,
 *     `.setMRT( mrt( { ... } ) )`. MRT gives us emissive (selective bloom) and velocity
 *     (per-object motion blur) out of a single scene render.
 *   • Post nodes are ADDONS, not core TSL exports: 'three/addons/tsl/display/{BloomNode,
 *     MotionBlur,SSRNode,ChromaticAberrationNode}.js'. Verified by enumerating the installed
 *     package — `bloom`/`dof`/`motionBlur` are NOT on `three/tsl`.
 *   • `Fn()` bodies receive a destructured args tuple.
 *
 * The Carbon look (RESEARCH.md §1) is built in priority order: a near-black sky so emissive
 * neon reads as light; wet reflective asphalt; bloom restricted to the emissive layer;
 * velocity motion blur; then a cool-shadow / warm-highlight grade.
 */

import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import {
  Fn, float, int, vec2, vec3, vec4, uniform, time,
  screenUV, mrt, output, emissive, pass,
  velocity as velocityNode, velocityViewZ, normalView,
  renderOutput, toneMappingExposure, acesFilmicToneMapping,
  smoothstep, mix, clamp as tslClamp, length, dot,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { motionBlur } from 'three/addons/tsl/display/MotionBlur.js';
import { chromaticAberration } from 'three/addons/tsl/display/ChromaticAberrationNode.js';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { QualityPresets, sanitize } from './quality.ts';
import type { QualityPreset, QualityTier } from './quality.ts';

export type { QualityPreset, QualityTier };
export { QualityPresets };

/** Live grade controls. Plain numbers on the CPU side, TSL uniforms on the GPU side. */
export interface GradeControls {
  /** 0..1 how wet the world is */
  wetness: number;
  /** 0..1 normalised speed, drives the radial blur and tunnel vignette */
  speedNorm: number;
  /** 0..1 TIME CUT slow-motion blend */
  timeCut: number;
  /** 0..1 storm darkening */
  weatherDim: number;
  /** 0..1 blizzard wash toward white */
  weatherWhite: number;
}

export interface NightRenderer {
  renderer: THREE.WebGPURenderer;
  camera: THREE.PerspectiveCamera;
  pipeline: THREE.RenderPipeline;
  setQuality(tier: QualityTier, preset?: QualityPreset): void;
  /** Preset currently in force (read by asset loading). */
  readonly preset: QualityPreset;
  /** Weather hook: author this weather's fog density; Volumetric Fog scales it. */
  setFogDensity(d: number): void;
  setFogColor(hex: number): void;
  setGrade(c: GradeControls): void;
  resize(w: number, h: number): void;
  /** resolves when the GPU backend is ready — three refuses to render before this */
  ready: Promise<void>;
  /** false while the backend is still coming up, so the caller can say so instead of drawing */
  render(): boolean;
  /** called if the post chain fails on this driver and the renderer falls back to plain output */
  onDegrade(cb: (reason: string) => void): void;
  /** true once the post chain has been dropped — the picture is then NOT the graded one */
  readonly degraded: boolean;
  dispose(): void;
  stats(): { calls: number; tris: number; backend: string };
  /** why the post chain was dropped, if it was */
  readonly degradeReason: string;
}

/** hash-based value noise; cheap, backend-stable, no texture fetch needed for grain */
const grainNoise = Fn(([uv]: [Node<'vec2'>]) => {
  const p = uv.mul(vec2(123.34, 456.21));
  const s = p.x.add(p.y.mul(0.7)).add(p.x.mul(p.y).mul(3.24));
  return s.sin().mul(43758.5453).fract();
}, 'uv');

/**
 * The final grade, applied AFTER tone mapping — we take over outputColorTransform, because
 * the filmic curve has to be the last thing that touches luminance or neon clips wrongly.
 */
const grade = Fn(([color, uWet, uSpeed, uCut, uDim, uWhite, uVig, uGrain, uVol, uLd]: [
  Node<'vec4'>, Node<'float'>, Node<'float'>, Node<'float'>, Node<'float'>, Node<'float'>, Node<'float'>, Node<'float'>,
  Node<'float'>, Node<'float'>,
]) => {
  const uv = screenUV;
  const centred = uv.sub(vec2(0.5, 0.5));
  const r = length(centred.mul(vec2(1.6, 1.0)));

  const luma = dot(color.xyz, vec3(0.2126, 0.7152, 0.0722));

  // split-tone grade: cool and crush the shadows, warm the highlights
  const rgb = color.xyz.mul(mix(vec3(0.66, 0.8, 1.22), vec3(1.1, 0.99, 0.88), smoothstep(0, 0.85, luma)));

  // weather: storm pulls the frame down, blizzard washes it toward blue-white
  const dimmed = rgb.mul(tslClamp(float(1).sub(uDim.mul(0.55)), 0.2, 1.4));
  const washed = mix(dimmed, vec3(0.82, 0.87, 0.95), uWhite.mul(0.42));

  // wet sheen lifts the mid-greys so the road reads as water rather than dust
  const sheen = uWet.mul(smoothstep(0.03, 0.55, luma)).mul(0.16);
  let outv = washed.add(vec3(sheen.mul(0.8), sheen, sheen.mul(1.25)));

  // TIME CUT desaturates toward cyan and closes the vignette, so the ability is legible
  // with the sound off. Slow-mo is a decision moment and should feel like one.
  outv = mix(outv, mix(vec3(luma), vec3(0.55, 0.85, 1), 0.65), uCut.mul(0.55));

  // "Volumetric fog": light pollution accumulating along the view ray, taken from the pass's
  // linear depth so it occludes behind geometry. Distance-based approximation — Three's FogNode
  // is analytic exponential fog, not a ray-marched volume (RESEARCH.md §4).
  const haze = smoothstep(8, 180, uLd).mul(uVol);
  outv = outv.add(vec3(0.028, 0.040, 0.068).mul(haze));

  // vignette, tightened by speed: the tunnel closes in as you go faster
  const vig = float(1).sub(r.mul(r).mul(uVig.add(uSpeed.mul(0.5))).mul(1.1));
  outv = outv.mul(tslClamp(vig, 0, 1));

  const g = grainNoise(uv.add(float(time).mul(0.0007))).sub(0.5).mul(uGrain);
  outv = outv.add(vec3(g, g, g));

  return vec4(tslClamp(outv, vec3(0, 0, 0), vec3(1, 1, 1)), 1);
}, 'color, uWet, uSpeed, uCut, uDim, uWhite, uVig, uGrain, uVol, uLd');

export function createNightRenderer(
  canvas: HTMLCanvasElement,
  tier: QualityTier,
  scene: THREE.Scene,
): NightRenderer {
  const boot = sanitize(QualityPresets[tier]);
  // Sample count is fixed when the WebGPU render target is created, and that backend supports
  // only 4 — which is why the MSAA row is labelled "applies at startup".
  const samples = boot.msaa > 0 ? 4 : 0;
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: samples > 0, samples, alpha: false });

  // The backend initialises asynchronously. three refuses to draw before it is done
  // ("THREE.Renderer: .render() called before the backend is initialized"), and the refusal
  // comes out of RenderPipeline.render() → QuadMesh.render(), i.e. deep inside the post chain,
  // so the loop must not start until `ready` resolves.
  let initialised = false;
  let degraded = false;
  let degradeReason = '';
  let degradeCb: ((reason: string) => void) | null = null;
  const ready = renderer.init().then(() => { initialised = true; });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  // The grade applies ACES itself (it has to: the filmic curve must be the last thing that
// touches luminance, before the vignette and grain). RenderOutputNode inherits the tone mapping
// from the renderer context — three's RenderOutputNode.setup() falls back to
// `context.toneMapping` — so leaving ACESFilmic here tone-maps the frame a SECOND time inside
// renderOutput(). On a night scene that double curve is what turns the picture black.
// NoToneMapping here leaves renderOutput() doing exactly one thing: the linear -> sRGB encode.
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.25, 3200);

  // Fog the world was authored with; weather scales it and the Volumetric Fog row scales that.
  let fogAuthored = scene.fog instanceof THREE.FogExp2 ? scene.fog.density : 0.0021;
  let current = boot;

  // grade uniforms — one upload per frame from setGrade()
  const uWet = uniform(0.55);
  const uSpeed = uniform(0);
  const uCut = uniform(0);
  const uDim = uniform(0);
  const uWhite = uniform(0);
  const uVig = uniform(0.5);
  const uGrain = uniform(0.05);
  const uBloom = uniform(0.8);
  const uVol = uniform(0.7);

  // ── MRT: one scene render, several buffers. `emissive` gates bloom to the neon layer so a
  // headlight glows and a bright grey wall does not; `velocity` gives per-object motion blur;
  // `normal` feeds SSR. Paying for normal/depth only when the tier asks is the whole point
  // of having a Low tier that runs on an iGPU.
  const scenePass = pass(scene, camera);
  const mrtBuffers = (p: QualityPreset) => {
    const map: Record<string, unknown> = {
      output,
      emissive,
      velocity: vec3(velocityNode, velocityViewZ),
    };
    if (p.ssr) map.normal = normalView;
    scenePass.setMRT(mrt(map as never));
  };

  const pipeline = new THREE.RenderPipeline(renderer);
  // Documented contract (RenderPipeline#outputColorTransform): when this is false the app owns
  // the output transformation via RenderOutputNode, which is what `renderOutput()` below is.
  pipeline.outputColorTransform = false;

  function assemble(p: QualityPreset) {
    mrtBuffers(p);
    const color = scenePass.getTextureNode('output');

    // 1. velocity motion blur — the speed cue that survives a locked camera
    let node: Node<'vec4'> = p.motionBlur
      ? motionBlur(color, scenePass.getTextureNode('velocity').xy, int(p.motionSamples))
      : color;

    // 2. screen-space reflections: neon and headlamps in the wet asphalt. r188's ssr() outputs
    // reflected radiance PREMULTIPLIED by its coverage (coverage in alpha), so it is added
    // over the beauty pass rather than replacing it — and the wetness uniform is what makes
    // a dry road stop mirroring. `stochastic: false` picks the first-generation mirror trace
    // plus blur, which needs no downstream denoiser and therefore holds a frame budget;
    // stochastic GGX is left for Photo Mode. Approximation, labelled in RESEARCH.md §4.
    if (p.ssr) {
      const reflection = ssr(node, scenePass.getTextureNode('depth'), scenePass.getTextureNode('normal').xyz, {
        camera,
        stochastic: p.pathTracing,
        reflectNonMetals: true,
        binaryRefine: true,
      });
      node = node.add(reflection.mul(uWet));
    }

    // 3. selective bloom off the emissive MRT channel
    if (p.bloom) node = node.add(bloom(scenePass.getTextureNode('emissive'), uBloom, 0.62, p.bloomThreshold));

    // 4. filmic, then the grade, then lens artefacts on the finished image
    // NOTE the r188 signature is toneMapping(mapping, exposure, color) — not (color, mapping).
    // acesFilmicToneMapping(color, exposure) is the clearer form and returns vec3, so the
    // grade and the lens pass re-wrap it as vec4.
    // @types/three declares this as returning an untyped Node; its real output is vec3, so the
    // cast belongs here at the boundary rather than loosening the whole node graph.
    const mapped = acesFilmicToneMapping(node, toneMappingExposure) as Node<'vec3'>;
    const graded = grade(
      vec4(mapped, 1), uWet, uSpeed, uCut, uDim, uWhite, uVig, uGrain,
      uVol, scenePass.getLinearDepthNode(),
    );
    const finalv = p.chromatic > 0
      ? chromaticAberration(graded, float(p.chromatic), vec2(0.5, 0.5), float(1.1))
      : graded;

    pipeline.outputNode = renderOutput(finalv);
    pipeline.needsUpdate = true;
  }

  /** Drop every post-processing node and render the scene straight to the canvas. */
  function stripPostChain() {
    scenePass.setMRT(mrt({ output } as never));   // key must stay 'output' for getTextureNode
    pipeline.outputNode = renderOutput(scenePass.getTextureNode('output'));
    pipeline.needsUpdate = true;
  }

  function applyQuality(t: QualityTier, override?: QualityPreset) {
    const p = override ?? QualityPresets[t];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * Math.min(p.renderScale, 1));
    renderer.toneMappingExposure = p.exposure;
    renderer.shadowMap.enabled = p.shadows;
    uGrain.value = p.grain;
    uVig.value = p.vignette;
    uBloom.value = p.bloomStrength;
    uVol.value = p.volumetrics * 0.8;
    if (scene.fog instanceof THREE.FogExp2) scene.fog.density = fogAuthored * p.volumetrics;
    current = p;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!(m as unknown as { isMesh?: boolean }).isMesh) return;
      m.castShadow = p.shadows;
      m.receiveShadow = p.shadows;
      // NOTE: Material.anisotropy is the anisotropic *BRDF* lobe and has nothing to do with
      // texture filtering — setting it here would have changed the shading instead. Texture
      // anisotropy is applied at load time via `night.preset.anisotropy`. See carModel.loadCar.
      void p;
    });
    assemble(p);
  }

  applyQuality(tier);

  return {
    renderer, camera, pipeline, ready,
    /** The preset in force — asset loading reads anisotropy and lodBias from here. */
    get preset() { return current; },
    /** Weather hook: author this weather's fog density; the Volumetric Fog row scales it. */
    setFogDensity(d: number) {
      fogAuthored = Math.max(0, d);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.density = fogAuthored * current.volumetrics;
      }
    },
    setFogColor(hex: number) {
      if (scene.fog instanceof THREE.FogExp2) scene.fog.color.setHex(hex);
    },
    setQuality: applyQuality,
    setGrade(c) {
      uWet.value = c.wetness;
      uSpeed.value = c.speedNorm;
      uCut.value = c.timeCut;
      uDim.value = c.weatherDim;
      uWhite.value = c.weatherWhite;
    },
    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    },
    render() {
      if (!initialised) return false;
      if (degraded) { pipeline.render(); return true; }
      try {
        pipeline.render();
      } catch (err) {
        // A post-processing node that a given driver rejects must not cost the player the whole
        // game: strip the chain down to the scene and keep driving, and say so out loud.
        degraded = true;
        degradeReason = err instanceof Error ? err.message : String(err);
        stripPostChain();
        pipeline.render();
        degradeCb?.(degradeReason);
      }
      return true;
    },
    onDegrade(cb) { degradeCb = cb; },
    get degraded() { return degraded; },
    get degradeReason() { return degradeReason; },
    dispose() { pipeline.dispose(); renderer.dispose(); },
    stats() {
      return {
        calls: renderer.info.render.calls,
        tris: renderer.info.render.triangles,
        backend: (renderer.backend as unknown as { constructor?: { name?: string } })?.constructor?.name ?? 'WebGPU',
      };
    },
  };
}

/**
 * Night lighting rig: cold moon key + low blue ambient, and nothing else. Everything else on
 * screen must be emissive geometry — that is what makes a night city look lit rather than
 * merely dark.
 */
export function buildNightRig(scene: THREE.Scene, preset: QualityPreset) {
  const ambient = new THREE.HemisphereLight(0x1b2a44, 0x05070c, 0.55);
  scene.add(ambient);

  const moon = new THREE.DirectionalLight(0x8fa8cf, 0.6);
  moon.position.set(-70, 110, 50);
  moon.castShadow = preset.shadows;
  moon.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
  moon.shadow.camera.near = 1;
  moon.shadow.camera.far = 420;
  const sc = moon.shadow.camera as unknown as Record<string, number>;
  sc.left = -80; sc.right = 80; sc.top = 80; sc.bottom = -80;
  moon.shadow.bias = -0.0009;
  moon.shadow.normalBias = 0.035;
  scene.add(moon);

  scene.background = new THREE.Color(0x03050a);
  scene.fog = new THREE.FogExp2(0x070b14, 0.004);
  return { ambient, moon, target: moon.target };
}
