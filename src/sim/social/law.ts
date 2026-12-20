// The law in the land's places: what a town's folk see a traveller do (take its things, kill its own), that town judges, and its watch comes to collect
import type { DialogueOption, Entity, Location, PlaceBook, SimContext } from '../../types';
import { bagOf, countItem, removeItem } from '../../types';
import { fillText, itemDef } from '../../content';
import { seenBy } from '../witness';
import { deed, remember } from './news';

/**
 * Things a place set out (`site`) are its own: a traveller taking one (event `took`) or killing one of its folk is only
 * a deed if one of its people sees it (sim/witness.ts). Seen, the witness cries out and remembers it (news, which
 * spreads), the place notes it (content/places.ts: standing and what is owed its watch) and its watch near by come to the
 * doer (sim/ai/watch.ts `arrest`): pay, or fight them. A killing nobody saw is only a body found. Only that place
 * judges; other places hear of it by news (sim/social/news.ts) and by caravans (sim/places/bands.ts). Rare events and a
 * look every `rules.law.every` ticks at the few books that are owed: nothing per tick.
 */
export function lawStep(ctx: SimContext): void {
  const { state, content } = ctx;
  const L = content.rules.law;
  const folk = content.rules.factions.folk;
  for (const k of state.queues.kills) {
    const v = state.entities.get(k.victim);
    const doer = state.entities.get(k.killer);
    if (!v?.npc || v.faction !== folk || !doer?.player || !lived(ctx, v.npc.locationId)) continue;
    judge(ctx, doer, 'killed', v.npc.locationId, v, L.blood);
  }
  for (const ev of ctx.heard) {
    if (ev.type !== 'took' || !lived(ctx, ev.place)) continue;
    const doer = state.entities.get(ev.entity);
    if (!doer?.player) continue;
    const worth = (itemDef(content, ev.item)?.value ?? 0) * ev.count;
    judge(ctx, doer, 'pilfered', ev.place, ev, Math.max(L.least, Math.round(worth * L.fine)));
  }
  if (state.tick % L.every === 0 && state.ledger) callWatch(ctx);
}

/** A deed done at a place: seen, it is that place's to judge; unseen, a killing is a body found and a theft nothing. */
function judge(ctx: SimContext, doer: Entity, did: 'killed' | 'pilfered', place: number, at: { x: number; y: number; z: number } | Entity, fine: number): void {
  const { state, content } = ctx;
  const T = content.talk.law;
  const spot = 'pos' in at ? { x: at.pos.x, y: at.pos.y, z: at.z } : at;
  const w = seenBy(ctx, spot.x, spot.y, spot.z, doer, content.rules.factions.folk);
  const name = doer.player?.name ?? '';
  if (!w) {
    if (did === 'killed') {
      state.queues.places.push({ place, what: 'slain' });
      ctx.emit({ type: 'notice', player: doer.id, text: T.unseen });
    }
    return;
  }
  const whom = 'pos' in at ? at : w;
  state.queues.places.push({ place, what: did === 'killed' ? 'murdered' : 'thieved', by: name, fine, of: whom.id });
  remember(ctx, w, deed(ctx, did, doer, whom));
  const cry = T.cry[did] ?? [];
  if (cry.length) ctx.emit({ type: 'say', speaker: w.id, text: cry[ctx.rng.int(cry.length)] ?? '' });
  if (did === 'killed') ctx.emit({ type: 'journal', text: T.seen });
  const loc = state.locations[place];
  if (loc) summon(ctx, loc, doer, (owed(ctx, place, name) ?? 0) + fine);
}

/** The few places that are owed: each one's watch near a traveller who owes it come to them. */
function callWatch(ctx: SimContext): void {
  const { state, content } = ctx;
  for (const [id, b] of Object.entries(state.ledger?.books ?? {})) {
    if (!b.wanted) continue;
    const loc = state.locations[Number(id)];
    if (!loc || loc.id !== Number(id)) continue;
    for (const pid of Object.values(state.players)) {
      const p = state.entities.get(pid);
      const fine = p?.player ? b.wanted[p.player.name] : undefined;
      if (!p || !fine || Math.hypot(p.pos.x - loc.pos.x, p.pos.y - loc.pos.y) > loc.radius + content.rules.law.call) continue;
      summon(ctx, loc, p, fine);
    }
  }
}

