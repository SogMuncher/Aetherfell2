// A gloved fist painted straight into the first-person view: on a glider's brake, empty-handed, or raised to cast.
import type { Surface } from '../vfx/glow';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const rgb = (r: number, g: number, b: number): number => (0xff000000 | (clamp(b, 0, 255) << 16) | (clamp(g, 0, 255) << 8) | clamp(r, 0, 255)) >>> 0;

/**
 * A gloved fist (`glove` colour, lit by `lr`/`lg`/`lb`), its thumb toward the middle of the view (`side` -1 left hand, 1 right),
 * `size` px from its middle to its knuckles; round a wooden bar of colour `bar` when it grips one (a glider's brake).
 */
export function paintFist(vp: Surface, hx: number, hy: number, size: number, side: number, lr: number, lg: number, lb: number, glove: number, bar?: number): void {
  const W = vp.width;
  const H = vp.height;
  const px = vp.pixels;
  const gr = (glove >> 16) & 255, gg = (glove >> 8) & 255, gb = glove & 255;
  // The bar: a short rod through the fist, poking out on both sides.
  if (bar !== undefined) {
    const wr = (bar >> 16) & 255, wg = (bar >> 8) & 255, wb = bar & 255;
    const bw = size * 1.25;
    const bh = Math.max(1, size * 0.22);
    for (let y = Math.max(0, Math.floor(hy - size * 0.35 - bh)); y <= Math.min(H - 1, Math.ceil(hy - size * 0.35 + bh)); y++) {
      const ny = (y + 0.5 - (hy - size * 0.35)) / bh;
      if (ny < -1 || ny > 1) continue;
      for (let x = Math.max(0, Math.floor(hx - bw)); x <= Math.min(W - 1, Math.ceil(hx + bw)); x++) {
        const s = (0.55 + 0.45 * (1 - Math.abs(ny))) * (Math.abs(x + 0.5 - hx) > bw - 1 ? 0.5 : 1);
        px[y * W + x] = rgb(wr * s * lr, wg * s * lg, wb * s * lb);
      }
    }
  }
  // The fist: a rounded block with a row of knuckles on top and a thumb wrapped over the bar.
  const blob = (ox: number, oy: number, rx: number, ry: number, bright: number, knuckles: boolean): void => {
    for (let y = Math.max(0, Math.floor(oy - ry)); y <= Math.min(H - 1, Math.ceil(oy + ry)); y++) {
      const ny = (y + 0.5 - oy) / ry;
      for (let x = Math.max(0, Math.floor(ox - rx)); x <= Math.min(W - 1, Math.ceil(ox + rx)); x++) {
        const nx = (x + 0.5 - ox) / rx;
        const d = nx * nx + ny * ny * ny * ny;
        if (d > 1) continue;
        let s = bright * (0.45 + 0.5 * (1 - (ny + 1) / 2) + 0.15 * (1 - Math.abs(nx)));
        if (knuckles && ny < -0.35) s *= 0.82 + 0.18 * Math.cos(nx * Math.PI * 4);
        if (d > 0.8) s *= 0.45;
        px[y * W + x] = rgb(gr * s * lr, gg * s * lg, gb * s * lb);
      }
    }
  };
  blob(hx, hy, size * 0.8, size, 1, true);
  blob(hx - side * size * 0.62, hy - size * 0.3, size * 0.32, size * 0.42, 1.12, false);
}
