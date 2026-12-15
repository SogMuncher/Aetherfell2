// Town stores kept by the clock (work adds its yield, folk eat from the larder, racks fill again), notes moving goods, and quests put
import type { Content, Entity, ItemStack, Ledger, PlaceBook, PlaceEventDef, PlaceNote, SimContext } from '../../types';
import { addItem, countItem, removeItem } from '../../types';
import { itemDef, ticksPerHour } from '../../content';
import { makeRng } from '../rng';
import { foodIn, isFood, shortage, wantsAt, wantsOf, type PlaceWants } from '../stores';
import { putQuests } from './placeQuests';
import { mendWants } from './aftermath';

/**
 * Runs with the records' upkeep (every `rules.places.every` ticks), only for places whose folk are about: one pass over
 * the entities groups them by home, then each place catches up the days since it was last kept (at most `goods.most`),
 * so a place out of sight costs nothing and picks up where it left off.
 */
export function keepStores(ctx: SimContext, L: Ledger, bookOf: (id: number) => PlaceBook | undefined): void {
  const { state } = ctx;
  const homes = new Map<number, Entity[]>();
  for (const e of state.entities.values()) {
    if (!e.npc || e.dead || e.site === undefined) continue;
    const at = homes.get(e.npc.locationId);
    if (at) at.push(e);
    else homes.set(e.npc.locationId, [e]);
  }
  for (const [id, folk] of homes) {
    const b = L.books[id] ?? bookOf(id);
    if (!b) continue;
    keep(ctx, id, b, wantsOf(ctx.content, folk));
    putQuests(ctx, id, b, folk);
  }
}

function keep(ctx: SimContext, id: number, b: PlaceBook, w: PlaceWants): void {
  const { state, content } = ctx;
  const G = content.rules.places.goods;
  const goods = (b.goods ??= []);
  if (b.fed === undefined) {
    b.fed = state.tick;
    put(goods, G.food, w.larder);
    for (const [item, n] of w.want) put(goods, item, Math.floor(n * G.start));
    return;
  }
  const days = Math.min(G.most, (state.tick - b.fed) / (ticksPerHour(content) * 24));
  b.fed = state.tick;
  if (days <= 0) return;
  const r = makeRng({ rng: (state.seed ^ Math.imul(id + 1, 0x165667b1) ^ state.tick) | 0 });
  // Whole portions only: what a day's work makes, rounded by a roll.
  const some = (n: number): number => Math.floor(n) + (r.chance(n - Math.floor(n)) ? 1 : 0);
  // Burnt rows not yet sown again cut what the fields bring in.
  const bare = Math.max(0, 1 - sowing(content, b) * G.field);
  for (const f of w.folk) {
    const role = f.npc ? content.roles[f.npc.role] : undefined;
    for (const y of role?.yields ?? []) put(goods, y.id, some(y.count * days * (role?.fields ? bare : 1)));
  }
  if (eat(content, goods, some(w.folk.length * G.eat * days)) > 0) {
    state.queues.places.push({ place: id, what: 'hungry' });
    for (const f of w.folk) if (f.actor?.sheet.needs) f.actor.sheet.needs.hunger = Math.min(1, (f.actor.sheet.needs.hunger ?? 0) + G.pang);
  }
  for (const f of w.folk) {
    const rack = f.npc?.stock;
    if (!rack || !f.npc) continue;
    for (const s of content.roles[f.npc.role]?.stock ?? []) {
      const n = Math.min(s.count - countItem(rack, s.id), countItem(goods, s.id));
      if (n > 0 && removeItem(goods, s.id, n)) addItem(rack, s.id, n);
    }
  }
  // What fire took is mended from the store: it keeps what that wants.
  for (const [id, n] of mendWants(content, b)) w.want.set(id, (w.want.get(id) ?? 0) + n);
  trim(content, goods, w);
}

/** Portions eaten from the larder, plainest food first; returns what was still wanted. */
function eat(c: Content, goods: ItemStack[], portions: number): number {
  let left = portions;
  const food = goods.filter((s) => isFood(c, s.id)).sort((a, z) => itemValue(c, a.id) - itemValue(c, z.id));
  for (const s of food) {
    if (left <= 0) break;
    const n = Math.min(left, s.count);
    removeItem(goods, s.id, n);
    left -= n;
  }
  return left;
}

/** A store holds what it has room for: `cap` times its larder of food, `cap` times what is wanted of a ware, `loose` of anything nobody keeps. */
function trim(c: Content, goods: ItemStack[], w: PlaceWants): void {
  const G = c.rules.places.goods;
  let spoil = foodIn(c, goods) - Math.max(G.loose, w.larder * G.cap);
  for (const s of [...goods]) {
    const over = isFood(c, s.id) ? Math.min(s.count, Math.max(0, spoil)) : s.count - Math.max((w.want.get(s.id) ?? 0) * G.cap, G.loose);
    if (isFood(c, s.id)) spoil -= over;
    if (over > 0) removeItem(goods, s.id, over);
  }
}

/** A note's goods: brought home (`goods`), carried off by raiders (`take`), or brought by traders for what the place lacks (`bring`). */
export function moveGoods(ctx: SimContext, b: PlaceBook, n: PlaceNote, def: PlaceEventDef): void {
  const goods = (b.goods ??= []);
  for (const s of n.goods ?? []) put(goods, s.id, s.count);
  if (def.take) for (const s of [...goods]) removeItem(goods, s.id, Math.round(s.count * def.take));
  if (!def.bring) return;
  const { state, content } = ctx;
  const at = wantsAt(state, content, n.place);
  const w = { ...at, want: new Map(at.want) };
  for (const [id, k] of mendWants(content, b)) w.want.set(id, (w.want.get(id) ?? 0) + k);
  const lacks = (id: string): number => {
    const { want, have } = shortage(content, goods, w, id);
    return Math.ceil(Math.max(0, want - have) * (def.bring ?? 0));
  };
  put(goods, content.rules.places.goods.food, lacks(content.rules.places.goods.food));
  for (const id of w.want.keys()) if (!isFood(content, id)) put(goods, id, lacks(id));
}

const put = (goods: ItemStack[], id: string, n: number): void => {
  if (n > 0) addItem(goods, id, n);
};
const itemValue = (c: Content, id: string): number => itemDef(c, id)?.value ?? 0;

/** Field spots burnt in a place and not yet sown again (they grow back once sown: their tile changes `later`). */
export function sowing(c: Content, b: PlaceBook): number {
  const s = b.burnt ?? [];
  let n = 0;
  for (let i = 4; i < s.length; i += 5) if (c.tiles[s[i] ?? 0]?.later) n++;
  return n;
}
