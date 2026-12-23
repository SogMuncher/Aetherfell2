// Paints a body's solids into a sprite: per-pixel ray cast (hits: bodyHit.ts), surface shading and outline
import type { ArtDef, Surface } from '../../types';
import { blockers, intersect, lightAt, toUnit, type Prepared } from './bodyHit';
import { SHADE_ONE } from '../palette';
import type { Solid } from './artGrow';
import type { Sprite } from './sprites';
import { apply } from './bodyMath';
import { pack, rhash } from '../color';
import { type CardSource, outline, stampCards, unspeck } from './paintFinish';
import { facingBytes, shapeOf } from './paintShape';

/**
 * The painted key light. The light pass lights every sprite again, so this only gives form: its fill keeps a
 * picture's mean near a building face of the same colour in the same light (was 0.44: creatures read ~30% darker).
 */
const BAKED = { fill: 0.56, shadow: 0.12, key: 0.7 };
/**
 * A picture for the world (`scene`): the light pass lights it from its painted facing, from wherever the sun and lamps
 * really are, and shades it where its own parts stand between it and a light. So only form toward the viewer is painted
 * (`face`), no key light: painted light under the scene's light made the far side twice as dark.
 */
export const SCENE_BAKED = { fill: 0.68, face: 0.2 };

export function surfaceK(surface: Surface, lit: number, ux: number, uy: number, uz: number, spec: number): number {
  const h = rhash(Math.floor(ux), Math.floor(uy) * 7 + Math.floor(uz) * 13, 5);
  switch (surface) {
    case 'glow':
      return 1.15;
    case 'fur':
      return lit * (0.84 + h * 0.3);
    case 'cloth':
      return lit * (((Math.floor(ux) + Math.floor(uy) + Math.floor(uz)) & 1) === 0 ? 0.95 : 1.03);
    case 'scales': {
      const fx = ux * 0.8 - Math.floor(ux * 0.8);
      const fy = uy * 0.8 - Math.floor(uy * 0.8);
      return lit * (fx < 0.25 || fy < 0.25 ? 0.82 : 1.02 + h * 0.08);
    }
    case 'shell':
      return lit * ((Math.floor(uy * 0.7) & 1) === 0 ? 0.92 : 1.05) + spec * 0.25;
    case 'metal':
      return lit * 0.85 + spec * 0.9;
    case 'skin':
      return lit * (0.96 + h * 0.06) + spec * 0.08;
    case 'leaves':
      return lit * (0.78 + h * 0.4);
    case 'bark': {
      // Streaks running along the piece, broken now and then.
      const sx = Math.floor(ux * 0.7 + uz * 0.7);
      const streak = rhash(sx, Math.floor(uy * 0.18), 9);
      return lit * (streak < 0.3 ? 0.78 : 0.95 + h * 0.08);
    }
    case 'stone': {
      const blot = rhash(Math.floor(ux * 0.4), Math.floor(uy * 0.4) * 5 + Math.floor(uz * 0.4) * 11, 6);
      return lit * (0.86 + blot * 0.16 + h * 0.06) + spec * 0.05;
    }
    case 'thatch':
      return lit * ((Math.floor(uy * 0.5) & 1) === 0 ? 0.9 : 1.04) * (0.94 + h * 0.1);
    case 'wood': {
      const ring = Math.sin(ux * 0.9 + uz * 0.9 + rhash(Math.floor(uy * 0.2), 0, 3) * 3);
      return lit * (0.92 + ring * 0.06 + h * 0.04);
    }
    default:
      return lit * (0.97 + h * 0.04) + spec * 0.15;
  }
}

/**
 * How far a still, flat-topped thing is viewed from above at the least (radians), and the slab that earns it.
 * `bands`: the leans a still thing standing in the world is painted at, picked by how steeply the eye looks down on it
 * (`viewBand`); `stick` holds a band until the view is clearly past the middle to the next one.
 */
export const LOW_VIEW = { lean: 0.22, area: 0.4, rise: 0.4, bands: [0, 0.22, 0.45, 0.7], stick: 0.04 } as const;

