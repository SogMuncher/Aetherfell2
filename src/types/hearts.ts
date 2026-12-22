// Where the world's hearts are now (types/defs/hearts.ts), kept with the land and told to friends.
import type { RealmId, ThingId } from './defs';

/** A spot a heart stood in. */
export interface HeartSpot {
  x: number;
  y: number;
  high: number;
  realm?: RealmId;
}

export interface Heart {
  thing: ThingId;
  /** The live thing, once someone has come near enough for it to be one. */
  id?: number;
  /** The realm it is in (left out: the land). Its x and y are the same spot on the land and under it. */
  realm?: RealmId;
  /** The wonder it belongs in: its middle and the spot it sat in (none: a heart that never had one). */
  seat?: { cx: number; cy: number; x: number; y: number; z: number; high: number; name: string };
  x: number;
  y: number;
  z: number;
  /** Metres it stands over the ground there. */
  high: number;
  /** How many other hearts stand close enough to beat with it: each carries it further, and is worth more to thieves. */
  chorus?: number;
  /** Raiders have it in their arms. */
  stolen?: true;
  /** Given into a guild's keeping: whose, at which place, by whom, and whoever is making off with it now. */
  keeper?: { guild: string; place: number; by: string; hand?: number };
  /** Carried out of a guild's keeping: by whom, and where, until a rival of that guild has settled up for it. */
  lifted?: { guild: string; place: number; by: string };
  /** Out of its seat: the wonder stands without its living parts and lights. */
  away?: true;
  /** Broken, or carried out of the land. */
  lost?: true;
  /** Where it was, and when, as folk last heard of it. */
  told?: HeartSpot & { at: number };
  /** Moved while nobody of ours was up on the land: where its places last knew it, and by whose hand. */
  unheard?: { from?: HeartSpot; by: string };
  /** Its wonder's cells as they stand: how many squares have turned, and whether they are turned to bare. */
  bare?: true;
  turn?: number;
}
