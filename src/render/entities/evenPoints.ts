// A thing's pixels in broad patches of one colour, for drawing in whole squares (gpu/gpuPixelGrid.ts): those of one small block share their colour, facing and openness
import { type BodyPoints, POINT_BYTES } from './bodyPoints';

/** Cells to a block, each way. */
const BLOCK = 2;

const made = new WeakMap<BodyPoints, Uint8Array>();
/** `set.data` over again, evened out. Leaves and wood, and one colour region and another, never mix. */
export function evenPoints(set: BodyPoints): Uint8Array {
  let to = made.get(set);
  if (to) return to;
  to = set.data.slice();
  made.set(set, to);
  const signed = new Int8Array(to.buffer, to.byteOffset, to.length);
  const blocks = new Map<number, number>();
  const of = new Uint32Array(set.n);
  // Colour (3), facing (3), openness, how many.
  const sums: number[] = [];
  const at = (b: number): number => (to as Uint8Array)[b] as number;
  for (let i = 0, b = 0; i < set.n; i++, b += POINT_BYTES) {
    const own = at(b + 7) < 255 ? at(b + 4) : 255;
    const key = ((((at(b) / BLOCK) | 0) * 128 + ((at(b + 1) / BLOCK) | 0)) * 128 + ((at(b + 2) / BLOCK) | 0)) * 512 + own * 2 + (at(b + 11) & 1);
    let k = blocks.get(key);
    if (k === undefined) blocks.set(key, (k = sums.length)), sums.push(0, 0, 0, 0, 0, 0, 0, 0);
    of[i] = k;
    const l = own < 255 ? 1 : 0;
    for (let c = 0; c < 3; c++) (sums[k + c]! += at(b + 4 + c + l)), (sums[k + 3 + c]! += signed[b + 8 + c] as number);
    sums[k + 6]! += at(b + 3);
    sums[k + 7]!++;
  }
  for (let i = 0, b = 0; i < set.n; i++, b += POINT_BYTES) {
    const k = of[i] as number;
    const n = sums[k + 7] as number;
    const l = at(b + 7) < 255 ? 1 : 0;
    const long = Math.hypot(sums[k + 3] as number, sums[k + 4] as number, sums[k + 5] as number) || 1;
    for (let c = 0; c < 3; c++) (to[b + 4 + c + l] = Math.round((sums[k + c] as number) / n)), (signed[b + 8 + c] = Math.round(((sums[k + 3 + c] as number) / long) * 127));
    to[b + 3] = Math.round((sums[k + 6] as number) / n);
  }
  return to;
}
