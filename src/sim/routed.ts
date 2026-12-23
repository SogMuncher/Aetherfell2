// Beaten without being killed: whoever gives up to the party, or runs from it badly hurt and gets clear, has had enough and leaves for good
import type { Entity, SimContext } from '../types';
import { thingDef } from '../content';
import { behind } from './behind';

const FIGHTING: ReadonlySet<string> = new Set(['chase', 'attack', 'cast', 'spar']);

/** Tells the world once that this one is beaten, and by whom (jobs, the place's record). */
export function beaten(ctx: SimContext, e: Entity, by: number, how: 'yielded' | 'fled'): void {
  if (!e.ai || e.ai.beaten) return;
  e.ai.beaten = true;
  ctx.emit({ type: 'beaten', entity: e.id, def: e.def, x: e.pos.x, y: e.pos.y, by, how, ...(how === 'yielded' && e.ai.lost ? { threw: e.ai.lost } : {}), ...(e.ai.raid ? { raid: true as const } : {}) });
}

/** Out of the fight and off into the wilds: no raid, no band, a long walk away from `from`. Folk with a home keep to it. */
export function quit(ctx: SimContext, e: Entity, from: Entity): void {
  const { state, content } = ctx;
  if (!e.ai || e.npc || !thingDef(content, e.def).mind?.likes.march) return;
  const g = state.groups?.list.find((x) => x.id === e.ai?.band);
  // Someone on a road of their own goes on with it (sim/rivalKeep.ts).
  if (g && content.groups[g.kind]?.lone) return;
  if (g?.live) g.live = g.live.filter((id) => id !== e.id);
  // Nothing between them any more, unless they are set upon again.
  if (e.actor) e.actor.lastAttacker = null;
  delete e.ai.band;
  delete e.ai.raid;
  delete e.ai.path;
  delete e.ai.aim;
  const a = Math.atan2(e.pos.y - from.pos.y, e.pos.x - from.pos.x);
  const away = content.rules.rout.away;
  e.ai.trek = { x: e.pos.x + Math.cos(a) * away, y: e.pos.y + Math.sin(a) * away };
}

/** Once a second: anyone badly hurt who runs from the party and gets `clear` of it without turning to fight again. */
export function routs(ctx: SimContext): void {
  const { state, content } = ctx;
  const R = content.rules.rout;
  for (const e of ctx.query.lively()) {
    const ai = e.ai;
    if (!ai || !e.actor || e.dead || ai.beaten || ai.yielded || e.npc) continue;
    if (ai.mode === 'flee' && e.hp < e.maxHp * R.hurt) {
      const by = behind(ctx, e.actor.lastAttacker) ?? behind(ctx, e.litBy);
      if (by) ai.routed = by.id;
    } else if (FIGHTING.has(ai.mode)) delete ai.routed;
    const by = ai.routed === undefined ? undefined : state.entities.get(ai.routed);
    if (!by || !thingDef(content, e.def).mind?.likes.march) continue;
    if (ctx.query.near(e.pos.x, e.pos.y, R.clear).some((o) => o.faction === by.faction && !o.dead && !!o.actor)) continue;
    delete ai.routed;
    beaten(ctx, e, by.id, 'fled');
    quit(ctx, e, by);
  }
}
