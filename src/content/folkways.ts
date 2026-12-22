// How the people of a place live: what its far country (content/countries.ts) lays over their trade's own goods, work, hours and prices
import type { Content, CountryFolk, Entity, ItemId, ItemStack, Location, SimState, YearClock } from '../types';
import { unbound, ungraded } from '../types';
import { itemDef } from './itemDefs';

/** The ways of the country a place stands in (none on plain land). */
export function waysOf(c: Content, loc: Location | undefined): CountryFolk | undefined {
  return loc?.country === undefined ? undefined : c.countries[loc.country]?.folk;
}

/** The ways of the place someone lives in, wherever they were born. */
export function waysBy(c: Content, st: Pick<SimState, 'locations'>, e: Entity): CountryFolk | undefined {
  return e.npc && !e.npc.realm ? waysOf(c, st.locations[e.npc.locationId]) : undefined;
}

/** The hour as people of these ways keep it: where they sleep through the day, noon is their midnight. */
export function hoursOf(ways: CountryFolk | undefined, w: YearClock): YearClock {
  return ways?.hours ? { day: w.day, time: (w.time + ways.hours) % 1 } : w;
}

/** What a seller of this trade keeps on the rack here: the trade's own, and the country's goods. */
export function stockOf(c: Content, role: string | undefined, ways: CountryFolk | undefined): readonly ItemStack[] {
  const own = c.roles[role ?? '']?.stock ?? [];
  const extra = ways && [...(own.length ? (ways.wares['any'] ?? []) : []), ...(ways.wares[role ?? ''] ?? [])];
  return extra?.length ? [...own, ...extra] : own;
}

/** What this one seller keeps on the rack: their trade's goods here, and those of their own country if they came from another. */
export function rackOf(c: Content, npc: { role: string; country?: string } | undefined, ways: CountryFolk | undefined): readonly ItemStack[] {
  const here = stockOf(c, npc?.role, ways);
  const own = c.countries[npc?.country ?? '']?.folk;
  return own && own !== ways && here.length ? [...here, ...(own.wares['any'] ?? []), ...(own.wares[npc?.role ?? ''] ?? [])] : here;
}

/** What a day's work of this trade brings in here. */
export function yieldsOf(c: Content, role: string | undefined, ways: CountryFolk | undefined): readonly ItemStack[] {
  return ways?.yields?.[role ?? ''] ?? c.roles[role ?? '']?.yields ?? [];
}

/** What a thing is worth here against anywhere else: by its own name, then the first of its tags, then its kind. */
export function worthIn(c: Content, ways: CountryFolk | undefined, id: ItemId): number {
  if (!ways) return 1;
  const plain = ungraded(unbound(id));
  const own = ways.worth[plain];
  if (own !== undefined) return own;
  const def = itemDef(c, id);
  for (const t of def?.tags ?? []) if (ways.worth[t] !== undefined) return ways.worth[t];
  return ways.worth[def?.category ?? ''] ?? 1;
}
