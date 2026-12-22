// The one sprite assembler: builds any art recipe (creature, tree, prop), poses it and paints it from 8 sides, on demand
import type { ArtDef, ArtId, DressDef } from '../../types';
import { LOW_VIEW, lowViewLean, paintSolids } from './bodyPaint';
import type { CardSource } from './paintFinish';
import { artColours, buildArt, type Built, type Solid } from './artGrow';
import type { Sprite } from './sprites';
import { rhash } from '../color';
import { AIR_EXTREMES, extent, poseFrames, poseSolids, type Pose } from './posing';

export { MOVE_FRAMES, poseFrames, poseSolids, solidBox, type Pose } from './posing';

/**
 * Every procedural sprite goes through here. An individual is one of a recipe's `variants` shapes
 * (with its features); colours are regions laid over the shared picture per placed thing, so a
 * wood of oaks or a pack of wolves shares a few pictures yet no two look alike. Things with a gait
 * have walk, rest and knocked-down poses, every body move (content/moves.ts) and body state (content/postures.ts), posed in
 * posing.ts; everything else has one still pose.
 */

/** Directions a thing is drawn from (0 = seen side-on, its right side to the viewer's right). */
export const VIEW_DIRS = 8;
/** Sides of a still thing standing in the world: one pose, so twice the sides costs little and it turns smoothly as you walk round it. */
export const STILL_VIEWS = 16;
/**
 * Pictures between two of the VIEW_DIRS sides of a body that walks (it turns all the time, so near the eye it is painted
 * in half steps too: 16 sides). Half sides are asked for as `dir` x.5; far off only whole sides are asked for, so crowds
 * paint no more than before, and out of time a half side is stood in for by the whole side beside it.
 */
export const BODY_STEPS = 2;
const DEFAULT_PPM = 10;

/** One built individual, ready to pose and paint. */
export interface Assembled extends Built {
  /** Same for every individual sharing this picture (recipe, variant, features). */
  key: string;
  def: ArtDef;
  /** The colours it was built with (entry 0 unused); a placed copy normally brings its own. */
  colours: Uint32Array;
  ppm: number;
}

/** How many shapes a recipe builds. */
export function artVariants(def: ArtDef): number {
  return Math.max(1, Math.round(def.variants ?? 6));
}
/** The sides it is drawn from: its own count (1..16), else 16 for a still thing standing in the world (`still`), else 8. */
export function artViews(def: ArtDef, still = false): number {
  return Math.max(1, Math.min(STILL_VIEWS, Math.round(def.views ?? (still ? STILL_VIEWS : VIEW_DIRS))));
}
/** The seed shape `variant` of recipe `id` is built from. */
export function variantSeed(id: ArtId, variant: number): number {
  return variant * 7919 + id.length * 131 + id.charCodeAt(0);
}

/** Builds shape `variant` of recipe `id` (dress from a job adds features and colour choices). */
export function assemble(id: ArtId, def: ArtDef, variant: number, dress?: DressDef): Assembled {
  const seed = variantSeed(id, variant);
  const built = buildArt(def, seed, dress);
  return { ...built, key: `${id}|${variant}|${built.features.join(',')}`, def, colours: artColours(def, seed, dress), ppm: def.ppm ?? DEFAULT_PPM };
}

/** The same individual with only a share of each colour region left (by region, 1 = all): leaves thin out, small things (fruit, flowers) go one by one. */
export function thinned(asm: Assembled, keep: readonly number[]): Assembled {
  const solids = asm.solids.flatMap((s, i) => {
    const k = keep[s.region] ?? 1;
    if (k >= 1) return [s];
    if (k <= 0 || (s.surface !== 'leaves' && rhash(i, s.region, 77) > k)) return [];
    return [{ ...s, keep: k }];
  });
  return { ...asm, solids };
}

/** Room a set of poses needs: radius around the foot and height. */
function bounds(sets: readonly Solid[][]): { radius: number; top: number } {
  let radius = 0.1;
  let top = 0.1;
  for (const set of sets) {
    for (const s of set) {
      const [of, hf] = extent(s, 0);
      const [ou, hu] = extent(s, 1);
      const [os, hs] = extent(s, 2);
      radius = Math.max(radius, Math.hypot(Math.abs(s.c[0] + of) + hf, Math.abs(s.c[2] + os) + hs));
      top = Math.max(top, s.c[1] + ou + hu);
    }
  }
  return { radius, top };
}

/** Time (ms, from performance.now) until which painting new pictures is allowed this frame. */
let budgetEnd = Infinity;
/** Sets how long this frame may spend painting pictures it has not drawn before. */
export function artPaintBudget(ms: number): void {
  budgetEnd = performance.now() + ms;
}

/**
 * Every picture of one individual, painted the first time it is needed. Frames of a pose share one
 * canvas size so the body does not jump. When the frame's painting budget is spent, an already
 * painted moment seen from the same side stands in (never another side: it would face the wrong way).
 */
