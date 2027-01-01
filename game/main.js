import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';

/* ============================================================
   CINEMATIC CITY — drivable version of the procedural Blender city.
   Map coordinates come from source/cinematic_city.blend (city.json):
   Blender (x east, y north) -> Three (x, z = -y), Y up.
   Avenue x[-16,14] y[-140,230]; cross1 y[-10.6,-0.6]; cross2 y[72,98].
   ============================================================ */
const B2T = (x, y) => [x, -y];                    // blender ground -> three (x,z)
const BOUNDS = { x: [-118, 58], z: [-228, 138] }; // three coords
function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rng = mulberry(20261231);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------------- renderer / scene ---------------- */
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.62;
renderer.domElement.classList.add('webgl');
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc9cfc9, 190, 920);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 4000);
camera.position.set(14, 8, 112);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

const sunDir = new THREE.Vector3(-0.62, 0.48, -0.42).normalize(); // matches hero sun (elev ~27°)
const sky = new Sky(); sky.scale.setScalar(3000);
Object.assign(sky.material.uniforms, {});
sky.material.uniforms.turbidity.value = 5.5;
sky.material.uniforms.rayleigh.value = 1.6;
sky.material.uniforms.mieCoefficient.value = 0.004;
sky.material.uniforms.mieDirectionalG.value = 0.85;
sky.material.uniforms.sunPosition.value.copy(sunDir);
scene.add(sky);

const sun = new THREE.DirectionalLight(0xffe2b0, 3.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -135; sun.shadow.camera.right = 135;
sun.shadow.camera.top = 135; sun.shadow.camera.bottom = -135;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 520;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
scene.add(sun); scene.add(sun.target);
scene.add(new THREE.HemisphereLight(0xbdd0e4, 0x8a7f6e, 0.55));

/* ---------------- canvas textures ---------------- */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function speckle(g, w, h, n, cols, aMax = 0.16) {
  for (let i = 0; i < n; i++) { g.fillStyle = cols[(rng() * cols.length) | 0]; g.globalAlpha = rng() * aMax; g.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 1 + rng() * 2); }
  g.globalAlpha = 1;
}
function facadeTex(base, win, opts = {}) {
  const { cols = 4, floors = 4, glass = false, panel = 'rgba(0,0,0,0.18)' } = opts;
  return canvasTex(256, 256, (g, w, h) => {
    if (glass) {
      const grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, '#46525c'); grad.addColorStop(1, '#262e35');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    } else { g.fillStyle = base; g.fillRect(0, 0, w, h); }
    speckle(g, w, h, 2600, ['#000000', '#ffffff', '#3a2c20'], glass ? 0.08 : 0.13);
    const cw = w / cols, fh = h / floors;
    for (let fy = 0; fy < floors; fy++) for (let fx = 0; fx < cols; fx++) {
      const x = fx * cw + cw * 0.22, y = fy * fh + fh * (glass ? 0.16 : 0.24), ww = cw * 0.56, hh = fh * (glass ? 0.68 : 0.52);
      const lit = rng() < 0.07;
      g.fillStyle = lit ? '#ffca7a' : win; g.globalAlpha = 0.82 + rng() * 0.18;
      g.fillRect(x, y, ww, hh);
      if (glass) { g.globalAlpha = 0.16 + rng() * 0.2; g.fillStyle = '#cfe4ee'; g.beginPath(); g.moveTo(x, y + hh); g.lineTo(x + ww * 0.55, y); g.lineTo(x + ww * 0.8, y); g.lineTo(x + ww * 0.25, y + hh); g.fill(); }
      g.globalAlpha = 1;
      g.fillStyle = panel; g.fillRect(fx * cw, fy * fh, 1.5, fh); g.fillRect(0, fy * fh, w, 1.5);
    }
    if (!glass) { g.fillStyle = panel; g.fillRect(0, h - 4, w, 4); }
  });
}
const facadeMats = [
  new THREE.MeshStandardMaterial({ map: facadeTex('#8a5a44', '#26303a'), roughness: 0.92, metalness: 0.02, envMapIntensity: 0.25 }),
  new THREE.MeshStandardMaterial({ map: facadeTex('#b3a284', '#2c3540'), roughness: 0.9, metalness: 0.02, envMapIntensity: 0.3 }),
  new THREE.MeshStandardMaterial({ map: facadeTex('', '#57687a', { cols: 6, floors: 6, glass: true }), roughness: 0.32, metalness: 0.55, envMapIntensity: 1.15 }),
  new THREE.MeshStandardMaterial({ map: facadeTex('#65503e', '#222a33'), roughness: 0.94, metalness: 0.02, envMapIntensity: 0.22 }),
];
const skylineMat = new THREE.MeshStandardMaterial({ map: facadeTex('', '#4b5966', { cols: 6, floors: 6, glass: true }), color: 0x8d979f, roughness: 0.7, metalness: 0.2, envMapIntensity: 0.5 });

function roadTexture() {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#383a3c'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 5200, ['#2c2e30', '#46484a', '#55524c'], 0.22);
    for (let i = 0; i < 26; i++) { g.fillStyle = '#2e3032'; g.globalAlpha = 0.12 + rng() * 0.16; g.beginPath(); g.ellipse(rng() * w, rng() * h, 8 + rng() * 42, 14 + rng() * 70, 0, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    g.fillStyle = '#d8d5cc'; g.fillRect(10, 0, 5, h); g.fillRect(w - 15, 0, 5, h);          // edges
    g.fillStyle = '#c9a227'; g.fillRect(w / 2 - 10, 0, 5, h); g.fillRect(w / 2 + 5, 0, 5, h); // double yellow
    g.fillStyle = '#ddd9ce';
    for (const x of [w * 0.27, w * 0.73]) { g.fillRect(x - 3, -60, 6, 190); g.fillRect(x - 3, 256, 6, 190); g.fillRect(x - 3, 512 - 60, 6, 190); }
  });
}
function zebraTexture() {
  const t = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(232,230,222,0.92)';
    for (let i = 0; i < 6; i++) g.fillRect(8 + i * 20, 6, 11, h - 12);
  });
  return t;
}
const texLoader = new THREE.TextureLoader();
function fileTex(path, rx = 1, ry = 1) {
  const t = texLoader.load(path); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t;
}

