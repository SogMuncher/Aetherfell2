// Lifting and heaving big things (crates, pots, barrels) in both hands, and hitching a cart behind: one way for players and creatures (actor.wantLift / wantHeave).
import { isTowed } from '../towed';
import type { Entity, SimContext } from '../../types';
import { heaveSpeed, liftable, swimming, thingDef } from '../../content';
import { weightAt } from '../hearts';

/** Takes thing `id` up in both hands, if it is liftable, in reach and the hands are free. */
export function lift(ctx: SimContext, e: Entity, id: number): void {
  const a = e.actor;
  const o = ctx.state.entities.get(id);
  if (a && o && thingDef(ctx.content, o.def).hitch) {
    hitch(ctx, e, o);
    return;
  }
  if (!a || a.holding !== null || !o || o === e || !liftable(ctx.content, o, weightAt(ctx.state, ctx.content, o.pos.x, o.pos.y))) return;
  if (Math.hypot(o.pos.x - e.pos.x, o.pos.y - e.pos.y) > 2.8 || Math.abs(o.z - e.z) > 2) return;
  o.heldBy = e.id;
  a.holding = o.id;
}

/** Lets go of what is carried: thrown along `yaw` at `lift` radians up with `power` of a full heave (0 = set down). */
export function heave(ctx: SimContext, e: Entity, aim: { yaw: number; lift: number; power: number }): void {
  const a = e.actor;
  const held = a?.holding != null ? ctx.state.entities.get(a.holding) : undefined;
  if (!a || !held) return;
  a.holding = null;
  held.heldBy = null;
  if (aim.power <= 0) return;
  const v = heaveSpeed(thingDef(ctx.content, held.def).body.mass * weightAt(ctx.state, ctx.content, e.pos.x, e.pos.y), e.actor?.sheet.stats.might ?? 5) * aim.power;
  held.thrownBy = e.id;
  held.vel.x = Math.cos(aim.yaw) * v * Math.cos(aim.lift) + e.vel.x;
  held.vel.y = Math.sin(aim.yaw) * v * Math.cos(aim.lift) + e.vel.y;
  held.vz = 2.5 + Math.sin(aim.lift) * v;
  ctx.emit({ type: 'thrown', entity: held.id, x: held.pos.x, y: held.pos.y });
}

/** A cart is hitched behind (or let go if it already is): it follows wherever its puller walks. */
function hitch(ctx: SimContext, e: Entity, o: Entity): void {
  const a = e.actor;
  if (!a) return;
  const name = thingDef(ctx.content, o.def).name;
  if (a.towing === o.id) {
    unhitch(ctx, e);
    if (e.player) ctx.emit({ type: 'notice', player: e.id, text: `You let go of the ${name}.` });
    return;
  }
  if (a.towing != null || isTowed(ctx.state, o) || o.dead || Math.hypot(o.pos.x - e.pos.x, o.pos.y - e.pos.y) > 3) return;
  a.towing = o.id;
  o.towedBy = e.id;
  if (e.player) ctx.emit({ type: 'notice', player: e.id, text: `You hitch the ${name} behind you (F to let go).` });
}

/** The cart this person pulls, if any (it follows them, so its goods are to hand for making and building). */
export function pulled(ctx: SimContext, e: Entity): Entity | undefined {
  const cart = e.actor?.towing != null ? ctx.state.entities.get(e.actor.towing) : undefined;
  return cart && !cart.dead ? cart : undefined;
}

export function unhitch(ctx: SimContext, e: Entity): void {
  const cart = e.actor?.towing != null ? ctx.state.entities.get(e.actor.towing) : undefined;
  if (cart?.towedBy === e.id) delete cart.towedBy;
  if (e.actor) e.actor.towing = null;
}

/** The cart rolls after its puller, `gap` behind on the line between them; stuck past `loose` (stairs, walls, deep water) it is left. */
export function tow(ctx: SimContext, e: Entity): void {
  const cart = ctx.state.entities.get(e.actor?.towing ?? -1);
  const h = cart ? thingDef(ctx.content, cart.def).hitch : undefined;
  if (!cart || !h || cart.towedBy !== e.id || cart.dead || e.dead || (e.player?.downed ?? 0) > 0) {
    unhitch(ctx, e);
    return;
  }
  const dx = e.pos.x - cart.pos.x;
  const dy = e.pos.y - cart.pos.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d > h.loose || Math.abs(e.z - cart.z) > 2.5 || swimming(ctx.tiles, cart.pos.x, cart.pos.y, cart.z)) {
    unhitch(ctx, e);
    if (e.player) ctx.emit({ type: 'notice', player: e.id, text: `The ${thingDef(ctx.content, cart.def).name} is stuck and comes loose.` });
    return;
  }
  const v = d > h.gap ? Math.min(12, (d - h.gap) * 8) : 0;
  cart.vel.x = (dx / d) * v;
  cart.vel.y = (dy / d) * v;
  if (v > 0) cart.angle = Math.atan2(dy, dx);
}
