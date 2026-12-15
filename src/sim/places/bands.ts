// Raider bands and caravans by the clock: their needs grow, they pick trips, and far from anyone one roll at each arrival says how it went
import type { Band, Bands, Entity, Ledger, SimContext, SimState, TripDef, Vec2 } from '../../types';
import { ticksPerHour } from '../../content';
import { makeRng } from '../rng';
import { bandAt } from '../bandsNear';

/** A band's own dice for one moment, from the seed: the same after a load, never the shared stream. */
const dice = (state: SimState, id: number, salt: number): ReturnType<typeof makeRng> =>
  makeRng({ rng: (state.seed ^ Math.imul(id + 1, 0x2545f491) ^ Math.imul(salt | 0, 0x7feb352d)) | 0 });

/**
 * Each band is one record (types/bands.ts), looked at every `bands.every` ticks: nothing steps, nothing is built.
 * Bands are made as places of their kinds become known, up to each kind's `bands`. A raid on a place a traveller is
 * near is the live raid (sim/world/raids.ts, which names the band); far off, arriving is one roll.
 */
export function moveBands(ctx: SimContext, L: Ledger): void {
  const { state, content } = ctx;
  const B = (L.bands ??= { list: [], next: 0 });
  muster(ctx, B);
  const grow = content.rules.bands.every / ticksPerHour(content);
  const players = Object.values(state.players).map((id) => state.entities.get(id)).filter((e): e is Entity => !!e && !e.dead);
  for (let i = 0; i < B.list.length; i++) {
    const b = B.list[i] as Band;
    if (b.lost) {
      if (state.tick >= b.end) B.list[i] = newBand(ctx, B.next++, b.kind, b.home);
      continue;
    }
    for (const [k, r] of Object.entries(content.bands[b.kind]?.needs ?? {})) b.needs[k] = Math.min(1, (b.needs[k] ?? 0) + r * grow);
    if (b.stage === 'out' && state.tick >= b.end) arrive(ctx, b, players);
    else if (b.stage === 'there' && state.tick >= b.end) finish(ctx, b);
  }
}

/** New bands for kinds short of their number, by a known place of their homes. */
function muster(ctx: SimContext, B: Bands): void {
  const { state, content } = ctx;
  for (const [kind, def] of Object.entries(content.bands)) {
    let have = B.list.filter((b) => b.kind === kind).length;
    const homes = state.locations.filter((l) => def.homes.includes(l.kind));
    for (; have < def.bands && homes.length; have++) {
      const id = B.next++;
      const r = dice(state, id, 1);
      const l = r.pick(homes);
      const a = r.range(0, Math.PI * 2);
      const d = r.range(def.camp[0], def.camp[1]);
      B.list.push(newBand(ctx, id, kind, { x: l.pos.x + Math.cos(a) * d, y: l.pos.y + Math.sin(a) * d }));
    }
  }
}

function newBand(ctx: SimContext, id: number, kind: string, home: Vec2): Band {
  const { state, content } = ctx;
  const def = content.bands[kind];
  const r = dice(state, id, state.tick + 7);
  const needs: Record<string, number> = {};
  for (const k of Object.keys(def?.needs ?? {})) needs[k] = r.range(0, 0.6);
  const taken = new Set(state.ledger?.bands?.list.filter((b) => !b.lost).map((b) => b.name));
  const names = (def?.names ?? [kind]).filter((n) => !taken.has(n));
  const size = def ? def.size[0] + r.int(def.size[1] - def.size[0] + 1) : 1;
  return { id, kind, name: r.pick(names.length ? names : (def?.names ?? [kind])), home: { ...home }, needs, trip: 'home', stage: 'there', from: { ...home }, to: { ...home }, start: state.tick, end: state.tick + Math.round(r.range(0.5, 3) * ticksPerHour(content)), size };
}

/** Got there. A raid on a place a traveller is near is left to the live raid; anything else far off is one roll. */
function arrive(ctx: SimContext, b: Band, players: readonly Entity[]): void {
  const { state, content } = ctx;
  const t = content.trips[b.trip];
  const r = dice(state, b.id, b.end);
  b.stage = 'there';
  b.start = state.tick;
  b.end = state.tick + (t ? Math.round(r.range(t.stay[0], t.stay[1]) * ticksPerHour(content)) : 0);
  if (!t) return;
  const loc = b.target !== undefined ? state.locations[b.target] : undefined;
  if (t.raid && loc && players.some((p) => Math.hypot(p.pos.x - loc.pos.x, p.pos.y - loc.pos.y) < loc.radius + content.rules.bands.near)) return;
  if (r.chance(t.risk)) {
    b.size -= 1 + r.int(2);
    if (t.fails && loc) state.queues.places.push({ place: loc.id, what: t.fails, by: b.name });
    if (b.size <= 0) lose(ctx, b);
    return;
  }
  if (t.note && loc) state.queues.places.push({ place: loc.id, what: t.note, by: b.name, foe: content.bands[b.kind]?.member, n: b.size });
}

