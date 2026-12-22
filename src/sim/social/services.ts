// Paid work asked for in talk (role `trade`): a smith's mending, a crafter's lessons, goods made to order, their workplace rented, a healer's tending
import type { DialogueOption, Entity, RecipeDef, SimContext, TradeDef } from '../../types';
import { bagOf, removeItem } from '../../types';
import { aName, fillText, fits, itemDef, meanGrade, mended, shortOf, takeInputs, takeName, thingDef, workplaceIn } from '../../content';
import { askFor } from './trade';

const tradeOf = (ctx: SimContext, npc: Entity): TradeDef | undefined => (npc.npc ? ctx.content.roles[npc.npc.role]?.trade : undefined);
const nearOf = (ctx: SimContext, npc: Entity): Entity[] => ctx.query.near(npc.pos.x, npc.pos.y, ctx.content.rules.crafting.heatReach);

/** The workplace they stand by now, of any kind. */
const benchOf = (ctx: SimContext, npc: Entity): Entity | undefined =>
  nearOf(ctx, npc).find((o) => !o.dead && Math.abs(o.z - npc.z) < 1.5 && !!thingDef(ctx.content, o.def).workplace);

/** Their fee plus what the goods off their rack are worth. */
function orderPrice(ctx: SimContext, npc: Entity, pl: Entity, r: RecipeDef, fee: number): number {
  const rack = npc.npc?.stock ?? [];
  const goods = r.takes.reduce((n, t) => n + t.count * (itemDef(ctx.content, rack.find((s) => fits(ctx.content, t, s.id))?.id ?? t.item ?? '')?.value ?? 0), 0);
  return askFor(ctx, npc, pl, fee + goods);
}

/** What can be made here now: their recipes whose workplace stands by them. */
function orders(ctx: SimContext, npc: Entity, t: TradeDef): [string, RecipeDef][] {
  const near = nearOf(ctx, npc);
  return (t.make?.recipes ?? []).flatMap((id): [string, RecipeDef][] => {
    const r = ctx.content.recipes[id];
    return r && (!r.at || workplaceIn(ctx.content, near, npc, r.at)) ? [[id, r]] : [];
  });
}

/** What they would mend of what `pl` holds and wears (their `materials`), each piece's new id and the whole bill. */
function mendBill(ctx: SimContext, npc: Entity, pl: Entity, t: TradeDef): { held: boolean; worn: [string, string][]; price: number } {
  const m = t.mend;
  const out = { held: false, worn: [] as [string, string][], price: 0 };
  if (!m) return out;
  const cost = (id: string): number => {
    const d = itemDef(ctx.content, id);
    const full = d?.durability ?? 0;
    if (!d || full <= 0 || (d.wear ?? full) >= full || (m.materials && !m.materials.includes(d.material ?? ''))) return 0;
    return Math.max(1, Math.round(m.price * (1 - (d.wear ?? full) / full) * (1 + d.value * (m.worth ?? 0))));
  };
  const a = pl.actor;
  const h = a?.weapon ? cost(a.weapon) : 0;
  if (h > 0) {
    out.held = true;
    out.price += h;
  }
  for (const [region, id] of Object.entries(pl.worn ?? {})) {
    const c = cost(id);
    if (c <= 0) continue;
    out.worn.push([region, id]);
    out.price += c;
  }
  if (out.price > 0) out.price = askFor(ctx, npc, pl, out.price);
  return out;
}

export function serviceOptions(ctx: SimContext, npc: Entity, pl: Entity): DialogueOption[] {
  const t = tradeOf(ctx, npc);
  if (!t) return [];
  const opts: DialogueOption[] = [];
  const bill = mendBill(ctx, npc, pl, t);
  if (t.mend && bill.price > 0) opts.push({ label: fillText(t.mend.label, { price: bill.price }), action: 'mend' });
  const lesson = t.teach?.recipes.find((r) => !pl.actor?.sheet.known?.includes(r));
  if (t.teach && lesson && !pl.actor?.sheet.hinted?.includes(lesson)) opts.push({ label: fillText(t.teach.ask.label, { what: ctx.content.recipes[lesson]?.name.toLowerCase() ?? lesson }), action: 'hint', arg: lesson });
  if (t.teach && lesson) opts.push({ label: fillText(t.teach.label, { what: ctx.content.recipes[lesson]?.name.toLowerCase() ?? lesson, price: askFor(ctx, npc, pl, t.teach.price) }), action: 'teach', arg: lesson });
  if (t.make) for (const [id, r] of orders(ctx, npc, t)) opts.push({ label: fillText(t.make.label, { what: r.name.toLowerCase(), price: orderPrice(ctx, npc, pl, r, t.make.price) }), action: 'order', arg: id });
  const bench = t.rent ? benchOf(ctx, npc) : undefined;
  const rented = pl.actor?.sheet.rent;
  if (t.rent && bench && !(rented?.by === npc.id && rented.until > ctx.state.tick)) opts.push({ label: fillText(t.rent.label, { what: thingDef(ctx.content, bench.def).name.toLowerCase(), price: askFor(ctx, npc, pl, t.rent.price) }), action: 'rent' });
  if (t.tend) opts.push({ label: fillText(t.tend.label, { price: askFor(ctx, npc, pl, t.tend.price) }), action: 'tend' });
  const other = t.tend ? hurtBy(ctx, npc, pl) : undefined;
  if (t.tend && other) opts.push({ label: fillText(t.tend.other, { who: calls(ctx, other), price: askFor(ctx, npc, pl, t.tend.price) }), action: 'tendOther', arg: String(other.id) });
  return opts;
}

