// An item in your hand or bag as solid pixels: the voxels of its own pieces, placed as its flat picture has them, and painted turned any way with their depth
import type { ItemDef } from '../../types';
import { CONTENT, itemDef } from '../../content';
import type { Surface } from '../vfx/glow';
import { builtOf } from './bodyPoints';
import type { DepthGrid } from './heldCover';
import { paintItem, pieceSolids } from './itemArt';
import { wornShare } from './itemWear';

type Pt = { x: number; y: number; z: number };

/**
 * Cells across a picture width: fine for long things (their pixels match the hand's), bigger for small ones, so they read as solid pixels like those on the ground.
 * `glass`: a flask's wall is made this much smaller, so what is in it shows from every side (itemLying.ts). `size`: a cell's square against the cell, so none gap.
 */
const SOLID = { long: 56, small: 32, bag: 30, glass: 0.9, size: 1.22, near: 0.07, back: 0.25, light: { x: -0.45, y: 0.62, z: -0.64 }, dark: 0.62, lit: 0.62, shut: 0.45 } as const;
const R2 = Math.SQRT1_2;
const LIGHT_L = Math.hypot(SOLID.light.x, SOLID.light.y, SOLID.light.z);
/** Pixels across the flat picture it is placed by (spriteWarp.ts), and where that has its grip. */
export const VIEW_ART = 56;
const GRIP = { u: 0.1, v: 0.9 } as const;

/** Lengths are in picture widths off the picture's grip: along the item, across it (its edge is on the near side of 0) and toward whoever looks at the picture. */
export interface ItemSolid {
  n: number;
  at: Float32Array;
  nrm: Float32Array;
  col: Uint32Array;
  /** The flat picture's pixel each one lies behind. */
  pix: Uint16Array;
  cell: number;
  /** Bitten or broken into: its far side shows through. */
  open: boolean;
}

const solids = new Map<string, ItemSolid | null>();

/** `id`'s own voxels, `per` to a picture width; `bare` without the parts drawn live over it (a torch's fire). */
export function itemSolid(id: string, def: ItemDef | undefined, per: number = isLong(def) ? SOLID.long : SOLID.small): ItemSolid | null {
  const key = `${id}|${per}`;
  let s = solids.get(key);
  if (s === undefined) {
    s = def ? make(def, per) : null;
    if (solids.size > 400) solids.clear();
    solids.set(key, s);
  }
  return s;
}

const isLong = (def: ItemDef | undefined): boolean => !!def?.weapon || (def?.look?.parts?.length ?? 0) > 1;

function make(def: ItemDef, per: number): ItemSolid | null {
  const p = pieceSolids(def);
  if (!p) return null;
  // Lifted well off the ground, or its foot would be shaded as if it stood on it.
  const up = 2;
  for (const s of p.solids) {
    const g = s.surface === 'glass' ? SOLID.glass : 1;
    s.c = [s.c[0] * p.k, s.c[1] * p.k + up, s.c[2] * p.k];
    s.size = [s.size[0] * p.k * g, s.size[1] * p.k * g, s.size[2] * p.k * g];
    s.rest = { c: s.c, a: s.a, salt: p.salt };
  }
  const b = builtOf({ solids: p.solids, ppm: per }, 1);
  const { n, data, cells, cell } = b;
  const out: ItemSolid = { n, at: new Float32Array(n * 3), nrm: new Float32Array(n * 3), col: b.px.slice(), pix: new Uint16Array(n), cell, open: false };
  const signed = (v: number): number => (v > 127 ? v - 256 : v) / 127;
  const byte = (i: number): number => data[i] as number;
  // The picture's own lean and turn (itemArt.ts paintItem), so each cell lies where its picture has it.
  const [ct, st, cy, sy] = [Math.cos(p.tilt), Math.sin(p.tilt), Math.cos(p.turn), Math.sin(p.turn)];
  const turned = (x: number, y: number, z: number): [number, number, number] => {
    const [fx, fy] = [ct * x + st * y, ct * y - st * x];
    return [cy * fx + sy * z, fy, cy * z - sy * fx];
  };
  const mid = turned0(p.mid, p.k, cy, sy);
  for (let i = 0; i < n; i++) {
    const o = i * (data.length / n);
    const [x, y, z] = turned(b.at[0] + (cells[i * 3] as number) * cell, b.at[1] + (cells[i * 3 + 1] as number) * cell - up, b.at[2] + (cells[i * 3 + 2] as number) * cell);
    // Where the picture shows it (its foot stands on row 55, its middle on column 27).
    const u = 27 / VIEW_ART + (x - mid[0]);
    const v = 55 / VIEW_ART - (y - mid[1] + 0.475);
    out.at.set([(u - GRIP.u - (v - GRIP.v)) * R2, (u - GRIP.u + (v - GRIP.v)) * R2, z - mid[2]], i * 3);
    const [nx, ny, nz] = turned(signed(byte(o + 8)), signed(byte(o + 9)), signed(byte(o + 10)));
    out.nrm.set([(nx + ny) * R2, (nx - ny) * R2, nz], i * 3);
    const px = (k: number): number => Math.max(0, Math.min(VIEW_ART - 1, Math.floor(k * VIEW_ART)));
    out.pix[i] = px(v) * VIEW_ART + px(u);
    const k = 1 - SOLID.shut * (1 - byte(o + 3) / 255);
    const c = out.col[i] as number;
    out.col[i] = (0xff000000 | (((c >>> 16) & 255) * k) << 16 | (((c >>> 8) & 255) * k) << 8 | ((c & 255) * k)) >>> 0;
  }
  if (wornShare(def) <= 0) return out;
  return repainted(out, paintItem(def, VIEW_ART, true, undefined, false), paintItem(def, VIEW_ART, true));
}

