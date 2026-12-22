// How the land leans, by the country it lies in and the hearts standing in it (types/defs/hearts.ts Lean): one question any system asks of a spot.
import type { Content, Entity, Heart, HeartDef, HeartSpot, Lean, LeanTest, SimState, SpellDef } from '../types';
import { TICK_RATE } from '../types';
import { thingDef } from '../content';
import { countryAt } from './world/countries';

type Held = Pick<SimState, 'hearts' | 'realm' | 'seed'>;

/** How much of a heart in this spot reaches the realm we are in: all of it in its own, a share through the rock between the land and what lies beneath. */
export function realmShare(state: Pick<SimState, 'realm'>, c: Content, h: Pick<HeartSpot, 'realm'>): number {
  const here = c.realms[state.realm]?.ground;
  if (h.realm ? h.realm === state.realm : here === 'surface') return 1;
  return here && here !== (h.realm ? c.realms[h.realm]?.ground : 'surface') ? c.rules.hearts.through.share : 0;
}

const dulled = new WeakMap<Lean, Lean>();
/** A lean as the rock lets it through: without what the rock stops. */
function throughRock<L extends Lean>(c: Content, lean: L): L {
  let out = dulled.get(lean) as L | undefined;
  if (!out) {
    out = { ...lean };
    for (const k of c.rules.hearts.through.stops) delete (out as Record<string, unknown>)[k];
    dulled.set(lean, out);
  }
  return out;
}

/** How far a heart's land reaches (m) from this high over the ground. */
export const heartReach = (h: HeartDef, high: number): number => h.near + h.rise * Math.max(0, high);

/** 0..1: how fully a spot `d` metres off is a heart's (whole over its inner third, then easing off to nothing). */
export const heartHold = (reach: number, d: number): number => Math.max(0, Math.min(1, 1.5 * (1 - d / reach)));

/** How far it reaches where it is now: further beside other hearts. */
export const landReach = (c: Content, def: HeartDef, h: Heart): number => heartReach(def, h.high) * (1 + (h.chorus ?? 0) * c.rules.hearts.chorus.reach);

export const heartDef = (c: Content, h: Heart): HeartDef | undefined => thingDef(c, h.thing).heart;

/** Does a heart lean any of these ways? */
export const leansSo = (h: HeartDef, tests: readonly LeanTest[]): boolean => tests.some((t) => {
  const v = h[t.of];
  return v !== undefined && (typeof v !== 'number' || (v > (t.over ?? -Infinity) && v < (t.under ?? Infinity)));
});

/** Calls `see` with every heart whose land this spot is in, and how fully. */
export function heartsAt(state: Held, c: Content, x: number, y: number, see: (def: HeartDef, hold: number, h: Heart) => void): void {
  for (const h of state.hearts ?? []) {
    const def = h.lost ? undefined : heartDef(c, h);
    if (!def) continue;
    const reach = landReach(c, def, h);
    const d = Math.hypot(h.x - x, h.y - y);
    if (d >= reach) continue;
    const share = realmShare(state, c, h);
    if (share > 0) see(share < 1 ? throughRock(c, def) : def, heartHold(reach, d) * share, h);
  }
}

/** Calls `see` with everything that leans this spot, and how fully: its hearts, and the country it lies in (or, below, lies under). */
export function leansAt(state: Held, c: Content, x: number, y: number, see: (lean: Lean, hold: number) => void): void {
  if (state.hearts?.length) heartsAt(state, c, x, y, see);
  const share = realmShare(state, c, {});
  if (share <= 0) return;
  const at = countryAt(state.seed, x, y);
  const def = at ? c.countries[at.id] : undefined;
  if (at && def) see(share < 1 ? throughRock(c, def.lean) : def.lean, at.share * share);
}

/** What the land here multiplies something by (1: nothing about it changes). */
export function leanPull(state: Held, c: Content, x: number, y: number, of: (d: Lean) => number | undefined): number {
  let k = 1;
  leansAt(state, c, x, y, (d, hold) => (k *= 1 + ((of(d) ?? 1) - 1) * hold));
  return k;
}

