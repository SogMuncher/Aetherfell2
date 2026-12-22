// What is in the hands meets water or fire, or burns away: a torch goes out in the wet, catches again from a flame, burns down (ItemDef quench / kindle / burns)
import type { Effect, Entity, ItemId, SimContext } from '../types';
import { TICK_RATE } from '../types';
import { itemDef, withWear } from '../content';

/** Water, cold and heat reaching the held item: an effect in `quench.by` as strong as `quench.soak` always puts it out (weaker may), any heat kindles it. */
export function heldMeets(ctx: SimContext, e: Entity, effects: readonly Effect[], scale: number): void {
  const a = e.actor;
  const def = a?.weapon ? itemDef(ctx.content, a.weapon) : undefined;
  if (!a || !def) return;
  for (const eff of effects) {
    let into: ItemId | undefined;
    if ((eff.type === 'soak' || eff.type === 'chill') && def.quench?.by.includes(eff.type) && ctx.rng.chance((eff.amount * scale) / def.quench.soak)) into = def.quench.into;
    else if (eff.type === 'heat' && def.kindle) into = def.kindle;
    if (!into) continue;
    a.weapon = withWear(ctx.content, into, def.wear ?? def.durability ?? 1);
    ctx.emit({ type: 'equip', entity: e.id, item: a.weapon });
    ctx.emit({ type: eff.type === 'heat' ? 'ignited' : 'doused', x: e.pos.x + Math.cos(e.angle) * 0.4, y: e.pos.y + Math.sin(e.angle) * 0.4, z: e.z + 1.2 });
    return;
  }
}

/** A held flame eats its own wear (ItemDef.burns), a point at a time, for any body holding it; burnt through, it is what is left of it. */
export function burnHeld(ctx: SimContext): void {
  const { content, state } = ctx;
  for (const e of ctx.query.lively()) {
    const a = e.actor;
    const w = a?.weapon;
    const def = w && !e.dead ? itemDef(content, w) : undefined;
    if (!a || !w || !def?.burns) continue;
    const every = Math.max(1, Math.round((def.burns.secs * TICK_RATE) / (def.durability ?? 1)));
    if ((state.tick + e.id) % every !== 0) continue;
    const left = (def.wear ?? def.durability ?? 1) - 1;
    a.weapon = left > 0 ? withWear(content, w, left) : def.burns.into;
    if (left > 0) continue;
    ctx.emit({ type: 'equip', entity: e.id, item: a.weapon });
    ctx.emit({ type: 'doused', x: e.pos.x + Math.cos(e.angle) * 0.4, y: e.pos.y + Math.sin(e.angle) * 0.4, z: e.z + 1.2 });
  }
}