/** The picture's middle, turned as it is (it leans already). */
const turned0 = (m: readonly [number, number, number], k: number, cy: number, sy: number): [number, number, number] => [(cy * m[0] + sy * m[2]) * k, m[1] * k, (cy * m[2] - sy * m[0]) * k];

const sum = (c: number): number => (c & 255) + ((c >>> 8) & 255) + ((c >>> 16) & 255);

/** `s` with what changed between two flat pictures of it: gone where the picture lost a pixel (a bite, a nick), else in its new colour (blood, a crack). */
export function repainted(s: ItemSolid, was: Uint32Array, now: Uint32Array): ItemSolid {
  const keep: number[] = [];
  const col = s.col.slice();
  /** The dark ring drawn round a picture stands for nothing of the item. */
  const none = (c: number): boolean => c >>> 24 < 128 || (c & 0xffffff) === ((14 << 16) | (16 << 8) | 18);
  for (let i = 0; i < s.n; i++) {
    const [a, b] = [was[s.pix[i] as number] as number, now[s.pix[i] as number] as number];
    if (a !== b && !none(a)) {
      if (none(b)) continue;
      const k = Math.min(1.6, sum(s.col[i] as number) / Math.max(30, sum(a)));
      const ch = (sh: number): number => Math.min(255, ((b >>> sh) & 255) * k) << sh;
      col[i] = (0xff000000 | ch(16) | ch(8) | ch(0)) >>> 0;
    }
    keep.push(i);
  }
  if (keep.length === s.n) return { ...s, col };
  const three = (from: Float32Array): Float32Array => Float32Array.from(keep.flatMap((i) => [from[i * 3] as number, from[i * 3 + 1] as number, from[i * 3 + 2] as number]));
  return { n: keep.length, at: three(s.at), nrm: three(s.nrm), col: Uint32Array.from(keep, (i) => col[i] as number), pix: Uint16Array.from(keep, (i) => s.pix[i] as number), cell: s.cell, open: true };
}

/** How it is held up to the eye: its picture's grip (m right, up and ahead), a picture width (m), and the ways its length, its across and its face run. */
export interface SolidPose {
  o: Pt;
  size: number;
  along: Pt;
  across: Pt;
  face: Pt;
}

/** Flat to the eye, leaning `lean` rad clockwise from upright, then turned `turn` rad about the upright and its top tipped `tip` rad away. */
export function facing(lean: number, turn: number, tip: number): Pick<SolidPose, 'along' | 'across' | 'face'> {
  const [ct, st, cp, sp] = [Math.cos(turn), Math.sin(turn), Math.cos(tip), Math.sin(tip)];
  const way = (x: number, y: number, z: number): Pt => {
    const [x1, z1] = [x * ct + z * st, z * ct - x * st];
    return { x: x1, y: y * cp - z1 * sp, z: y * sp + z1 * cp };
  };
  return { along: way(Math.sin(lean), Math.cos(lean), 0), across: way(Math.cos(lean), -Math.sin(lean), 0), face: way(0, 0, -1) };
}

/** Depths of what was painted last, for the hand that closes round it. */
const depths: DepthGrid & { box: [number, number, number, number] } = { g: 1, w: 0, h: 0, z: new Float32Array(0), box: [0, 0, 0, 0] };