/** Done there: the needs it came for eased, and off on the trip its needs call for most. */
function finish(ctx: SimContext, b: Band): void {
  const { state, content } = ctx;
  const t = content.trips[b.trip];
  if (t) for (const [k, w] of Object.entries(t.eases)) if (k in b.needs) b.needs[k] = Math.max(0, (b.needs[k] ?? 0) - w);
  const at = bandAt(b, state.tick);
  const r = dice(state, b.id, state.tick);
  let best: { id: string; to: Vec2; target?: number } | undefined;
  let score = -1;
  for (const id of content.bands[b.kind]?.trips ?? []) {
    const trip = content.trips[id];
    const s = trip ? Object.entries(trip.eases).reduce((n, [k, w]) => n + (b.needs[k] ?? 0) * w, 0) + r.next() * 0.05 : -1;
    const leg = trip && s > score ? whereTo(ctx, b, trip, at, r) : undefined;
    if (leg) [best, score] = [{ id, ...leg }, s];
  }
  const leg = best ?? { id: 'home', to: at };
  b.trip = leg.id;
  b.stage = 'out';
  delete b.hit;
  b.from = at;
  b.to = leg.to;
  b.start = state.tick;
  const pace = content.bands[b.kind]?.pace ?? 1;
  b.end = state.tick + Math.max(1, Math.round(Math.hypot(leg.to.x - at.x, leg.to.y - at.y) / pace / ctx.dt));
  if (leg.target === undefined) delete b.target;
  else b.target = leg.target;
}

/** Where a trip takes a band: one of the three nearest known places of its kinds (not one it is at), or its camp. */
function whereTo(ctx: SimContext, b: Band, t: TripDef, at: Vec2, r: ReturnType<typeof makeRng>): { to: Vec2; target?: number } | undefined {
  if (t.to === 'home') return { to: { ...b.home } };
  const near = ctx.state.locations
    .filter((l) => t.sites?.includes(l.kind) && Math.hypot(l.pos.x - at.x, l.pos.y - at.y) > l.radius + 60 && (ctx.state.ledger?.books[l.id]?.safety ?? 1) >= (t.wary ?? 0))
    .sort((x, y) => Math.hypot(x.pos.x - at.x, x.pos.y - at.y) - Math.hypot(y.pos.x - at.x, y.pos.y - at.y))
    .slice(0, 3);
  if (!near.length) return undefined;
  const l = r.pick(near);
  const a = Math.atan2(at.y - l.pos.y, at.x - l.pos.x);
  return { to: { x: l.pos.x + Math.cos(a) * l.radius, y: l.pos.y + Math.sin(a) * l.radius }, target: l.id };
}

/** Gone (killed to the last, scattered): a new band of its kind takes its place after `renew` hours. */
export function lose(ctx: SimContext, b: Band): void {
  b.lost = true;
  b.size = 0;
  b.start = ctx.state.tick;
  b.end = ctx.state.tick + Math.round((ctx.content.bands[b.kind]?.renew ?? 48) * ticksPerHour(ctx.content));
}

/** A live raid by a band on a place near a traveller (its note names the band): it stays there a while, then goes on as if it had come by the clock. */
export function struck(ctx: SimContext, B: Bands, id: number, place: number): void {
  const b = B.list.find((x) => x.id === id && !x.lost);
  if (!b) return;
  const trip = Object.entries(ctx.content.trips).find(([k, t]) => t.raid && ctx.content.bands[b.kind]?.trips.includes(k));
  const at = bandAt(b, ctx.state.tick);
  b.trip = trip?.[0] ?? b.trip;
  b.target = place;
  b.stage = 'there';
  b.from = at;
  b.to = at;
  b.hit = true;
  b.start = ctx.state.tick;
  b.end = ctx.state.tick + Math.round((trip?.[1].stay[0] ?? 1) * ticksPerHour(ctx.content));
}

/** One of a band was killed (a raider of a live raid): a band killed to the last is gone. */
export function fell(ctx: SimContext, B: Bands, id: number): void {
  const b = B.list.find((x) => x.id === id && !x.lost);
  if (!b) return;
  b.size--;
  if (b.size <= 0) lose(ctx, b);
}
