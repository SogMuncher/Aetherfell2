// How a tree keeps still while you walk round it: which way its picture stands in the world, and how far it has melted into the next side
import type { Sprite } from '../entities/sprites';
import { LOW_VIEW } from '../entities/bodyPaint';

/**
 * `near`..`far` (m): up to `near` every pixel of a still thing stands at its own true place; by `far` its picture has
 * eased round to face the eye, as flat as any other, so the plain card takes over unseen.
 * `melt`: over how much of the way to the next side (0.5 = from the middle of one to the middle of the other) the next melts in;
 * `dip`: the same for the next look-down view (radians either side of the line).
 * `full`..`thin` (m): up to `full` the sides to its left and right always fill in behind the one you see, so a crown over you has
 * no thin places; by `thin` only the melting one does.
 * `most`: the farthest (radians) a picture is left standing off the eye, for a stand-in from quite another side.
 */
export const STILL = { near: 20, far: 30, melt: 0.3, dip: 0.05, full: 9, thin: 15, most: 0.6 } as const;

/** How a still thing stands this frame (kept on the thing and refilled, never made anew). */
export interface Still {
  /** Its picture's right-hand way in the world. */
  rx: number;
  ry: number;
  /** 1: its pixels stand at their true depth; 0: a flat card facing the eye. */
  deep: number;
  /** The side it is melting to or from (null: none near enough, or not painted yet), and how much of it shows: 1 half way between the two. */
  next: Sprite | null;
  share: number;
  /** The side on its other hand, and how much of it fills in close to. */
  other: Sprite | null;
  otherShare: number;
  /** Every other side round it: the two melt by the same pixels whichever of them is the nearer. */
  odd: boolean;
  /** The next look-down view melting in, and how much of it. */
  dip: Sprite | null;
  dipShare: number;
  /** The side its shadow is cast by, the one the sun or moon sees (null: not painted yet), and the way (radians) it is seen along. */
  cast: Sprite | null;
  castAlong: number;
}

export const newStill = (): Still => ({ rx: 1, ry: 0, deep: 0, next: null, share: 0, other: null, otherShare: 0, odd: false, dip: null, dipShare: 0, cast: null, castAlong: 0 });

/** How still a thing `d` m off stands: 1 near, easing to 0. */
export function stillAt(d: number): number {
  return easing(d, STILL.near, STILL.far);
}

/** 1 up to `from` m off, easing to 0 by `to`. */
function easing(d: number, from: number, to: number): number {
  const t = Math.min(1, Math.max(0, (to - d) / (to - from)));
  return t * t * (3 - 2 * t);
}

/**
 * From how far round it is seen (`turn`, in sides) and how far off: the side to melt to beside the nearest one, the side on
 * the other hand, and how much of each shows. Together the two fill in as much at every turn.
 */
export function nextSide(turn: number, sides: number, d: number): { side: number; share: number; other: number; otherShare: number } {
  const side = Math.round(turn);
  const off = turn - side;
  const fill = easing(d, STILL.full, STILL.thin);
  const way = off < 0 ? -1 : 1;
  const at = (s: number): number => ((s % sides) + sides) % sides;
  const share = Math.max(0, (Math.abs(off) - (0.5 - STILL.melt)) / STILL.melt, fill * (0.5 + Math.abs(off)));
  return { side: at(side + way), share, other: at(side - way), otherShare: fill * (0.5 - Math.abs(off)) };
}

/** The look-down view beside `band` an eye `elev` radians up is nearing, and how much of it shows. */
export function nextDip(elev: number, band: number, bands: number): { band: number; share: number } {
  const b = LOW_VIEW.bands;
  let near = band;
  let share = 0;
  for (const o of [band - 1, band + 1]) {
    if (o < 0 || o >= bands) continue;
    const s = 1 - Math.abs(elev - ((b[band] ?? 0) + (b[o] ?? 0)) / 2) / STILL.dip;
    if (s > share) (near = o), (share = s);
  }
  return { band: near, share };
}

/** Stands `s` with picture `pic` set down at `yaw`, seen along (vx, vy) from `d` m off. */
export function stand(s: Still, pic: Sprite, yaw: number, vx: number, vy: number, d: number): void {
  const eye = Math.atan2(vx, -vy);
  let off = yaw + (pic.psi ?? 0) - eye;
  off -= Math.round(off / (Math.PI * 2)) * Math.PI * 2;
  s.deep = stillAt(d);
  const a = eye + Math.min(STILL.most, Math.max(-STILL.most, off)) * s.deep;
  s.rx = Math.cos(a);
  s.ry = Math.sin(a);
}
