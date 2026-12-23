// What is in the hands meets water or fire, or burns away: a torch goes out in the wet, catches again from a flame, burns down, and let fall it lies there burning (ItemDef quench / kindle / burns)
import type { Effect, Entity, ItemId, SimContext } from '../types';
import { GROUND_Z, TICK_RATE } from '../types';
import { itemDef, rainAt, withWear } from '../content';
import { heartPull } from './hearts';

/** How fiercely fire takes where this body is (HeartDef.blaze). */
const furyAt = (ctx: SimContext, e: Entity): number => heartPull(ctx.state, ctx.content, e.pos.x, e.pos.y, (d) => d.blaze);

/** Water, cold and heat reaching the held item: an effect in `quench.by` as strong as `quench.soak` always puts it out (weaker may), any heat kindles it. */
export function heldMeets(ctx: SimContext, e: Entity, effects: readonly Effect[], scale: number): void {
  const a = e.actor;
  const def = a?.weapon ? itemDef(ctx.content, a.weapon) : undefined;
  if (!a || !def) return;
  const fierce = furyAt(ctx, e) >= ctx.content.rules.hearts.fierce;
  for (const eff of effects) {
    let into: ItemId | undefined;
    if (!fierce && (eff.type === 'soak' || eff.type === 'chill') && def.quench?.by.includes(eff.type) && ctx.rng.chance((eff.amount * scale) / def.quench.soak)) into = def.quench.into;
    else if (eff.type === 'heat' && def.kindle) into = def.kindle;
    if (!into) continue;
    a.weapon = withWear(ctx.content, into, def.wear ?? def.durability ?? 1);
    ctx.emit({ type: 'equip', entity: e.id, item: a.weapon });
    const [hx, hy] = [e.pos.x + Math.cos(e.angle) * 0.6, e.pos.y + Math.sin(e.angle) * 0.6];
    if (itemDef(ctx.content, into)?.pours) ctx.emit({ type: 'splash', x: hx, y: hy, z: e.z + 0.5, force: 0.25, r: 0.2, vx: 0, vy: 0, vz: -2 });
    else ctx.emit({ type: eff.type === 'heat' ? 'ignited' : 'doused', x: e.pos.x + Math.cos(e.angle) * 0.4, y: e.pos.y + Math.sin(e.angle) * 0.4, z: e.z + 1.2 });
    return;
  }
}

/** What is in the held thing (ItemDef.pours) goes out over a spot, all at once. True if there was any. Nobody is blamed for a wetting meant for a fire (`by` null). */
export function pourOut(ctx: SimContext, e: Entity, x: number, y: number, z: number, by: number | null = e.id): boolean {
  const a = e.actor;
  const def = a?.weapon ? itemDef(ctx.content, a.weapon) : undefined;
  if (!a || !def?.pours) return false;
  a.weapon = withWear(ctx.content, def.pours.into, def.wear ?? def.durability ?? 1);
  ctx.emit({ type: 'equip', entity: e.id, item: a.weapon });
  ctx.state.queues.effects.push({ target: { kind: 'area', x, y, z, radius: def.pours.radius }, effects: def.pours.effects, source: by, from: { x: e.pos.x, y: e.pos.y } });
  const [vx, vy] = [Math.cos(e.angle) * 4, Math.sin(e.angle) * 4];
  ctx.emit({ type: 'poured', x: e.pos.x + vx * 0.15, y: e.pos.y + vy * 0.15, z: e.z + 1.1 });
  ctx.emit({ type: 'splash', x, y, z, force: 0.6, r: 0.6, vx, vy, vz: -3 });
  return true;
}

