// Town records: applies what happened at the land's places (raids, deaths, the party's deeds) and keeps the records by the clock
import type { Entity, Ledger, Location, PlaceBook, PlaceNote, SimContext, SimSystem } from '../../types';
import { thingDef, ticksPerHour } from '../../content';
import { makeRng } from '../rng';
import { keepStores, moveGoods } from './placeGoods';
import { moveBands } from './bands';
import { showBands } from './bandLive';
import { fell } from '../bandsNear';
import { aftermath } from './aftermath';

/**
 * Other systems queue notes (state.queues.places); here each is applied once through its row of content/places.ts.
 * A record is made the first time something happens at a place, so a place nothing touched costs nothing. Upkeep
 * (safety coming back, standing fading, stores kept: placeGoods.ts) runs every `rules.places.every` ticks over the records there
 * are, never per tick. Host only: records are saved with the land realm and never sent to friends.
 */
export const placeSystem: SimSystem = (ctx: SimContext) => {
  const { state, content } = ctx;
  const notes = state.queues.places;
  if (content.realms[state.realm]?.ground !== 'surface') {
    notes.length = 0;
    return;
  }
  for (const k of state.queues.kills) deathNote(ctx, k.killer, state.entities.get(k.victim));
  aftermath(ctx, (id) => (state.locations[id]?.id === id ? bookFor(ctx, (state.ledger ??= { books: {} }), state.locations[id]) : undefined));
  if (notes.length) {
    const L = (state.ledger ??= { books: {} });
    for (const n of notes) apply(ctx, L, n);
    notes.length = 0;
  }
  if (state.tick % content.rules.places.every === 0) {
    const L = (state.ledger ??= { books: {} });
    upkeep(ctx, L);
    keepStores(ctx, L, (id) => (state.locations[id]?.id === id ? bookFor(ctx, L, state.locations[id]) : undefined));
  }
  if (state.tick % content.rules.bands.every === 0) moveBands(ctx, (state.ledger ??= { books: {} }));
  if (state.tick % content.rules.bands.look === 0 && state.ledger?.bands) showBands(ctx, state.ledger.bands);
};

/** A place's record, made on first need with a purse sized by the folk living there now. */
export function bookFor(ctx: SimContext, L: Ledger, loc: Location): PlaceBook {
  let b = L.books[loc.id];
  if (b) return b;
  let folk = 0;
  for (const e of ctx.state.entities.values()) if (e.site === loc.id && e.npc) folk++;
  b = { coin: Math.round(Math.max(1, folk) * ctx.content.rules.places.purse), safety: 1, standing: 0, empty: [], log: [], kept: ctx.state.tick };
  L.books[loc.id] = b;
  return b;
}

function apply(ctx: SimContext, L: Ledger, n: PlaceNote): void {
  const { state, content } = ctx;
  const loc = state.locations[n.place];
  const def = content.places[n.what];
  if (!loc || loc.id !== n.place || !def) return;
  const b = bookFor(ctx, L, loc);
  // A deed heard of (news, a caravan's word) counts once at a place.
  if (n.of !== undefined && def.wanted === undefined && b.log.some((e) => e.what === n.what && e.of === n.of && e.by === n.by)) return;
  if (def.take) b.coin = Math.round(b.coin * (1 - def.take));
  if (def.coin) b.coin = Math.max(0, b.coin + def.coin);
  if (def.safety) b.safety = clamp(b.safety + def.safety, 0, 1);
  if (def.standing) b.standing = clamp(b.standing + def.standing, -1, 1);
  if (n.seat !== undefined && !b.empty.includes(n.seat)) b.empty.push(n.seat);
  if (n.pay) b.coin += n.pay;
  if (def.buries && b.dead) b.dead = b.dead.filter((d) => d.name !== n.by);
  if (b.dead && !b.dead.length) delete b.dead;
  if (def.wanted !== undefined && n.by !== undefined) owe(b, n.by, def.wanted ? (n.fine ?? 0) : 0);
  if (n.goods?.length || def.bring || (def.take && b.goods)) moveGoods(ctx, b, n, def);
  if (!def.told) return;
  const day = state.weather.day;
  // The same thing by the same hand on the same day is one memory (a fight of many blows).
  if (b.log.some((e) => e.what === n.what && e.by === n.by && e.day === day)) return;
  // What a quest made of it needs: who raided and how many, where the lost were last.
  b.log.push({ what: n.what, day, ...(n.by === undefined ? {} : { by: n.by }), ...(n.foe ? { foe: n.foe, n: n.n ?? 1 } : {}), ...(n.band === undefined ? {} : { band: n.band }), ...(n.at ? { at: n.at, realm: n.realm } : {}), ...(n.of === undefined ? {} : { of: n.of }) });
  if (b.log.length > content.rules.places.log) b.log.shift();
}

