// After a raid or a fight: each place sends its folk to its fires, noises and dead, and mends what fire took from its store (rules.after)
import type { Content, Entity, ItemId, Location, PlaceBook, SimContext, SimState } from '../../types';
import { GROUND_Z, countItem, removeItem } from '../../types';
import { thingDef, ticksPerHour } from '../../content';
import { makeRng } from '../rng';
import { storeNear } from '../stores';

/**
 * What happens there this tick (fires lit and burnt out, things smashed, deaths: ctx.heard and the kills) is sorted to
 * the place it happened in; every `rules.after.every` ticks each place with trouble sends the nearest of its free folk
 * (sim/ai/tending.ts does the job). Fires and noises are only kept in memory (they are over in minutes); the dead to
 * bury and the burnt spots to mend are kept in the place's record. Nothing happens unless something happened.
 */
interface Alarm {
  job: 'douse' | 'look';
  x: number;
  y: number;
  z: number;
  at: number;
}

const ALARMS = new WeakMap<SimState, Map<number, Alarm[]>>();
/** Where each 32 m square of land belongs (a lived place, or -1): places don't move. */
const WHERE = new WeakMap<SimState, { n: number; lived: Location[]; at: Map<number, number> }>();
const ALARM_LIFE = 20 * 120;
const MOST_ALARMS = 6;

export function aftermath(ctx: SimContext, bookOf: (place: number) => PlaceBook | undefined): void {
  const { state, content } = ctx;
  const A = content.rules.after;
  if (ctx.heard.length || state.queues.kills.length) heard(ctx, bookOf);
  if (state.tick % A.every !== 0) return;
  const alarms = ALARMS.get(state);
  if (alarms) for (const [place, list] of alarms) send(ctx, place, list, alarms);
  for (const [id, b] of Object.entries(state.ledger?.books ?? {})) {
    if (b.dead?.length) bury(ctx, Number(id), b);
    if (b.burnt?.length && (b.mendAt ?? 0) <= state.tick) mend(ctx, Number(id), b);
  }
}

/** This tick's fires, smashes and deaths, sorted to the places they happened in. */
function heard(ctx: SimContext, bookOf: (place: number) => PlaceBook | undefined): void {
  const { state, content } = ctx;
  const A = content.rules.after;
  const folkSide = content.rules.factions.folk;
  let alarms = ALARMS.get(state);
  const raise = (job: Alarm['job'], x: number, y: number, z: number): void => {
    const place = placeAt(ctx, x, y);
    if (place < 0) return;
    if (!alarms) ALARMS.set(state, (alarms = new Map()));
    const list = alarms.get(place) ?? [];
    if (list.some((a) => a.job === job && Math.abs(a.x - x) + Math.abs(a.y - y) < 6)) return;
    if (list.length >= MOST_ALARMS) list.shift();
    list.push({ job, x, y, z, at: state.tick });
    alarms.set(place, list);
  };
  for (const ev of ctx.heard) {
    if (ev.type === 'ignited') raise('douse', ev.x, ev.y, ev.z ?? GROUND_Z);
    else if (ev.type === 'tileBroken') {
      // A crop cut where it will not grow back by itself (reaped wheat) is sown again; anything else broken is looked into.
      const was = content.tiles[ev.tile];
      if (was?.sown !== undefined && was.breaksInto !== undefined && !content.tiles[was.breaksInto]?.later) burnt(ctx, bookOf, ev.x, ev.y, ev.z ?? GROUND_Z, 0, ev.tile, false);
      else raise('look', ev.x, ev.y, ev.z ?? GROUND_Z);
    }
    else if (ev.type === 'burntOut' && ev.tile !== undefined) burnt(ctx, bookOf, ev.x, ev.y, ev.z ?? GROUND_Z, ev.shape ?? 0, ev.tile);
  }
  for (const k of state.queues.kills) {
    const v = state.entities.get(k.victim);
    if (!v) continue;
    const at = { x: Math.floor(v.pos.x), y: Math.floor(v.pos.y), z: Math.floor(v.z) };
    if (v.npc && v.faction === folkSide && v.npc.name && placeAt(ctx, at.x, at.y) === v.npc.locationId) {
      const b = bookOf(v.npc.locationId);
      if (!b) continue;
      const dead = (b.dead ??= []);
      if (dead.length >= A.bury.most) dead.shift();
      dead.push({ name: v.npc.name, ...at });
    } else raise('look', at.x, at.y, at.z);
  }
}