/* ---------------- city build ---------------- */
const colliders = [];   // {x0,x1,z0,z1} three coords
const trafficCars = [];
let cityData = null;

function scaleBoxUV(geo, w, d, h) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const face = (i / 4) | 0;
    let u = uv.getX(i), v = uv.getY(i);
    if (face <= 1) { u *= d / 12; v *= h / 12.8; }        // px / nx
    else if (face >= 4) { u *= w / 12; v *= h / 12.8; }   // pz / nz
    uv.setXY(i, u, v);
  }
  return geo;
}
function buildBuildings(list, withColliders = true) {
  const byVar = [[], [], [], []], roofs = [];
  for (const b of list) {
    const [cx, cz] = B2T(b.x, b.y);
    const g = scaleBoxUV(new THREE.BoxGeometry(b.w, b.h, b.d), b.w, b.d, b.h);
    g.translate(cx, b.h / 2, cz); byVar[b.var].push(g);
    const r = new THREE.BoxGeometry(b.w + 0.5, 0.35, b.d + 0.5);
    const ruv = r.attributes.uv;
    for (let i = 0; i < ruv.count; i++) ruv.setXY(i, ruv.getX(i) * b.w / 10, ruv.getY(i) * b.d / 10);
    r.translate(cx, b.h + 0.17, cz); roofs.push(r);
    if (withColliders) colliders.push({ x0: cx - b.w / 2, x1: cx + b.w / 2, z0: cz - b.d / 2, z1: cz + b.d / 2 });
  }
  const grp = new THREE.Group();
  byVar.forEach((geos, i) => {
    if (!geos.length) return;
    const m = new THREE.Mesh(mergeGeometries(geos), facadeMats[i]);
    m.castShadow = true; m.receiveShadow = true; grp.add(m);
  });
  const roofMesh = new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshStandardMaterial({ map: fileTex('tex/roof.jpg'), roughness: 0.96, metalness: 0.0, envMapIntensity: 0.2 }));
  roofMesh.castShadow = true; roofMesh.receiveShadow = true; grp.add(roofMesh);
  return grp;
}
function infillBuildings() {
  const list = []; const R = mulberry(777);
  const add = (x, y, w, d, h) => list.push({ x, y, w, d, h, var: (R() * 4) | 0 });
  const rows = (xs, ys, wob = 3) => { for (const x of xs) for (const y of ys) add(x + (R() - 0.5) * 4, y + (R() - 0.5) * wob, 24 + R() * 7, 24 + R() * 7, 26 + R() * R() * 75); };
  rows([-102, -70, -35], [118, 152, 186, 214]);      // west-north blocks
  rows([32, 68, 100], [118, 152, 186, 214]);         // east-north blocks
  rows([-85], [18, 48]); rows([-108], [33]);         // west-mid (behind low retail block)
  rows([82], [-75, -45, -15, 15, 45]);               // east-mid far side
  rows([88], [-128, -102]); rows([-110], [-122, -97, -72, -42]); // far south-east / west
  add(-30, -112, 24, 26, 26);                        // south-west infill
  return list;
}
function skylineRing() {
  const R = mulberry(4242); const geos = [];
  const tower = (x, z) => {
    const w = 22 + R() * 22, d = 22 + R() * 22, h = 55 + R() * R() * 165;
    const g = scaleBoxUV(new THREE.BoxGeometry(w, h, d), w, d, h); g.translate(x, h / 2, z); geos.push(g);
  };
  for (let z = -285; z < 190; z += 26 + R() * 14) { tower(-165 - R() * 55, z); tower(125 + R() * 70, z + 12); }
  for (let x = -190; x < 180; x += 26 + R() * 14) { tower(x, -285 - R() * 50); tower(x + 9, 185 + R() * 45); }
  const m = new THREE.Mesh(mergeGeometries(geos), skylineMat);
  scene.add(m);
}
function buildGround(data) {
  const grp = new THREE.Group();
  const base = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100),
    new THREE.MeshStandardMaterial({ map: fileTex('tex/asphalt.jpg', 110, 110), color: 0x8f8f8f, roughness: 1 }));
  base.rotation.x = -Math.PI / 2; base.position.set(-30, -0.03, -45); base.receiveShadow = true; grp.add(base);

  const roadTexNS = roadTexture();
  const roadTexEW = roadTexNS.clone(); roadTexEW.center.set(0.5, 0.5); roadTexEW.rotation = Math.PI / 2; roadTexEW.needsUpdate = true;
  const roadMatNS = new THREE.MeshStandardMaterial({ map: roadTexNS, roughness: 0.94, envMapIntensity: 0.25 });
  const roadMatEW = new THREE.MeshStandardMaterial({ map: roadTexEW, roughness: 0.94, envMapIntensity: 0.25 });
  const road = (w, l, cx, cz, mat, repY) => {
    const t = mat.map; const m2 = mat.clone(); const nt = t.clone(); nt.repeat.set(1, repY); nt.needsUpdate = true; m2.map = nt;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, l), m2);
    p.rotation.x = -Math.PI / 2; p.position.set(cx, 0.02, cz); p.receiveShadow = true; grp.add(p);
  };
  road(30, 370, -1, -45, roadMatNS, 31);          // avenue
  road(180, 10, -30, 5.6, roadMatEW, 15);         // cross1
  road(180, 26, -30, -85, roadMatEW, 15);         // cross2

  const walkMat = new THREE.MeshStandardMaterial({ map: fileTex('tex/sidewalk.jpg'), roughness: 0.97, envMapIntensity: 0.22 });
  const plazaMat = walkMat.clone(); plazaMat.color = new THREE.Color(0xc7a184);
  const shapeMesh = (poly, y, mat) => {
    const sh = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 6.096, uv.getY(i) / 6.096);
    const m = new THREE.Mesh(g, mat); m.position.y = y; m.receiveShadow = true; grp.add(m);
  };
  for (const p of data.walks) shapeMesh(p, 0.055, walkMat);
  for (const p of data.plaza) shapeMesh(p, 0.09, plazaMat);

  const zeb = zebraTexture();
  const zebMat = new THREE.MeshBasicMaterial({ map: zeb, transparent: true, depthWrite: false });
  const zebra = (x, z, rotY) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(24, 3.4), zebMat);
    p.rotation.x = -Math.PI / 2; p.rotation.z = rotY; p.position.set(x, 0.045, z); grp.add(p);
  };
  zebra(-1, 12.6, 0); zebra(-1, -2.2, 0);
  zebra(-18.4, 5.6, Math.PI / 2); zebra(16.4, 5.6, Math.PI / 2);
  zebra(-1, -100.5, 0); zebra(-1, -69.5, 0);
  return grp;
}
function buildTrees(data) {
  const pts = [];
  const seen = new Set();
  const push = (x, y) => { const k = Math.round(x) + ',' + Math.round(y); if (!seen.has(k)) { seen.add(k); pts.push([x, y]); } };
  for (const [x, y] of (data.trees || [])) push(x, y);
  for (const [x, y] of (data.treepits || [])) push(x, y);
  for (let y = -128; y < 222; y += 27) {
    if (y > -14 && y < 3 || y > 68 && y < 102) { /* skip intersections */ }
    else { push(-17.6, y + (rng() - 0.5) * 3); push(15.6, y + 13 + (rng() - 0.5) * 3); }
  }
  const canopyParts = [];
  const s1 = new THREE.IcosahedronGeometry(1.7, 1); s1.scale(1, 0.82, 1); s1.translate(0, 3.6, 0); canopyParts.push(s1);
  const s2 = new THREE.IcosahedronGeometry(1.25, 1); s2.scale(1, 0.85, 1); s2.translate(1.0, 4.5, 0.3); canopyParts.push(s2);
  const s3 = new THREE.IcosahedronGeometry(1.15, 1); s3.scale(1, 0.8, 1); s3.translate(-0.9, 4.3, -0.4); canopyParts.push(s3);
  const canopyGeo = mergeGeometries(canopyParts);
  const trunkGeo = new THREE.CylinderGeometry(0.13, 0.22, 3.1, 6); trunkGeo.translate(0, 1.55, 0);
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, envMapIntensity: 0.25 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5d4a38, roughness: 1 });
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, pts.length);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pts.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  pts.forEach(([x, y], i) => {
    const s = 0.85 + rng() * 0.5;
    e.set(0, rng() * Math.PI * 2, 0); q.setFromEuler(e);
    m4.compose(new THREE.Vector3(x, 0.1, -y), q, new THREE.Vector3(s, s * (0.9 + rng() * 0.25), s));
    canopies.setMatrixAt(i, m4); trunks.setMatrixAt(i, m4);
    col.setHSL(0.26 + rng() * 0.05, 0.42, 0.3 + rng() * 0.13); canopies.setColorAt(i, col);
    colliders.push({ x0: x - 0.5, x1: x + 0.5, z0: -y - 0.5, z1: -y + 0.5, tree: true });
  });
  canopies.castShadow = true; trunks.castShadow = true;
  const grp = new THREE.Group(); grp.add(canopies, trunks); return grp;
}
function buildLamps(data) {
  const pts = [];
  const onAsphalt = (x, y) =>
    (x > -15 && x < 13 && y > -139 && y < 229) ||
    (y > -9.6 && y < -1.6 && x > -119 && x < 59) ||
    (y > 73 && y < 97 && x > -119 && x < 59);
  for (const [x, y] of (data.lamps || [])) { if (!onAsphalt(x, y)) pts.push({ x, z: -y, yaw: x < -1 ? 0 : Math.PI }); }
  for (let y = -128; y < 224; y += 34) {
    if ((y > -14 && y < 3) || (y > 68 && y < 102)) continue;
    pts.push({ x: -17, z: -y, yaw: 0 }); pts.push({ x: 15, z: -(y + 17), yaw: Math.PI });
  }
  const pole = new THREE.CylinderGeometry(0.09, 0.13, 7, 6); pole.translate(0, 3.5, 0);
  const arm = new THREE.BoxGeometry(2.3, 0.12, 0.12); arm.translate(1.05, 6.95, 0);
  const poleGeo = mergeGeometries([pole, arm]);
  const headGeo = new THREE.BoxGeometry(0.75, 0.16, 0.32); headGeo.translate(2.05, 6.88, 0);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2e3236, roughness: 0.6, metalness: 0.7 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xffd9a0, emissiveIntensity: 0.7 });
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, pts.length);
  const heads = new THREE.InstancedMesh(headGeo, headMat, pts.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  pts.forEach((p, i) => {
    e.set(0, p.yaw, 0); q.setFromEuler(e);
    m4.compose(new THREE.Vector3(p.x, 0, p.z), q, new THREE.Vector3(1, 1, 1));
    poles.setMatrixAt(i, m4); heads.setMatrixAt(i, m4);
  });
  poles.castShadow = true;
  const grp = new THREE.Group(); grp.add(poles, heads); return grp;
}
function billboard(tex, w, h, x, y, z, rotY, polesTo = null) {
  const grp = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: fileTex(tex), roughness: 0.55, emissive: 0xffffff, emissiveMap: fileTex(tex), emissiveIntensity: 0.32, envMapIntensity: 0.4 }));
  const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.8 }));
  back.position.z = -0.18; grp.add(face, back);
  if (polesTo !== null) {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.7, metalness: 0.5 });
    for (const px of [-w * 0.32, w * 0.32]) {
      const len = y - polesTo, pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, len, 8), poleMat);
      pole.position.set(px, -h / 2 - len / 2 + 0.4, -0.3); pole.castShadow = true; grp.add(pole);
    }
  }
  grp.position.set(x, y, z); grp.rotation.y = rotY;
  grp.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return grp;
}
function buildSigns() {
  const grp = new THREE.Group();
  grp.add(billboard('tex/bb1_art.jpg', 20, 11, -29, 20, -22, Math.PI / 2, 12.7));
  grp.add(billboard('tex/bb2_a.jpg', 20, 14, -27.2, 24, -61.3, Math.PI / 2, 12.7));
  grp.add(billboard('tex/triple_ad.jpg', 20, 12, 30.7, 34, -5.1, 0, null));
  grp.add(billboard('tex/red_sign.jpg', 5, 13, 15.9, 38, 55.7, -Math.PI / 2, null));
  const kiosk = new THREE.Group();
  const kbase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.4, 7), new THREE.MeshStandardMaterial({ color: 0x1d2126, roughness: 0.7 }));
  kbase.position.y = 1.7;
  const kscreen = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 2.6),
    new THREE.MeshStandardMaterial({ map: fileTex('tex/kiosk_screen.jpg'), emissive: 0xffffff, emissiveMap: fileTex('tex/kiosk_screen.jpg'), emissiveIntensity: 1.1, roughness: 0.4 }));
  kscreen.position.set(0.57, 2.1, 0); kscreen.rotation.y = Math.PI / 2;
  kiosk.add(kbase, kscreen); kiosk.position.set(-28, 0, 82.3); kiosk.traverse(o => { if (o.isMesh) o.castShadow = true; });
  grp.add(kiosk);
  return grp;
}

