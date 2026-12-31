// How a fight is going for each fighter's spirits: a blow landed or turned lifts them, one taken or parried shakes them, and it wears off
import type { Entity, SimContext } from '../types';

/** What is left (-1..1) of how the last blows given and taken made it feel. */
export function moraleOf(ctx: SimContext, e: Entity): number {
  const m = e.ai?.morale;
  return m ? m.v * Math.max(0, 1 - (ctx.state.tick - m.at) / ctx.content.rules.combat.morale.fades) : 0;
}

function sway(ctx: SimContext, e: Entity | undefined, by: number): void {
  if (e?.ai) e.ai.morale = { v: Math.max(-1, Math.min(1, moraleOf(ctx, e) + by)), at: ctx.state.tick };
}

/** A blow of `src` met `e`: both take it to heart. `harm` is the share of full health it cost. */
export function takeToHeart(ctx: SimContext, src: Entity | undefined, e: Entity, how: 'clean' | 'blocked' | 'parried', harm: number): void {
  const m = ctx.content.rules.combat.morale;
  const by = how === 'clean' ? m.hit + harm * m.harm : -m[how];
  sway(ctx, src, by);
  sway(ctx, e, -by);
}
