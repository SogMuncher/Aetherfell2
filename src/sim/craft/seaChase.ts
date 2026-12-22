// Robbers at sea: a ship that lives by it gives chase to what sails near, lays alongside, throws her grapnel, and once nobody aboard stands against her boarders takes what is in the hold
import type { Entity, Group, JourneyDef, SimContext } from '../../types';
import { addItem } from '../../types';
import { fillText, thingDef } from '../../content';
import { foul } from '../adrift';
import { aboard, offHull } from '../hullRoom';
import { hullLight, litSight } from '../lightAt';
import { tellAboard } from './floating';
import { heave, heldFast } from './grapnel';
import { holdOf } from './netting';
import { haulIn } from './tether';

/** Seen by her this far off when she is out for it, and when only passing; past `LOST` she gives a chase up (m). */
const EYE = 330;
const GLANCE = 170;
const LOST = 380;
/** The share of that a ship showing no light is seen from after dark: shutter the lamps and slip away. */
const UNLIT = 0.3;
/** And the share left in the thickest rain: steer into a squall and be gone. */
const RAIN = 0.35;
/** Ticks she keeps up a chase, and a fight once she has hold. */
const CHASE = 3600;
const FIGHT = 2400;
/** Gap between the hulls her grapnel is thrown over, and how near the hold a boarder stands to empty it (m). */
const THROW = 9;
const HAND = 3.2;

/** The journey of its kind that preys on others, if it is that sort. */
const preys = (ctx: SimContext, f: Group): JourneyDef | undefined => ctx.content.groups[f.kind]?.journeys.map((id) => ctx.content.journeys[id]).find((j) => j?.to === 'prey');

/** How far off a robber makes her out now, of `m` metres by day. */
const seen = (ctx: SimContext, q: Entity, m: number): number => m * litSight(UNLIT, hullLight(ctx, q)) * (1 - (1 - RAIN) * foul(ctx, q.pos));

const groupOf = (ctx: SimContext, q: Entity): Group | undefined => ctx.state.groups?.list.find((g) => g.live?.[0] === q.id);

/** Whether she is one to go after: a trader's or fisher's boat under way, or any other with a traveller in it. */
function fair(ctx: SimContext, q: Entity, j: JourneyDef, players: readonly Entity[]): boolean {
  const cd = q.craft && !q.dead && !q.craft.moor && (q.craft.flood ?? 0) < 0.8 ? thingDef(ctx.content, q.def).craft : undefined;
  if (!cd?.float) return false;
  // One drawn up on the land is nobody's prize.
  if (ctx.tiles.loaded(q.pos.x, q.pos.y) && ctx.tiles.ground(q.pos.x, q.pos.y) > ctx.tiles.waterLevel(q.pos.x, q.pos.y) - 0.2) return false;
  const g = groupOf(ctx, q);
  return g ? !!j.prey?.includes(g.kind) : players.some((p) => p.aboard === q.id && !p.dead);
}

/** Someone is after her: the ship that is. */
export function beset(ctx: SimContext, ship: Entity): Entity | undefined {
  return ctx.query.lively().find((o) => o.craft?.course?.by === ship.id && !o.dead);
}

/** Done with her: her line is let go, and she is left. */
function leave(f: Group, ship: Entity): void {
  f.hit = true;
  delete f.chase;
  if (ship.craft?.course) delete ship.craft.course.by;
}

/** Everything in her hold goes over into theirs; the place she was bound for hears of it. */
function rob(ctx: SimContext, f: Group, ship: Entity, q: Entity, j: JourneyDef): void {
  const from = holdOf(ctx, q);
  const to = holdOf(ctx, ship);
  const took = (from?.stored ?? []).filter((s) => s.count > 0);
  if (from && to) {
    for (const s of took) addItem((to.stored ??= []), s.id, s.count);
    from.stored = [];
  }
  const g = groupOf(ctx, q);
  const L = ctx.content.talk.sea;
  tellAboard(ctx, q, took.length ? L.robbed : L.nothing);
  if (g) {
    for (const [k, w] of Object.entries(j.robs ?? {})) if (k in g.needs) g.needs[k] = Math.min(1, (g.needs[k] ?? 0) + w);
    const note = ctx.content.journeys[g.journey]?.fails;
    const place = g.target ?? undefined;
    if (note && place !== undefined && ctx.state.locations[place]) ctx.state.queues.places.push({ place, what: note, by: g.name });
  }
  // Taken in passing, it still fills their want.
  if (ctx.content.journeys[f.journey] !== j) for (const [k, w] of Object.entries(j.eases)) if (k in f.needs) f.needs[k] = Math.max(0, (f.needs[k] ?? 0) - w);
}

