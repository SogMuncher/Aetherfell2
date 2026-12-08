// Loud moments (blows, crashes, thunder, bursts) make nearby creatures with a `startle` brain think at once, knowing where
import type { SimContext, SimEvent } from '../../types';
import { isCreature, thingDef } from '../../content';

const LOUD: ReadonlySet<SimEvent['type']> = new Set(['hit', 'impact', 'strike', 'swing', 'thunder', 'spellBurst', 'spellCast', 'growl', 'death', 'trapSprung', 'shatter', 'ignited', 'tileBroken', 'propBroken']);

/** Runs after every other system of the tick has had its say, so every noise of the tick is heard. */
export function startle(ctx: SimContext): void {
  let far = 0;
  for (const b of Object.values(ctx.content.brains)) far = Math.max(far, b.startle ?? 0);
  if (far <= 0) return;
  for (const ev of ctx.heard) {
    if (!LOUD.has(ev.type) || !('x' in ev) || !('y' in ev)) continue;
    for (const o of ctx.query.near(ev.x, ev.y, far)) {
      if (!isCreature(o) || o.dead || o.ai.startled || o.ai.mode === 'fly') continue;
      const r = ctx.content.brains[thingDef(ctx.content, o.def).brain ?? '']?.startle ?? 0;
      if (r <= 0 || Math.hypot(o.pos.x - ev.x, o.pos.y - ev.y) > r) continue;
      // Its own blows and cries do not frighten it.
      if (('entity' in ev && ev.entity === o.id) || ('source' in ev && ev.source === o.id)) continue;
      o.ai.startled = { x: ev.x, y: ev.y };
      o.ai.think = 0;
    }
  }
}