/** The lived place (one with folk of its own) a spot is in or close by, or -1. */
function placeAt(ctx: SimContext, x: number, y: number): number {
  const { state, content } = ctx;
  const reach = content.rules.places.reach;
  let w = WHERE.get(state);
  if (!w || w.n !== state.locations.length) {
    w = { n: state.locations.length, lived: state.locations.filter((l) => l.id >= 0 && !!content.sites[l.kind]?.villagers), at: new Map() };
    WHERE.set(state, w);
  }
  const [qx, qy] = [Math.floor(x / 32), Math.floor(y / 32)];
  const key = (qx + 65536) * 131072 + (qy + 65536);
  let near = w.at.get(key);
  if (near === undefined) {
    // The lived place that reaches into this square, if any (which one the spot is in is checked below).
    near = -1;
    for (const l of w.lived) {
      const cx = Math.max(qx * 32, Math.min(l.pos.x, qx * 32 + 32));
      const cy = Math.max(qy * 32, Math.min(l.pos.y, qy * 32 + 32));
      if (Math.hypot(cx - l.pos.x, cy - l.pos.y) < l.radius + reach) {
        near = l.id;
        break;
      }
    }
    w.at.set(key, near);
  }
  const l = near >= 0 ? state.locations[near] : undefined;
  return l && Math.hypot(x - l.pos.x, y - l.pos.y) < l.radius + reach ? l.id : -1;
}

/** A building part (or a crop) burnt out in a place: kept to mend (or sow again, if its material can be) and told of. */
function burnt(ctx: SimContext, bookOf: (place: number) => PlaceBook | undefined, x: number, y: number, z: number, shape: number, burned: number, told = true): void {
  const { content } = ctx;
  const crop = content.tiles[burned]?.sown;
  const tile = crop ?? burned;
  const inf = content.tiles[tile];
  if (!inf || !(inf.material in content.rules.after.mend.cost) || (crop === undefined && z === GROUND_Z && inf.shape !== 'block' && inf.shape !== 'door')) return;
  const place = placeAt(ctx, x, y);
  const b = place >= 0 ? bookOf(place) : undefined;
  if (!b) return;
  const spots = (b.burnt ??= []);
  if (!spots.length && told) ctx.state.queues.places.push({ place, what: 'burnt' });
  if (spots.length / 5 < content.rules.after.mend.most) spots.push(x, y, z, shape, tile);
  b.mendAt ??= ctx.state.tick + ticksPerHour(content) / content.rules.after.mend.per;
}

/** The nearest free folk of a place within `answer` metres of a spot: not fighting, not on the watch's errand, not already busy. */
function helpers(ctx: SimContext, place: number, x: number, y: number, n: number): Entity[] {
  const out: { e: Entity; d: number }[] = [];
  for (const e of ctx.query.near(x + 0.5, y + 0.5, ctx.content.rules.after.answer)) {
    const ai = e.ai;
    if (!ai || e.dead || e.npc?.locationId !== place || e.site === undefined || ai.tend || ai.arrest || ai.raid) continue;
    if (ai.mode === 'attack' || ai.mode === 'chase' || ai.mode === 'spar' || ai.mode === 'flee' || !thingDef(ctx.content, e.def).mind?.likes.tend) continue;
    out.push({ e, d: (e.pos.x - x) ** 2 + (e.pos.y - y) ** 2 });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, n).map((o) => o.e);
}

/** Fires and noises: up to `douse.crew` folk to a fire, one to see what a noise was. */
function send(ctx: SimContext, place: number, list: Alarm[], all: Map<number, Alarm[]>): void {
  const { state, content } = ctx;
  const A = content.rules.after;
  for (const a of [...list]) {
    const working = ctx.query.near(a.x + 0.5, a.y + 0.5, A.answer).filter((e) => e.ai?.tend?.place === place && e.ai.tend.job === a.job && Math.abs(e.ai.tend.x - a.x) + Math.abs(e.ai.tend.y - a.y) < 8).length;
    const want = a.job === 'douse' ? A.douse.crew : 1;
    const still = a.job === 'look' || ctx.matter.get('fire', a.x, a.y, a.z) > 0 || working > 0;
    if (state.tick - a.at > ALARM_LIFE || !still || (a.job === 'look' && working > 0)) {
      list.splice(list.indexOf(a), 1);
      continue;
    }
    for (const e of helpers(ctx, place, a.x, a.y, want - working)) {
      if (!e.ai) continue;
      e.ai.tend = { job: a.job, place, x: a.x, y: a.y, z: a.z, until: state.tick + 20 * 90 };
      e.ai.think = 0;
    }
    if (a.job === 'look' && working === 0) list.splice(list.indexOf(a), 1);
  }
  if (!list.length) all.delete(place);
}

/** The first of a place's dead nobody has gone to: the nearest free one of its folk goes to them, then to their grave. */
function bury(ctx: SimContext, place: number, b: PlaceBook): void {
  const { state } = ctx;
  const loc = state.locations[place];
  if (!loc) return;
  for (const d of b.dead ?? []) {
    const by = d.by !== undefined ? state.entities.get(d.by) : undefined;
    if (by?.ai?.tend?.job === 'bury' && by.ai.tend.name === d.name) continue;
    const e = helpers(ctx, place, d.x, d.y, 1)[0];
    const spot = e ? graveSpot(ctx, loc, b.graves ?? 0) : undefined;
    if (!e?.ai || !spot) return;
    b.graves = spot.k + 1;
    d.by = e.id;
    e.ai.tend = { job: 'bury', place, x: d.x, y: d.y, z: d.z, name: d.name, gx: spot.x, gy: spot.y, until: state.tick + 20 * 240 };
    e.ai.think = 0;
    return;
  }
}

