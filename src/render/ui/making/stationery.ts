// Paper and wax for the traveller's letter, painted as they are: a sheet folded in three and opened again, and sealing wax run out, pressed with a die and lit so it shines
import { rhash } from '../../color';

/** Page pixels to one painted. */
const COARSE = 2;
/** The die pressed into the wax: a road going away under a risen sun, # stands proud. */
const DIE = [
  '......#......', '.#....#....#.', '..#.......#..', '.....###.....', '....#####....', '##..#####..##', '.............', '#############',
  '.....#.#.....', '....#...#....', '...#..#..#...', '..#...#...#..', '.#....#....#.',
];

const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
/** Soft noise 0..1. */
function soft(x: number, y: number, salt: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [smooth(x - i), smooth(y - j)];
  const at = (a: number, b: number): number => rhash(i + a, j + b, salt);
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}

function picture(w: number, h: number, dot: (x: number, y: number) => readonly [number, number, number, number]): string {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  const g = c.getContext('2d');
  if (!g) return '';
  const d = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.data.set(dot(x, y).map((v, i) => clamp(i === 3 ? v * 255 : v, 0, 255)), (y * w + x) * 4);
  g.putImageData(d, 0, 0);
  return c.toDataURL();
}

/** A sheet `wide` by `high` page pixels. */
export function paperUrl(wide: number, high: number): string {
  const [w, h] = [Math.max(8, Math.round(wide / COARSE)), Math.max(8, Math.round(high / COARSE))];
  // Folded twice across and once along: each leaf catches the light its own way.
  const folds = [h * 0.335, h * 0.67];
  const spine = w * 0.5;
  return picture(w, h, (x, y) => {
    const ragged = (along: number, salt: number): number => 1.2 + soft(along * 0.09, 0, salt) * 2.6 + rhash(along, 0, salt + 9) * 1.1;
    const edge = Math.min(x - ragged(y, 11), w - 1 - x - ragged(y, 23), y - ragged(x, 37), h - 1 - y - ragged(x, 51));
    if (edge < 0) return [0, 0, 0, 0];
    let k = 1 + (soft(x * 0.05, y * 0.05, 71) - 0.5) * 0.09 + (soft(x * 0.35, y * 0.16, 83) - 0.5) * 0.05 + (rhash(x, y, 5) - 0.5) * 0.035;
    // Long fibres in the pulp.
    if (rhash(x >> 3, y, 91) > 0.993) k -= 0.045;
    const leaf = y < folds[0]! ? 0 : y < folds[1]! ? 1 : 2;
    const from = [0, folds[0]!, folds[1]!][leaf]!;
    const t = (y - from) / (h / 3);
    k += (leaf === 1 ? 0.05 - t * 0.1 : -0.035 + t * 0.075) + (x < spine ? 0.018 : -0.018);
    for (const f of folds) {
      const d = y - f - (soft(x * 0.08, f, 3) - 0.5) * 1.4;
      k += d > -1.2 && d <= 0 ? 0.06 : d > 0 && d < 1.3 ? -0.09 : -0.05 * Math.exp(-Math.abs(d) / 4);
    }
    const d = x - spine - (soft(y * 0.08, 7, 4) - 0.5) * 1.2;
    k += d > -1 && d <= 0 ? 0.03 : d > 0 && d < 1.1 ? -0.045 : 0;
    // Handled brown at the edges and worn through where the folds cross.
    const worn = Math.exp(-edge / 3.2) * 0.3 + Math.exp(-edge / 16) * 0.09;
    const cross = folds.some((f) => Math.hypot(x - spine, y - f) < 1.3) ? 0.3 : 0;
    // The ring a cup left.
    const ring = Math.abs(Math.hypot(x - w * 0.8, y - h * 0.86) - w * 0.13);
    const stain = ring < 1.4 ? 0.07 + soft(x * 0.3, y * 0.3, 19) * 0.09 : 0;
    k -= worn + cross + stain;
    const warm = worn + stain * 1.5;
    return [233 * k, (218 - warm * 34) * k, (184 - warm * 90) * k, 1];
  });
}

