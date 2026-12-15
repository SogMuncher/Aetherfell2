// Who saw it: the nearest of a side's people with a clear line to a spot, near enough by day and nearer by night (rules.law)
import type { Entity, FactionId, SimContext } from '../types';
import { isDark, thingDef } from '../content';

/**
 * The first person of `side` (not a traveller, not `doer`, alive and able to talk) within `rules.law.see` metres of
 * (x, y, z), `dark` times that when it is dark, whose eyes have a clear line to it. One near-query, a line test per
 * person in range: only asked when a deed is done, never per tick.
 */
export function seenBy(ctx: SimContext, x: number, y: number, z: number, doer: Entity, side: FactionId): Entity | undefined {
  const L = ctx.content.rules.law;
  const range = L.see * (isDark(ctx.content, ctx.state.realm, ctx.state.weather.time) ? L.dark : 1);
  let best: Entity | undefined;
  let bd = range * range;
  for (const o of ctx.query.near(x, y, range)) {
    if (o === doer || o.player || o.dead || o.faction !== side || !o.actor || !thingDef(ctx.content, o.def).talk) continue;
    const d = (o.pos.x - x) ** 2 + (o.pos.y - y) ** 2 + (o.z - z) ** 2;
    if (d > bd) continue;
    const eye = o.z + thingDef(ctx.content, o.def).body.height * 0.85;
    if (!ctx.matter.clearLine(o.pos.x, o.pos.y, eye, x, y, z + 0.4)) continue;
    [best, bd] = [o, d];
  }
  return best;
}