/** The most anything here gives of something measured from nothing (0: none does). */
export function leanMost(state: Held, c: Content, x: number, y: number, of: (d: Lean) => number | undefined): number {
  let k = 0;
  leansAt(state, c, x, y, (d, hold) => (k = Math.max(k, (of(d) ?? 0) * hold)));
  return k;
}

/** What the hearts alone multiply something by: for what a country's people have long since settled for themselves. */
export function heartPull(state: Held, c: Content, x: number, y: number, of: (d: Lean) => number | undefined): number {
  let k = 1;
  if (state.hearts?.length) heartsAt(state, c, x, y, (d, hold) => (k *= 1 + ((of(d) ?? 1) - 1) * hold));
  return k;
}

/** What everything weighs here (1: as anywhere). */
export const weightAt = (state: Held, c: Content, x: number, y: number): number => leanPull(state, c, x, y, (d) => d.weight);

/** Nothing said here is heard, not even by whoever says it. */
export const silentAt = (state: Held, c: Content, x: number, y: number): boolean => leanPull(state, c, x, y, (d) => d.sound) < c.rules.hearts.silent;

/** How much better work done at this workplace comes out here (grade steps). */
export const landWork = (state: Held, c: Content, x: number, y: number, kind: string | undefined): number => leanMost(state, c, x, y, (d) => (kind ? (d.work?.[kind] ?? d.work?.['any']) : d.work?.['any']));

/** Seconds since a beating heart last knocked. */
export const sinceBeat = (tick: number, every: number): number => (tick / TICK_RATE) % every;

/** How many times harder a blow struck here and now lands: in time with a heart's beat, if one can be heard. */
export function beatBlow(state: Held & Pick<SimState, 'tick'>, c: Content, x: number, y: number): number {
  let k = 1;
  if (!state.hearts?.length) return k;
  const B = c.rules.hearts.beat;
  heartsAt(state, c, x, y, (def, hold) => {
    if (!def.beat || !def.onBeat || hold <= 0) return;
    const t = sinceBeat(state.tick, def.beat);
    if (t < B.late || def.beat - t < B.early) k = Math.max(k, 1 + (def.onBeat - 1) * hold);
  });
  return k > 1 && silentAt(state, c, x, y) ? 1 : k;
}

/** How much warmer the hearts make the air here (0..1 as `tiles.heat`; below 0: colder). */
export function heartWarmth(state: Held, c: Content, x: number, y: number): number {
  let w = 0;
  if (state.hearts?.length) heartsAt(state, c, x, y, (def, hold) => (w += (def.warm ?? 0) * hold));
  // The land's own heat already has its country's in it (climate.ts); the rock under it has only this.
  const under = c.realms[state.realm]?.ground === 'lattice' ? countryAt(state.seed, x, y) : null;
  return under ? w + (c.countries[under.id]?.warm ?? 0) * under.share * realmShare(state, c, {}) : w;
}

/** How fully a spot is in the land of a heart of this kind (`taken`: in the land one of them was carried out of). */
export function heldBy(state: Held, c: Content, x: number, y: number, thing: string, taken = false): number {
  let most = 0;
  for (const h of state.hearts ?? []) {
    const share = realmShare(state, c, taken ? {} : h);
    const def = h.thing === thing ? heartDef(c, h) : undefined;
    const at = taken ? ((h.away || h.lost) && h.seat ? h.seat : null) : h.lost ? null : h;
    if (def && at && share > 0) most = Math.max(most, share * heartHold(taken ? heartReach(def, at.high) : landReach(c, def, h), Math.hypot(at.x - x, at.y - y)));
  }
  return most;
}

/** Is the wonder whose middle is here without its heart? */
export const heartless = (state: Pick<SimState, 'hearts'>, cx: number, cy: number): boolean => !!state.hearts?.some((h) => h.seat?.cx === cx && h.seat.cy === cy && (h.away || h.lost));

/** What a spell costs whoever casts it here: magic comes easier in some lands. */
export const spellCost = (ctx: { state: Held; content: Content }, e: Pick<Entity, 'pos'>, def: Pick<SpellDef, 'cost'>): number => def.cost * leanPull(ctx.state, ctx.content, e.pos.x, e.pos.y, (d) => d.spell);
