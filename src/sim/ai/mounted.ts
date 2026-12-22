// A ridden mount goes where its rider's reins point at its own pace (its load, the ground, deep water, its wind), or, still wild, where it likes
import type { Creature, Entity, SimContext } from '../../types';
import { bodyLoad, bodyPace, swimming, thingDef, towSpeed } from '../../content';
import { footing } from '../footing';
import { drive } from './gait';

/** Steps a mount with a rider on it; false when nobody rides it (its own brain moves it then). Foresight steps a guest's mount with it. */
export function rideStep(ctx: SimContext, m: Creature): boolean {
  const r = m.rider !== undefined ? ctx.state.entities.get(m.rider) : undefined;
  if (!r || r.seat !== m.id) return false;
  const c = ctx.content;
  const R = c.rules.riding;
  const def = thingDef(c, m.def);
  const a = m.actor;
  const wet = !!ctx.tiles.info(m.pos.x, m.pos.y).liquid && swimming(ctx.tiles, m.pos.x, m.pos.y, m.z);
  const cart = ctx.state.entities.get(a.towing ?? -1);
  const tow = cart ? towSpeed(c, cart, ctx.tiles.info(cart.pos.x, cart.pos.y).material, def.body.mass) : undefined;
  const base = (def.actor?.speed ?? 3) * bodyPace(c, m, { held: null, ...(tow === undefined ? {} : { tow }), swimming: wet, ground: a.onGround ? footing(ctx, m).step : undefined });
  if (r.faction !== m.faction) {
    // Not broken yet: it bolts and twists about under its rider, heedless of the reins.
    const h = (m.ai.yaw ?? m.angle) + Math.sin(ctx.state.tick * 0.09 + m.id) * 1.4;
    m.angle = h;
    drive(ctx, m, Math.cos(h) * base * 0.8, Math.sin(h) * base * 0.8);
    return true;
  }
  const rein = r.actor?.reins ?? { x: 0, y: 0 };
  const pull = Math.hypot(rein.x, rein.y);
  let share = Math.min(R.gallop, pull);
  // Winded, it will not gallop; past what it can bear (rider, pack and plate) it plods like any overloaded body.
  if (share > R.trot && a.sheet.stamina <= 1) share = R.trot;
  if (def.saddle && thingDef(c, r.def).body.mass + bodyLoad(c, r, null) > def.saddle.carry) share *= c.rules.pace.over;
  // Its wind comes back by the rule every body's does (rpgSystem); a gallop spends it faster than that.
  if (share > R.trot) a.sheet.stamina = Math.max(0, a.sheet.stamina - R.tire * ctx.dt);
  const k = pull > 0 ? (share / pull) * base : 0;
  // A body turns toward where it is told to face (turnSystem eases it round at its own rate).
  if (pull > 0.05) m.angle = Math.atan2(rein.y, rein.x);
  drive(ctx, m, rein.x * k, rein.y * k);
  return true;
}

/**
 * A follower whose lead rides: the nearest free mount of their side close by, to go to and get on (asked through
 * `wantRide`, as a traveller's key asks); their lead on foot again, they get down. Mounts themselves never ride.
 */
export function saddleFor(ctx: SimContext, me: Creature, lead: Entity): Entity | null {
  if (thingDef(ctx.content, me.def).saddle) return null;
  if (lead.seat === undefined) {
    if (me.seat !== undefined) me.actor.wantRide = -1;
    return null;
  }
  if (me.seat !== undefined) return null;
  let best: Entity | null = null;
  let bd = SPARE;
  for (const o of ctx.query.near(me.pos.x, me.pos.y, SPARE)) {
    if (o.dead || o.rider !== undefined || o.faction !== me.faction || o.id === lead.seat || !thingDef(ctx.content, o.def).saddle) continue;
    const d = Math.hypot(o.pos.x - me.pos.x, o.pos.y - me.pos.y);
    if (d < bd) [best, bd] = [o, d];
  }
  if (best && bd <= ctx.content.rules.riding.reach * 0.8) me.actor.wantRide = best.id;
  return best;
}

/** How far a follower looks for a spare mount (m). */
const SPARE = 25;
