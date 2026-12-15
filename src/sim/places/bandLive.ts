// A band on the ground near a traveller: its members and camp set out where its record says, walked on its trip for real, and folded back into the record once nobody is near
import type { Band, Bands, Entity, SimContext, Vec2 } from '../../types';
import { ticksPerHour } from '../../content';
import { bandAt, lose } from '../bandsNear';
import { finish, passWord } from './bands';

/**
 * Every `bands.look` ticks: a band within `bands.show` of a traveller in the land is made (at most `bands.most` at
 * once, nearest first); one about is kept (`keep`) and folded back once nobody is within `bands.fold`. Its members
 * are ordinary people (`ai.band`; `ai.trek` where their trip takes them, walked by `march`): they fight, are robbed
 * and die like anyone, and what is left of them is what the record keeps.
 */
export function showBands(ctx: SimContext, B: Bands): void {
  const { state, content } = ctx;
  const R = content.rules.bands;
  const players = Object.values(state.players).map((id) => state.entities.get(id)).filter((e): e is Entity => !!e && !e.dead);
  let live = 0;
  const come: [Band, number][] = [];
  for (const b of B.list) {
    if (b.lost) continue;
    if (b.live) {
      if (keep(ctx, b, players)) live++;
      continue;
    }
    const at = bandAt(b, state.tick);
    let d = Infinity;
    for (const p of players) d = Math.min(d, Math.hypot(p.pos.x - at.x, p.pos.y - at.y));
    if (d < R.show) come.push([b, d]);
  }
  for (const [b] of come.sort((x, y) => x[1] - y[1])) if (live < R.most && make(ctx, b)) live++;
}

/** At its camp (a trip that stays home): its camp's things are set out round its middle. */
const atCamp = (ctx: SimContext, b: Band): boolean => b.stage === 'there' && ctx.content.trips[b.trip]?.to === 'home';

/** Sets a band out where its record puts it: its camp if it is at home, its members round it (making for their trip's end if on the road). */
function make(ctx: SimContext, b: Band): boolean {
  const { state, content } = ctx;
  const def = content.bands[b.kind];
  const at = bandAt(b, state.tick);
  const middle = atCamp(ctx, b) ? b.home : at;
  if (!def || !ctx.tiles.loaded(middle.x, middle.y)) return false;
  const ids: number[] = [];
  const put = (thing: string, x: number, y: number): Entity | null => {
    if (ctx.tiles.blocked(x, y) || ctx.tiles.info(x, y).liquid) return null;
    const z = ctx.tiles.ground(x, y);
    const e = ctx.spawn(thing, x, y, { z, prevZ: z });
    ids.push(e.id);
    return e;
  };
  if (atCamp(ctx, b)) {
    for (const g of def.pitch) {
      if (g.stash && b.looted) continue;
      const e = put(g.thing, b.home.x + g.at[0], b.home.y + g.at[1]);
      if (e && g.stash) b.stash = e.id;
    }
  }
  for (let i = 0, tries = 0; i < b.size && tries < b.size * 6; tries++) {
    const a = (tries / Math.max(1, b.size)) * Math.PI * 2 + b.id;
    const r = atCamp(ctx, b) ? 3.5 + (tries % 3) : 1.5 + (tries % 4);
    const e = put(def.member, middle.x + Math.cos(a) * r, middle.y + Math.sin(a) * r);
    if (!e) continue;
    i++;
    if (!e.ai) continue;
    e.ai.band = b.id;
    e.ai.home = { x: middle.x, y: middle.y };
    if (b.stage === 'out') e.ai.trek = { x: b.to.x, y: b.to.y };
  }
  if (!ids.length) return false;
  b.live = ids;
  return true;
}

/** Its members still about and standing. */
function members(ctx: SimContext, b: Band): Entity[] {
  const out: Entity[] = [];
  for (const id of b.live ?? []) {
    const e = ctx.state.entities.get(id);
    if (e && !e.dead && e.ai?.band === b.id) out.push(e);
  }
  return out;
}

/**
 * One look at a band about: gone once none of it stands; on the road, there once most of it is (seen: a traveller
 * was by); at the end of its stay, off again. Folded back into its record (where they stand, how many) once nobody
 * is near. Returns false once it is a record again (or gone).
 */
