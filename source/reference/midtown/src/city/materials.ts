import * as THREE from "three";
import { mulberry } from "./builder";
import { signTextures } from "./signs";

const r = mulberry(7);

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

/** tileable grey detail texture; tile = size in metres it covers */
function tex(size: number, tile: number | [number, number], draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const [c, g] = canvas(size, size);
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const [a, b] = Array.isArray(tile) ? tile : [tile, tile];
  t.repeat.set(1 / a, 1 / b);
  return t;
}

const grey = (v: number, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;

function noise(g: CanvasRenderingContext2D, s: number, base: number, amp: number, blots: number) {
  g.fillStyle = grey(base);
  g.fillRect(0, 0, s, s);
  const img = g.getImageData(0, 0, s, s);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (r() - 0.5) * amp;
    img.data[i] += v;
    img.data[i + 1] += v;
    img.data[i + 2] += v;
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < blots; i++) {
    const x = r() * s, y = r() * s, rad = 4 + r() * s * 0.16;
    for (const ox of [-s, 0, s])
      for (const oy of [-s, 0, s]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        const dark = i % 3 ? 40 : 255;
        gr.addColorStop(0, grey(dark, 0.09));
        gr.addColorStop(1, grey(dark, 0));
        g.fillStyle = gr;
        g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
  }
}

/** adds world-space grime, rain streaks and canyon darkening to a standard material */
export function weather(m: THREE.MeshStandardMaterial, amount = 1) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrime = { value: amount };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vW; varying vec3 vWN;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*objectNormal;");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vW; varying vec3 vWN; uniform float uGrime;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
float n1=vn(vW*.23), n2=vn(vW*1.4);
float side=1.-abs(normalize(vWN).z);
float streak=vn(vec3((vW.x+vW.y)*1.7,(vW.x-vW.y)*1.7,vW.z*.12));
float g=(n1-.5)*.34+(n2-.5)*.18+side*(streak-.55)*.42;
diffuseColor.rgb*=1.+g*uGrime;
diffuseColor.rgb*=mix(.74,1.,smoothstep(0.,38.,vW.z)*side+(1.-side));`
      );
  };
  m.customProgramCacheKey = () => "weather";
  return m;
}

export function makeMaterials() {
  const brick = tex(256, 2.4, (g, s) => {
    g.fillStyle = grey(176);
    g.fillRect(0, 0, s, s);
    const rows = 24, cols = 10, h = s / rows, w = s / cols;
    for (let j = 0; j < rows; j++)
      for (let i = -1; i < cols; i++) {
        g.fillStyle = grey(190 + r() * 65 - (r() < 0.07 ? 60 : 0));
        g.fillRect(i * w + (j % 2) * w * 0.5 + 1, j * h + 1, w - 1.6, h - 1.8);
      }
  });
  const concrete = tex(256, 6, (g, s) => noise(g, s, 225, 36, 90));
  const panels = tex(256, 3.6, (g, s) => {
    noise(g, s, 228, 26, 60);
    g.fillStyle = grey(120, 0.55);
    for (let k = 0; k <= s; k += s / 3) {
      g.fillRect(k, 0, 1.5, s);
      g.fillRect(0, k, s, 1.5);
    }
  });
  const gravel = tex(256, 4, (g, s) => noise(g, s, 205, 95, 110));
  const asphalt = tex(512, 14, (g, s) => {
    noise(g, s, 215, 60, 160);
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = grey(90, 0.5);
      g.lineWidth = 1;
      g.beginPath();
      let x = r() * s, y = r() * s;
      g.moveTo(x, y);
      for (let k = 0; k < 7; k++) g.lineTo((x += (r() - 0.5) * 36), (y += r() * 26));
      g.stroke();
    }
  });
  const paving = tex(256, 3, (g, s) => {
    noise(g, s, 215, 30, 60);
    const n = 6;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        g.fillStyle = grey(r() > 0.5 ? 255 : 60, r() * 0.13);
        g.fillRect((i * s) / n, (j * s) / n, s / n, s / n);
        g.strokeStyle = grey(110, 0.6);
        g.strokeRect((i * s) / n + 0.5, (j * s) / n + 0.5, s / n, s / n);
      }
  });
  const wood = tex(256, 3, (g, s) => {
    noise(g, s, 215, 20, 20);
    for (let i = 0; i < s; i += 3) {
      g.fillStyle = grey(r() > 0.5 ? 255 : 50, r() * 0.3);
      g.fillRect(i, 0, 3, s);
    }
  });
  const louvre = tex(64, 0.5, (g, s) => {
    g.fillStyle = grey(235);
    g.fillRect(0, 0, s, s);
    g.fillStyle = grey(60);
    g.fillRect(0, s * 0.55, s, s * 0.45);
  });

  const std = (o: THREE.MeshStandardMaterialParameters, grime = 1) =>
    weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, ...o }), grime);

  const signs = signTextures();
  const mats: Record<string, THREE.Material> = {
    brick: std({ map: brick, bumpMap: brick, bumpScale: 0.6 }),
    concrete: std({ map: concrete }),
    stone: std({ map: panels, roughness: 0.8 }),
    roof: std({ map: gravel, roughness: 0.95 }, 1.5),
    road: std({ map: asphalt, roughness: 0.82 }, 0.5),
    pave: std({ map: paving }, 0.6),
    wood: std({ map: wood }, 1.2),
    metal: std({ map: concrete, roughness: 0.48, metalness: 0.55 }),
    rust: std({ map: gravel, roughness: 0.7, metalness: 0.35 }, 1.6),
    louvre: std({ map: louvre, roughness: 0.5, metalness: 0.4 }),
    paint: std({ roughness: 0.6 }, 0.6),
    dark: std({ roughness: 0.9 }, 0.3),
    leaf: std({ roughness: 0.75 }, 0.8),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.92, roughness: 0.07, envMapIntensity: 1.5 }),
    lit: new THREE.MeshBasicMaterial({ vertexColors: true }),
    // windows that look like ordinary glass by day and switch on after dark
    winWarm: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.92, roughness: 0.07, envMapIntensity: 1.5, emissive: 0xffb45e, emissiveIntensity: 0 }),
    winCool: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.92, roughness: 0.07, envMapIntensity: 1.5, emissive: 0xbcd4ff, emissiveIntensity: 0 }),
    lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  for (const [k, t] of Object.entries(signs.textures)) mats[k] = new THREE.MeshBasicMaterial({ map: t, vertexColors: true });
  return { mats, signs, facadeTex: facadeTextures() };
}

/** window grid textures for the far city; one tile = 4 bays x 4 floors */
function facadeTextures() {
  return [0, 1, 2].map((kind) => {
    const [c, g] = canvas(256, 256);
    const [e, eg] = canvas(256, 256);
    noise(g, 256, kind === 2 ? 165 : 220, 25, 30);
    eg.fillStyle = "#000";
    eg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const ww = kind === 0 ? 30 : kind === 1 ? 52 : 60, wh = kind === 2 ? 54 : 40;
        const x = i * 64 + (64 - ww) / 2, y = j * 64 + (64 - wh) / 2;
        g.fillStyle = `rgb(${38 + r() * 40},${48 + r() * 44},${60 + r() * 52})`;
        g.fillRect(x, y, ww, wh);
        g.fillStyle = "rgba(235,225,205,.35)";
        if (r() < 0.35) g.fillRect(x, y, ww, wh * r() * 0.6);
        g.fillStyle = "rgba(20,18,16,.6)";
        g.fillRect(x + ww / 2 - 1, y, 2, wh);
        g.fillStyle = "rgba(255,245,230,.5)";
        g.fillRect(x - 2, y + wh, ww + 4, 3);
        if (r() < 0.3) {
          eg.fillStyle = r() < 0.75 ? `rgb(255,${180 + r() * 40},${100 + r() * 50})` : "rgb(190,220,255)";
          eg.fillRect(x, y, ww, wh);
        }
      }
    const mk = (cv: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.repeat.set(1 / 13, 1 / 14.4);
      return t;
    };
    return { map: mk(c), emissiveMap: mk(e) };
  });
}