/* ---------------- traffic ---------------- */
const trafficPalette = [0xf2b705, 0xf2b705, 0xe8e8e8, 0x22242a, 0xb02318, 0x2456a8, 0xc0c4c8, 0x3c6e47];
const trafBodyGeo = new THREE.BoxGeometry(1.8, 0.62, 4.5); trafBodyGeo.translate(0, 0.62, 0);
const trafCabinGeo = new THREE.BoxGeometry(1.62, 0.55, 2.3); trafCabinGeo.translate(0, 1.16, -0.25);
const trafWheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 10); trafWheelGeo.rotateZ(Math.PI / 2);
const trafGlassMat = new THREE.MeshStandardMaterial({ color: 0x1b242e, roughness: 0.25, metalness: 0.4, envMapIntensity: 1.2 });
const trafTyreMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.95 });
const trafLightF = new THREE.MeshStandardMaterial({ color: 0x444444, emissive: 0xffe9bb, emissiveIntensity: 1.4 });
const trafLightR = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2a1a, emissiveIntensity: 1.1 });
const trafMats = {};
function trafficMat(color) {
  if (!trafMats[color]) trafMats[color] = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.6, envMapIntensity: 1.1 });
  return trafMats[color];
}
function makeTrafficCar(color, taxi) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(trafBodyGeo, trafficMat(color)); body.castShadow = true;
  const cabin = new THREE.Mesh(trafCabinGeo, trafGlassMat); cabin.castShadow = true;
  g.add(body, cabin);
  for (const [wx, wz] of [[-0.82, 1.5], [0.82, 1.5], [-0.82, -1.5], [0.82, -1.5]]) {
    const w = new THREE.Mesh(trafWheelGeo, trafTyreMat); w.position.set(wx, 0.34, wz); g.add(w);
  }
  const lf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.06), trafLightF); lf.position.set(0, 0.72, 2.26); g.add(lf);
  const lr = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.06), trafLightR); lr.position.set(0, 0.78, -2.26); g.add(lr);
  if (taxi) {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.28, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffedb5, emissiveIntensity: 1.6 }));
    sign.position.set(0, 1.58, -0.25); g.add(sign);
  }
  return g;
}
function buildTraffic() {
  const routes = [
    { axis: 'z', lane: 8, dir: -1, n: 5, sp: [9, 13] }, { axis: 'z', lane: 2.5, dir: -1, n: 4, sp: [8, 12] },
    { axis: 'z', lane: -4.5, dir: 1, n: 5, sp: [9, 13] }, { axis: 'z', lane: -10, dir: 1, n: 4, sp: [8, 12] },
    { axis: 'x', lane: 8.5, dir: 1, n: 4, sp: [7, 11] }, { axis: 'x', lane: 3, dir: -1, n: 3, sp: [7, 11] },
    { axis: 'x', lane: -77, dir: 1, n: 3, sp: [7, 11] }, { axis: 'x', lane: -93, dir: -1, n: 3, sp: [7, 11] },
  ];
  for (const r of routes) {
    const heading = r.axis === 'z' ? (r.dir < 0 ? Math.PI : 0) : (r.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    for (let i = 0; i < r.n; i++) {
      const col = trafficPalette[(rng() * trafficPalette.length) | 0];
      const car = makeTrafficCar(col, col === 0xf2b705);
      const t = rng();
      const start = r.axis === 'z' ? lerp(135, -225, t) : lerp(-115, 55, t);
      car.position.set(r.axis === 'z' ? r.lane : start, 0, r.axis === 'z' ? start : r.lane);
      car.rotation.y = heading;
      scene.add(car);
      trafficCars.push({ obj: car, axis: r.axis, lane: r.lane, dir: r.dir, s: start, speed: r.sp[0] + rng() * (r.sp[1] - r.sp[0]) });
    }
  }
}
function updateTraffic(dt) {
  for (const c of trafficCars) {
    c.s += c.dir * c.speed * dt;
    if (c.axis === 'z') { if (c.s < -228) c.s = 138; if (c.s > 138) c.s = -228; c.obj.position.set(c.lane, 0, c.s); }
    else { if (c.s < -118) c.s = 58; if (c.s > 58) c.s = -118; c.obj.position.set(c.s, 0, c.lane); }
  }
}

/* ---------------- player car ---------------- */
const playerGroup = new THREE.Group(); scene.add(playerGroup);
const turnGroup = new THREE.Group(); playerGroup.add(turnGroup);
let carInner = null, wheelRig = null, carSpec = null;
const SPAWN = { x: 5.5, z: 105, heading: Math.PI };
let heading = SPAWN.heading;
const vel = new THREE.Vector3();
let spinAngle = 0, steerVis = 0, curSpec = null;

const loader = new GLTFLoader();
async function loadCar(spec) {
  if (carInner) { turnGroup.remove(carInner); carInner = null; wheelRig = null; }
  const gltf = await loader.loadAsync(spec.glb);
  const model = gltf.scene;
  model.traverse(o => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; if (o.material && o.material.isMeshStandardMaterial) o.material.envMapIntensity = 0.9; }
  });
  const inner = new THREE.Group(); inner.add(model); turnGroup.add(inner); carInner = inner;
  // normalize: find wheel pivots, yaw so front faces +Z, centre on xz, ground at y=0
  const pivots = {};
  model.traverse(o => { if (['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'].includes(o.name)) pivots[o.name] = o; });
  inner.updateMatrixWorld(true);
  const hubLocal = {};
  for (const [k, o] of Object.entries(pivots)) { const p = new THREE.Vector3(); o.getWorldPosition(p); hubLocal[k] = model.worldToLocal(p.clone()); }
  if (hubLocal.Wheel_FL && hubLocal.Wheel_FR && hubLocal.Wheel_RL && hubLocal.Wheel_RR) {
    const f = hubLocal.Wheel_FL.clone().add(hubLocal.Wheel_FR).multiplyScalar(0.5)
      .sub(hubLocal.Wheel_RL.clone().add(hubLocal.Wheel_RR).multiplyScalar(0.5));
    f.y = 0;
    inner.rotation.y = -Math.atan2(f.x, f.z);
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner);
    const c = box.getCenter(new THREE.Vector3());
    const cLocal = turnGroup.worldToLocal(c.clone());
    const minLocal = turnGroup.worldToLocal(new THREE.Vector3(c.x, box.min.y, c.z));
    inner.position.x -= cLocal.x; inner.position.z -= cLocal.z; inner.position.y -= minLocal.y;
    inner.updateMatrixWorld(true);
    // per-pivot spin axes (in each pivot's parent space) + stored base orientations
    const wp = {};
    for (const [k, o] of Object.entries(pivots)) { const v = new THREE.Vector3(); o.getWorldPosition(v); wp[k] = v; }
    const fW = wp.Wheel_FL.clone().add(wp.Wheel_FR).multiplyScalar(0.5)
      .sub(wp.Wheel_RL.clone().add(wp.Wheel_RR).multiplyScalar(0.5));
    fW.y = 0; fW.normalize();
    const axleW = wp.Wheel_FR.clone().sub(wp.Wheel_FL); axleW.y = 0; axleW.normalize();
    const topDir = new THREE.Vector3().crossVectors(axleW, new THREE.Vector3(0, 1, 0));
    const spinSign = Math.sign(topDir.dot(fW)) || 1;
    const axes = {}, baseQ = {};
    for (const [k, o] of Object.entries(pivots)) {
      baseQ[k] = o.quaternion.clone();
      const inv = new THREE.Matrix4().copy(o.parent.matrixWorld).invert();
      axes[k] = axleW.clone().multiplyScalar(spinSign).transformDirection(inv);
    }
    wheelRig = { pivots, axes, baseQ };
  }
  carSpec = spec; curSpec = spec;
  document.getElementById('hudName').textContent = spec.name.toUpperCase();
  document.getElementById('hudClass').textContent = (spec.cls + ' · ' + spec.sub).toUpperCase();
}

