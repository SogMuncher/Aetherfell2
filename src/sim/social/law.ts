// The law in the land's places: what a town's folk see anyone do to it (kill, take, break, burn, trespass), that town judges from a data row, and its watch comes
import { openGrave } from '../graves';
import { markScore } from '../scoreMarks';
import type { Content, CrimeDef, DialogueOption, Entity, LawSignal, Location, PlaceBook, SimContext, SimState } from '../../types';
import { GROUND_Z, bagOf, countItem, removeItem, standingOf } from '../../types';
import { fillText, isMute, itemDef, sway, thingDef } from '../../content';
import { seenBy } from '../witness';
import { ownerOf } from '../whose';

type Spot = { x: number; y: number; z: number };
import { byIt, deed, remember } from './news';
import { bookHere, booksHere, homeBook, homeOf, landRealm, livedIn } from '../homes';

/**
 * What is a place's is its own (`site` on a thing, sim/whose.ts for its fields and buildings): anyone not of that place
 * killing one of its folk, taking its things, breaking or burning its property or lying in its beds is a deed of
 * `rules.law.crimes` (one row per deed, by what the law hears: `on`) if one of its people sees it (sim/witness.ts). Seen,
 * the witness cries out and remembers it (news, which spreads). A traveller's deed is noted (content/places.ts: standing
 * and what is owed its watch) and its watch near by come to them (sim/ai/watch.ts `arrest`): pay, or fight them; anyone
 * else's turns the watch on them. Its own folk (while on its side), its watch and open foes (raiders) are not judged. Only that place judges;
 * other places hear of it by news (sim/social/news.ts) and by caravans (sim/places/bands.ts). Rare events and a look every
 * `rules.law.every` ticks at the few books that are owed: nothing per tick.
 */
export function lawStep(ctx: SimContext): void {
  const { state, content } = ctx;
  const folk = content.rules.factions.folk;
  for (const k of state.queues.kills) {
    if (k.burnt && !byIt(ctx, k)) continue;
    const v = state.entities.get(k.victim);
    if (v?.npc && v.faction === folk) wrong(ctx, k.killer, 'kill', v.npc.locationId, v, 0, v);
    else if (v && !v.actor && v.site !== undefined) wrong(ctx, k.killer, 'break', v.site, v, 0);
  }
  for (const ev of ctx.heard) {
    const v = ev.type === 'hit' && !ev.blocked && !ev.parried ? state.entities.get(ev.target) : undefined;
    if (ev.type === 'hit' && !ev.blocked) blow(ctx, ev.source, ev.target);
    if (ev.type === 'hit' && v?.npc && !v.dead && v.faction === folk) wrong(ctx, ev.source, 'hurt', v.npc.locationId, v, 0, v);
    else if (ev.type === 'took') wrong(ctx, ev.entity, 'take', ev.place, ev, (itemDef(content, ev.item)?.value ?? 0) * ev.count);
    else if (ev.type === 'tied') {
      if (ev.loose && ev.place !== undefined) wrong(ctx, ev.by, 'free', ev.place, ev, 0);
    } else if (ev.type === 'castOff') {
      if (ev.place !== undefined) wrong(ctx, ev.entity, 'take', ev.place, ev, ev.worth);
    } else if (ev.type === 'used') wrong(ctx, ev.entity, 'use', ev.place, ev, 0);
    else if ((ev.type === 'tileBroken' || ev.type === 'ignited') && ev.by !== undefined) {
      const z = ev.z ?? GROUND_Z;
      const tile = ev.type === 'tileBroken' ? ev.tile : (ctx.matter.info(ev.x, ev.y, z)?.code ?? -1);
      const dug = ev.type === 'tileBroken' && content.tiles[ev.tile]?.epitaph ? openGrave(ctx, ev.x, ev.y) : undefined;
      if (dug !== undefined) {
        wrong(ctx, ev.by, 'dig', dug, { x: ev.x + 0.5, y: ev.y + 0.5, z: ctx.tiles.ground(ev.x + 0.5, ev.y + 0.5) }, 0);
        continue;
      }
      const place = ownerOf(ctx, ev.x, ev.y, z, tile);
      // A crop cut is goods taken, not a wall broken.
      const crop = ev.type === 'tileBroken' && content.tiles[ev.tile]?.sown !== undefined;
      if (place >= 0) wrong(ctx, ev.by, ev.type === 'ignited' ? 'burn' : crop ? 'take' : 'break', place, { x: ev.x + 0.5, y: ev.y + 0.5, z: z === GROUND_Z ? ctx.tiles.ground(ev.x + 0.5, ev.y + 0.5) : z }, 0);
    }
  }
  if (state.tick % content.rules.law.every === 0) callWatch(ctx);
}

