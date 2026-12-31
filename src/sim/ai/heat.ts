// Fires a walker keeps its body out of: burning things that hurt by touch (campfires, stoves) and ground or floors alight; shared by the way search (paths.ts) and every step (aiSystem.ts)
import type { Creature, SimContext, Vec2 } from '../../types';
import { bodyOf, thingDef } from '../../content';

/** A thing that burns what touches it, and how near (m) its touch comes. */
export interface Fire {
  x: number;
  y: number;
  z: number;
  reach: number;
}

/** Room left between a body and a fire's touch (m). */
const SHY = 0.15;
/** Heights further apart than this don't touch. */
const APART = 1;

const looked = new WeakMap<SimContext, { tick: number; fires: Fire[] }>();

/** Every fire a walker can see and would burn in (lights and hurts by touch, never a hidden plate), looked up once a step. */
export function firesOf(ctx: SimContext): readonly Fire[] {
  const { tick } = ctx.state;
  const had = looked.get(ctx);
  if (had?.tick === tick) return had.fires;
  const fires: Fire[] = [];
  for (const o of ctx.query.reacting()) {
    if (o.dead) continue;
    const d = thingDef(ctx.content, o.def);
    if (d.contact && d.light) fires.push({ x: o.pos.x, y: o.pos.y, z: o.z, reach: d.contact.reach });
  }
  looked.set(ctx, { tick, fires });
  return fires;
}

/** How far from a fire's middle a body this wide must keep (its touch: sim/interaction). */
export const berth = (f: Fire, radius: number): number => f.reach + radius * 0.5 + SHY;

/** Whether anything at all is burning on the ground or in the 3D layer. */
export const anyAlight = (ctx: SimContext): boolean => ctx.state.burning.size > 0 || ctx.state.volume.burningCells.size > 0;

/** Whether somebody standing at (x, y, z) stands in burning ground, or on or in a burning cell. */
export function alightAt(ctx: SimContext, x: number, y: number, z: number): boolean {
  if (ctx.tiles.fire(x, y) > 0 && Math.abs(z - ctx.tiles.ground(x, y)) < APART) return true;
  if (!ctx.state.volume.burningCells.size) return false;
  const [cx, cy] = [Math.floor(x), Math.floor(y)];
  return ctx.matter.get('fire', cx, cy, Math.floor(z - 0.1)) > 0 || ctx.matter.get('fire', cx, cy, Math.floor(z + 0.3)) > 0;
}

/** The fire whose touch a body at `at` would be within, if any. */
export function fireAt(ctx: SimContext, e: Creature, at: Vec2): Fire | undefined {
  const fires = firesOf(ctx);
  if (!fires.length) return undefined;
  const { radius } = bodyOf(ctx.content, ctx.state.tick, e);
  return fires.find((f) => Math.abs(f.z - e.z) < APART && Math.hypot(f.x - at.x, f.y - at.y) < berth(f, radius));
}

/** What a step from where it stands meets, `far` m along angle `a`: a fire to go round, flames underfoot, or nothing hot. Out of a fire it is in already, any way out is good. */
export function heatAhead(ctx: SimContext, e: Creature, a: number, far: number, radius: number): 'fire' | 'flames' | null {
  const [cx, cy] = [Math.cos(a), Math.sin(a)];
  if (anyAlight(ctx) && !alightAt(ctx, e.pos.x, e.pos.y, e.z)) {
    // Shoulder to shoulder, so no corner of it is brushed.
    const [sx, sy] = [-cy * radius * 0.8, cx * radius * 0.8];
    for (let d = Math.min(0.3, far); ; d = Math.min(far, d + 0.4)) {
      const [x, y] = [e.pos.x + cx * d, e.pos.y + cy * d];
      if (alightAt(ctx, x, y, e.z) || alightAt(ctx, x + sx, y + sy, e.z) || alightAt(ctx, x - sx, y - sy, e.z)) return 'flames';
      if (d >= far) break;
    }
  }
  for (const f of firesOf(ctx)) {
    const dx = f.x - e.pos.x;
    const dy = f.y - e.pos.y;
    if (Math.abs(dx) > far + 2 || Math.abs(dy) > far + 2 || Math.abs(f.z - e.z) >= APART) continue;
    const along = dx * cx + dy * cy;
    if (along <= 0) continue;
    const on = Math.min(along, far);
    if (Math.hypot(dx - cx * on, dy - cy * on) < berth(f, radius)) return 'fire';
  }
  return null;
}
