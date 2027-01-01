import * as THREE from "three";
let seed = 7;
const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return [c, c.getContext("2d")];
}
export function toTexture(c, srgb = true) {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 16;
    if (srgb)
        t.colorSpace = THREE.SRGBColorSpace;
    return t;
}
/** multi-scale speckle and stains, drawn tileable */
function grime(g, s, amt, blobs = 90) {
    for (let i = 0; i < blobs; i++) {
        const x = R() * s, y = R() * s, r = 8 + R() * R() * s * 0.22;
        const dark = R() < 0.62;
        for (const ox of [-s, 0, s])
            for (const oy of [-s, 0, s]) {
                if (x + ox + r < 0 || x + ox - r > s || y + oy + r < 0 || y + oy - r > s)
                    continue;
                const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
                gr.addColorStop(0, dark ? `rgba(30,24,18,${amt})` : `rgba(255,250,240,${amt})`);
                gr.addColorStop(1, "rgba(0,0,0,0)");
                g.fillStyle = gr;
                g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
            }
    }
    const img = g.getImageData(0, 0, s, s);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
        const n = (R() - 0.5) * 30;
        d[i] += n;
        d[i + 1] += n;
        d[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
}
export function surface(kind) {
    const s = 512;
    const [c, g] = canvas(s, s);
    const fill = (col) => {
        g.fillStyle = col;
        g.fillRect(0, 0, s, s);
    };
    if (kind === "brick") {
        // 2.4 m tile: 32 courses, 11 bricks
        fill("#b8ada0");
        const bh = s / 32, bw = s / 10;
        for (let j = 0; j < 32; j++)
            for (let i = -1; i < 11; i++) {
                const l = 74 + R() * 22 - (R() < 0.07 ? 20 : 0);
                g.fillStyle = `hsl(${18 + R() * 8},${6 + R() * 10}%,${l}%)`;
                g.fillRect(i * bw + (j % 2) * bw * 0.5 + 1, j * bh + 1, bw - 2.5, bh - 2.5);
            }
        grime(g, s, 0.16);
    }
    else if (kind === "stucco") {
        fill("#d6d2ca");
        grime(g, s, 0.13, 160);
        g.strokeStyle = "rgba(60,50,40,.22)";
        for (let i = 0; i < 26; i++) {
            const x = R() * s, y = R() * s;
            g.lineWidth = 1 + R() * 3;
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(x + (R() - 0.5) * 6, y + 30 + R() * 110);
            g.stroke();
        }
        g.fillStyle = "rgba(70,60,50,.25)";
        for (let y = 0; y < s; y += 128)
            g.fillRect(0, y, s, 2);
    }
    else if (kind === "asphalt") {
        fill("#8c8c8e");
        grime(g, s, 0.2, 120);
        for (let i = 0; i < 9; i++) {
            g.fillStyle = `rgba(35,35,38,${0.15 + R() * 0.25})`;
            g.fillRect(R() * s, R() * s, 20 + R() * 90, 10 + R() * 60);
        }
        g.strokeStyle = "rgba(20,20,22,.45)";
        for (let i = 0; i < 18; i++) {
            let x = R() * s, y = R() * s;
            g.beginPath();
            g.moveTo(x, y);
            for (let k = 0; k < 8; k++)
                g.lineTo((x += (R() - 0.5) * 30), (y += R() * 22));
            g.stroke();
        }
    }
    else if (kind === "roof") {
        fill("#9a9691");
        grime(g, s, 0.28, 150);
        g.fillStyle = "rgba(30,28,26,.3)";
        for (let x = 0; x < s; x += 96)
            g.fillRect(x, 0, 3, s);
        for (let i = 0; i < 900; i++) {
            g.fillStyle = R() < 0.5 ? "rgba(255,245,225,.35)" : "rgba(20,15,10,.4)";
            g.fillRect(R() * s, R() * s, 1 + R() * 4, 1 + R() * 3);
        }
    }
    else if (kind === "paver" || kind === "walk") {
        fill("#77716a");
        const n = kind === "paver" ? 16 : 6;
        const w = s / n;
        for (let j = 0; j < n; j++)
            for (let i = 0; i < n; i++) {
                const l = 70 + R() * 20;
                g.fillStyle = `hsl(30,6%,${l}%)`;
                g.fillRect(i * w + 1.5, j * w + 1.5, w - 3, w - 3);
            }
        grime(g, s, 0.14);
    }
    else if (kind === "wood") {
        fill("#d8c0a0");
        for (let i = 0; i < 500; i++) {
            g.fillStyle = `rgba(${R() < 0.5 ? "60,35,15" : "255,225,180"},${R() * 0.28})`;
            g.fillRect(R() * s, R() * s, 1 + R() * 3, 30 + R() * 180);
        }
        grime(g, s, 0.16);
    }
    else {
        fill("#c4c4c2");
        grime(g, s, 0.15, 70);
        g.fillStyle = "rgba(110,60,25,.16)";
        for (let i = 0; i < 60; i++)
            g.fillRect(R() * s, R() * s, 2 + R() * 5, 10 + R() * 50);
        g.fillStyle = "rgba(40,40,40,.25)";
        for (let y = 0; y < s; y += 170)
            g.fillRect(0, y, s, 2);
    }
    return toTexture(c);
}
/** facade atlas for distant buildings: 8 bays x 8 floors, plus matching night-light map */
export function facade(style) {
    const s = 512;
    const [c, g] = canvas(s, s);
    const [e, h] = canvas(s, s);
    h.fillStyle = "#000";
    h.fillRect(0, 0, s, s);
    g.fillStyle = ["#e4dcd0", "#d8d0c4", "#59636d"][style];
    g.fillRect(0, 0, s, s);
    grime(g, s, 0.1, 40);
    const w = s / 8;
    for (let j = 0; j < 8; j++)
        for (let i = 0; i < 8; i++) {
            const x = i * w, y = j * w;
            const ww = style === 2 ? w - 4 : style === 1 ? w * 0.7 : w * 0.46;
            const wh = style === 2 ? w * 0.74 : w * 0.62;
            const gr = g.createLinearGradient(0, y, 0, y + wh);
            const l = 14 + R() * 20;
            gr.addColorStop(0, `hsl(210,18%,${l + 12}%)`);
            gr.addColorStop(1, `hsl(215,22%,${l}%)`);
            if (style !== 2) {
                g.fillStyle = "rgba(255,250,240,.7)";
                g.fillRect(x + (w - ww) / 2 - 3, y + 8 + wh, ww + 6, 4);
                g.fillStyle = "rgba(0,0,0,.35)";
                g.fillRect(x + (w - ww) / 2 - 2, y + 7, ww + 4, wh);
            }
            g.fillStyle = gr;
            g.fillRect(x + (w - ww) / 2, y + 9, ww, wh - 3);
            g.fillStyle = "rgba(200,205,210,.35)";
            g.fillRect(x + w / 2 - 1, y + 9, 2, wh - 3);
            if (R() < 0.26) {
                h.fillStyle = R() < 0.75 ? `hsl(36,90%,${45 + R() * 25}%)` : `hsl(200,60%,${55 + R() * 20}%)`;
                h.fillRect(x + (w - ww) / 2, y + 9, ww, wh - 3);
            }
        }
    return { map: toTexture(c), emissive: toTexture(e) };
}
export function sign(w, h, draw) {
    const [c, g] = canvas(w, h);
    g.textAlign = "center";
    g.textBaseline = "middle";
    draw(g, w, h);
    const t = toTexture(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
}
const font = (px) => `900 ${px}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
export function text(g, s, x, y, px, col, max) {
    g.font = font(px);
    g.fillStyle = col;
    g.fillText(s, x, y, max);
}
function burger(g, x, y, r) {
    const layer = (col, dy, h, wd = 1) => {
        g.fillStyle = col;
        g.beginPath();
        g.roundRect(x - r * wd, y + dy, r * 2 * wd, h, h / 2);
        g.fill();
    };
    g.fillStyle = "#e09a3e";
    g.beginPath();
    g.ellipse(x, y - r * 0.28, r, r * 0.55, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = "#fbe7b8";
    for (let i = 0; i < 30; i++)
        g.fillRect(x + (R() - 0.5) * r * 1.4, y - r * 0.72 + R() * r * 0.3, 7, 4);
    layer("#5fa843", -r * 0.3, r * 0.15, 1.08);
    layer("#f2b81d", -r * 0.18, r * 0.14, 1.02);
    layer("#5a2c14", -r * 0.06, r * 0.22);
    layer("#f2b81d", r * 0.14, r * 0.12, 1.04);
    layer("#5a2c14", r * 0.24, r * 0.2);
    layer("#c93a25", r * 0.42, r * 0.1, 0.96);
    layer("#d98d35", r * 0.5, r * 0.3, 0.98);
}
export const signs = {
    inspired: () => sign(768, 1024, (g, w, h) => {
        g.fillStyle = "#f4f2ee";
        g.fillRect(0, 0, w, h);
        text(g, "GET", w / 2, 270, 300, "#16131c", w - 60);
        text(g, "INSPIRED", w / 2, 540, 250, "#3a1f9e", w - 60);
        g.fillStyle = "#e8452c";
        g.fillRect(90, 720, w - 180, 14);
        text(g, "THE CITY IS YOURS", w / 2, 820, 72, "#16131c", w - 100);
    }),
    general: () => sign(768, 900, (g, w, h) => {
        g.fillStyle = "#eef0f0";
        g.fillRect(0, 0, w, h);
        g.fillStyle = "#0d6fc0";
        g.fillRect(0, 0, w, 150);
        text(g, "FINANCE SAFE", w / 2, 78, 100, "#fff", w - 40);
        text(g, "07", 90, 240, 90, "#222");
        g.fillStyle = "#33363a";
        g.beginPath();
        g.roundRect(230, 300, 420, 260, 60);
        g.fill();
        g.fillStyle = "#777c82";
        g.beginPath();
        g.arc(440, 430, 80, 0, 7);
        g.fill();
        g.fillStyle = "#0e9b67";
        g.fillRect(0, 620, w, 170);
        text(g, "GENERAL", w / 2, 710, 160, "#fff", w - 40);
        text(g, "AVAILABLE NOW", w / 2, 845, 80, "#16131c", w - 40);
    }),
    cheese: () => sign(1024, 1024, (g, w, h) => {
        g.fillStyle = "#c6231d";
        g.fillRect(0, 0, w, h);
        text(g, "TRIPLE", w / 2, 130, 230, "#fff3df", w - 60);
        text(g, "CHEESE", w / 2, 340, 240, "#fff3df", w - 60);
        burger(g, w / 2, 660, 300);
        text(g, "CHEESE • CHEESE", w / 2, 940, 110, "#ffd23f", w - 60);
    }),
    vertical: (word, bg, fg) => sign(192, 1024, (g, w, h) => {
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = fg;
        g.lineWidth = 6;
        g.strokeRect(10, 10, w - 20, h - 20);
        const step = (h - 60) / word.length;
        [...word].forEach((ch, i) => text(g, ch, w / 2, 30 + step * (i + 0.5), Math.min(150, step * 1.05), fg));
    }),
    banner: (word, bg, fg, sub) => sign(1024, 192, (g, w, h) => {
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
        text(g, word, w / 2, sub ? 78 : h / 2, sub ? 130 : 150, fg, w - 60);
        if (sub)
            text(g, sub, w / 2, 160, 44, fg, w - 60);
    }),
    sunburst: () => sign(1024, 512, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, "#ffcf1f");
        gr.addColorStop(0.55, "#ff6a1a");
        gr.addColorStop(1, "#16a06a");
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = "rgba(255,255,255,.2)";
        for (let i = 0; i < 18; i += 2) {
            g.beginPath();
            g.moveTo(w * 0.72, h / 2);
            g.arc(w * 0.72, h / 2, w, (i / 18) * 6.283, ((i + 1) / 18) * 6.283);
            g.fill();
        }
        text(g, "SUNNY SIDE", w / 2, 190, 190, "#fff", w - 60);
        text(g, "FRESH EVERY MORNING", w / 2, 370, 92, "#231a10", w - 80);
    }),
};