/** Paints it over the view (`focal`: screen heights), nearest cells first to win, lit from the upper left like the hands; gives back how deep it lies pixel by pixel. */
export function paintSolid(vp: Surface, s: ItemSolid, p: SolidPose, focal: number, r: number, g: number, b: number, flare = 0): DepthGrid {
  const { width: W, height: H, pixels } = vp;
  const D = depths;
  if (D.w !== W || D.h !== H) Object.assign(D, { w: W, h: H, z: new Float32Array(W * H).fill(Infinity) });
  else for (let y = D.box[1]; y <= D.box[3]; y++) D.z.fill(Infinity, y * W + D.box[0], y * W + D.box[2] + 1);
  const box = (D.box = [W, H, -1, -1]);
  const F = focal * H;
  const { o, size, along: d, across: a, face: f } = p;
  // The squares lie along the item as it runs on screen, so a straight edge stays straight.
  const zo = Math.max(SOLID.near, o.z);
  const run = (w: Pt): [number, number] => [w.x - (o.x / zo) * w.z, -(w.y - (o.y / zo) * w.z)];
  const [da, aa] = [run(d), run(a)];
  const way = Math.hypot(...da) >= Math.hypot(...aa) ? Math.atan2(da[1], da[0]) : Math.atan2(aa[1], aa[0]);
  const [c, sn] = [Math.cos(way), Math.sin(way)];
  const wide = Math.abs(c) + Math.abs(sn);
  const { light: L } = SOLID;
  const half = (s.cell * size * SOLID.size) / 2;
  for (let i = 0; i < s.n; i++) {
    const [l, w, t] = [(s.at[i * 3] as number) * size, (s.at[i * 3 + 1] as number) * size, (s.at[i * 3 + 2] as number) * size];
    const z = o.z + d.z * l + a.z * w + f.z * t;
    if (z < SOLID.near) continue;
    const x = o.x + d.x * l + a.x * w + f.x * t;
    const y = o.y + d.y * l + a.y * w + f.y * t;
    const [nl, nw, nt] = [s.nrm[i * 3] as number, s.nrm[i * 3 + 1] as number, s.nrm[i * 3 + 2] as number];
    const nx = d.x * nl + a.x * nw + f.x * nt;
    const ny = d.y * nl + a.y * nw + f.y * nt;
    const nz = d.z * nl + a.z * nw + f.z * nt;
    if (!s.open && nx * x + ny * y + nz * z > SOLID.back * z) continue;
    const k = SOLID.dark + SOLID.lit * Math.max(0, (nx * L.x + ny * L.y + nz * L.z) / LIGHT_L);
    const q = s.col[i] as number;
    const ch = (v: number, m: number): number => Math.min(255, v * m * k + flare);
    const colour = (0xff000000 | (ch((q >>> 16) & 255, b) << 16) | (ch((q >>> 8) & 255, g) << 8) | ch(q & 255, r)) >>> 0;
    const sx = W / 2 + (x * F) / z;
    const sy = H / 2 - (y * F) / z;
    const h = Math.max(0.6, (half * F) / z);
    const reach = h * wide;
    const x0 = Math.max(0, Math.ceil(sx - reach - 0.5));
    const x1 = Math.min(W - 1, Math.floor(sx + reach - 0.5));
    const y0 = Math.max(0, Math.ceil(sy - reach - 0.5));
    const y1 = Math.min(H - 1, Math.floor(sy + reach - 0.5));
    if (x1 < x0 || y1 < y0) continue;
    if (x0 < box[0]) box[0] = x0;
    if (y0 < box[1]) box[1] = y0;
    if (x1 > box[2]) box[2] = x1;
    if (y1 > box[3]) box[3] = y1;
    for (let py = y0; py <= y1; py++) {
      const dy = py + 0.5 - sy;
      for (let px = x0; px <= x1; px++) {
        const dx = px + 0.5 - sx;
        const u = Math.abs(dx * c + dy * sn);
        const v = Math.abs(dy * c - dx * sn);
        const e = u > v ? u : v;
        if (e > h) continue;
        // A low pyramid, so two side by side meet at a border and never trade places at once.
        const zz = z + (half * e) / h;
        const at = py * W + px;
        if (zz >= (D.z[at] as number)) continue;
        D.z[at] = zz;
        pixels[at] = colour;
      }
    }
  }
  if (box[2] < 0) D.box = [0, 0, -1, -1];
  return D;
}

/** Item `id` as a picture `n` pixels square, turned and tipped so its solid shape shows, rimmed dark to read on cloth (vfx/bagSheet.ts, vfx/pagesPaint.ts). */
export function solidPicture(id: string, n: number, turn: number, tip: number): Uint32Array {
  const def = itemDef(CONTENT, id);
  const s = itemSolid(id, def, isLong(def) ? Math.max(SOLID.bag, Math.min(SOLID.long, Math.round(n * 0.6))) : SOLID.bag);
  if (!s) return paintItem(def, n);
  const pixels = new Uint32Array(n * n);
  const way = facing(Math.PI / 4, turn, tip);
  // The picture's middle in its own middle, seen from far enough off that it is flat to the eye.
  const [far, m] = [8, 0.4 * Math.SQRT2 * 0.94];
  const o = { x: -way.along.x * m, y: -way.along.y * m, z: far - way.along.z * m };
  paintSolid({ width: n, height: n, pixels }, s, { o, size: 0.94, ...way }, far, 1, 1, 1);
  const rim: number[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    if (!pixels[i] && ((x > 0 && pixels[i - 1]) || (x < n - 1 && pixels[i + 1]) || (y > 0 && pixels[i - n]) || (y < n - 1 && pixels[i + n]))) rim.push(i);
  }
  for (const i of rim) pixels[i] = RIM;
  return pixels;
}
const RIM = 0xff0e1012;