/** A held flame eats its own wear (ItemDef.burns), a point at a time, for any body holding it; burnt through, it is what is left of it. */
export function burnHeld(ctx: SimContext): void {
  const { content, state } = ctx;
  for (const e of ctx.query.lively()) {
    if (e.alight) {
      if ((state.tick + e.id) % TICK_RATE === 0) burnLying(ctx, e);
      continue;
    }
    const a = e.actor;
    const w = a?.weapon;
    const def = w && !e.dead ? itemDef(content, w) : undefined;
    if (!a || !w || !def?.burns) continue;
    const every = Math.max(1, Math.round((def.burns.secs * TICK_RATE * Math.max(1, furyAt(ctx, e))) / (def.durability ?? 1)));
    if ((state.tick + e.id) % every !== 0) continue;
    const left = (def.wear ?? def.durability ?? 1) - 1;
    a.weapon = left > 0 ? withWear(content, w, left) : def.burns.into;
    if (left > 0) continue;
    ctx.emit({ type: 'equip', entity: e.id, item: a.weapon });
    ctx.emit({ type: 'doused', x: e.pos.x + Math.cos(e.angle) * 0.4, y: e.pos.y + Math.sin(e.angle) * 0.4, z: e.z + 1.2 });
  }
}

/** Let fall from the hand still burning: it lies at their feet, lights what is round it and may set it alight. */
export function dropLit(ctx: SimContext, e: Entity, id: ItemId): void {
  ctx.spawn('looseItem', e.pos.x + Math.cos(e.angle) * 0.5, e.pos.y + Math.sin(e.angle) * 0.5, { z: e.z + 0.8, prevZ: e.z + 0.8, vz: 0.6, item: { id, count: 1 }, ...alight(ctx, e, id) });
}

/** What a thing leaving `e`'s hands keeps of its flame (nothing, for most things). */
export function alight(ctx: SimContext, e: Entity, id: ItemId): { alight?: true; litBy?: number } {
  const def = itemDef(ctx.content, id);
  return def?.light?.flame && def.burns ? { alight: true, litBy: e.id } : {};
}

/** Once a second: a flame lying about burns down faster, goes out in the wet, and by its chance catches on what it lies on. */
function burnLying(ctx: SimContext, e: Entity): void {
  const { content, matter, state } = ctx;
  const def = e.item ? itemDef(content, e.item.id) : undefined;
  if (!e.item || !def?.burns || e.dead || e.heldBy !== null) return;
  const out = (into: ItemId): void => {
    e.item = { id: into, count: 1 };
    delete e.alight;
    ctx.emit({ type: 'doused', x: e.pos.x, y: e.pos.y, z: e.z });
  };
  const cell = matter.cellAt(e.pos.x, e.pos.y, e.z - 0.05);
  const at = cell ?? { x: Math.floor(e.pos.x), y: Math.floor(e.pos.y), z: GROUND_Z };
  const inf = matter.info(at.x, at.y, at.z);
  const under = !cell && e.z > ctx.tiles.ground(e.pos.x, e.pos.y) + 0.5 ? undefined : inf;
  const rain = state.volume.openSky(e.pos.x, e.pos.y, e.z + 1) ? rainAt(content.sky, state.weather, e.pos.x, e.pos.y, e.z) : 0;
  if (def.quench && (under?.liquid || (rain >= 0.3 && furyAt(ctx, e) < content.rules.hearts.fierce))) return out(withWear(content, def.quench.into, def.wear ?? def.durability ?? 1));
  const left = (def.wear ?? def.durability ?? 1) - Math.max(1, Math.round((def.durability ?? 1) / def.burns.lying));
  if (left <= 0) return out(def.burns.into);
  e.item = { id: withWear(content, e.item.id, left), count: 1 };
  if (under && ctx.rng.chance(under.flammability ** 2 * furyAt(ctx, e))) state.queues.effects.push({ target: cell ? { kind: 'cell', ...at } : { kind: 'tile', x: at.x, y: at.y }, effects: [{ type: 'heat', amount: 1 }], source: null, from: null, ...(e.litBy !== undefined ? { lit: e.litBy } : {}) });
}