/** The lean band for an eye looking down on a thing at `elev` radians, keeping band `cur` near the line between two. */
export function viewBand(elev: number, cur: number): number {
  const b = LOW_VIEW.bands;
  let best = 0;
  for (let i = 1; i < b.length; i++) if (Math.abs(elev - (b[i] ?? 0)) < Math.abs(elev - (b[best] ?? 0))) best = i;
  if (cur < 0 || cur === best) return best;
  const edge = ((b[cur] ?? 0) + (b[best] ?? 0)) / 2;
  return Math.abs(elev - edge) > LOW_VIEW.stick ? best : cur;
}

/**
 * How far to look down on a thing when painting it, from its own shape: a still thing built around a wide level slab
 * high off its foot (a table, bed, chest, altar) only reads as that slab if its top face is in the picture, and a
 * level view never sees a face pointing straight up. Creatures and anything upright keep 0.
 */
export function lowViewLean(def: ArtDef, solids: readonly Solid[]): number {
  if (def.gait) return 0;
  let foot = Infinity;
  for (const s of solids) foot = Math.min(foot, s.c[1] - Math.abs(s.a[4] ?? 0) * s.size[1]);
  for (const s of solids) {
    const up = Math.abs(s.a[4] ?? 0);
    if (s.shape !== 'box' || up < 0.9) continue;
    const across = Math.hypot((s.a[0] ?? 0) * s.size[0], (s.a[6] ?? 0) * s.size[2]);
    const along = Math.hypot((s.a[2] ?? 0) * s.size[0], (s.a[8] ?? 0) * s.size[2]);
    if (4 * across * along >= LOW_VIEW.area && s.c[1] + up * s.size[1] - foot >= LOW_VIEW.rise) return LOW_VIEW.lean;
  }
  return 0;
}

/**
 * Ray-casts solids into a sprite seen from view angle `psi` (radians around the body; 0 = side-on
 * with its head to the viewer's right). `hand` is +1 or -1 to match the world's screen handedness.
 * `lean` dips the view below level (and tilts the picture's up axis back with it, so the projection stays rigid):
 * rows are still heights over the foot, so size, anchor and footprint are unchanged; only which faces show changes.
 */
/** Thinnest a long part is drawn (pixels from its axis): a leg, antler or haft finer than a pixel would only show where it crosses pixel centres, flickering in and out as it moves. A cone tapers, so its base gets twice that. */
const THIN_PX = 0.5;
/** Pixels across that share one list of the solids that can reach them (painting). */
const SPAN = 8;

/** The solid as painted: long parts thinner than a pixel widened to one (light and shadows keep the true size). */
function drawnSize(s: Solid, ppm: number): Solid {
  const [a, b, c] = s.size;
  const lineal = s.shape === 'cone' || s.shape === 'drum' ? b : Math.max(a, b, c);
  if (lineal * ppm < 1.5) return s;
  const least = (s.shape === 'cone' ? 2 : 1) * THIN_PX / ppm;
  const grow = (v: number, axis: number): number => (s.shape === 'cone' || s.shape === 'drum') && axis === 1 ? v : Math.max(v, least);
  const size: Solid['size'] = [grow(a, 0), grow(b, 1), grow(c, 2)];
  return size[0] === a && size[1] === b && size[2] === c ? s : { ...s, size };
}