/* ---------------- input ---------------- */
const input = { throttle: 0, steer: 0, brake: 0, handbrake: false };
const keys = {};
addEventListener('keydown', e => {
  if (e.repeat) return; keys[e.code] = true; initAudio();
  if (e.code === 'KeyC') cycleCamera();
  if (e.code === 'KeyR') resetCar();
  if (e.code === 'KeyM') toggleSound();
  if (e.code === 'Escape') toMenu();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
function pollKeys() {
  const up = keys.KeyW || keys.ArrowUp, dn = keys.KeyS || keys.ArrowDown;
  const lf = keys.KeyA || keys.ArrowLeft, rt = keys.KeyD || keys.ArrowRight;
  input.throttle = touch.gas ? 1 : up ? 1 : 0;
  input.brake = touch.brake ? 1 : dn ? 1 : 0;
  input.steer = (rt ? 1 : 0) - (lf ? 1 : 0) + (touch.right ? 1 : 0) - (touch.left ? 1 : 0);
  input.steer = clamp(input.steer, -1, 1);
  input.handbrake = !!keys.Space;
}
const touch = { gas: false, brake: false, left: false, right: false };
function bindTouch(id, prop) {
  const el = document.getElementById(id);
  const on = e => { e.preventDefault(); touch[prop] = true; el.classList.add('on'); initAudio(); };
  const off = e => { e.preventDefault(); touch[prop] = false; el.classList.remove('on'); };
  el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off);
  el.addEventListener('pointerleave', off); el.addEventListener('pointercancel', off);
}

/* orbit drag (menu + orbit cam) */
const orbit = { yaw: 2.4, pitch: 0.32, dist: 10, dragging: false, lx: 0, ly: 0 };
renderer.domElement.addEventListener('pointerdown', e => { orbit.dragging = true; orbit.lx = e.clientX; orbit.ly = e.clientY; });
addEventListener('pointerup', () => orbit.dragging = false);
addEventListener('pointermove', e => {
  if (!orbit.dragging) return;
  orbit.yaw -= (e.clientX - orbit.lx) * 0.005;
  orbit.pitch = clamp(orbit.pitch + (e.clientY - orbit.ly) * 0.004, 0.04, 1.35);
  orbit.lx = e.clientX; orbit.ly = e.clientY;
});
addEventListener('wheel', e => { if (mode === 'menu' || camMode === 2) orbit.dist = clamp(orbit.dist + e.deltaY * 0.01, 4, 42); }, { passive: true });

/* ---------------- audio (tiny engine) ---------------- */
let actx = null, osc = null, oscGain = null, muted = false;
function initAudio() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    osc = actx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 55;
    const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    oscGain = actx.createGain(); oscGain.gain.value = 0;
    osc.connect(f); f.connect(oscGain); oscGain.connect(actx.destination); osc.start();
  } catch (e) { /* no audio */ }
}
function toggleSound() { muted = !muted; document.getElementById('sndBtn').textContent = muted ? '♪ Off' : '♪ Sound'; if (!muted) initAudio(); }

