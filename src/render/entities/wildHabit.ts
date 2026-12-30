// Which shape a wild thing on a tile grows to: its place (age, room, hard ground) in a few steps, and one of its stand's seeds; and what those steps do to each part
import { HABIT_FEATURES, HABITS } from '../../content/habits';
import { type ArtDef, type ArtPart, type HabitRule, type PartKind, WILD_AXES, type WildAxis, type WildPlace } from '../../types';
import { rhash } from '../color';
import type { Solid } from './artGrow';

/** One step along each axis: -1 its low end, 0 halfway, 1 its high end. */
export type Habit = Readonly<Record<WildAxis, -1 | 0 | 1>>;
/** What all the rules together do to one kind of part. */
export type Growth = Record<'long' | 'thick' | 'count' | 'lean' | 'spread' | 'raise' | 'low' | 'bend' | 'links', number> & { sweep: number };

/**
 * A stand (m across) grows from its own few seeds, so walking on always brings shapes never seen before while what is in
 * view stays few enough to hold. `seeds`: how many there are in all. `steps`: from where (0..1) an axis counts as low and as
 * high; `blur`: how far each one strays from its place, so stands and steps run into each other.
 */
export const STAND = { size: 128, seeds: 4096, share: 0.3, steps: [0.33, 0.67], blur: 0.1, lee: 0.5 } as const;

const PLAIN: Habit = { age: 0, room: 0, hard: 0 };
const STEPS = [0, -1, 1] as const;
const HABITS_OF: readonly Habit[] = Array.from({ length: 27 }, (_, i) => ({ age: STEPS[i % 3] ?? 0, room: STEPS[Math.floor(i / 3) % 3] ?? 0, hard: STEPS[Math.floor(i / 9)] ?? 0 }));

/** The habit a shape's number holds: numbers under `STAND.seeds` are the plain ones. */
export const habitOf = (variant: number): Habit => HABITS_OF[Math.floor(variant / STAND.seeds)] ?? PLAIN;

/** The shape that grows on tile (x, y): a seed of the stand it is in, and the habit its place gives it. */
export function wildVariant(def: ArtDef, x: number, y: number, at: WildPlace): number {
  const few = Math.max(2, Math.ceil((def.variants ?? 6) * STAND.share));
  const near = (k: number): number => (rhash(x, y, k) - 0.5) * STAND.size * STAND.blur * 2;
  const stand = Math.floor(rhash(Math.floor((x + near(221)) / STAND.size), Math.floor((y + near(222)) / STAND.size), 223) * STAND.seeds);
  let habit = 0;
  WILD_AXES.forEach((axis, i) => {
    if (!def.wild?.includes(axis)) return;
    const v = at[axis] + (rhash(x, y, 224 + i) - 0.5) * 2 * STAND.blur;
    habit += (v < STAND.steps[0] ? 1 : v > STAND.steps[1] ? 2 : 0) * 3 ** i;
  });
  return ((stand + Math.floor(rhash(x, y, 3) * few)) % STAND.seeds) + habit * STAND.seeds;
}

/** Which way one shape stands: any way, but what the wind has swept lies to its lee. */
export function wildYaw(variant: number, any: number, lee: number): number {
  return habitOf(variant).hard > 0 ? lee + (any - 0.5) * 2 * STAND.lee : any * Math.PI * 2;
}

/** What a part is to the rules, by how it is made and where it grows (null: a fruit, a flower, a rune: it keeps its own size). */
export function kindOf(p: ArtPart, surface: string, depth: number): PartKind | null {
  if (surface === 'leaves') return 'leaf';
  if (surface === 'stone') return 'stone';
  if (surface === 'bark') return depth === 0 ? 'trunk' : 'bough';
  return depth === 0 && p.shape === 'cone' ? 'stalk' : null;
}

const at = (pair: readonly [number, number] | undefined, step: number): number => (!pair || !step ? 1 : pair[step < 0 ? 0 : 1]);
const grown = new Map<string, Growth>();
/** What habit `h` does to a part of kind `of`. */
export function growthOf(h: Habit, of: PartKind): Growth {
  const key = `${h.age}${h.room}${h.hard}${of}`;
  const had = grown.get(key);
  if (had) return had;
  const g: Growth = { long: 1, thick: 1, count: 1, lean: 1, spread: 1, raise: 1, low: 1, bend: 1, links: 1, sweep: 0 };
  for (const r of HABITS as readonly HabitRule[]) {
    if (r.of !== of) continue;
    const step = h[r.by];
    for (const k of ['long', 'thick', 'count', 'lean', 'spread', 'raise', 'low', 'bend', 'links'] as const) g[k] *= at(r[k], step);
    if (r.sweep && step) g.sweep += r.sweep[step < 0 ? 0 : 1];
  }
  grown.set(key, g);
  return g;
}

/** How many times as likely a feature or style is under habit `h`. */
export function likelier(h: Habit | undefined, feature: string): number {
  const by = h && HABIT_FEATURES[feature];
  return by ? WILD_AXES.reduce((k, axis) => k * at(by[axis], h[axis]), 1) : 1;
}

/** A tree's leaves never lie on or under the ground: they end this high (m, or this share of its height), where beasts reach. Things lower than `from` (m) grow from the ground up. */
const BROWSE = { from: 1.3, most: 0.7, share: 0.12 } as const;
export function browse(solids: Solid[]): void {
  const top = Math.max(...solids.map((s) => s.c[1]));
  if (top < BROWSE.from) return;
  const clear = Math.min(BROWSE.most, BROWSE.share * top);
  for (const s of solids) {
    if (s.surface !== 'leaves') continue;
    const down = -(s.a[4] ?? 1);
    // What hangs is bitten off, down to a fifth of it; the rest is held higher.
    if (s.shape === 'cone' && down > 0) s.size = [s.size[0], Math.min(s.size[1], Math.max(s.size[1] * 0.2, (s.c[1] - clear) / down)), s.size[2]];
    const under = s.shape === 'cone' ? s.size[1] * Math.max(0, down) : Math.hypot((s.a[3] ?? 0) * s.size[0], (s.a[4] ?? 1) * s.size[1], (s.a[5] ?? 0) * s.size[2]);
    s.c = [s.c[0], Math.max(s.c[1], clear + under), s.c[2]];
  }
}
