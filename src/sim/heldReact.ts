// What is in the hands meets water or fire: a torch goes out in the wet and catches again from a flame (ItemDef quench / kindle)
import type { Effect, Entity, ItemId, SimContext } from '../types';
import { itemDef, withWear } from '../content';

/** Soaks and heat reaching the held item: a soak of `quench.soak` always puts it out (smaller ones may), any heat kindles it. */
export function heldMeets(ctx: SimContext, e: Entity, effects: readonly Effect[], scale: number): void {
  const a = e.actor;
  const def = a?.weapon ? itemDef(ctx.content, a.weapon) : undefined;
  if (!a || !def) return;
  for (const eff of effects) {
    let into: ItemId | undefined;
    if (eff.type === 'soak' && def.quench && ctx.rng.chance((eff.amount * scale) / def.quench.soak)) into = def.quench.into;
    else if (eff.type === 'heat' && def.kindle) into = def.kindle;
    if (!into) continue;
    a.weapon = withWear(ctx.content, into, def.wear ?? def.durability ?? 1);
    ctx.emit({ type: 'equip', entity: e.id, item: a.weapon });
    ctx.emit({ type: eff.type === 'soak' ? 'doused' : 'ignited', x: e.pos.x + Math.cos(e.angle) * 0.4, y: e.pos.y + Math.sin(e.angle) * 0.4, z: e.z + 1.2 });
    return;
  }
}