/* ---------------- physics ---------------- */
function resetCar() {
  playerGroup.position.set(SPAWN.x, 0, SPAWN.z);
  heading = SPAWN.heading; vel.set(0, 0, 0); spinAngle = 0;
  playerGroup.rotation.y = heading;
  turnGroup.rotation.set(0, 0, 0);
}
function fwdRight() {
  return { f: new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading)), r: new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading)) };
}
function stepPhysics(dt) {
  if (!curSpec) return;
  const { f, r } = fwdRight();
  let vF = vel.dot(f), vL = vel.dot(r);
  const top = curSpec.top / 3.6;
  const engineA = 4.2 + curSpec.accel * 4.4;
  // steering (bicycle model), less lock at speed
  const steerEff = input.steer * 0.62 / (1 + Math.abs(vF) * 0.11);
  heading += (vF / Math.max(curSpec.wheelbase, 2)) * Math.tan(steerEff) * dt * (input.handbrake ? 1.3 : 1);
  steerVis = lerp(steerVis, steerEff, 1 - Math.exp(-dt * 10));
  // longitudinal
  if (input.throttle > 0) {
    const frac = vF / top;
    const ffac = frac < 0.85 ? 1 : Math.max(0, 1 - (frac - 0.85) / 0.15);
    vF += input.throttle * engineA * ffac * dt;
  }
  if (input.brake > 0) {
    if (vF > 0.6) vF -= 9.5 * dt;
    else vF -= input.brake * 3.2 * Math.max(0, 1 - Math.abs(vF) / (top * 0.22)) * dt; // reverse
  }
  vF -= vF * 0.0004 * Math.abs(vF) * dt + Math.sign(vF) * Math.min(Math.abs(vF), 0.5 * dt); // drag + rolling
  if (input.handbrake) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 3.2 * dt);
  // lateral grip
  const grip = input.handbrake ? 1.15 : 5.5 + curSpec.grip * 4.5;
  vL *= Math.exp(-grip * dt);
  const { f: f2, r: r2 } = fwdRight();
  vel.copy(f2).multiplyScalar(vF).addScaledVector(r2, vL);
  playerGroup.position.addScaledVector(vel, dt);
  playerGroup.rotation.y = heading;
  spinAngle += vF * dt / Math.max(curSpec.tyreDiameter / 2, 0.2);
  // body roll / pitch (subtle)
  if (carInner) {
    const rollT = clamp(-input.steer * Math.abs(vF) * 0.0016, -0.055, 0.055);
    turnGroup.rotation.z = lerp(turnGroup.rotation.z, rollT, 1 - Math.exp(-dt * 6));
    turnGroup.rotation.x = lerp(turnGroup.rotation.x, clamp((input.throttle - input.brake * 0.6) * 0.012, -0.02, 0.03), 1 - Math.exp(-dt * 6));
  }
  collide(dt, vF);
  document.getElementById('gear').textContent = vF < -0.3 ? 'R' : 'D';
  return vF;
}
const _circle = new THREE.Vector3();
function collideCircle(cx, cz, rad) {
  for (const b of colliders) {
    if (cx < b.x0 - rad || cx > b.x1 + rad || cz < b.z0 - rad || cz > b.z1 + rad) continue;
    const nx = clamp(cx, b.x0, b.x1), nz = clamp(cz, b.z0, b.z1);
    let dx = cx - nx, dz = cz - nz;
    const d2 = dx * dx + dz * dz;
    if (d2 > rad * rad) continue;
    const p = playerGroup.position;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2), push = (rad - d) / d;
      p.x += dx * push; p.z += dz * push;
      const vn = vel.x * (dx / d) + vel.z * (dz / d);
      if (vn < 0) { vel.x -= (dx / d) * vn * 1.25; vel.z -= (dz / d) * vn * 1.25; }
    } else {
      // centre inside box: push out along smallest penetration
      const pl = cx - b.x0, pr = b.x1 - cx, pt = cz - b.z0, pb = b.z1 - cz;
      const m = Math.min(pl, pr, pt, pb);
      if (m === pl) p.x = b.x0 - rad; else if (m === pr) p.x = b.x1 + rad;
      else if (m === pt) p.z = b.z0 - rad; else p.z = b.z1 + rad;
      vel.multiplyScalar(0.25);
    }
    shake = Math.min(0.5, shake + 0.12);
  }
}
let shake = 0;
function collide(dt, vF) {
  const p = playerGroup.position;
  const { f } = fwdRight();
  const wb = curSpec ? curSpec.wheelbase : 2.8;
  collideCircle(p.x, p.z, 1.28);
  collideCircle(p.x + f.x * wb * 0.42, p.z + f.z * wb * 0.42, 1.12);
  collideCircle(p.x - f.x * wb * 0.42, p.z - f.z * wb * 0.42, 1.12);
  // traffic bump
  for (const c of trafficCars) {
    const dx = p.x - c.obj.position.x, dz = p.z - c.obj.position.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 3.6 * 3.6 && d2 > 1e-6) {
      const d = Math.sqrt(d2), push = (3.6 - d) / d;
      p.x += dx * push * 0.7; p.z += dz * push * 0.7;
      vel.multiplyScalar(0.55); shake = Math.min(0.5, shake + 0.15);
    }
  }
  // world bounds
  if (p.x < BOUNDS.x[0]) { p.x = BOUNDS.x[0]; vel.x = Math.abs(vel.x) * 0.3; }
  if (p.x > BOUNDS.x[1]) { p.x = BOUNDS.x[1]; vel.x = -Math.abs(vel.x) * 0.3; }
  if (p.z < BOUNDS.z[0]) { p.z = BOUNDS.z[0]; vel.z = Math.abs(vel.z) * 0.3; }
  if (p.z > BOUNDS.z[1]) { p.z = BOUNDS.z[1]; vel.z = -Math.abs(vel.z) * 0.3; }
}
const _qSpin = new THREE.Quaternion(), _qYaw = new THREE.Quaternion(), _Y = new THREE.Vector3(0, 1, 0);
function animateWheels() {
  if (!wheelRig) return;
  const { pivots, axes, baseQ } = wheelRig;
  _qYaw.setFromAxisAngle(_Y, steerVis);
  for (const [name, obj] of Object.entries(pivots)) {
    _qSpin.setFromAxisAngle(axes[name], spinAngle);
    obj.quaternion.copy(_qSpin).multiply(baseQ[name]);
    if (name === 'Wheel_FL' || name === 'Wheel_FR') obj.quaternion.premultiply(_qYaw);
  }
}