/** What the law calls it, by whom it was done to (a deed to one the place cherishes has its own row). */
export function crimeOf(c: Content, on: LawSignal, whom?: Entity): string | undefined {
  const dear = !!whom && !!thingDef(c, whom.def).cherished;
  return Object.keys(c.rules.law.crimes).find((k) => c.rules.law.crimes[k]?.on === on && !!c.rules.law.crimes[k].cherished === dear);
}

/** Between any two: who struck the first blow of it, and when the last fell. */
const FIRST = new WeakMap<SimState, Map<string, { by: number; at: number }>>();
const pair = (a: number, b: number): string => `${Math.min(a, b)}:${Math.max(a, b)}`;

function blow(ctx: SimContext, by: number, to: number): void {
  const { state } = ctx;
  const from = state.entities.get(by)?.thrownBy ?? by;
  if (from === to || !state.entities.get(from)?.actor || !state.entities.get(to)?.actor) return;
  const gap = ctx.content.rules.law.answer * 20;
  let first = FIRST.get(state);
  if (!first) FIRST.set(state, (first = new Map()));
  if (first.size > 300) for (const [k, f] of first) if (state.tick - f.at > gap) first.delete(k);
  const f = first.get(pair(from, to));
  first.set(pair(from, to), { by: f && state.tick - f.at <= gap ? f.by : from, at: state.tick });
}

/** Did they strike the doer first? */
const answered = (ctx: SimContext, doer: Entity, whom: Entity): boolean => {
  const f = FIRST.get(ctx.state)?.get(pair(doer.id, whom.id));
  return !!f && f.by === whom.id;
};

/** Who did it (a thrown thing's thrower), if they are someone the place's law judges for it. */
function wrong(ctx: SimContext, by: number, on: LawSignal, place: number, at: Spot | Entity, worth: number, whom?: Entity): void {
  const { state, content } = ctx;
  const L = content.rules.law;
  const hand = state.entities.get(by);
  const doer = hand?.thrownBy != null ? state.entities.get(hand.thrownBy) : hand;
  if (!doer?.actor || doer.dead || doer === whom || !lived(ctx, place)) return;
  if (!doer.player) {
    const folk = content.rules.factions.folk;
    if (!thingDef(content, doer.def).talk || (doer.npc?.locationId === place && doer.faction === folk) || L.watch.includes(doer.npc?.role ?? '')) return;
    if (doer.faction !== folk && (state.factions[folk]?.[doer.faction] ?? 0) < 0) return;
  }
  if (on === 'hurt' && whom && (answered(ctx, doer, whom) || ctx.query.near(whom.pos.x, whom.pos.y, L.melee).some((o) => o.ai?.raid && !o.dead))) return;
  // Whoever comes at you may be hit back.
  if (on === 'hurt' && whom?.ai && (whom.ai.target === doer.id && (whom.ai.doing === 'hunt' || whom.ai.doing === 'defend'))) return;
  const did = crimeOf(content, on, whom);
  const row = did ? L.crimes[did] : undefined;
  if (!did || !row) return;
  judge(ctx, doer, did, row, place, at, row.worth ? Math.max(L.least, Math.round(worth * row.worth)) : (row.fine ?? 0));
}

/** The last time each doer was judged for each deed at each place (a spree is one cry, one note). */
const SPREE = new WeakMap<SimState, Map<string, number>>();

