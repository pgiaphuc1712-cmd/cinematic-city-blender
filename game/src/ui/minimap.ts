/**
 * Track minimap.
 *
 * The transform is pure and tested; the canvas drawing is a few lines of obvious path code. The
 * point of a minimap in a racing game is not navigation, it is *who is where*: without it a rival
 * four corners away is invisible and the race reads as an empty track.
 */

export interface MapBounds { minX: number; maxX: number; minZ: number; maxZ: number }

export interface MapTransform {
  /** world x → canvas x */
  px: (x: number) => number;
  /** world z → canvas y (the map is seen from above with world −z at the top, matching chase view) */
  py: (z: number) => number;
  scale: number;
  bounds: MapBounds;
}

export function boundsOf(points: { x: number; z: number }[]): MapBounds {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  if (!Number.isFinite(minX)) return { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };
  return { minX, maxX, minZ, maxZ };
}

/**
 * Fit the circuit into w×h, preserving aspect ratio (a stretched track is a lying map), centred,
 * with `pad` pixels of margin. Degenerate extents collapse to a point at the centre rather than
 * dividing by zero.
 */
export function mapTransform(b: MapBounds, w: number, h: number, pad = 8): MapTransform {
  const ew = Math.max(1e-6, b.maxX - b.minX);
  const ez = Math.max(1e-6, b.maxZ - b.minZ);
  const availW = Math.max(1, w - pad * 2), availH = Math.max(1, h - pad * 2);
  const scale = Math.min(availW / ew, availH / ez);
  const usedW = ew * scale, usedH = ez * scale;
  const ox = pad + (availW - usedW) / 2;
  const oy = pad + (availH - usedH) / 2;
  return {
    scale,
    bounds: b,
    px: (x) => ox + (x - b.minX) * scale,
    py: (z) => oy + (b.maxZ - z) * scale,      // −z up: what the chase camera sees ahead
  };
}

/** Downsample a centreline so the map strokes ~300 segments no matter how dense the track is. */
export function thin<T>(items: T[], maxPoints: number): T[] {
  if (items.length <= maxPoints) return items;
  const stride = Math.ceil(items.length / maxPoints);
  const out: T[] = [];
  for (let i = 0; i < items.length; i += stride) out.push(items[i]);
  return out;
}

export interface MapDot {
  x: number; z: number;
  yaw: number;
  /** the player, drawn larger with a ring */
  me?: boolean;
  color?: string;
  /** a lap down: hollow */
  lapped?: boolean;
}

export interface Minimap {
  canvas: HTMLCanvasElement;
  /** cheap: only redraws the dots when the track outline has already been baked */
  setTrack(points: { x: number; z: number }[]): void;
  draw(dots: MapDot[]): void;
  dispose(): void;
}

export function createMinimap(size = 190): Minimap {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  canvas.className = 'minimap';
  const ctx = canvas.getContext('2d')!;

  let baked: HTMLCanvasElement | null = null;   // the outline never changes; bake it once
  let transform: MapTransform | null = null;

  return {
    canvas,

    setTrack(points) {
      if (!points.length) return;
      transform = mapTransform(boundsOf(points), size, size, 10);
      const layer = document.createElement('canvas');
      layer.width = size; layer.height = size;
      const c = layer.getContext('2d')!;
      c.strokeStyle = 'rgba(150,200,255,.42)';
      c.lineWidth = 3;
      c.lineJoin = 'round';
      c.beginPath();
      const t = thin(points, 320);
      t.forEach((p, i) => {
        const x = transform!.px(p.x), y = transform!.py(p.z);
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      });
      c.closePath();
      c.stroke();
      // start/finish marker on the first point
      const s0 = points[0];
      c.fillStyle = 'rgba(127,227,255,.9)';
      c.fillRect(transform.px(s0.x) - 2, transform.py(s0.z) - 2, 4, 4);
      baked = layer;
    },

    draw(dots) {
      if (!transform) return;
      ctx.clearRect(0, 0, size, size);
      if (baked) ctx.drawImage(baked, 0, 0);
      for (const d of dots) {
        const x = transform.px(d.x), y = transform.py(d.z);
        ctx.beginPath();
        if (d.me) {
          ctx.fillStyle = '#fff';
          ctx.arc(x, y, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#7fe3ff';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(x, y, 6.4, 0, Math.PI * 2);
          ctx.stroke();
          // heading tick: which way the car is pointing, so the map can be read while driving
          const [fx, fz] = [Math.sin(d.yaw), Math.cos(d.yaw)];
          ctx.beginPath();
          ctx.moveTo(x, y);
          // world −z maps to map-up, so forward z becomes a negative canvas y delta
          ctx.lineTo(x + fx * 8, y - fz * 8);
          ctx.strokeStyle = 'rgba(255,255,255,.85)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          ctx.fillStyle = d.lapped ? 'rgba(255,120,140,.5)' : (d.color ?? '#ff9d4d');
          ctx.arc(x, y, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },

    dispose() {
      baked = null;
      canvas.remove();
    },
  };
}
