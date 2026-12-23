// Where the world's hearts are now (types/defs/hearts.ts), kept with the land and told to friends.
import type { ThingId } from './defs';

export interface Heart {
  thing: ThingId;
  /** The live thing, once someone has come near enough for it to be one. */
  id?: number;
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
  /** Out of its seat: the wonder stands without its living parts and lights. */
  away?: true;
  /** Broken, or carried out of the land. */
  lost?: true;
  /** Where it was, and when, as folk last heard of it. */
  told?: { x: number; y: number; high: number; at: number };
  /** Its wonder's cells as they stand: how many squares have turned, and whether they are turned to bare. */
  bare?: true;
  turn?: number;
}