/** Every guard of the place within `call` metres of the traveller who is not already after them sets out to stop them. */
function summon(ctx: SimContext, loc: Location, p: Entity, fine: number): void {
  const { state, content } = ctx;
  const L = content.rules.law;
  for (const g of ctx.query.near(p.pos.x, p.pos.y, L.call)) {
    const ai = g.ai;
    if (!ai || g.dead || g.npc?.locationId !== loc.id || !L.watch.includes(g.npc.role)) continue;
    if (ai.arrest?.who === p.id || (ai.feels?.[p.id] ?? 0) < -0.5) continue;
    ai.arrest = { who: p.id, fine, until: state.tick + Math.round(L.wait * 20) };
    ai.think = 0;
  }
}

/** What a traveller owes a place's watch, if anything. */
function owed(ctx: SimContext, place: number, name: string): number | undefined {
  return ctx.state.ledger?.books[place]?.wanted?.[name];
}

/** A lived-in place of the land (one with folk of its own), whose things and folk the law keeps. */
function lived(ctx: SimContext, place: number): boolean {
  const loc = ctx.state.locations[place];
  return !!loc && loc.id === place && !!ctx.content.sites[loc.kind]?.villagers && ctx.content.realms[ctx.state.realm]?.ground === 'surface';
}

function bookOf(ctx: SimContext, npc: Entity): PlaceBook | undefined {
  return npc.npc ? ctx.state.ledger?.books[npc.npc.locationId] : undefined;
}

/** Folk of a place that thinks this badly of the party will not talk: what they say instead. Its watch still takes what is owed. */
export function shunned(ctx: SimContext, npc: Entity, pl: Entity): string | null {
  const b = bookOf(ctx, npc);
  if (watchOwed(ctx, npc, pl)) return null;
  const lines = ctx.content.talk.law.shun;
  return b && b.standing <= ctx.content.rules.law.shun ? (lines[npc.id % lines.length] ?? null) : null;
}

/** A guard reminds whoever owes their watch. */
export function oweWords(ctx: SimContext, npc: Entity, pl: Entity): string {
  const fine = watchOwed(ctx, npc, pl);
  return fine ? fillText(ctx.content.talk.law.owe, { fine }) : '';
}

function watchOwed(ctx: SimContext, npc: Entity, pl: Entity): number {
  return npc.npc && pl.player && ctx.content.rules.law.watch.includes(npc.npc.role) ? (bookOf(ctx, npc)?.wanted?.[pl.player.name] ?? 0) : 0;
}

export function lawOptions(ctx: SimContext, npc: Entity, pl: Entity): DialogueOption[] {
  const fine = watchOwed(ctx, npc, pl);
  return fine ? [{ label: fillText(ctx.content.talk.law.pay, { fine }), action: 'payFine' }] : [];
}

/** Paying the watch what is owed: silver into the place's purse, the slate wiped, and its guards stand down. */
export function payFine(ctx: SimContext, npc: Entity, pl: Entity): string {
  const T = ctx.content.talk.law;
  const fine = watchOwed(ctx, npc, pl);
  const coin = ctx.content.rules.currency;
  if (!fine || !npc.npc || !pl.player) return '';
  if (countItem(bagOf(pl), coin) < fine) return T.broke;
  removeItem(bagOf(pl), coin, fine);
  ctx.state.queues.places.push({ place: npc.npc.locationId, what: 'paid', by: pl.player.name, pay: fine });
  for (const g of ctx.query.near(pl.pos.x, pl.pos.y, ctx.content.rules.law.call)) {
    if (g.npc?.locationId !== npc.npc.locationId || !g.ai) continue;
    if (g.ai.arrest?.who === pl.id) delete g.ai.arrest;
    if (g.ai.feels && (g.ai.feels[pl.id] ?? 0) < 0) delete g.ai.feels[pl.id];
  }
  return T.paid;
}