function keep(ctx: SimContext, b: Band, players: readonly Entity[]): boolean {
  const { state, content } = ctx;
  const hands = members(ctx, b);
  if (!hands.length) {
    lose(ctx, b);
    return false;
  }
  b.size = hands.length;
  let cx = 0;
  let cy = 0;
  for (const e of hands) [cx, cy] = [cx + e.pos.x / hands.length, cy + e.pos.y / hands.length];
  const mid = { x: cx, y: cy };
  // A raid ended: the raiders take up their trip again.
  for (const e of hands) if (e.ai?.raid && state.tick >= e.ai.raid.until) delete e.ai.raid;
  if (b.stage === 'out') {
    const late = state.tick >= b.end + (b.end - b.start);
    if (Math.hypot(b.to.x - cx, b.to.y - cy) < 10 || late) there(ctx, b, mid);
  } else if (state.tick >= b.end && !hands.some((e) => e.ai?.raid)) {
    leaveCamp(ctx, b);
    finish(ctx, b);
    b.from = mid;
    for (const e of hands) if (e.ai) e.ai.trek = { x: b.to.x, y: b.to.y };
  }
  const near = players.some((p) => Math.hypot(p.pos.x - cx, p.pos.y - cy) < content.rules.bands.fold);
  if (near) return true;
  fold(ctx, b, mid);
  return false;
}

/** Come to the end of its leg with a traveller by: there for its stay, its note on the place's record (a raid is the raid system's: it is bound there). */
function there(ctx: SimContext, b: Band, mid: Vec2): void {
  const { state, content } = ctx;
  const t = content.trips[b.trip];
  b.stage = 'there';
  b.came = (b.came ?? 0) + 1;
  b.seen = true;
  b.from = mid;
  b.to = t?.to === 'home' ? { ...b.home } : mid;
  b.start = state.tick;
  b.end = state.tick + Math.round((t ? (t.stay[0] + t.stay[1]) / 2 : 1) * ticksPerHour(content));
  for (const id of b.live ?? []) {
    const e = state.entities.get(id);
    if (e?.ai?.band === b.id) delete e.ai.trek;
  }
  const loc = b.target !== undefined ? state.locations[b.target] : undefined;
  if (t?.note && !t.raid && loc) state.queues.places.push({ place: loc.id, what: t.note, by: b.name, foe: content.bands[b.kind]?.member, n: b.size, band: b.id });
  if (t?.word && loc) passWord(ctx, b, loc.id);
}

/** Off from camp: its things are taken down, the stash with them (if it was opened or broken, it is marked taken). */
function leaveCamp(ctx: SimContext, b: Band): void {
  const { state } = ctx;
  const keep: number[] = [];
  for (const id of b.live ?? []) {
    const e = state.entities.get(id);
    if (e?.ai?.band === b.id) keep.push(id);
    else if (e) state.entities.delete(id);
  }
  packStash(ctx, b);
  b.live = keep;
}

/** The stash set out at camp: opened, broken or gone, it was taken; either way it leaves the world with the camp. */
function packStash(ctx: SimContext, b: Band): void {
  if (b.stash === undefined) return;
  const e = ctx.state.entities.get(b.stash);
  if (!e || e.dead || e.container?.opened) b.looted = true;
  if (e) ctx.state.entities.delete(e.id);
  delete b.stash;
}

/** Nobody near: the band is a record again, where its members stand, as many as are left; its leg goes on by the clock. */
function fold(ctx: SimContext, b: Band, mid: Vec2): void {
  const { state, content } = ctx;
  for (const id of b.live ?? []) {
    const e = state.entities.get(id);
    if (e && id !== b.stash) state.entities.delete(id);
  }
  packStash(ctx, b);
  delete b.live;
  if (b.stage === 'out') {
    b.from = mid;
    b.start = state.tick;
    b.end = state.tick + Math.max(1, Math.round(Math.hypot(b.to.x - mid.x, b.to.y - mid.y) / (content.bands[b.kind]?.pace ?? 1) / ctx.dt));
  } else if (!atCamp(ctx, b)) b.to = mid;
}
