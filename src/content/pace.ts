// How fast a body walks for what it carries and is doing: one rule for travellers, people and beasts alike (rules.pace)
import type { Content, Entity, ThingDef } from '../types';
import { bagOf } from '../types';
import { carryLimit, wornWeight } from './itemDefs';
import { moveFactor, stackWeight } from './helpers';

/** What a body carries (kg): its bag, what it wears, and a share of what it holds in its arms. */
export function bodyLoad(c: Content, e: Entity, held: ThingDef | null): number {
  return stackWeight(bagOf(e)) + wornWeight(c, e.worn) + (held ? held.body.mass * c.rules.pace.held : 0);
}

/**
 * Share of its own walking speed a body moves at now: Athletics, deep water, a raised guard, a blow wound up, a load past
 * its limit (`feather` lifts that), a cart in tow (`tow`, its share), crouching, the ground underfoot (`ground`, sim/footing.ts
 * step: snow, mud, wading) and its conditions.
 */
export function bodyPace(c: Content, e: Entity, o: { held: ThingDef | null; swimming: boolean; tow?: number; feather?: boolean; ground?: number }): number {
  const a = e.actor;
  if (!a) return moveFactor(c, e.status);
  const P = c.rules.pace;
  let k = 1 + (a.sheet.skills.athletics.level - 1) * P.athletics;
  if (o.swimming) k *= P.swim;
  if (a.guard) k *= P.guard;
  if (a.charge != null) k *= c.rules.combat.charge.slow;
  if (!o.feather && bodyLoad(c, e, o.held) > carryLimit(c, a.sheet)) k *= P.over;
  if (o.tow !== undefined) k *= o.tow;
  if (a.crouch) k *= P.crouch;
  if (a.sheet.channel) k *= P.channel;
  else if (a.sheet.drawing) k *= P.draw;
  if (o.ground !== undefined) k *= o.ground;
  return k * moveFactor(c, e.status);
}