/** A deed done at a place: seen, it is that place's to judge; unseen, only what the row says (a body found). */
function judge(ctx: SimContext, doer: Entity, did: string, row: CrimeDef, place: number, at: Spot | Entity, fine: number): void {
  const { state, content } = ctx;
  const T = content.talk.law;
  const spot = 'pos' in at ? { x: at.pos.x, y: at.pos.y, z: at.z } : at;
  // The one it was done to can tell who did it, if nobody else saw.
  const victim = 'pos' in at ? at : undefined;
  const w = seenBy(ctx, spot.x, spot.y, spot.z, doer, content.rules.factions.folk, victim) ?? (victim?.dead || (victim && isMute(content, victim.status)) ? undefined : victim);
  const name = doer.player?.name;
  const loc = state.locations[place];
  const guarded = watched(ctx, loc);
  if (!w) {
    if (row.unseen) state.queues.places.push({ place, what: row.unseen });
    if (row.unseen && doer.player) ctx.emit({ type: 'notice', player: doer.id, text: T.unseen });
    return;
  }
  let sprees = SPREE.get(state);
  if (!sprees) SPREE.set(state, (sprees = new Map()));
  const key = `${doer.id}:${did}:${place}`;
  const again = state.tick - (sprees.get(key) ?? -Infinity) < content.rules.law.hush;
  sprees.set(key, state.tick);
  const whom = 'pos' in at ? at : w;
  if (!again) {
    remember(ctx, w, deed(ctx, did, doer, whom));
    if (content.scores.deeds[did]) markScore(ctx, w, doer, content.scores.deeds[did]);
    const cry = (guarded ? T.cry[did] : T.lone[did]) ?? [];
    if (cry.length && w !== victim) ctx.emit({ type: 'say', speaker: w.id, text: cry[ctx.rng.int(cry.length)] ?? '' });
    if (row.journal) ctx.emit({ type: 'journal', text: T.seen });
  }
  if (name === undefined) {
    if (loc) turnWatch(ctx, loc, doer, w, row.cherished);
    return;
  }
  state.queues.places.push({ place, what: again ? content.rules.law.again : row.record, by: name, fine: guarded ? fine : 0, of: whom.id });
  // Nobody to fetch and no fine to pay: blood is answered by everyone near.
  if (loc && !guarded) {
    if (row.on === 'kill' || row.cherished) turnWatch(ctx, loc, doer, w, true);
  } else if (loc) summon(ctx, loc, doer, (owed(ctx, place, name) ?? 0) + fine);
}

/** Someone who is not a traveller has no slate to pay: the witness and the place's watch near by (`all`: everyone of it) turn on them. */
function turnWatch(ctx: SimContext, loc: Location, doer: Entity, w: Entity, all = false): void {
  const { state, content } = ctx;
  const R = content.rules.people.remember;
  sway(state.factions, R, w, doer, -1);
  for (const g of ctx.query.near(doer.pos.x, doer.pos.y, content.rules.law.call)) {
    if (!g.ai || g.dead || g.npc?.locationId !== loc.id || (!all && !content.rules.law.watch.includes(g.npc.role))) continue;
    sway(state.factions, R, g, doer, -2);
    g.ai.think = 0;
  }
}

