// Mending a craft from aboard: planks and cloth from the bag put back the cells its hull and sail have lost, lowest first
import type { Entity, SimContext, StationDef, Volume } from '../../types';
import { bagOf, countItem, removeItem } from '../../types';
import { itemDef, thingDef } from '../../content';
import { tileCode } from '../../content/tiles';
import { type PlanCell, planCells } from './hullPlan';
import { patchSail } from './sail';

/** The cells of these stuffs a craft has lost, lowest first. */
function lost(ctx: SimContext, e: Entity, mats: readonly string[]): PlanCell[] {
  const cd = thingDef(ctx.content, e.def).craft;
  const a = e.craft?.anchor;
  if (!cd || !a) return [];
  const vol = ctx.state.volume;
  const codes = mats.map(tileCode);
  return planCells(cd, vol).filter((p) => codes.includes(p.mat) && !(p.fine ? vol.fineAt(a.x * 2 + p.x, a.y * 2 + p.y, a.z * 2 + p.z) : vol.shapeAt(a.x + p.x, a.y + p.y, a.z + p.z)));
}

/** Puts back as many of these as `n` whole cells' worth of stuff makes. */
function restore(vol: Volume, a: { x: number; y: number; z: number }, gone: readonly PlanCell[], n: number): void {
  let left = n;
  for (const p of gone) {
    if (left <= 0) return;
    if (p.fine) vol.setFine(a.x * 2 + p.x, a.y * 2 + p.y, a.z * 2 + p.z, p.shape, p.mat);
    else vol.set(a.x + p.x, a.y + p.y, a.z + p.z, p.shape, p.mat);
    left -= p.fine ? 0.25 : 1;
  }
}

/** Someone works the mending chest `t`: what they carry that patches what is broken is used, one piece at a time. */
export function mend(ctx: SimContext, pl: Entity, t: Entity, st: StationDef): void {
  const e = t.ride ? ctx.state.entities.get(t.ride.craft) : undefined;
  const cd = e ? thingDef(ctx.content, e.def).craft : undefined;
  const c = e?.craft;
  if (!e || !cd || !c) return;
  const say = (text: string): void => ctx.emit({ type: 'notice', player: pl.id, text });
  let lack: string | null = null;
  for (const m of st.mends ?? []) {
    const sail = cd.sail && m.mats.includes(cd.sail.mat) && c.sail?.torn.length ? cd.sail : undefined;
    const gone = sail ? [] : lost(ctx, e, m.mats);
    if (!sail && gone.length === 0) continue;
    if (countItem(bagOf(pl), m.item) === 0) {
      lack ??= itemDef(ctx.content, m.item)?.name.toLowerCase() ?? m.item;
      continue;
    }
    removeItem(bagOf(pl), m.item, 1);
    if (sail) patchSail(ctx, e, sail, m.cells);
    else restore(ctx.state.volume, c.anchor, gone, m.cells);
    // Looked over afresh at once: a stopped leak stops now.
    delete c.lift;
    ctx.emit({ type: 'station', entity: pl.id, station: t.id, act: 'mend' });
    say(sail ? 'You sew a patch into the torn sail.' : 'You fit it over the hole and drive it home.');
    return;
  }
  say(lack ? `She needs mending, but you have no ${lack}.` : 'She is sound: there is nothing to mend.');
}