/** Wax `size` page pixels across. */
export function waxUrl(size: number): string {
  const n = Math.max(24, Math.round(size / COARSE));
  const mid = n / 2;
  const R = n * 0.4;
  const press = 0.64;
  // Runs further here and less there, and in three places it ran out as a drop.
  const reach = (a: number): number => {
    let r = 0.9 + 0.1 * Math.sin(a * 2 + 0.7) + 0.06 * Math.sin(a * 3 + 2.1) + 0.05 * Math.sin(a * 5 + 0.4) + 0.025 * Math.sin(a * 9);
    for (const [at, far, wide] of [[1.15, 0.3, 0.24], [2.75, 0.17, 0.2], [5.3, 0.14, 0.26]] as const) {
      const d = Math.atan2(Math.sin(a - at), Math.cos(a - at)) / wide;
      r += far * Math.exp(-d * d);
    }
    return r * R;
  };
  const cell = (press * R * 1.36) / DIE.length;
  const proud = (x: number, y: number): number => (DIE[Math.floor((y - mid) / cell + DIE.length / 2)]?.[Math.floor((x - mid) / cell + DIE.length / 2)] === '#' ? 1 : 0);
  const height = (x: number, y: number): number => {
    const [dx, dy] = [x - mid, y - mid];
    const r = Math.hypot(dx, dy);
    const t = r / reach(Math.atan2(dy, dx));
    if (t >= 1) return -1;
    // A fat round lip; inside, the flat floor the die left, and the wax it pushed up about it.
    const lip = Math.sqrt(1 - Math.max(0, (t - 0.72) / 0.28) ** 2) * (1 + 0.16 * (soft(x * 0.2, y * 0.2, 61) - 0.5));
    const pit = clamp((press * R + (soft(x * 0.12, y * 0.12, 29) - 0.5) * 1.6 - r) / 1.7);
    const swell = Math.exp(-(((r / R - press - 0.1) / 0.08) ** 2)) * 0.22;
    return (lip + swell) * (1 - pit) + pit * (0.5 + 0.2 * proud(x, y) + (soft(x * 0.3, y * 0.3, 43) - 0.5) * 0.07);
  };
  const bulk = n * 0.13;
  return picture(n, n, (x, y) => {
    const here = height(x, y);
    if (here < 0) {
      // Its shadow on the paper.
      const s = height(x - 1.6, y - 2.4);
      return s < 0 ? [0, 0, 0, 0] : [38, 14, 6, 0.42];
    }
    const at = (a: number, b: number): number => Math.max(0, height(a, b));
    let nx = (at(x - 1, y) - at(x + 1, y)) * bulk * 0.5;
    let ny = (at(x, y - 1) - at(x, y + 1)) * bulk * 0.5;
    const len = Math.hypot(nx, ny, 1);
    [nx, ny] = [nx / len, ny / len];
    const nz = 1 / len;
    const [lx, ly, lz] = [-0.52, -0.62, 0.59];
    const lit = Math.max(0, nx * lx + ny * ly + nz * lz);
    const [hx, hy, hz] = [lx / 1.783, ly / 1.783, (lz + 1) / 1.783];
    const h = Math.max(0, nx * hx + ny * hy + nz * hz);
    // Wax lets light in: thin edges glow a clearer red, and its shine is broad and greasy with a wet point in it.
    const thin = 1 - clamp(here * 1.15);
    const sheen = h ** 9 * 40 + h ** 60 * 170;
    const k = 0.34 + lit * 0.86 + (soft(x * 0.16, y * 0.16, 13) - 0.5) * 0.1;
    return [(158 + thin * 62) * k + sheen, (24 + thin * 26) * k + sheen * 0.72, (20 + thin * 10) * k + sheen * 0.62, 1];
  });
}