/* ---------------- cameras ---------------- */
let camMode = 0; // 0 chase, 1 hood, 2 orbit, 3 heli
const camPos = new THREE.Vector3(14, 9, 118);
function cycleCamera() { camMode = (camMode + 1) % 4; if (camMode === 2) { orbit.yaw = heading + Math.PI; orbit.dist = 11; } }
function updateCamera(dt) {
  const p = playerGroup.position;
  const { f } = fwdRight();
  if (mode === 'menu') {
    orbit.yaw += dt * 0.12;
    const tgt = new THREE.Vector3(p.x, 1.1, p.z);
    camera.position.set(
      tgt.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist,
      tgt.y + Math.sin(orbit.pitch) * orbit.dist,
      tgt.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist);
    camera.lookAt(tgt); return;
  }
  let dest, look;
  if (camMode === 0) {
    const speed = Math.abs(vel.x * f.x + vel.z * f.z);
    const dist = 8.5 + speed * 0.07, hgt = 3.1 + speed * 0.012;
    dest = new THREE.Vector3(p.x - f.x * dist, hgt, p.z - f.z * dist);
    look = new THREE.Vector3(p.x + f.x * 7, 1.3, p.z + f.z * 7);
    const k = 1 - Math.exp(-dt * 4.2);
    camPos.lerp(dest, k); camera.position.copy(camPos);
  } else if (camMode === 1) {
    const L = curSpec ? curSpec.length : 4.6, H = curSpec ? curSpec.height : 1.4;
    camera.position.set(p.x + f.x * L * 0.22, H * 0.85 + 0.28, p.z + f.z * L * 0.22);
    look = new THREE.Vector3(p.x + f.x * 40, H * 0.55, p.z + f.z * 40);
    camPos.copy(camera.position);
  } else if (camMode === 2) {
    const tgt = new THREE.Vector3(p.x, 1.2, p.z);
    camera.position.set(
      tgt.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist,
      tgt.y + Math.sin(orbit.pitch) * orbit.dist,
      tgt.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist);
    look = tgt; camPos.copy(camera.position);
  } else {
    camera.position.set(p.x - f.x * 6, 52, p.z - f.z * 6);
    look = new THREE.Vector3(p.x, 0, p.z); camPos.copy(camera.position);
  }
  if (shake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake * 0.6;
    shake *= Math.exp(-dt * 5);
  }
  camera.lookAt(look);
}

