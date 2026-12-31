/**
 * Colour handling for authored values.
 *
 * The car table stores paint as design-space sRGB triplets (`[0.09, 0.02, 0.45]`), the way a
 * colour picker reports them. `new THREE.Color(r, g, b)` does NOT assume that: it writes the
 * numbers straight into the working space, which is linear. Measured on r188:
 *
 *   new Color(0.5, 0.5, 0.5)                 -> linear 0.50000
 *   new Color().setRGB(0.5, 0.5, 0.5, SRGB)  -> linear 0.21404
 *
 * For the dark liveries in this game the error is far worse than 2.3×: 0.09 linear instead of
 * 0.0075 is 12× too bright. That is what "the colours look wrong" is — paint rendering chalky and
 * washed out — and it is doubly visible because the garage swatches are CSS, which IS sRGB, so
 * the car in the garage and the car on the track were showing two different colours.
 *
 * Hex literals (`new Color(0x1b2a44)`) are already converted by three, so they are left alone;
 * only the numeric triplets coming from the spec table need this.
 */

import { Color, SRGBColorSpace } from 'three';

export type Triplet = readonly [number, number, number];

/** sRGB-encoded triplet -> Color in the renderer's linear working space. */
export function srgbTriplet([r, g, b]: Triplet): Color {
  return new Color().setRGB(r, g, b, SRGBColorSpace);
}

/** The same triplet as a CSS colour, which is how the garage draws its swatches. */
export function tripletToCss([r, g, b]: Triplet): string {
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  return `rgb(${ch(r)}, ${ch(g)}, ${ch(b)})`;
}

/**
 * sRGB-encoded triplet converted to LINEAR components, without going through a Color — used by
 * anything that needs raw linear floats, like the environment texture and the minimap glow.
 */
export function linearTriplet(t: Triplet): [number, number, number] {
  return t.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
}

/** Relative luminance of a linear triplet — used to keep bright liveries from blowing out. */
export function luma([r, g, b]: readonly number[]): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
