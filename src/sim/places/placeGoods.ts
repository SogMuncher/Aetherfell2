// Town stores caught up for time nobody saw (work's yield in, food eaten, racks filled), notes moving goods and silver, and quests put
import type { Content, Entity, ItemStack, Ledger, PlaceBook, PlaceEventDef, PlaceNote, SimContext } from '../../types';
import { addItem, removeItem, countKind, plainest, ungraded } from '../../types';
import { fits, harvest, itemDef, ticksPerHour } from '../../content';
import { makeRng } from '../rng';
import { foodIn, isFood, storeNear, storesOf, takeFrom, wantsOf, type PlaceWants } from '../stores';
import { putQuests } from './placeQuests';
import { mendWants } from './aftermath';

/**
 * Runs with the records' upkeep (every `rules.places.every` ticks), only for places whose folk are about. A place's
 * stores are real chests (things with `store.common`): while folk are about everything going in or out is carried by
 * hand (sim/ai/chores.ts), so here each store only catches up time nobody saw (a gap past `goods.unseen` game hours,
 * at most `goods.most` days; a place out of sight a day at a time): its folk's yields in, makings made, food eaten, racks filled.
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
  // Places out of sight live on too: their folk asleep in memory still work and eat by the clock, a day at a time.
  const about = new Set(homes.keys());
  for (const l of state.asleep.values()) for (const e of l) {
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
      const s = storeNear(state, content, id, f.npc?.home.x ?? f.pos.x, f.npc?.home.y ?? f.pos.y);
      if (!s) continue;
      const l = by.get(s);
      if (l) l.push(f);
      else by.set(s, [f]);
    }
    for (const [s, mine] of by) keep(ctx, id, b, s, wantsOf(content, mine), state.entities.get(s.id) !== s);
    if (about.has(id)) putQuests(ctx, id, b, folk.filter((f) => state.entities.get(f.id) === f));
  }
}

function keep(ctx: SimContext, id: number, b: PlaceBook, store: Entity, w: PlaceWants, away: boolean): void {
  const { state, content } = ctx;
  const G = content.rules.places.goods;
  const goods = (store.stored ??= []);
  if (store.fed === undefined) {
    store.fed = state.tick;
    put(goods, G.food, w.larder);
    for (const [item, n] of w.want) put(goods, item, Math.floor(n * G.start));
    store.founded = Math.round(w.folk.length * content.rules.places.purse);
    put(goods, content.rules.currency, store.founded);
    return;
  }
  const gap = state.tick - store.fed;
  if (away && gap < 24 * ticksPerHour(content)) return;
  store.fed = state.tick;
  if (gap < G.unseen * ticksPerHour(content)) return;
  const days = Math.min(G.most, gap / (ticksPerHour(content) * 24));
  const r = makeRng({ rng: (state.seed ^ Math.imul(id + 1, 0x165667b1) ^ Math.imul(store.id + 1, 0x2c1b3c6d) ^ state.tick) | 0 });
  // Whole portions only: what a day's work makes, rounded by a roll.
  const some = (n: number): number => Math.floor(n) + (r.chance(n - Math.floor(n)) ? 1 : 0);
  // The fields bring in what the season has ripe; burnt or reaped rows not yet sown again cut it.
  const fields = Math.max(0, 1 - sowing(content, b) * G.field) * harvest(state.weather);
  for (const f of w.folk) {
    const role = f.npc ? content.roles[f.npc.role] : undefined;
    for (const y of role?.yields ?? []) put(goods, y.id, some(y.count * days * (role?.fields ? fields : 1)));
  }
  // Those who make to order make food and wares the store is short of from what it holds, `keep` a day each (a baker's bread from its grain).
  for (const f of w.folk) {
    const m = f.npc ? content.roles[f.npc.role]?.trade?.make : undefined;
    for (const rid of m?.recipes ?? []) {
      const rc = content.recipes[rid];
      const out = rc?.makes.item;
      if (!rc || !out || !m) continue;
      const per = rc.makes.count ?? 1;
      const short = isFood(content, out) ? w.larder - foodIn(content, goods) : (w.want.get(out) ?? 0) - countKind(goods, out);
      let times = Math.min(some(m.keep * days), Math.ceil(short / per));
      for (const t of rc.takes) times = Math.min(times, Math.floor(goods.reduce((n, st) => n + (fits(content, t, st.id) ? st.count : 0), 0) / t.count));
      if (times <= 0) continue;
      for (const t of rc.takes) {
        let left = t.count * times;
        for (const st of goods.filter((g) => fits(content, t, g.id))) {
          const k = Math.min(left, st.count);
          removeItem(goods, st.id, k);
          left -= k;
        }
      }
      put(goods, out, per * times);
    }
  }
  if (eat(content, goods, some(w.folk.length * G.eat * days)) > 0) {
    state.queues.places.push({ place: id, what: 'hungry' });
    for (const f of w.folk) if (f.actor?.sheet.needs) f.actor.sheet.needs.hunger = Math.min(1, (f.actor.sheet.needs.hunger ?? 0) + G.pang);
  }
  for (const f of w.folk) {
    const rack = f.npc?.stock;
    if (!rack || !f.npc) continue;
    for (const s of content.roles[f.npc.role]?.stock ?? []) {
      for (let from = plainest(goods, s.id); from; from = plainest(goods, s.id)) {
        const n = Math.min(s.count - countKind(rack, s.id), from.count);
        if (n <= 0 || !removeItem(goods, from.id, n)) break;
        addItem(rack, from.id, n);
      }
    }
  }
  // What they use up in their work (a guard's torches) is made up again.
  for (const f of w.folk) for (const id of new Set(f.npc ? content.roles[f.npc.role]?.tools ?? [] : [])) {
    if (!itemDef(content, id)?.burns || !f.actor) continue;
    const want = (content.roles[f.npc?.role ?? '']?.tools ?? []).filter((t) => t === id).length;
    for (let k = countKind(f.actor.inventory, id); k < want && removeItem(goods, id, 1); k++) addItem(f.actor.inventory, id, 1);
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
    const over = isFood(c, s.id) ? Math.min(s.count, Math.max(0, spoil)) : s.count - Math.max((w.want.get(ungraded(s.id)) ?? 0) * G.cap, G.loose);
    if (isFood(c, s.id)) spoil -= over;
    if (over > 0) removeItem(goods, s.id, over);
  }
}

/**
 * A note's goods and silver, in the stores themselves (awake or asleep; a place with none standing yet keeps nothing):
 * brought home (`goods`, into the store nearest the middle), carried off by raiders (`take`: a share of every store),
 * or paid in or out (`coin`, `pay`). Up close (`byHand`) raiders carry off what they really took instead.
 */
export function moveGoods(ctx: SimContext, n: PlaceNote, def: PlaceEventDef): void {
  const { state, content } = ctx;
  const loc = state.locations[n.place];
  const all = storesOf(state, content, n.place);
  const home = loc ? storeNear(state, content, n.place, loc.pos.x, loc.pos.y) : all[0];
  if (!home) return;
  const goods = (home.stored ??= []);
  for (const s of n.goods ?? []) put(goods, s.id, s.count);
  if (def.take && !n.byHand) for (const e of all) for (const s of [...(e.stored ?? [])]) removeItem(e.stored ?? [], s.id, Math.round(s.count * def.take));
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
