// Light for the making road: pictures painted for the scene (facing and openness per pixel) lit by the sky, the low sun and fires where they really stand
import type { Sprite } from '../../entities/sprites';
import { codeColour } from '../../spriteInk';

export interface Lamp {
  x: number;
  h: number;
  z: number;
  /** Colour times strength, and how far it carries (m). */
  rgb: [number, number, number];
  reach: number;
}

export interface Sky {
  /** What the sky sheds from above, and the low sun's strength (it stands ahead, over the end of the road). */
  shed: readonly number[];
  sun: number;
}

/** A picture with its colours worked out, ready to be lit. */
export interface Ink {
  w: number;
  h: number;
  px: Uint32Array;
  shape?: Uint8Array;
  sprite: Sprite;
}

export function ink(sprite: Sprite, colours?: Uint32Array): Ink {
  const px = new Uint32Array(sprite.px);
  if (sprite.code && colours) for (let i = 0; i < px.length; i++) if (px[i] && sprite.code[i]) px[i] = (codeColour(sprite.code[i]!, colours) | 0xff000000) >>> 0;
  return { w: sprite.w, h: sprite.h, px, sprite, ...(sprite.shape ? { shape: sprite.shape } : {}) };
}

/** The lamps that reach within `r` metres of a spot. */
export const near = (lamps: readonly Lamp[], x: number, z: number, r: number): Lamp[] => lamps.filter((l) => Math.hypot(l.x - x, l.z - z) < l.reach + r);

/**
 * Lights every pixel of `a` standing at (x, z), its foot `lift` m up, `ppm` pixels to the metre. `glow` is added on top
 * (a thing touched), `least` is light it always has, `haze` [r, g, b, share] is the air between.
 */
export function lightUp(a: Ink, out: Uint32Array, x: number, z: number, lift: number, ppm: number, lamps: readonly Lamp[], sky: Sky, haze: readonly number[], glow = 0, least = 0): void {
  const { w, h, px, shape } = a;
  const own = near(lamps, x, z, Math.max(w, h) / ppm / 2);
  const k = 1 - (haze[3] ?? 0);
  const hr = haze[0]! * haze[3]! + glow * 70;
  const hg = haze[1]! * haze[3]! + glow * 52;
  const hb = haze[2]! * haze[3]! + glow * 22;
  const [sr, sg, sb] = [sky.shed[0]!, sky.shed[1]!, sky.shed[2]!];
  for (let j = 0; j < h; j++) {
    const up = lift + (h - 1 - j) / ppm;
    for (let i = 0; i < w; i++) {
      const o = j * w + i;
      const c = px[o]!;
      if (!c) {
        out[o] = 0;
        continue;
      }
      const fx = shape?.[o * 4 + 1] ? (shape[o * 4 + 1]! - 128) / 127 : 0;
      const fy = shape?.[o * 4 + 2] ? (shape[o * 4 + 2]! - 128) / 127 : 0;
      const fz = Math.sqrt(Math.max(0, 1 - fx * fx - fy * fy));
      const open = shape ? shape[o * 4 + 3]! / 255 : 1;
      const shed = open * (0.62 + 0.38 * fy);
      const sun = sky.sun * Math.max(0, fx * 0.86 + fy * 0.3 + fz * 0.12) * open;
      let r = sr * shed + sun + least;
      let g = sg * shed + sun * 0.8 + least;
      let b = sb * shed + sun * 0.52 + least;
      const wx = x + (i - w / 2) / ppm;
      for (const l of own) {
        const dx = l.x - wx;
        const dy = l.h - up;
        const dz = z - l.z;
        const d2 = dx * dx + dy * dy + dz * dz + 0.05;
        if (d2 > l.reach * l.reach) continue;
        const d = Math.sqrt(d2);
        // Wrapped a little round the edge: a flame is wide, not a point.
        const face = (fx * dx + fy * dy + fz * dz) / d;
        const f = Math.max(0, face * 0.82 + 0.18) * (1 - d / l.reach) ** 2 * (0.35 + 0.65 * open);
        r += l.rgb[0] * f;
        g += l.rgb[1] * f;
        b += l.rgb[2] * f;
      }
      const R = (c & 255) * r * k + hr;
      const G = ((c >>> 8) & 255) * g * k + hg;
      const B = ((c >>> 16) & 255) * b * k + hb;
      out[o] = (0xff000000 | ((B > 255 ? 255 : B) << 16) | ((G > 255 ? 255 : G) << 8) | (R > 255 ? 255 : R)) >>> 0;
    }
  }
}