/** The few places that are owed: each one's watch near a traveller who owes it come to them. */
function callWatch(ctx: SimContext): void {
  const { state, content } = ctx;
  for (const [id, b] of booksHere(state, content)) {
    if (!b.wanted) continue;
    const loc = state.locations[id];
    if (!loc || loc.id !== id) continue;
    for (const pid of Object.values(state.players)) {
      const p = state.entities.get(pid);
      const fine = p?.player ? b.wanted[p.player.name] : undefined;
      if (!p || !fine || Math.hypot(p.pos.x - loc.pos.x, p.pos.y - loc.pos.y) > loc.radius + content.rules.law.call) continue;
      // Paid this tick: the ledger hears of it only when the place queue runs.
      if (state.queues.places.some((q) => q.what === 'paid' && q.place === loc.id && q.by === p.player?.name)) continue;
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
  return (ctx.state.locations[place] && bookHere(ctx.state, ctx.content, ctx.state.locations[place]).wanted?.[name]);
}

/** A lived-in place (one with folk of its own), whose things and folk the law keeps. */
function lived(ctx: SimContext, place: number): boolean {
  const loc = ctx.state.locations[place];
  return !!loc && loc.id === place && livedIn(ctx.state, ctx.content, loc);
}

/** Whether a place has a watch to call: below the land its folk have only each other. */
const watched = (ctx: SimContext, loc: Location | undefined): boolean => ctx.state.realm === landRealm(ctx.content) || !!ctx.content.sites[loc?.kind ?? '']?.under?.folk?.roles.some((r) => ctx.content.rules.law.watch.includes(r));

function bookOf(ctx: SimContext, npc: Entity): PlaceBook | undefined {
  return homeBook(ctx.state, ctx.content, npc);
}

/** Folk of a place that thinks this badly of the party will not talk: what they say instead. Its watch still takes what is owed. */
export function shunned(ctx: SimContext, npc: Entity, pl: Entity): string | null {
  const b = bookOf(ctx, npc);
  if (watchOwed(ctx, npc, pl)) return null;
  const lines = npc.npc?.realm ? ctx.content.talk.law.shunLone : ctx.content.talk.law.shun;
  return standingOf(b, pl.player?.name) <= ctx.content.rules.law.shun ? (lines[npc.id % lines.length] ?? null) : null;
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
  const T = ctx.content.talk.law;
  const fine = watchOwed(ctx, npc, pl);
  const out: DialogueOption[] = fine ? [{ label: fillText(T.pay, { fine }), action: 'payFine' }] : [];
  for (const f of wantedFriends(ctx, npc, pl)) {
    const owes = owedBy(ctx, npc, f);
    out.push({ label: fillText(T.payFor, { who: f.player?.name ?? '', fine: owes }), action: 'payFor', arg: f.player?.name }, { label: fillText(T.point, { who: f.player?.name ?? '' }), action: 'pointOut', arg: f.player?.name });
  }
  return out;
}

/** The other players who owe this guard's watch, within its place's reach (talk to the watch about them). */
function wantedFriends(ctx: SimContext, npc: Entity, pl: Entity): Entity[] {
  const { state, content } = ctx;
  const loc = homeOf(state, content, npc);
  if (!loc || !npc.npc || !content.rules.law.watch.includes(npc.npc.role)) return [];
  const out: Entity[] = [];
  for (const id of Object.values(state.players)) {
    const f = state.entities.get(id);
    if (!f?.player || f === pl || f.dead || !owedBy(ctx, npc, f)) continue;
    if (Math.hypot(f.pos.x - loc.pos.x, f.pos.y - loc.pos.y) <= loc.radius + content.rules.places.reach) out.push(f);
  }
  return out;
}

function owedBy(ctx: SimContext, npc: Entity, f: Entity): number {
  return f.player ? (bookOf(ctx, npc)?.wanted?.[f.player.name] ?? 0) : 0;
}

/** Paying a friend's fine (`payFor`) squares their slate as if they had paid, and the town thinks better of you; pointing them out (`pointOut`) sends this guard and the watch near them after them. */
export function forFriend(ctx: SimContext, npc: Entity, pl: Entity, action: 'payFor' | 'pointOut', who: string | undefined): string {
  const T = ctx.content.talk.law;
  const f = wantedFriends(ctx, npc, pl).find((e) => e.player?.name === who);
  const loc = homeOf(ctx.state, ctx.content, npc);
  if (!f || !loc || !npc.npc || !pl.player || who === undefined) return '';
  const fine = owedBy(ctx, npc, f);
  if (action === 'payFor') {
    if (!payOff(ctx, npc.npc.locationId, pl, f, fine)) return T.broke;
    ctx.state.queues.places.push({ place: loc.id, what: 'paidFor', by: pl.player.name });
    return fillText(T.paidFor, { who });
  }
  const b = bookOf(ctx, npc);
  const known = !!b?.pointed?.includes(who);
  if (b && !known) {
    (b.pointed ??= []).push(who);
    ctx.state.queues.places.push({ place: loc.id, what: 'pointed', by: pl.player.name });
  }
  if (npc.ai && npc.ai.arrest?.who !== f.id) [npc.ai.arrest, npc.ai.think] = [{ who: f.id, fine, until: ctx.state.tick + Math.round(ctx.content.rules.law.wait * 20) }, 0];
  summon(ctx, loc, f, fine);
  return fillText(known ? T.known : T.pointed, { who });
}

/** Paying the watch what is owed: silver into the place's purse, the slate wiped, and its guards stand down. */
export function payFine(ctx: SimContext, npc: Entity, pl: Entity): string {
  const T = ctx.content.talk.law;
  const fine = watchOwed(ctx, npc, pl);
  if (!fine || !npc.npc || !pl.player) return '';
  return payOff(ctx, npc.npc.locationId, pl, pl, fine) ? T.paid : T.broke;
}

/** `payer`'s silver into the place's purse for what `owes` owes: their slate wiped, and the guards after them (near them and the payer) stand down. */
function payOff(ctx: SimContext, place: number, payer: Entity, owes: Entity, fine: number): boolean {
  const coin = ctx.content.rules.currency;
  if (!owes.player || countItem(bagOf(payer), coin) < fine) return false;
  removeItem(bagOf(payer), coin, fine);
  ctx.state.queues.places.push({ place, what: 'paid', by: owes.player.name, pay: fine });
  const near = new Set([...ctx.query.near(owes.pos.x, owes.pos.y, ctx.content.rules.law.call), ...ctx.query.near(payer.pos.x, payer.pos.y, ctx.content.rules.law.call)]);
  for (const g of near) {
    if (g.npc?.locationId !== place || !g.ai) continue;
    if (g.ai.arrest?.who === owes.id) delete g.ai.arrest;
    if (g.ai.feels && (g.ai.feels[owes.id] ?? 0) < 0) delete g.ai.feels[owes.id];
  }
  return true;
}