/** One look of a robber's: true while a chase, a boarding or getting her people back has her, and her journey waits. */
export function hunt(ctx: SimContext, f: Group, ship: Entity, hands: readonly Entity[], players: readonly Entity[]): boolean {
  const j = preys(ctx, f);
  const c = ship.craft;
  if (!j || !c || c.moor) return false;
  const { state } = ctx;
  const p = ship.pos;
  const far = (o: Entity): number => Math.hypot(o.pos.x - p.x, o.pos.y - p.y);
  const held = heldFast(ctx, ship);
  const boards = (h: Entity): boolean => !!ctx.content.crewPosts[h.crew?.post ?? '']?.boards;
  if (f.hit) {
    if (held === undefined) return false;
    // Her people first, then the line.
    if (f.chase === undefined) f.chase = state.tick;
    c.course = { x: p.x, y: p.y, land: false, slow: 0 };
    if (hands.some((h) => h.aboard === held) && state.tick - f.chase < CHASE / 6) return true;
    for (const o of ctx.query.near(p.x, p.y, 40)) if (o.tether?.craft === ship.id && o.tether.bit) o.tether.reel = true;
    delete f.chase;
    return false;
  }
  if (!hands.some(boards)) return false;
  const had = c.course?.by === undefined ? undefined : state.entities.get(c.course.by);
  let q = had && (held === had.id || (far(had) < seen(ctx, had, LOST) && fair(ctx, had, j, players))) ? had : undefined;
  if (had && !q) {
    if (far(had) < LOST) tellAboard(ctx, had, fillText(ctx.content.talk.sea[foul(ctx, had.pos) > 0.4 ? 'squall' : 'slipped'], { ship: thingDef(ctx.content, ship.def).name }));
    leave(f, ship);
    return false;
  }
  if (!q) {
    const eye = ctx.content.journeys[f.journey] === j ? EYE : GLANCE;
    let bd = eye;
    for (const o of ctx.query.lively()) if (o !== ship && o.craft && far(o) < bd && fair(ctx, o, j, players) && far(o) < seen(ctx, o, eye)) [q, bd] = [o, far(o)];
    if (!q) return false;
    f.chase = state.tick;
    tellAboard(ctx, q, fillText(ctx.content.talk.sea.chased, { ship: thingDef(ctx.content, ship.def).name }));
  }
  const qd = thingDef(ctx.content, q.def).craft;
  if (!qd) return false;
  c.course = { x: q.pos.x, y: q.pos.y, land: false, by: q.id };
  const long = state.tick - (f.chase ?? state.tick);
  if (held !== q.id) {
    if (long > CHASE) {
      leave(f, ship);
      return false;
    }
    // A hook that missed is wound in for another throw.
    const hook = ctx.query.near(p.x, p.y, 40).find((o) => o.tether?.craft === ship.id && thingDef(ctx.content, o.def).hooks);
    if (hook && hook.aboard !== ship.id && !hook.tether?.reel && Math.abs(hook.vz) < 1) haulIn(ctx, ship, hook.def);
    const thrower = hands.filter((h) => boards(h) && h.aboard === ship.id).sort((a, b) => offHull(q, qd, a.pos.x, a.pos.y) - offHull(q, qd, b.pos.x, b.pos.y))[0];
    if (thrower && offHull(q, qd, thrower.pos.x, thrower.pos.y) < THROW) {
      const deck = [...(qd.walk?.points ?? [])].map((w) => ({ ...aboard(q, qd, w[0], w[1]), z: q.z + w[2] + 0.2 })).sort((a, b) => Math.hypot(a.x - thrower.pos.x, a.y - thrower.pos.y) - Math.hypot(b.x - thrower.pos.x, b.y - thrower.pos.y))[0];
      if (deck && heave(ctx, ship, thrower, { ...deck, vx: q.craft?.vel.x ?? 0, vy: q.craft?.vel.y ?? 0 })) f.chase = Math.max(f.chase ?? 0, state.tick - CHASE + FIGHT);
    }
    return true;
  }
  const over = hands.filter((h) => h.aboard === q.id);
  const stands = ctx.query.near(q.pos.x, q.pos.y, 20).some((o) => o.aboard === q.id && !o.dead && (!!o.player || o.crew?.craft === q.id));
  const hold = holdOf(ctx, q);
  if (over.length && ((!stands && (!hold || over.some((h) => Math.hypot(h.pos.x - hold.pos.x, h.pos.y - hold.pos.y) < HAND))) || long > CHASE)) {
    rob(ctx, f, ship, q, j);
    leave(f, ship);
  } else if (long > CHASE) leave(f, ship);
  return true;
}
