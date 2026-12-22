// How the land leans toward the hearts standing in it (types/defs/hearts.ts): one question any system asks of a spot.
import type { Content, Heart, HeartDef, SimState } from '../types';
import { thingDef } from '../content';

type Held = Pick<SimState, 'hearts' | 'realm'>;
const NONE: readonly Heart[] = [];
/** They turn the land under the sky; nothing below it. */
const here = (state: Held, c: Content): readonly Heart[] => (state.hearts?.length && c.realms[state.realm]?.ground === 'surface' ? state.hearts : NONE);

/** How far a heart's land reaches (m) from this high over the ground. */
export const heartReach = (h: HeartDef, high: number): number => h.near + h.rise * Math.max(0, high);

/** 0..1: how fully a spot `d` metres off is a heart's (whole over its inner third, then easing off to nothing). */
export const heartHold = (reach: number, d: number): number => Math.max(0, Math.min(1, 1.5 * (1 - d / reach)));

export const heartDef = (c: Content, h: Heart): HeartDef | undefined => thingDef(c, h.thing).heart;

/** Calls `see` with every heart whose land this spot is in, and how fully. */
export function heartsAt(state: Held, c: Content, x: number, y: number, see: (def: HeartDef, hold: number, h: Heart) => void): void {
  for (const h of here(state, c)) {
    if (h.lost) continue;
    const def = heartDef(c, h);
    if (!def) continue;
    const reach = heartReach(def, h.high);
    const d = Math.hypot(h.x - x, h.y - y);
    if (d < reach) see(def, heartHold(reach, d), h);
  }
}

/** What the hearts here multiply something by (1: nothing about it changes). */
export function heartPull(state: Held, c: Content, x: number, y: number, of: (d: HeartDef) => number | undefined): number {
  let k = 1;
  if (state.hearts?.length) heartsAt(state, c, x, y, (def, hold) => (k *= 1 + ((of(def) ?? 1) - 1) * hold));
  return k;
}

/** How much warmer the hearts make the air here (0..1 as `tiles.heat`; below 0: colder). */
export function heartWarmth(state: Held, c: Content, x: number, y: number): number {
  let w = 0;
  if (state.hearts?.length) heartsAt(state, c, x, y, (def, hold) => (w += (def.warm ?? 0) * hold));
  return w;
}

/** How fully a spot is in the land of a heart of this kind (`taken`: in the land one of them was carried out of). */
export function heldBy(state: Held, c: Content, x: number, y: number, thing: string, taken = false): number {
  let most = 0;
  for (const h of here(state, c)) {
    const def = h.thing === thing ? heartDef(c, h) : undefined;
    const at = taken ? ((h.away || h.lost) && h.seat ? h.seat : null) : h.lost ? null : h;
    if (def && at) most = Math.max(most, heartHold(heartReach(def, at.high), Math.hypot(at.x - x, at.y - y)));
  }
  return most;
}

/** Is the wonder whose middle is here without its heart? */
export const heartless = (state: Pick<SimState, 'hearts'>, cx: number, cy: number): boolean => !!state.hearts?.some((h) => h.seat?.cx === cx && h.seat.cy === cy && (h.away || h.lost));