export class ArtBank {
  private pics = new Map<string, Sprite>();
  /** Pictures painted from each side: stand-ins when time runs out. */
  private sides: Sprite[][] = [];
  private room = new Map<Pose, { radius: number; top: number }>();
  /** Has cloth or hair the air moves: only then is the air part of a picture. */
  private readonly flows: boolean;
  readonly nviews: number;
  constructor(
    readonly asm: Assembled,
    private hand: number,
    /** Pictures for flat card parts (held items). */
    private cards?: CardSource,
    /** A thing standing in the world (not a craft, seen from the air): may be looked down on, by its shape. */
    grounded = false,
    /** Pictures lit by the scene (paintSolids `scene`): facing kept, no painted key light. The UI's figures pass false. */
    private readonly scene = true,
  ) {
    this.banded = grounded && !asm.def.gait;
    this.nviews = artViews(asm.def, this.banded);
    this.bands = this.banded ? Math.max(1, Math.min(LOW_VIEW.bands.length, Math.round(asm.def.above ?? LOW_VIEW.bands.length))) : 1;
    this.flows = !!asm.def.gait && asm.joints.some((j) => j.part.flow);
    this.fine = !!asm.def.gait && this.nviews > 1;
    this.lean = grounded ? lowViewLean(asm.def, poseSolids(asm, 'idle', 0)) : 0;
  }
  /** A body that walks: also painted from half sides (BODY_STEPS). */
  readonly fine: boolean;
  /** How far the view dips below level when painting this thing at least (0 for most). */
  private readonly lean: number;
  /** A still thing standing in the world: painted at the lean of how steeply it is looked down on (LOW_VIEW.bands). */
  readonly banded: boolean;
  /** How many look-down views it has (1 = level only). */
  readonly bands: number;
  /** The last picture asked for was a stand-in (painting time ran out): ask again next frame. */
  stoodIn = false;

  /** The colours this individual was built with, for a copy that brings none of its own. */
  get colours(): Uint32Array {
    return this.asm.colours;
  }

  /** Height standing still (metres). */
  get top(): number {
    return this.roomOf('idle').top;
  }

  private roomOf(pose: Pose): { radius: number; top: number } {
    let room = this.room.get(pose);
    const star = pose.indexOf('*');
    if (!room && star > 0 && !pose.includes('+')) {
      // A blow over legs reaches as far as the legs' pose and the blow's do (a little spare for the two together):
      // its many pictures need not all be posed just to size its canvas.
      const legs = this.roomOf(pose.slice(0, star));
      const blow = this.roomOf(pose.slice(star + 1));
      room = { radius: Math.max(legs.radius, blow.radius) * 1.05, top: Math.max(legs.top, blow.top) * 1.05 };
      this.room.set(pose, room);
    }
    if (!room) {
      const sets: Solid[][] = [];
      for (let i = 0; i < poseFrames(this.asm.def, pose); i++) for (const air of this.flows ? AIR_EXTREMES : [0]) sets.push(poseSolids(this.asm, pose, i, air));
      room = bounds(sets);
      this.room.set(pose, room);
    }
    return room;
  }

  /**
   * Frame `frame` of `pose` from side `dir`, in the air past it (`air`, posing.airKey), looked down on at lean band `band`,
   * its parts turned by `twist` (key `tk`: bodyTurn.ts).
   */
  sprite(pose: Pose, frame: number, dir: number, air = 0, band = 0, twist?: Readonly<Record<string, number>>, tk = ''): Sprite {
    const nf = poseFrames(this.asm.def, pose);
    const f = ((frame % nf) + nf) % nf;
    const n = this.nviews;
    const k = this.fine ? BODY_STEPS : 1;
    const d = n === 1 ? 0 : ((((Math.round(dir * k) / k) % n) + n) % n);
    const a = this.flows ? air : 0;
    const lean = this.banded ? Math.max(this.lean, LOW_VIEW.bands[Math.min(band, this.bands - 1)] ?? 0) : this.lean;
    const key = `${pose}|${a}|${f}|${d}|${lean}|${tk}`;
    const hit = this.pics.get(key);
    this.stoodIn = false;
    if (hit) return hit;
    const side = Math.round(d * k);
    if (performance.now() > budgetEnd) {
      this.stoodIn = true;
      // Out of time: stand in with a picture that FACES THE SAME WAY (this moment untwisted, a half side's whole side
      // beside it, another moment of this pose, then of any pose), so it never turns sideways; one side it was never
      // drawn from is painted anyway.
      const plain = tk ? this.pics.get(`${pose}|${a}|${f}|${d}|${lean}|`) : undefined;
      if (plain) return plain;
      if (d % 1) {
        const whole = this.pics.get(`${pose}|${a}|${f}|${Math.floor(d)}|${lean}|${tk}`) ?? this.pics.get(`${pose}|${a}|${f}|${Math.ceil(d) % n}|${lean}|${tk}`);
        if (whole) return whole;
      }
      for (let j = 1; j < nf; j++) {
        const near = this.pics.get(`${pose}|${a}|${(f + j) % nf}|${d}|${lean}|${tk}`) ?? this.pics.get(`${pose}|${a}|${(f + j) % nf}|${d}|${lean}|`);
        if (near) return near;
      }
      const drawn = this.sides[side] ?? (d % 1 ? this.sides[side - 1] ?? this.sides[(side + 1) % (n * k)] : undefined);
      if (drawn?.length) return drawn[drawn.length - 1]!;
    }
    this.stoodIn = false;
    const room = this.roomOf(pose);
    const s = paintSolids(poseSolids(this.asm, pose, f, a, twist), this.asm.ppm, (d / n) * Math.PI * 2, this.hand, room.radius, room.top, this.cards, lean, this.scene);
    this.pics.set(key, s);
    (this.sides[side] ??= []).push(s);
    return s;
  }
}