/** What `by` owes this place's watch: more by `fine`, or nothing (paid off, 0). */
function owe(b: PlaceBook, by: string, fine: number): void {
  const w = (b.wanted ??= {});
  if (fine > 0) w[by] = (w[by] ?? 0) + fine;
  else delete w[by];
  if (!Object.keys(w).length) delete b.wanted;
}

/** A death with credit: the folk of a place mourn their own (a traveller's killing is the law's: sim/social/law.ts); a raider downed by a traveller near a place is a defence. */
function deathNote(ctx: SimContext, killer: number, v: Entity | undefined): void {
  const { state, content } = ctx;
  if (!v) return;
  const k = state.entities.get(killer);
  const by = k?.player?.name ?? k?.npc?.name ?? (k ? aName(thingDef(content, k.def).name) : undefined);
  if (v.npc && v.faction === content.rules.factions.folk) {
    if (!k?.player) state.queues.places.push(by === undefined ? { place: v.npc.locationId, what: 'killed' } : { place: v.npc.locationId, what: 'killed', by });
    return;
  }
  if (v.ai?.band !== undefined && state.ledger?.bands) fell(ctx, state.ledger.bands, v.ai.band, v.id);
  if (!v.ai?.raid || !k?.player) return;
  const R = content.rules.places;
  const near = state.locations.find((l) => Math.hypot(l.pos.x - v.pos.x, l.pos.y - v.pos.y) < l.radius + R.reach && !!content.sites[l.kind]?.villagers);
  if (near) state.queues.places.push({ place: near.id, what: 'defended', by });
}

/** Quiet time: safety comes back and the party's name here fades toward nothing, by the days gone since the last look. */
function upkeep(ctx: SimContext, L: Ledger): void {
  const { state, content } = ctx;
  const R = content.rules.places;
  const perDay = ticksPerHour(content) * 24;
  for (const [id, b] of Object.entries(L.books)) {
    const days = (state.tick - b.kept) / perDay;
    b.kept = state.tick;
    if (days <= 0) continue;
    b.safety = Math.min(1, b.safety + R.calm * days);
    b.standing = b.standing > 0 ? Math.max(0, b.standing - R.forget * days) : Math.min(0, b.standing + R.forget * days);
    if (b.empty.length && b.safety >= R.settle.safety) settle(ctx, Number(id), b, days);
  }
}

/** A safe place takes in a newcomer to an empty seat now and then: remade from the seed with a name of their own as the party comes near. */
function settle(ctx: SimContext, id: number, b: PlaceBook, days: number): void {
  const { state, content } = ctx;
  const loc = state.locations[id];
  if (!loc || loc.id !== id) return;
  const r = makeRng({ rng: (state.seed ^ Math.imul(id + 1, 0x2c1b3c6d) ^ state.tick) | 0 });
  if (!r.chance(Math.min(1, content.rules.places.settle.perDay * days))) return;
  const seat = b.empty.shift() as number;
  (loc.kin ??= {})[seat] = (loc.kin[seat] ?? 0) + 1;
  (loc.dropped ??= []).push(seat);
  state.queues.places.push({ place: id, what: 'settled' });
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const aName = (n: string): string => `${/^[aeiou]/i.test(n) ? 'an' : 'a'} ${n.toLowerCase()}`;