/* ---------------- minimap ---------------- */
const mm = document.getElementById('minimap').getContext('2d');
function drawMinimap() {
  const W = 180, H = 180;
  const mx = x => 6 + (x + 140) / 220 * (W - 12);
  const mz = z => H - 6 - (z + 260) / 420 * (H - 12);
  mm.clearRect(0, 0, W, H);
  mm.fillStyle = '#23272c'; mm.fillRect(0, 0, W, H);
  mm.fillStyle = '#454b52';
  mm.fillRect(mx(-16), mz(138), (mx(14) - mx(-16)), mz(-228) - mz(138));            // avenue
  mm.fillRect(mx(-118), mz(0.6), mx(58) - mx(-118), mz(10.6) - mz(0.6));            // cross1
  mm.fillRect(mx(-118), mz(-72), mx(58) - mx(-118), mz(-98) - mz(-72));            // cross2
  mm.fillStyle = '#79838e';
  for (const b of colliders) { if (b.tree) continue; mm.fillRect(mx(b.x0), mz(b.z1), Math.max(1, mx(b.x1) - mx(b.x0)), Math.max(1, mz(b.z0) - mz(b.z1))); }
  mm.fillStyle = '#e8b64c';
  for (const c of trafficCars) { mm.beginPath(); mm.arc(mx(c.obj.position.x), mz(c.obj.position.z), 1.8, 0, 7); mm.fill(); }
  const p = playerGroup.position;
  mm.save(); mm.translate(mx(p.x), mz(p.z)); mm.rotate(-heading + Math.PI);
  mm.fillStyle = '#ffffff'; mm.beginPath(); mm.moveTo(0, -6); mm.lineTo(4.4, 5); mm.lineTo(-4.4, 5); mm.closePath(); mm.fill();
  mm.restore();
}

