import * as THREE from "three";

type Draw = (g: CanvasRenderingContext2D, w: number, h: number, t: number) => void;

const FONT = "'Helvetica Neue', Arial, sans-serif";
const NARROW = "'Oswald','Arial Narrow','Roboto Condensed', Impact, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, maxW: number, font = FONT, align: CanvasTextAlign = "center") {
  g.font = `900 ${size}px ${font}`;
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillText(s, x, y, maxW);
}

function fill(g: CanvasRenderingContext2D, c: string, x: number, y: number, w: number, h: number) {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}

function burger(g: CanvasRenderingContext2D, cx: number, cy: number, w: number) {
  const h = w * 0.62;
  const layer = (y: number, hh: number, c: string, rad: number) => {
    g.fillStyle = c;
    g.beginPath();
    g.roundRect(cx - w / 2, y, w, hh, rad);
    g.fill();
  };
  g.fillStyle = "#d98a2b";
  g.beginPath();
  g.ellipse(cx, cy - h * 0.15, w / 2, h * 0.38, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = "#fbe3a6";
  for (let i = 0; i < 38; i++) {
    const a = i * 2.4, d = Math.sqrt(i / 38) * 0.4;
    g.beginPath();
    g.ellipse(cx + Math.cos(a) * d * w, cy - h * 0.3 + Math.sin(a) * d * h * 0.3, 5, 3, a, 0, 7);
    g.fill();
  }
  g.fillStyle = "#4f9b32";
  for (let i = 0; i < 12; i++) {
    g.beginPath();
    g.arc(cx - w / 2 + (i + 0.5) * (w / 12), cy - h * 0.12, w / 20, 0, 7);
    g.fill();
  }
  layer(cy - h * 0.1, h * 0.1, "#b7301f", 12);
  layer(cy, h * 0.17, "#4a2314", 22);
  g.fillStyle = "#ffc21e";
  g.beginPath();
  g.moveTo(cx - w * 0.5, cy);
  g.lineTo(cx + w * 0.5, cy);
  for (let i = 5; i >= 0; i--) g.lineTo(cx - w * 0.5 + (i * w) / 5, cy + (i % 2 ? h * 0.14 : h * 0.03));
  g.fill();
  layer(cy + h * 0.17, h * 0.12, "#4a2314", 22);
  layer(cy + h * 0.28, h * 0.17, "#cf8127", 40);
}

const defs: Record<string, [number, number, Draw]> = {
  sInspire: [512, 640, (g, w, h, t) => {
    fill(g, "#f4f3ef", 0, 0, w, h);
    const msg = "GET INSPIRED";
    const n = Math.min(msg.length, Math.floor((t * 4 + 9) % 22));
    const s = msg.slice(0, n);
    text(g, s.slice(0, 3), 56, h * 0.38, 150, "#17151b", w - 90, NARROW, "left");
    const rest = s.slice(4);
    const grad = g.createLinearGradient(50, 0, w, 0);
    grad.addColorStop(0, "#25163f");
    grad.addColorStop(1, "#8b2fc9");
    g.font = `900 150px ${NARROW}`;
    g.fillStyle = grad;
    g.textAlign = "left";
    g.fillText(rest, 56, h * 0.62, w - 100);
  }],
  sGeneral: [512, 640, (g, w) => {
    fill(g, "#e9edf0", 0, 0, w, 640);
    fill(g, "#0b2238", 0, 0, w, 96);
    text(g, "FINANCE SAFE", w / 2, 50, 58, "#6fe3ff", w - 40, NARROW);
    text(g, "07", 60, 150, 54, "#222", 100);
    g.fillStyle = "#30343a";
    g.beginPath(); g.roundRect(170, 250, 240, 95, 40); g.fill();
    g.beginPath(); g.roundRect(220, 205, 130, 80, 30); g.fill();
    fill(g, "#0a7d55", 30, 400, w - 60, 120);
    text(g, "GENERAL", w / 2, 462, 104, "#fff", w - 80, NARROW);
    text(g, "AVAILABLE NOW", w / 2, 575, 52, "#11151a", w - 60, NARROW);
  }],
  sTicker: [1024, 64, (g, w, h, t) => {
    fill(g, "#101318", 0, 0, w, h);
    const s = "MARKETS OPEN  ▲ 1.24%   ·   NIGHTLINE 20:00   ·   SUPERDRIP — FRESH ALL DAY   ·   ";
    g.font = `700 40px ${FONT}`;
    const L = g.measureText(s).width;
    g.textAlign = "left"; g.textBaseline = "middle"; g.fillStyle = "#ffb347";
    for (let x = -((t * 90) % L); x < w; x += L) g.fillText(s, x, h / 2 + 2);
  }],
  sSide: [64, 512, (g, w, h, t) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    const o = (t * 0.08) % 1;
    ["#1b4fd8", "#27b3ff", "#123a9c", "#1b4fd8"].forEach((c, i) => gr.addColorStop(i / 3, c));
    fill(g, gr as unknown as string, 0, 0, w, h);
    g.fillStyle = "rgba(255,255,255,.65)";
    for (let i = 0; i < 9; i++) g.fillRect(10, ((i / 9 + o) % 1) * h, w - 20, 6);
  }],
  sTriple: [768, 1024, (g, w, h) => {
    fill(g, "#c5241c", 0, 0, w, h);
    g.strokeStyle = "#f6e9cf"; g.lineWidth = 10; g.strokeRect(18, 18, w - 36, h - 36);
    text(g, "TRIPLE", w / 2, 130, 196, "#fdf3dc", w - 70, SERIF);
    text(g, "CHEESE", w / 2, 305, 196, "#fdf3dc", w - 70, SERIF);
    text(g, "CHEESE", w / 2, 455, 150, "#f4d68c", w - 110, SERIF);
    burger(g, w / 2, 660, 590);
    text(g, "CHEESE", w / 2, 880, 150, "#fdf3dc", w - 110, SERIF);
    text(g, "SINCE 1962 · OPEN LATE", w / 2, 975, 42, "#f4d68c", w - 80);
  }],
  sDrip: [1024, 160, (g, w, h) => {
    fill(g, "#1c3f9e", 0, 0, w, h);
    text(g, "S U P E R D R I P", w / 2, h / 2 + 4, 100, "#f3f6ff", w - 60, NARROW);
  }],
  sDripV: [160, 1024, (g, w, h) => {
    fill(g, "#1d47b5", 0, 0, w, h);
    "SUPERDRIP".split("").forEach((c, i) => text(g, c, w / 2, 65 + i * 112, 112, "#fff", w - 20, NARROW));
  }],
  sSunny: [1024, 576, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, "#ffd31a"); gr.addColorStop(0.55, "#ff8a00"); gr.addColorStop(1, "#d6215b");
    fill(g, gr as unknown as string, 0, 0, w, h);
    fill(g, "#159b63", 0, h * 0.68, w, h * 0.32);
    g.fillStyle = "#fff6c9";
    g.beginPath(); g.arc(w * 0.77, h * 0.34, 125, 0, 7); g.fill();
    text(g, "SUNNY", 60, h * 0.25, 190, "#fff", w * 0.58, NARROW, "left");
    text(g, "SIDE UP", 60, h * 0.52, 170, "#241407", w * 0.58, NARROW, "left");
    text(g, "cold pressed citrus", w / 2, h * 0.84, 74, "#fff", w - 80, SERIF);
  }],
  sVR: [256, 192, (g, w, h) => {
    fill(g, "#0c0f14", 0, 0, w, h);
    text(g, "VR", w / 2, 72, 112, "#fff", w - 20);
    fill(g, "#19c37d", 20, 135, w - 40, 40);
    text(g, "ARCADE · FL 2", w / 2, 156, 26, "#04140d", w - 50);
  }],
  sRed: [256, 192, (g, w, h) => {
    fill(g, "#c81e3c", 0, 0, w, h);
    text(g, "LIVE", w / 2, 74, 92, "#fff", w - 20, NARROW);
    text(g, "TONIGHT 8PM", w / 2, 145, 40, "#ffe1e6", w - 20, NARROW);
  }],
  sFinance: [512, 128, (g, w, h) => {
    fill(g, "#1769d2", 0, 0, w, h);
    text(g, "FINANCE", w / 2, h / 2 + 4, 98, "#fff", w - 40, NARROW);
  }],
  sShops: [1024, 128, (g, w, h) => {
    const names = ["PIZZA", "DELI 24/7", "BOOKS", "COFFEE", "PHARMACY", "NOODLES"];
    const cols = ["#b3241c", "#1d5b3a", "#15202b", "#d98c18", "#1d4f9e", "#5b2a6e"];
    names.forEach((n, i) => {
      fill(g, cols[i], (i * w) / 6, 0, w / 6 - 5, h);
      text(g, n, ((i + 0.5) * w) / 6, h / 2, 44, "#fff", w / 6 - 24, NARROW);
    });
  }],
  sTheatre: [1024, 192, (g, w, h) => {
    fill(g, "#f7efdc", 0, 0, w, h);
    text(g, "THE ORPHEUM", w / 2, 70, 100, "#7a1414", w - 60, SERIF);
    text(g, "NIGHTSHIFT — A CITY STORY — NOW PLAYING", w / 2, 152, 40, "#1a1a1a", w - 60);
  }],
  sFitness: [128, 640, (g, w, h) => {
    fill(g, "#101010", 0, 0, w, h);
    for (let i = 0; i < 7; i++) text(g, "FITNESS", w / 2, 50 + i * 88, 34, "#fff", w - 10);
  }],
};

export function signTextures() {
  const textures: Record<string, THREE.CanvasTexture> = {};
  const live: { g: CanvasRenderingContext2D; w: number; h: number; d: Draw; t: THREE.CanvasTexture }[] = [];
  for (const [name, [w, h, d]] of Object.entries(defs)) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d")!;
    d(g, w, h, 2.5);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    textures[name] = t;
    if (name === "sInspire" || name === "sTicker" || name === "sSide") live.push({ g, w, h, d, t });
  }
  let last = -1;
  return {
    textures,
    update(time: number) {
      const step = Math.floor(time * 10);
      if (step === last) return;
      last = step;
      for (const l of live) {
        l.d(l.g, l.w, l.h, time);
        l.t.needsUpdate = true;
      }
    },
  };
}