/** Where a place's next grave goes: rows past its edge, the way its seed picks, on open ground (`bury.on`). */
function graveSpot(ctx: SimContext, loc: Location, from: number): { x: number; y: number; k: number } | undefined {
  const { tiles, content, state } = ctx;
  const B = content.rules.after.bury;
  const ang = makeRng({ rng: (state.seed ^ Math.imul(loc.id + 1, 0x3a8f05c5)) | 0 }).range(0, Math.PI * 2);
  const [ox, oy] = [Math.cos(ang), Math.sin(ang)];
  for (let k = from; k < from + B.row * 4; k++) {
    const r = loc.radius + B.out + Math.floor(k / B.row) * B.gap * 1.4;
    const side = ((k % B.row) - (B.row - 1) / 2) * B.gap;
    const x = Math.floor(loc.pos.x + ox * r - oy * side);
    const y = Math.floor(loc.pos.y + oy * r + ox * side);
    if (!tiles.loaded(x, y)) return undefined;
    const kind = tiles.kind(x, y);
    if (!B.on.some((n) => content.tileIds[n] === kind) || ctx.matter.solid(x, y, Math.floor(tiles.ground(x + 0.5, y + 0.5)))) continue;
    return { x, y, k };
  }
  return undefined;
}

/** One burnt or reaped spot mended or sown by someone sent to fetch its cost from the store and do it; days behind with nobody about, the rest at once. */
function mend(ctx: SimContext, place: number, b: PlaceBook): void {
  const { state, content } = ctx;
  const M = content.rules.after.mend;
  const spots = b.burnt ?? [];
  const gap = ticksPerHour(content) / M.per;
  const behind = Math.floor((state.tick - (b.mendAt ?? state.tick)) / gap);
  // A spot that cannot be done yet (its ground not here, nothing in store for it) waits its turn at the back.
  let waits = 0;
  for (let n = 0; n <= behind && spots.length && waits < spots.length / 5; ) {
    const [x = 0, y = 0, z = 0, shape = 0, tile = 0] = spots;
    const cost = costOf(content, tile);
    if (!cost || (z !== GROUND_Z && ctx.tiles.loaded(x, y) && ctx.matter.kind(x, y, z) !== -1)) {
      spots.splice(0, 5);
      continue;
    }
    const live = n === 0 && behind < 2;
    const store = ctx.tiles.loaded(x, y) ? storeNear(state, content, place, x, y, live) : undefined;
    if (!store || countItem(store.stored ?? [], cost) < 1) {
      spots.push(...spots.splice(0, 5));
      waits++;
      continue;
    }
    if (live) {
      const e = helpers(ctx, place, x, y, 1)[0];
      if (!e?.ai) return;
      // A field is sown again (what grows by itself), a building mended; what it takes is fetched from the store by hand.
      e.ai.tend = { job: content.tiles[tile]?.later ? 'sow' : 'mend', place, x, y, z, shape, tile, item: cost, from: store.id, until: state.tick + 20 * 120 };
      e.ai.think = 0;
    } else {
      ctx.matter.restore(x, y, z, shape, tile);
      removeItem(store.stored ?? [], cost, 1);
    }
    spots.splice(0, 5);
    b.mendAt = state.tick + gap;
    n++;
    waits = 0;
  }
  if (!spots.length) {
    delete b.burnt;
    delete b.mendAt;
  }
  // Told once the last spot fire took stands again (fields still to sow after the reaping are no news, and no reason to wait).
  let left = false;
  for (let i = 4; i < spots.length; i += 5) if (!content.tiles[spots[i] ?? 0]?.later) left = true;
  if (!left) {
    let fire = false;
    for (const e of b.log) if (e.what === 'burnt' || e.what === 'mended') fire = e.what === 'burnt';
    if (fire) state.queues.places.push({ place, what: 'mended' });
  }
}

const costOf = (c: Content, tile: number): ItemId | undefined => {
  const m = c.tiles[tile]?.material;
  return m ? c.rules.after.mend.cost[m] : undefined;
};

/** What a place's store wants on hand to mend what fire took of it (one of its material's cost a spot). */
export function mendWants(c: Content, b: PlaceBook | undefined): Map<ItemId, number> {
  const out = new Map<ItemId, number>();
  const s = b?.burnt ?? [];
  for (let i = 4; i < s.length; i += 5) {
    const id = costOf(c, s[i] ?? 0);
    if (id) out.set(id, (out.get(id) ?? 0) + 1);
  }
  return out;
}
