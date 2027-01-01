// A thing's pixels in broad patches of one colour, for drawing in whole squares (gpu/gpuPixelGrid.ts): those of one small block all show one of them, never a blend (that washes out bark and leaves), and share their facing
import { type BodyPoints, POINT_BYTES } from './bodyPoints';
import { hash2 } from '../../sim/world/noise';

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
  // Facing (3), where the cell it shows lies, and that one's lot.
  const sums: number[] = [];
  const at = (b: number): number => set.data[b] as number;
  for (let i = 0, b = 0; i < set.n; i++, b += POINT_BYTES) {
    const own = at(b + 7) < 255 ? at(b + 4) : 255;
    const key = ((((at(b) / BLOCK) | 0) * 128 + ((at(b + 1) / BLOCK) | 0)) * 128 + ((at(b + 2) / BLOCK) | 0)) * 512 + own * 2 + (at(b + 11) & 1);
    let k = blocks.get(key);
    if (k === undefined) blocks.set(key, (k = sums.length)), sums.push(0, 0, 0, b, 2);
    of[i] = k;
    for (let c = 0; c < 3; c++) sums[k + c]! += signed[b + 8 + c] as number;
    const lot = hash2(at(b), at(b + 1), at(b + 2));
    if (lot < (sums[k + 4] as number)) (sums[k + 3] = b), (sums[k + 4] = lot);
  }
  for (let i = 0, b = 0; i < set.n; i++, b += POINT_BYTES) {
    const k = of[i] as number;
    const from = sums[k + 3] as number;
    const long = Math.hypot(sums[k] as number, sums[k + 1] as number, sums[k + 2] as number) || 1;
    for (let c = 3; c < 8; c++) to[b + c] = at(from + c);
    for (let c = 0; c < 3; c++) signed[b + 8 + c] = Math.round(((sums[k + c] as number) / long) * 127);
  }
  return to;
}
