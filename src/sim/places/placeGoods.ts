// Town stores caught up for time nobody saw (work's yield in, food eaten, racks filled), notes moving goods and silver, and quests put
import type { Content, Entity, ItemStack, Ledger, PlaceBook, PlaceEventDef, PlaceNote, SimContext } from '../../types';
import { addItem, countItem, removeItem } from '../../types';
import { itemDef, ticksPerHour } from '../../content';
import { makeRng } from '../rng';
import { foodIn, isFood, storeNear, storesOf, takeFrom, wantsOf, type PlaceWants } from '../stores';
import { putQuests } from './placeQuests';
import { mendWants } from './aftermath';

/**
 * Runs with the records' upkeep (every `rules.places.every` ticks), only for places whose folk are about. A place's
 * stores are real chests (things with `store.common`): while folk are about everything going in or out is carried by
 * hand (sim/ai/chores.ts), so here each store standing in the world only catches up time nobody saw (a gap past
 * `goods.unseen` game hours, at most `goods.most` days): its folk's yields in, a day's food eaten, racks filled.
 */
export function keepStores(ctx: SimContext, L: Ledger, bookOf: (id: number) => PlaceBook | undefined): void {
  const { state, content } = ctx;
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
    // Each store keeps the folk who live nearest it (a city quarter's).
    const by = new Map<Entity, Entity[]>();
    for (const f of folk) {
      const s = storeNear(state, content, id, f.npc?.home.x ?? f.pos.x, f.npc?.home.y ?? f.pos.y, true);
      if (!s) continue;
      const l = by.get(s);
      if (l) l.push(f);
      else by.set(s, [f]);
    }
    for (const [s, mine] of by) keep(ctx, id, b, s, wantsOf(content, mine));
    putQuests(ctx, id, b, folk);
  }
}

function keep(ctx: SimContext, id: number, b: PlaceBook, store: Entity, w: PlaceWants): void {
  const { state, content } = ctx;
  const G = content.rules.places.goods;
  const goods = (store.stored ??= []);
  if (store.fed === undefined) {
    store.fed = state.tick;
    put(goods, G.food, w.larder);
    for (const [item, n] of w.want) put(goods, item, Math.floor(n * G.start));
    put(goods, content.rules.currency, Math.round(w.folk.length * content.rules.places.purse));
    return;
  }
  const gap = state.tick - store.fed;
  store.fed = state.tick;
  if (gap < G.unseen * ticksPerHour(content)) return;
  const days = Math.min(G.most, gap / (ticksPerHour(content) * 24));
  const r = makeRng({ rng: (state.seed ^ Math.imul(id + 1, 0x165667b1) ^ Math.imul(store.id + 1, 0x2c1b3c6d) ^ state.tick) | 0 });
  // Whole portions only: what a day's work makes, rounded by a roll.
  const some = (n: number): number => Math.floor(n) + (r.chance(n - Math.floor(n)) ? 1 : 0);
  // Burnt or reaped rows not yet sown again cut what the fields bring in.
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
  for (const [k, n] of mendWants(content, b)) w.want.set(k, (w.want.get(k) ?? 0) + n);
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

/** A store holds what it has room for: `cap` times its larder of food, `cap` times what is wanted of a ware, `loose` of anything nobody keeps (silver is kept). */
function trim(c: Content, goods: ItemStack[], w: PlaceWants): void {
  const G = c.rules.places.goods;
  let spoil = foodIn(c, goods) - Math.max(G.loose, w.larder * G.cap);
  for (const s of [...goods]) {
    if (s.id === c.rules.currency) continue;
    const over = isFood(c, s.id) ? Math.min(s.count, Math.max(0, spoil)) : s.count - Math.max((w.want.get(s.id) ?? 0) * G.cap, G.loose);
    if (isFood(c, s.id)) spoil -= over;
    if (over > 0) removeItem(goods, s.id, over);
  }
}

/**
 * A note's goods and silver, in the stores themselves (awake or asleep; a place with none standing yet keeps nothing):
 * brought home (`goods`, into the store nearest the middle), carried off by raiders (`take`: a share of every store),
 * or paid in or out (`coin`, `pay`).
 */
export function moveGoods(ctx: SimContext, n: PlaceNote, def: PlaceEventDef): void {
  const { state, content } = ctx;
  const loc = state.locations[n.place];
  const all = storesOf(state, content, n.place);
  const home = loc ? storeNear(state, content, n.place, loc.pos.x, loc.pos.y) : all[0];
  if (!home) return;
  const goods = (home.stored ??= []);
  for (const s of n.goods ?? []) put(goods, s.id, s.count);
  if (def.take) for (const e of all) for (const s of [...(e.stored ?? [])]) removeItem(e.stored ?? [], s.id, Math.round(s.count * def.take));
  const coin = (def.coin ?? 0) + (n.pay ?? 0);
  if (coin > 0) put(goods, content.rules.currency, coin);
  else if (coin < 0) takeFrom(state, content, n.place, content.rules.currency, -coin);
}

const put = (goods: ItemStack[], id: string, n: number): void => {
  if (n > 0) addItem(goods, id, n);
};
const itemValue = (c: Content, id: string): number => itemDef(c, id)?.value ?? 0;

/** Field spots burnt or reaped in a place and not yet sown again (they grow back once sown: their tile changes `later`). */
export function sowing(c: Content, b: PlaceBook): number {
  const s = b.burnt ?? [];
  let n = 0;
  for (let i = 4; i < s.length; i += 5) if (c.tiles[s[i] ?? 0]?.later) n++;
  return n;
}
