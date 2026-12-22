// What holds a craft up and what brings it down: how much of its envelope is left, storms shoving and pressing on it, and crashing into the ground
import type { CraftDef, Entity, SimContext } from '../../types';
import { TICK_RATE } from '../../types';
import { tileCode } from '../../content/tiles';
import { rainAt } from '../../content/skyWeather';
import { planCells } from './hullPlan';

/** Ticks between counts of what is left of its envelope. */
const LOOK = 2 * TICK_RATE;

/** Counts (now and then) the share of what holds it up (its envelope, or a boat's planks under the waterline) and of all its cells still there: burnt, cut or battered ones are gone. */
function count(ctx: SimContext, e: Entity, cd: CraftDef): void {
  const c = e.craft;
  const cloth = cd.lift ? tileCode(cd.lift.mat) : -1;
  const line = cd.float?.line ?? -1;
  if (!c || (!cd.lift && !cd.float) || (c.lift !== undefined && ((ctx.state.tick + e.id) % LOOK !== 0 || c.looked === ctx.state.tick))) return;
  c.looked = ctx.state.tick;
  const vol = ctx.state.volume;
  const a = c.anchor;
  let kept = 0;
  let up = 0;
  for (const p of planCells(cd, vol)) {
    if ((p.fine ? vol.fineMatAt(a.x * 2 + p.x, a.y * 2 + p.y, a.z * 2 + p.z) : vol.matAt(a.x + p.x, a.y + p.y, a.z + p.z)) !== p.mat) continue;
    kept++;
    if (p.mat === cloth || (p.fine ? p.z / 2 : p.z) < line) up++;
  }
  const [all, under] = (c.made ??= [kept, up]);
  c.lift = under ? Math.min(1, up / under) : 1;
  c.whole = all ? Math.min(1, kept / all) : 1;
}

/** How many of a boat's planks under the waterline are gone, as last counted. */
export function lostBelow(e: Entity): number {
  return Math.round((1 - (e.craft?.lift ?? 1)) * (e.craft?.made?.[1] ?? 0));
}

/** Share (0..1) of its envelope still there. */
export function liftLeft(ctx: SimContext, e: Entity, cd: CraftDef): number {
  count(ctx, e, cd);
  return e.craft?.lift ?? 1;
}

/** Its frame is broken (less than `lift.whole` of its cells left): nothing it is worked by moves it any more. */
export function broken(ctx: SimContext, e: Entity, cd: CraftDef): boolean {
  count(ctx, e, cd);
  return !!cd.lift && (e.craft?.whole ?? 1) < cd.lift.whole;
}

/** A wreck: down on the ground with too little envelope left to rise, or its frame broken. */
export function wrecked(ctx: SimContext, e: Entity, cd: CraftDef): boolean {
  return broken(ctx, e, cd) || (!holdsUp(ctx, e, cd) && Math.abs(e.craft?.vz ?? 0) < 0.3);
}

/** Can it still rise? Below `keep` of its envelope it cannot. */
export function holdsUp(ctx: SimContext, e: Entity, cd: CraftDef): boolean {
  return !cd.lift || liftLeft(ctx, e, cd) >= cd.lift.keep;
}

/** How fast it must at least be sinking with what is left of its envelope (0: held up). */
export function falling(ctx: SimContext, e: Entity, cd: CraftDef): number {
  const l = cd.lift;
  if (!l) return 0;
  const left = liftLeft(ctx, e, cd);
  return left >= l.keep ? 0 : l.fall * (1 - left / l.keep);
}

/** How hard a storm (the rain over it) bears on it, 0..1. */
export function stormOn(ctx: SimContext, e: Entity): number {
  return Math.min(1, rainAt(ctx.content.sky, ctx.state.weather, e.pos.x, e.pos.y));
}

/** It met the ground or a hillside at `speed` m/s: past its `crash` speed the blow batters its hull (and whoever is there) at that spot. */
export function crash(ctx: SimContext, e: Entity, cd: CraftDef, speed: number, x: number, y: number, z: number): void {
  const k = cd.crash;
  if (!k || speed < k.speed) return;
  const amount = (speed - k.speed) * k.harm;
  ctx.state.queues.effects.push({ target: { kind: 'area', x, y, z, radius: k.reach }, effects: [{ type: 'damage', amount, kind: 'blunt' }], source: null, from: null });
  ctx.emit({ type: 'impact', entity: e.id, x, y, z, strength: Math.min(1, speed / (k.speed * 3)) });
}
