// A travelling group's goods up close: shared into its people's bags as it is made, gathered back as it folds, and the folk of the place each one goes to deal with
import type { Entity, Group, SimContext } from '../types';
import { addItem, bagOf, countItem, removeItem } from '../types';

/** Its goods go into the bags of those who will carry them (one stack each in turn). */
export function handOut(g: Group, people: readonly Entity[]): void {
  if (!g.cargo?.length || !people.length) return;
  g.cargo.forEach((s, i) => addItem(bagOf(people[i % people.length] as Entity), s.id, s.count));
  delete g.cargo;
}

/** Every kind of goods any journey of its kind carries (what it trades in, whatever journey it is on now). */
function wares(ctx: SimContext, g: Group): Set<string> {
  const out = new Set<string>();
  for (const j of ctx.content.groups[g.kind]?.journeys ?? []) for (const id of ctx.content.journeys[j]?.cargo?.goods ?? []) out.add(id);
  return out;
}

/** How many of its goods it has now: in its people's bags and still on its record. */
export function goodsOf(ctx: SimContext, g: Group, people: readonly Entity[]): number {
  const goods = wares(ctx, g);
  let n = 0;
  for (const s of g.cargo ?? []) if (goods.has(s.id)) n += s.count;
  for (const e of people) for (const id of goods) n += countItem(bagOf(e), id);
  return n;
}

/** What is left of its goods in its people's bags goes back on its record (they leave the world next). */
export function gather(ctx: SimContext, g: Group, people: readonly Entity[]): void {
  const goods = wares(ctx, g);
  if (!goods.size) return;
  for (const e of people) {
    const bag = bagOf(e);
    for (const id of goods) {
      const n = countItem(bag, id);
      if (n <= 0) continue;
      removeItem(bag, id, n);
      addItem((g.cargo ??= []), id, n);
    }
  }
}

/** Whoever keeps a rack of wares at the place (a role with stock), nearest the spot first. */
function sellersAt(ctx: SimContext, place: number, at: { x: number; y: number }): Entity[] {
  const out: Entity[] = [];
  for (const e of ctx.query.near(at.x, at.y, ctx.content.rules.groups.deal.reach)) {
    if (e.dead || !e.npc || e.npc.locationId !== place || !ctx.content.roles[e.npc.role]?.stock?.length) continue;
    out.push(e);
  }
  return out.sort((a, b) => Math.hypot(a.pos.x - at.x, a.pos.y - at.y) - Math.hypot(b.pos.x - at.x, b.pos.y - at.y));
}

/** Come to trade at a place: each of `people` is sent to one of its sellers (in turn), to sell its journey's goods and buy what it came for. */
export function dealAt(ctx: SimContext, g: Group, people: readonly Entity[], place: number, at: { x: number; y: number }): void {
  const j = ctx.content.journeys[g.journey];
  if (!j || (!j.cargo && !j.buys)) return;
  // Goods loaded since it was made (set off again while about) are shared out first, then counted: what it sells is what its take is.
  handOut(g, people);
  if (j.cargo) g.brought = goodsOf(ctx, g, people);
  const sellers = sellersAt(ctx, place, at);
  people.forEach((e, i) => {
    const s = sellers[i % Math.max(1, sellers.length)];
    if (!s || !e.ai) return;
    e.ai.deal = { with: s.id, sells: j.cargo?.goods ?? [], buys: j.buys ?? [] };
  });
}

/** Done there: nobody deals any more. */
export function endDeals(people: readonly Entity[]): void {
  for (const e of people) if (e.ai) delete e.ai.deal;
}
