// How wild things grow to fit their place: what age, room and hard ground each do to every kind of part, and to what they carry
import type { HabitRule, WildAxis } from '../types';

/**
 * One table for everything that grows or weathers (forms with `wild`): a part answers by what it is (a trunk, a bough, leaves,
 * a stalk, stone), never by whose it is, so a new tree or rock fits its place with no line here. Each pair is what the
 * low and the high end of that axis multiply (halfway, 1): age: sapling or young stone .. ancient; room: crowded in a thick
 * wood .. alone in the open; hard: sheltered and lush .. high, dry and wind-beaten.
 */
export const HABITS: readonly HabitRule[] = [
  { by: 'age', of: 'trunk', long: [0.64, 1.08], thick: [0.62, 1.5], bend: [0.5, 1.7], links: [0.8, 1.2] },
  { by: 'age', of: 'bough', long: [0.55, 1.15], thick: [0.55, 1.4], count: [0.75, 1.1], lean: [0.72, 1.2] },
  { by: 'age', of: 'leaf', long: [0.72, 1.04], thick: [0.74, 1.08], count: [0.8, 1.1], spread: [0.55, 1.15], raise: [0.5, 1.2] },
  { by: 'age', of: 'stalk', long: [0.7, 1.15], count: [0.65, 1.3] },
  { by: 'age', of: 'stone', long: [0.72, 1.1], thick: [0.75, 1.15] },
  // Crowded, a tree races for the light: a bare pole with its crown up high. Alone, it spreads low and wide.
  { by: 'room', of: 'trunk', long: [1.24, 0.8], thick: [0.82, 1.2], bend: [0.7, 1.2] },
  { by: 'room', of: 'bough', long: [0.8, 1.25], thick: [0.85, 1.15], lean: [0.75, 1.22], low: [0.45, 1.25] },
  { by: 'room', of: 'leaf', long: [0.98, 1], thick: [0.92, 1.14], spread: [0.85, 1.25], raise: [1.9, 0.55] },
  { by: 'room', of: 'stalk', long: [1.2, 0.85], count: [0.8, 1.15] },
  // Wind and thin soil keep it low, gnarled and sparse, its head swept to the lee.
  { by: 'hard', of: 'trunk', long: [1.05, 0.7], thick: [1, 1.08], bend: [0.8, 2.1], sweep: [0, 34] },
  { by: 'hard', of: 'bough', long: [1.05, 0.86], count: [1.1, 0.85], lean: [1, 1.12] },
  { by: 'hard', of: 'leaf', long: [1.05, 0.8], thick: [1.05, 0.82], count: [1.15, 0.7], raise: [1, 0.75] },
  { by: 'hard', of: 'stalk', long: [1.15, 0.68], count: [1.2, 0.7], lean: [1, 1.35] },
  { by: 'hard', of: 'stone', long: [0.85, 1.15], lean: [0.7, 1.4] },
];

/** The same for what only some of them carry (a form's `features` and `styles`, by name): times as likely at either end. */
export const HABIT_FEATURES: Readonly<Record<string, Partial<Record<WildAxis, readonly [low: number, high: number]>>>> = {
  moss: { age: [0.3, 1.7], hard: [1.9, 0.15] },
  fungus: { age: [0.2, 1.8], hard: [1.6, 0.3] },
  lichen: { age: [0.5, 1.4], hard: [0.6, 1.8] },
  // Dead boughs: the old have them, and the wind-beaten.
  snag: { age: [0, 3], hard: [0.6, 2] },
  fruit: { age: [0, 1.4], hard: [1.2, 0.3] },
  blossom: { room: [0.5, 1.5] },
  // Rounded where water and roots work at it, split and standing where frost does.
  'lie.round': { hard: [2, 0.4] },
  'lie.slab': { hard: [0.8, 1.5] },
  'lie.crag': { hard: [0.3, 2.2] },
  'lie.split': { hard: [0.6, 1.4], age: [0.4, 1.5] },
};
