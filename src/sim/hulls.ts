// A craft's hull as it was built: laid once per kind, and what is torn or broken away put back by hand where a craft lies (recipes with `makes.hull`)
import type { CraftDef, Entity, MaterialId, SimContext, Volume } from '../types';
import { shapeByte } from '../types';
import { thingDef } from '../content';
import { SHAPE_FINE, shapeId } from '../content/shapes';
import { TILES, tileCode } from '../content/tiles';

const hulls = new WeakMap<CraftDef, Volume>();

export const hullLaid = (cd: CraftDef): boolean => hulls.has(cd);

/** A kind's hull, laid once with its anchor at 0, 0, 0. */
export function hullOf(cd: CraftDef, like: Volume): Volume {
  let vol = hulls.get(cd);
  if (vol) return vol;
  hulls.set(cd, (vol = like.blank()));
  const laid = vol;
  for (const b of cd.hull) {
    const shape = b.shape ? shapeByte(shapeId(b.shape), b.rot ?? 0) : 0;
    const mat = b.shape && b.mat ? tileCode(b.mat) : 0;
    const every = b.every ?? 1;
    const k = b.fine ? 2 : 1;
    const put = b.fine ? (cx: number, cy: number, cz: number): unknown => laid.setFine(cx, cy, cz, shape, mat) : (cx: number, cy: number, cz: number): unknown => laid.set(cx, cy, cz, shape, mat);
    const [x0, y0, z0] = b.from.map((v) => Math.round(v * k));
    const [x1, y1, z1] = b.to.map((v) => Math.round(v * k));
    for (let cx = x0 ?? 0; cx < (x1 ?? 0); cx++) {
      for (let cy = y0 ?? 0; cy < (y1 ?? 0); cy++) {
        if ((cx - (x0 ?? 0)) % every || (cy - (y0 ?? 0)) % every) continue;
        for (let cz = z0 ?? 0; cz < (z1 ?? 0); cz++) put(cx, cy, cz);
      }
    }
  }
  return vol;
}

/** The craft someone stands on or beside (within `patch.reach` m of its hull). */
export function hullBy(ctx: SimContext, e: Entity): Entity | undefined {
  const m = ctx.content.rules.crafting.patch.reach;
  return ctx.query.near(e.pos.x, e.pos.y, 30).find((o) => {
    const cd = o.craft && !o.dead ? thingDef(ctx.content, o.def).craft : undefined;
    if (!cd) return false;
    const [x, y, z] = within(o, cd, e);
    return x > (cd.low?.[0] ?? 0) - m && y > (cd.low?.[1] ?? 0) - m && x < cd.size[0] + m && y < cd.size[1] + m && z > -m && z < cd.size[2];
  });
}

/** Where someone stands in a craft's own metres. */
function within(o: Entity, cd: CraftDef, e: Entity): [number, number, number] {
  const [dx, dy] = [e.pos.x - o.pos.x, e.pos.y - o.pos.y];
  const [ca, sa] = [Math.cos(o.angle), Math.sin(o.angle)];
  return [cd.pivot[0] + dx * ca + dy * sa, cd.pivot[1] - dx * sa + dy * ca, e.z - o.z];
}

/** The half-metre cells of a stuff gone from its hull (fine coordinates of its plan). */
function gaps(ctx: SimContext, o: Entity, cd: CraftDef, of: MaterialId): [number, number, number][] {
  const out: [number, number, number][] = [];
  const a = o.craft?.anchor;
  if (!a) return out;
  const plan = hullOf(cd, ctx.state.volume);
  const vol = ctx.state.volume;
  for (let x = Math.floor(cd.low?.[0] ?? 0); x < cd.size[0]; x++) for (let y = Math.floor(cd.low?.[1] ?? 0); y < cd.size[1]; y++) for (let z = 0; z < cd.size[2]; z++) {
    if (plan.shapeAt(x, y, z) === 0) continue;
    for (let k = 0; k < 8; k++) {
      const [fx, fy, fz] = [x * 2 + (k & 1), y * 2 + ((k >> 1) & 1), z * 2 + (k >> 2)];
      const was = stuffAt(plan, fx, fy, fz);
      if (was && TILES[was]?.material === of && stuffAt(vol, a.x * 2 + fx, a.y * 2 + fy, a.z * 2 + fz) !== was) out.push([fx, fy, fz]);
    }
  }
  return out;
}

const split = (v: Volume, fx: number, fy: number, fz: number): boolean => (v.shapeAt(fx >> 1, fy >> 1, fz >> 1) & 63) === SHAPE_FINE;

/** What a half-metre cell is made of (0: nothing there). */
function stuffAt(v: Volume, fx: number, fy: number, fz: number): number {
  if (split(v, fx, fy, fz)) return v.fineAt(fx, fy, fz) ? v.fineMatAt(fx, fy, fz) : 0;
  return v.shapeAt(fx >> 1, fy >> 1, fz >> 1) ? v.matAt(fx >> 1, fy >> 1, fz >> 1) : 0;
}

/** Why someone here cannot patch a hull with this stuff, or null. */
export function patchProblem(ctx: SimContext, e: Entity, of: MaterialId): string | null {
  const o = hullBy(ctx, e);
  const cd = o ? thingDef(ctx.content, o.def).craft : undefined;
  if (!o || !cd) return 'You need to be aboard a ship, or beside one, to mend it.';
  return gaps(ctx, o, cd, of).length ? null : of === 'cloth' ? 'There is not a tear in her sail.' : 'Her hull is sound.';
}

/** Puts back the missing cells of this stuff nearest the worker, as many as one load of it covers; returns how many are still missing. */
export function patchHull(ctx: SimContext, e: Entity, of: MaterialId): number {
  const o = hullBy(ctx, e);
  const cd = o ? thingDef(ctx.content, o.def).craft : undefined;
  const a = o?.craft?.anchor;
  if (!o || !cd || !a) return 0;
  const [ex, ey, ez] = within(o, cd, e);
  const far = ([x, y, z]: [number, number, number]): number => (x / 2 - ex) ** 2 + (y / 2 - ey) ** 2 + (z / 2 - ez) ** 2;
  const all = gaps(ctx, o, cd, of).map((g) => ({ g, d: far(g) })).sort((p, q) => p.d - q.d);
  const plan = hullOf(cd, ctx.state.volume);
  const vol = ctx.state.volume;
  const n = ctx.content.rules.crafting.patch.cells[of] ?? 60;
  for (const { g: [x, y, z] } of all.slice(0, n)) {
    const [cx, cy, cz] = [x >> 1, y >> 1, z >> 1];
    if (split(plan, x, y, z)) vol.setFine(a.x * 2 + x, a.y * 2 + y, a.z * 2 + z, plan.fineAt(x, y, z), plan.fineMatAt(x, y, z));
    else vol.set(a.x + cx, a.y + cy, a.z + cz, plan.shapeAt(cx, cy, cz), plan.matAt(cx, cy, cz));
  }
  return Math.max(0, all.length - n);
}
