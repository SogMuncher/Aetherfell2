// Where the eyes are in a painted picture of a body, and in the world as that picture is drawn: what shines there sits on them in any pose, from any side
import { codeRegion } from '../spriteInk';
import type { Sprite } from './sprites';

type Spot = readonly [x: number, y: number, near: number];
const found = new WeakMap<Sprite, readonly Spot[]>();

/** The middle of each eye (touching pixels of colour region `region`) and how near its surface stands (Sprite.shape). None: turned away, hidden or shut. */
export function eyesIn(s: Sprite, region: number): readonly Spot[] {
  const had = found.get(s);
  if (had) return had;
  const out: Spot[] = [];
  const code = s.code;
  const seen = new Set<number>();
  const isEye = (i: number): boolean => !!code?.[i] && codeRegion(code[i] ?? 0) === region;
  for (let i = 0; i < (code?.length ?? 0); i++) {
    if (seen.has(i) || !isEye(i)) continue;
    const todo = [i];
    seen.add(i);
    let [n, sx, sy, near] = [0, 0, 0, 0];
    for (let k = todo.pop(); k !== undefined; k = todo.pop()) {
      const x = k % s.w;
      n++;
      sx += x + 0.5;
      sy += Math.floor(k / s.w) + 0.5;
      near = Math.max(near, s.shape?.[k * 4] ?? 0);
      for (const j of [x > 0 ? k - 1 : -1, x < s.w - 1 ? k + 1 : -1, k - s.w, k + s.w]) if (!seen.has(j) && isEye(j)) seen.add(j), todo.push(j);
    }
    out.push([sx / n, sy / n, near / 255]);
  }
  found.set(s, out);
  return out;
}

/** Those eyes in the world, a hair before the picture as seen from `cam`; the picture stands with its foot at (x, y, z). */
export function eyesAt(b: { x: number; y: number; z: number; sprite: Sprite; scale: number }, region: number, cam: { x: number; y: number; z: number }): [number, number, number][] {
  const s = b.sprite;
  const [dx, dy] = [b.x - cam.x, b.y - cam.y];
  const d = Math.hypot(dx, dy);
  if (d < 0.5) return [];
  return eyesIn(s, region).map(([px, py, near]) => {
    const across = (px / s.w - 0.5) * s.worldW * b.scale;
    const up = ((1 - py / s.h) * s.worldH - (s.foot ?? 0)) * b.scale;
    const [x, y, z] = [b.x - (dy / d) * across, b.y + (dx / d) * across, b.z + up];
    // Toward the eye along the line it is seen by, so it stays on the same pixel.
    const k = Math.min(0.5, ((near * (s.worldW / 2 + s.worldH)) * b.scale + 0.04) / d);
    return [x + (cam.x - x) * k, y + (cam.y - y) * k, z + (cam.z - z) * k];
  });
}
