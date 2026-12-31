// How bold a fighter feels about its next move: the odds as it sees them, its own health and breath, an opening in the foe, how the last blows went, and its own nerve
import type { Creature, Entity, SimContext } from '../../types';
import { isDisabled, thingDef } from '../../content';
import { moraleOf } from '../morale';
import { odds } from '../odds';
import { nerveOf } from '../scoreMarks';

/** Whether the foe is open just now, as anyone could see: reeling, out of breath, its own blow spent, or busy with someone else. */
export function openTo(ctx: SimContext, me: Entity, foe: Entity): boolean {
  const { content } = ctx;
  return isDisabled(content, foe.status) || (foe.status[content.rules.wind.status] ?? 0) > 0 || !!foe.actor?.swing?.struck || (foe.ai != null && foe.ai.target !== null && foe.ai.target !== me.id);
}

/** -`least` (nothing it can help) .. 0 (as its kind usually fights) .. 1 (sure of itself). Reads only what it could tell by looking. */
export function boldness(ctx: SimContext, me: Creature, foe: Entity): number {
  const w = ctx.content.rules.combat.plan.bold;
  const sheet = me.actor.sheet;
  const breath = sheet.maxStamina > 0 ? sheet.stamina / sheet.maxStamina : 1;
  const b =
    w.odds * (odds(ctx, me, foe) * 2 - 1) -
    w.hurt * (1 - me.hp / me.maxHp) -
    w.breath * Math.max(0, 1 - breath / w.fresh) +
    (openTo(ctx, me, foe) ? w.opening : 0) +
    w.nerve * nerveOf(ctx, me) +
    w.morale * moraleOf(ctx, me);
  return Math.max(-w.least, Math.min(1, b));
}

/** A chance `p` leaned on by how bold it feels: toward certain when `b` is above 0, toward never below. */
export const lean = (p: number, b: number): number => (b > 0 ? p + (1 - p) * b * p : p * (1 + b));

/** Whether it winds this blow up for a heavy one: as its weapon invites, or because the foe hides behind a guard (which that batters down) or is reeling. */
export function windsUp(ctx: SimContext, me: Creature, foe: Entity, habit: number): boolean {
  const { content } = ctx;
  const read = thingDef(content, me.def).mind?.style?.read ?? 0;
  const asks = !!foe.actor?.guard || isDisabled(content, foe.status);
  return ctx.rng.chance(asks ? Math.max(habit, read * content.rules.combat.plan.heavy) : habit);
}