const ailing = (o: Entity): boolean => o.hp < o.maxHp * 0.95 || Object.keys(o.severed ?? {}).length > 0 || Object.keys(o.limbHarm ?? {}).length > 0;
const calls = (ctx: SimContext, o: Entity): string => o.npc?.name ?? `the ${thingDef(ctx.content, o.def).name}`;

/** The worst hurt of those who go with a traveller (a hired hand, a horse) and stand close enough to be seen to. */
function hurtBy(ctx: SimContext, npc: Entity, pl: Entity): Entity | undefined {
  return ctx.query
    .near(npc.pos.x, npc.pos.y, 14)
    .filter((o) => o !== pl && !o.player && !o.dead && !!o.ai && o.faction === pl.faction && ailing(o))
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
}

/** What they say to a paid ask (and what it did), or undefined for an option that is not one. */
export function serviceAnswer(ctx: SimContext, npc: Entity, pl: Entity, opt: DialogueOption): string | undefined {
  const t = tradeOf(ctx, npc);
  const a = pl.actor;
  if (!a) return undefined;
  const coin = ctx.content.rules.currency;
  const pay = (price: number): boolean => removeItem(bagOf(pl), coin, askFor(ctx, npc, pl, price));
  switch (opt.action) {
    case 'mend': {
      if (!t?.mend) return '';
      const bill = mendBill(ctx, npc, pl, t);
      if (bill.price <= 0) return t.mend.whole ?? '';
      if (!removeItem(bagOf(pl), coin, bill.price)) return t.mend.broke;
      if (bill.held && a.weapon) a.weapon = mended(a.weapon);
      for (const [region, id] of bill.worn) if (pl.worn) pl.worn[region] = mended(id);
      if (bill.worn.length) ctx.emit({ type: 'armour', entity: pl.id, region: bill.worn[0]?.[0] ?? '', item: pl.worn?.[bill.worn[0]?.[0] ?? ''] ?? null });
      return t.mend.done;
    }
    case 'teach': {
      const known = (a.sheet.known ??= []);
      if (!t?.teach || !opt.arg || known.includes(opt.arg)) return '';
      if (!pay(t.teach.price)) return t.teach.broke;
      known.push(opt.arg);
      return t.teach.done;
    }
    case 'hint': {
      const r = opt.arg ? ctx.content.recipes[opt.arg] : undefined;
      if (!t?.teach || !r || !opt.arg) return '';
      const hinted = (a.sheet.hinted ??= []);
      if (!hinted.includes(opt.arg)) hinted.push(opt.arg);
      const parts = r.takes.map((k) => (k.item !== undefined ? `${k.count} ${takeName(ctx.content, k)}` : k.count === 1 ? `any ${k.tag ?? ''}` : `${k.count} of any ${k.tag ?? ''}`));
      const needs = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1] ?? ''}` : (parts[0] ?? 'nothing much');
      const at = r.at ? Object.values(ctx.content.things).find((d) => d.workplace === r.at)?.name : undefined;
      const what = r.name.toLowerCase();
      return fillText(t.teach.ask.say, { what, What: r.name, needs, where: at ? `, worked at ${aName(at)}` : r.heat ? ', over a fire' : '' });
    }
    case 'order': {
      const mk = t?.make;
      const r = opt.arg ? ctx.content.recipes[opt.arg] : undefined;
      if (!mk || !r || !opt.arg || !npc.actor || !npc.npc) return '';
      if (npc.actor.working) return mk.busy;
      const short = shortOf(ctx.content, npc.npc.stock, r);
      if (short) return fillText(mk.out, { what: takeName(ctx.content, short) });
      const paid = orderPrice(ctx, npc, pl, r, mk.price);
      if (!removeItem(bagOf(pl), coin, paid)) return mk.broke;
      const inputs = meanGrade(ctx.content, takeInputs(ctx.content, npc.npc.stock, r));
      const o = r.at ? workplaceIn(ctx.content, nearOf(ctx, npc), npc, r.at) : undefined;
      if (o) npc.angle = Math.atan2(o.pos.y - npc.pos.y, o.pos.x - npc.pos.x);
      npc.actor.working = { recipe: opt.arg, t: 0, x: npc.pos.x, y: npc.pos.y, hp: npc.hp, for: pl.id, paid, inputs };
      return fillText(mk.done, { what: r.name.toLowerCase() });
    }
    case 'rent': {
      if (!t?.rent) return '';
      if (!pay(t.rent.price)) return t.rent.broke;
      a.sheet.rent = { by: npc.id, until: ctx.state.tick + Math.round(t.rent.seconds / ctx.dt) };
      return t.rent.done;
    }
    case 'tend': {
      if (!t?.tend) return '';
      const hurt = pl.hp < pl.maxHp || Object.keys(pl.severed ?? {}).length > 0 || Object.keys(pl.limbHarm ?? {}).length > 0;
      if (!hurt) return t.tend.whole;
      if (!pay(t.tend.price)) return t.tend.broke;
      ctx.state.queues.effects.push({ target: { kind: 'entity', id: pl.id }, effects: t.tend.use, source: npc.id, from: null });
      return t.tend.done;
    }
    case 'tendOther': {
      const o = hurtBy(ctx, npc, pl);
      if (!t?.tend || !o) return t?.tend?.whole ?? '';
      if (!pay(t.tend.price)) return t.tend.broke;
      ctx.state.queues.effects.push({ target: { kind: 'entity', id: o.id }, effects: t.tend.use, source: npc.id, from: null });
      return fillText(t.tend.doneOther, { who: calls(ctx, o) });
    }
  }
  return undefined;
}
