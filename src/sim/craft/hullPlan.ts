// Each craft kind's hull laid out once: a store of its cells to copy from, and a list of them to count and mend by
import type { Content, CraftDef, SimContext, Volume } from '../../types';
import { shapeByte } from '../../types';
import { shapeId } from '../../content/shapes';
import { tileCode } from '../../content/tiles';

const hulls = new WeakMap<CraftDef, Volume>();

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

/** Lays one kind's hull ahead of need (a step each, as a world starts), so no ship's coming is felt. */
export function warmHulls(ctx: SimContext): void {
  for (const cd of crafts(ctx.content)) {
    if (hulls.has(cd)) continue;
    hullOf(cd, ctx.state.volume);
    return;
  }
}

const craftsOf = new WeakMap<Content, CraftDef[]>();
export function crafts(content: Content): CraftDef[] {
  let all = craftsOf.get(content);
  if (!all) craftsOf.set(content, (all = Object.values(content.things).flatMap((t) => (t.craft ? [t.craft] : []))));
  return all;
}

/** One cell of a finished hull: from its anchor, in half metres if `fine`, with the shape and stuff it was built of. */
export interface PlanCell {
  x: number;
  y: number;
  z: number;
  fine: boolean;
  shape: number;
  mat: number;
}

const plans = new WeakMap<CraftDef, PlanCell[]>();

/** Every cell of a kind's hull as built, lowest first. */
export function planCells(cd: CraftDef, like: Volume): readonly PlanCell[] {
  let out = plans.get(cd);
  if (out) return out;
  plans.set(cd, (out = []));
  const vol = hullOf(cd, like);
  const [lx, ly] = cd.low ?? [0, 0];
  for (let z = 0; z < cd.size[2]; z++) {
    for (let x = lx; x < cd.size[0]; x++) {
      for (let y = ly; y < cd.size[1]; y++) {
        const shape = vol.shapeAt(x, y, z);
        let split = false;
        for (let i = 0; i < 8; i++) {
          const [fx, fy, fz] = [x * 2 + (i & 1), y * 2 + ((i >> 1) & 1), z * 2 + (i >> 2)];
          const s = vol.fineAt(fx, fy, fz);
          if (!s) continue;
          split = true;
          out.push({ x: fx, y: fy, z: fz, fine: true, shape: s, mat: vol.fineMatAt(fx, fy, fz) });
        }
        if (!split && shape) out.push({ x, y, z, fine: false, shape, mat: vol.matAt(x, y, z) });
      }
    }
  }
  return out;
}
