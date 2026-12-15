// Town stores: what a place's folk want on hand and how short of it they are; read by town records, trade prices and crafters
import type { Content, Entity, ItemId, ItemStack, PlaceBook, SimState } from '../types';
import { countItem } from '../types';
import { itemDef } from '../content';

/** What the folk of a place want on hand: their racks as their roles keep them, and a larder of food. */
export interface PlaceWants {
  folk: Entity[];
  want: Map<ItemId, number>;
  larder: number;
}

export function wantsOf(c: Content, folk: Entity[]): PlaceWants {
  const want = new Map<ItemId, number>();
  for (const f of folk) for (const s of (f.npc && c.roles[f.npc.role]?.stock) || []) want.set(s.id, (want.get(s.id) ?? 0) + s.count);
  return { folk, want, larder: Math.ceil(folk.length * c.rules.places.goods.eat * c.rules.places.goods.larder) };
}

export const isFood = (c: Content, id: ItemId): boolean => itemDef(c, id)?.category === 'food';

/** Food in a store, in portions. */
export function foodIn(c: Content, goods: readonly ItemStack[]): number {
  let n = 0;
  for (const s of goods) if (isFood(c, s.id)) n += s.count;
  return n;
}

/** What a place wants of a thing (food: its larder), and what it has of it (in store, and on its folk's racks for wares). */
export function shortage(c: Content, goods: readonly ItemStack[], w: PlaceWants, id: ItemId): { want: number; have: number } {
  if (isFood(c, id)) return { want: w.larder, have: foodIn(c, goods) };
  let have = countItem(goods, id);
  for (const f of w.folk) have += countItem(f.npc?.stock ?? [], id);
  return { want: w.want.get(id) ?? 0, have };
}

/** How dear a thing is at a place from how short of it they are: 1 when they have what they want or keep none of it. */
export function scarcity(c: Content, book: PlaceBook | undefined, w: PlaceWants, id: ItemId): number {
  if (!book?.goods || id === c.rules.currency) return 1;
  const G = c.rules.places.goods;
  const { want, have } = shortage(c, book.goods, w, id);
  if (want <= 0) return 1;
  return Math.max(G.price[0], Math.min(G.price[1], ((want + 1) / (have + 1)) ** G.bite));
}

// One look over the folk per place per tick, however many prices are asked (a trade box prices every line).
const seen = new WeakMap<SimState, { tick: number; place: number; w: PlaceWants }>();

/** The wants of the folk of a place who are about now (none: a place out of sight). */
export function wantsAt(state: SimState, c: Content, place: number): PlaceWants {
  const s = seen.get(state);
  if (s && s.tick === state.tick && s.place === place) return s.w;
  const folk: Entity[] = [];
  for (const e of state.entities.values()) if (e.npc && !e.dead && e.npc.locationId === place && e.site !== undefined) folk.push(e);
  const w = wantsOf(c, folk);
  seen.set(state, { tick: state.tick, place, w });
  return w;
}

/** The price factor for a thing at the place a person lives (1 with no store there yet). */
export function dearAt(state: SimState, c: Content, npc: Entity, id: ItemId): number {
  const book = npc.npc ? state.ledger?.books[npc.npc.locationId] : undefined;
  return book?.goods && npc.npc ? scarcity(c, book, wantsAt(state, c, npc.npc.locationId), id) : 1;
}
