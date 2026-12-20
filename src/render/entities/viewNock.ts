// The shaft set to a drawn bow in the first-person view: from by the cheek to the grip, drawn as the same strip it flies as
import type { ItemId } from '../../types';
import type { Surface } from '../vfx/glow';
import { flightStrip } from './flightStrip';

type V3 = { x: number; y: number; z: number };

/** Nearer than this (m) the shaft is past the eye's own edge of view. */
const NEAREST = 0.2;

/**
 * The shaft lies from `nock` (by the cheek, m from the eye: x right, y up, z ahead) to `tip`, each square of its strip
 * projected with the view's focal length (`thin` of its picture's width: the picture's pixels are coarse) and lit like the held item.
 */
export function drawNock(vp: Surface, id: ItemId, nock: V3, tip: V3, focal: number, thin: number, r: number, g: number, b: number): void {
  const strip = flightStrip(id);
  if (!strip) return;
  const W = vp.width;
  const H = vp.height;
  const F = focal * H;
  const px = vp.pixels;
  for (const dot of strip.dots) {
    const x = nock.x + (tip.x - nock.x) * dot.at;
    const y = nock.y + (tip.y - nock.y) * dot.at;
    const z = nock.z + (tip.z - nock.z) * dot.at;
    if (z < NEAREST) continue;
    const sx = W / 2 + (x * F) / z;
    const sy = H / 2 - (y * F) / z;
    const half = Math.max(0.5, (dot.sprite.worldW * thin * F) / z / 2);
    const c = dot.sprite.px[0] ?? 0;
    const cr = Math.min(255, (c & 255) * r);
    const cg = Math.min(255, ((c >>> 8) & 255) * g);
    const cb = Math.min(255, ((c >>> 16) & 255) * b);
    const col = (0xff000000 | (cb << 16) | (cg << 8) | cr) >>> 0;
    const x0 = Math.max(0, Math.floor(sx - half));
    const x1 = Math.min(W - 1, Math.ceil(sx + half) - 1);
    const y0 = Math.max(0, Math.floor(sy - half));
    const y1 = Math.min(H - 1, Math.ceil(sy + half) - 1);
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) px[yy * W + xx] = col;
  }
}