/* ---------------- modes / UI ---------------- */
let mode = 'menu';
const menuEl = document.getElementById('menu'), hudEl = document.getElementById('hud');
const driveBtn = document.getElementById('driveBtn'), loadmsg = document.getElementById('loadmsg');
function toMenu() {
  mode = 'menu'; menuEl.style.display = 'flex'; hudEl.style.display = 'none';
  document.getElementById('touch').classList.remove('on');
  heading = SPAWN.heading; vel.set(0, 0, 0);
  playerGroup.position.set(SPAWN.x, 0, SPAWN.z); playerGroup.rotation.y = heading;
  turnGroup.rotation.set(0, 0, 0);
  spinAngle = 0; steerVis = 0; animateWheels();
}
function startDrive() {
  if (!curSpec) return;
  mode = 'drive'; menuEl.style.display = 'none'; hudEl.style.display = 'block';
  if (matchMedia('(pointer:coarse)').matches) document.getElementById('touch').classList.add('on');
  resetCar();
  const { f } = fwdRight();
  camPos.set(playerGroup.position.x - f.x * 9, 3.4, playerGroup.position.z - f.z * 9);
  initAudio();
}
driveBtn.addEventListener('click', startDrive);
document.getElementById('camBtn').addEventListener('click', cycleCamera);
document.getElementById('garBtn').addEventListener('click', toMenu);
document.getElementById('sndBtn').addEventListener('click', toggleSound);

/* ---------------- boot ---------------- */
async function boot() {
  const manifest = await (await fetch('cars/manifest.json')).json();
  cityData = await (await fetch('city.json')).json();
  scene.add(buildGround(cityData));
  const heroSpecs = { tw_static: 2, r1_body: 0, r2_shell: 3, mid_block: 1, triple_body: 2, triple2: 2 };
  const heroes = cityData.buildings.map(b => ({ ...b, var: heroSpecs[b.src] ?? 1 }));
  scene.add(buildBuildings([...heroes, ...infillBuildings()]));
  skylineRing();
  scene.add(buildTrees(cityData));
  scene.add(buildLamps(cityData));
  scene.add(buildSigns());
  buildTraffic();
  resetCar();

  const list = document.getElementById('carlist');
  let selected = manifest.find(c => c.id === 'aeris-r09') || manifest[0];
  const btns = {};
  for (const spec of manifest) {
    const btn = document.createElement('button'); btn.className = 'carbtn';
    btn.innerHTML = `<span class="cl">${spec.cls}</span><span class="nm">${spec.name}</span><div class="sb">${spec.sub} · ${spec.top} km/h · ${spec.length.toFixed(1)} m</div>` +
      `<div class="specbars"><span>POWER</span><span class="bar"><i style="width:${spec.accel * 100}%"></i></span><span>${Math.round(spec.accel * 100)}</span>` +
      `<span>TOP SPEED</span><span class="bar"><i style="width:${spec.top / 322 * 100}%"></i></span><span>${spec.top}</span>` +
      `<span>GRIP</span><span class="bar"><i style="width:${spec.grip / 1.16 * 100}%"></i></span><span>${spec.grip.toFixed(2)}</span></div>`;
    btn.addEventListener('click', async () => {
      selected = spec;
      for (const b of Object.values(btns)) b.classList.remove('sel');
      btn.classList.add('sel');
      driveBtn.disabled = true; driveBtn.textContent = 'LOADING…';
      loadmsg.textContent = 'Loading ' + spec.name + '…';
      try { await loadCar(spec); }
      catch (err) { loadmsg.textContent = 'Failed to load ' + spec.name + ' (' + err.message + ')'; }
      driveBtn.disabled = false; driveBtn.textContent = 'DRIVE — ' + spec.name.toUpperCase();
      loadmsg.textContent = '';
    });
    btns[spec.id] = btn; list.appendChild(btn);
  }
  btns[selected.id].classList.add('sel');
  driveBtn.disabled = true; driveBtn.textContent = 'LOADING ' + selected.name.toUpperCase() + '…';
  try { await loadCar(selected); driveBtn.disabled = false; driveBtn.textContent = 'DRIVE — ' + selected.name.toUpperCase(); }
  catch (err) { loadmsg.textContent = 'Failed to load first car: ' + err.message; }
}
bindTouch('tGas', 'gas'); bindTouch('tBrake', 'brake'); bindTouch('tLeft', 'left'); bindTouch('tRight', 'right');
boot();

/* ---------------- main loop ---------------- */
const clock = new THREE.Clock();
const speedN = document.getElementById('speedN');
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  pollKeys();
  updateTraffic(dt);
  if (mode === 'drive') {
    const steps = 2;
    for (let i = 0; i < steps; i++) stepPhysics(dt / steps);
    animateWheels();
    const { f } = fwdRight();
    const vF = vel.dot(f);
    speedN.textContent = Math.round(Math.abs(vel.length() * 3.6));
    if (actx && osc) {
      osc.frequency.value = 48 + Math.abs(vF) * 5.2 + input.throttle * 26;
      oscGain.gain.value = muted ? 0 : 0.028 + Math.abs(input.throttle) * 0.03;
    }
  } else {
    turnGroup.rotation.y += dt * 0.22;
    if (actx && oscGain) oscGain.gain.value = 0;
  }
  updateCamera(dt);
  const p = playerGroup.position;
  sun.position.set(p.x + sunDir.x * 190, sunDir.y * 190 + 40, p.z + sunDir.z * 190);
  sun.target.position.set(p.x, 0, p.z);
  if (mode === 'drive') drawMinimap();
  renderer.render(scene, camera);
}
animate();
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