export function paintSolids(solids: readonly Solid[], ppm: number, psi: number, hand: number, radius: number, top: number, cards?: CardSource, lean = 0, scene = false, living = false): Sprite {
  const ca = Math.cos(lean);
  const sa = Math.sin(lean);
  // Always even, so the foot sits on the same pixel grid however far a held item reaches (the body never shifts).
  const w = 2 * (Math.ceil(radius * ppm) + 1);
  // Looked down on, the near edge of the footprint drops below the foot and the far top rises: the picture
  // reaches `base` rows under the foot so nothing is cropped (it was: tables and beds lost their front legs).
  const base = Math.ceil(radius * sa * ppm);
  const h = Math.max(2, Math.ceil((top * ca + radius * sa) * ppm) + 1 + base);
  // View axes in the creature's [forward, up, side] space.
  const R: [number, number, number] = [Math.cos(psi), 0, Math.sin(psi)];
  const F: [number, number, number] = [-Math.sin(psi) * hand, 0, Math.cos(psi) * hand];
  // The picture's up axis and the ray direction, both dipped by `lean` (at 0: straight up, and F).
  const U: [number, number, number] = [F[0] * sa, ca, F[2] * sa];
  const D: [number, number, number] = [F[0] * ca, -sa, F[2] * ca];
  // Light from above, a little left of and in front of the viewer.
  const lx = -0.7;
  const ly = 0.75;
  const lz = -0.35;
  const L: [number, number, number] = [R[0] * lx + F[0] * lz, ly, R[2] * lx + F[2] * lz];
  const ll = Math.hypot(L[0], L[1], L[2]);
  L[0] /= ll;
  L[1] /= ll;
  L[2] /= ll;
  const flat = solids.filter((s) => s.card);
  if (flat.length) solids = solids.filter((s) => !s.card);
  const back = 20;
  const bs = scene ? [] : blockers(solids, L);
  // Things darken toward where they meet the ground (light can't reach under and between).
  const aoH = Math.min(0.3, Math.max(0.06, top * 0.18));
  const prep: Prepared[] = solids.map((s0) => {
    const s = drawnSize(s0, ppm);
    // Middle of the solid and a sphere around it (a cone's middle is halfway up its length).
    const half = s.shape === 'cone' ? s.size[1] * 0.5 : 0;
    const mx = s.c[0] + (s.a[1] ?? 0) * half;
    const my = s.c[1] + (s.a[4] ?? 0) * half;
    const mz = s.c[2] + (s.a[7] ?? 0) * half;
    const br = s.shape === 'cone' ? Math.hypot(Math.max(s.size[0], s.size[2]), half) : Math.hypot(s.size[0], s.size[1], s.size[2]);
    return {
      s,
      bx: mx * R[0] + my * R[1] + mz * R[2],
      by: mx * U[0] + my * U[1] + mz * U[2],
      br2: (br + 1 / ppm) * (br + 1 / ppm),
      o0: toUnit(s, -D[0] * back - s.c[0], -D[1] * back - s.c[1], -D[2] * back - s.c[2]),
      ox: toUnit(s, R[0], R[1], R[2]),
      oy: toUnit(s, U[0], U[1], U[2]),
      d: toUnit(s, D[0], D[1], D[2]),
    };
  });
  const px = new Uint32Array(w * h);
  const depth = new Float32Array(w * h).fill(Infinity);
  const coloured = solids.some((s) => s.region > 0);
  const regions = coloured ? new Uint8Array(w * h) : undefined;
  const shade = coloured ? new Uint8Array(w * h) : undefined;
  const wearIds: string[] = [];
  const wearCode = (s: Solid): number => {
    if (!s.wear) return 0;
    let i = wearIds.indexOf(s.wear);
    if (i < 0) i = wearIds.push(s.wear) - 1;
    return i + 1;
  };
  const facing = scene ? new Uint8Array(w * h * 2) : null;
  const wear = solids.some((s) => s.wear) || flat.some((s) => s.wear) ? new Uint8Array(w * h) : undefined;
  const n = [0, 0, 0];
  /** The normal at the nearest hit so far (intersect reuses `n`). */
  const nb = [0, 0, 0];
  const o: [number, number, number] = [0, 0, 0];
  // Per row only the solids whose circle reaches it, and only the nearest hit of a pixel is lit (shadow rays are the
  // costly part): a tree's crown of overlapping leaf balls was lit once per ball it passed through, and every pixel
  // tested every ball. Same picture, several times faster.
  // Each row's solids and where across it each one's circle reaches (x0..x1), then per run of SPAN pixels only those reaching it.
  const rowSolids = new Int32Array(prep.length);
  const spanSolids = new Int32Array(prep.length);
  const x0 = new Float64Array(prep.length);
  const x1 = new Float64Array(prep.length);
  for (let j = 0; j < h; j++) {
    const sy = (h - base - j - 0.5) / ppm;
    let rows = 0;
    for (let pi = 0; pi < prep.length; pi++) {
      const p = prep[pi] as Prepared;
      const ey = sy - p.by;
      const reach = p.br2 - ey * ey;
      if (reach < 0) continue;
      const hw = Math.sqrt(reach);
      x0[pi] = p.bx - hw;
      x1[pi] = p.bx + hw;
      rowSolids[rows++] = pi;
    }
    let spans = 0;
    for (let i = 0; i < w; i++) {
      const sx = (i + 0.5 - w / 2) / ppm;
      if (i % SPAN === 0) {
        const lo = sx;
        const hi = sx + (SPAN - 1) / ppm;
        spans = 0;
        for (let r = 0; r < rows; r++) {
          const pi = rowSolids[r] as number;
          if ((x1[pi] as number) >= lo && (x0[pi] as number) <= hi) spanSolids[spans++] = pi;
        }
      }
      let best = Infinity;
      let win = -1;
      let col = 0;
      let reg = 0;
      let kk = 1;
      let wr = 0;
      for (let r = 0; r < spans; r++) {
        const pi = spanSolids[r] as number;
        if (sx < (x0[pi] as number) || sx > (x1[pi] as number)) continue;
        const p = prep[pi] as Prepared;
        o[0] = p.o0[0] + p.ox[0] * sx + p.oy[0] * sy;
        o[1] = p.o0[1] + p.ox[1] * sx + p.oy[1] * sy;
        o[2] = p.o0[2] + p.ox[2] * sx + p.oy[2] * sy;
        const t = intersect(p.s.shape, o, p.d, n);
        if (t < 0 || t >= best) continue;
        // Foliage: the edges that turn away from the viewer are full of gaps you see through.
        if (p.s.surface === 'leaves') {
          if (p.s.keep !== undefined && rhash(i, j, 57 + pi) > p.s.keep) continue;
          // The normal turned back to the thing's space, as `apply` does, without making an array per hit.
          const a = p.s.a;
          const nx = (n[0] ?? 0) / p.s.size[0];
          const ny = (n[1] ?? 0) / p.s.size[1];
          const nz = (n[2] ?? 0) / p.s.size[2];
          const w0 = (a[0] ?? 0) * nx + (a[1] ?? 0) * ny + (a[2] ?? 0) * nz;
          const w1 = (a[3] ?? 0) * nx + (a[4] ?? 0) * ny + (a[5] ?? 0) * nz;
          const w2 = (a[6] ?? 0) * nx + (a[7] ?? 0) * ny + (a[8] ?? 0) * nz;
          const edge = 1 - Math.abs((w0 * D[0] + w1 * D[1] + w2 * D[2]) / (Math.sqrt(w0 * w0 + w1 * w1 + w2 * w2) || 1));
          if (rhash(i, j, 31 + pi) < 0.06 + edge * edge * 0.85) continue;
        }
        best = t;
        win = pi;
        nb[0] = n[0] ?? 0;
        nb[1] = n[1] ?? 0;
        nb[2] = n[2] ?? 0;
      }
      if (win >= 0) {
        const pi = win;
        const p = prep[pi] as Prepared;
        const t = best;
        o[0] = p.o0[0] + p.ox[0] * sx + p.oy[0] * sy;
        o[1] = p.o0[1] + p.ox[1] * sx + p.oy[1] * sy;
        o[2] = p.o0[2] + p.ox[2] * sx + p.oy[2] * sy;
        const s = p.s;
        // Normal back to creature space (inverse-transpose of rotation × scale).
        const wn = apply(s.a, (nb[0] ?? 0) / s.size[0], (nb[1] ?? 0) / s.size[1], (nb[2] ?? 0) / s.size[2]);
        const nl = Math.sqrt(wn[0] * wn[0] + wn[1] * wn[1] + wn[2] * wn[2]) || 1;
        const dot = (wn[0] * L[0] + wn[1] * L[1] + wn[2] * L[2]) / nl;
        // Highlight: light reflected toward the viewer.
        const towardViewer = -(wn[0] * D[0] + wn[1] * D[1] + wn[2] * D[2]) / nl;
        const wx = R[0] * sx + U[0] * sy + D[0] * (t - back);
        const wy = R[1] * sx + U[1] * sy + D[1] * (t - back);
        const wz = R[2] * sx + U[2] * sy + D[2] * (t - back);
        const off = 0.7 / ppm / nl;
        const sun = dot > 0 && !scene ? lightAt(bs, pi, [wx + wn[0] * off, wy + wn[1] * off, wz + wn[2] * off], L, rhash(i, j, 41)) : 1;
        const ground = Math.min(1, 0.7 + (0.3 * Math.max(0, wy)) / aoH);
        const lit = scene ? (SCENE_BAKED.fill + SCENE_BAKED.face * Math.max(0, towardViewer)) * ground : (BAKED.fill - (1 - sun) * BAKED.shadow + BAKED.key * Math.max(0, dot) * sun) * ground;
        if (facing) {
          const f = facingBytes((wn[0] * R[0] + wn[1] * R[1] + wn[2] * R[2]) / nl, (wn[0] * U[0] + wn[1] * U[1] + wn[2] * U[2]) / nl);
          facing[(j * w + i) * 2] = f[0];
          facing[(j * w + i) * 2 + 1] = f[1];
        }
        const spec = Math.pow(Math.max(0, dot * towardViewer), 6) * sun;
        // Texture follows the part (in pixels of its own surface), so it does not swim as it moves.
        const ux3 = (o[0] + p.d[0] * t) * s.size[0] * ppm;
        const uy3 = (o[1] + p.d[1] * t) * s.size[1] * ppm;
        const uz3 = (o[2] + p.d[2] * t) * s.size[2] * ppm;
        const k = surfaceK(s.surface, lit, ux3, uy3, uz3, spec);
        kk = k * s.tone;
        // A wound's smear: blotches that run downward, ragged at the edges, in fixed colour (no recolouring).
        const st = s.stain && rhash(Math.floor(ux3 * 0.3), Math.floor(uy3 * 0.12) * 7 + Math.floor(uz3 * 0.3) * 13, 17) * 0.8 + rhash(Math.floor(ux3), Math.floor(uy3) * 7 + Math.floor(uz3) * 13, 23) * 0.2 < s.stain.share ? s.stain.color : -1;
        reg = st >= 0 ? 0 : s.region;
        wr = wear ? wearCode(s) : 0;
        const c = st >= 0 ? st : s.color;
        col = pack((c & 255) * kk, ((c >>> 8) & 255) * kk, ((c >>> 16) & 255) * kk);
      }
      if (best < Infinity) {
        px[j * w + i] = col;
        depth[j * w + i] = best;
        if (wear) wear[j * w + i] = wr;
        if (regions && shade && reg > 0) {
          regions[j * w + i] = reg;
          shade[j * w + i] = Math.min(255, Math.round(kk * SHADE_ONE));
        }
      }
    }
  }
  if (living) unspeck(px, w, h);
  outline(px, depth, w, h, shade);
  // Card pixels (held items) are flat: they keep no facing where they cover a solid.
  const under = facing && flat.length && cards ? depth.slice() : null;
  if (flat.length && cards) stampCards(flat, cards, { px, depth, regions, wear, wearCode, w, h, base, ppm, R, F });
  const out: Sprite = regions && shade ? { w, h, px, worldW: w / ppm, worldH: h / ppm, regions, shade } : { w, h, px, worldW: w / ppm, worldH: h / ppm };
  if (under && facing) for (let o = 0; o < w * h; o++) if (depth[o] !== under[o]) facing[o * 2] = facing[o * 2 + 1] = 0;
  out.shape = shapeOf(px, depth, facing, w, h, ppm, back);
  if (base) out.foot = base / ppm;
  if (lean) out.lean = lean;
  if (wear) {
    out.wear = wear;
    out.wearIds = wearIds;
  }
  return out;
}
