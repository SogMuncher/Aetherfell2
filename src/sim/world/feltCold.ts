// How cold the air is and how cold a body feels in it: the breath mist, the frost on your view and a traveller's cold all read this
import type { Entity, SimState } from '../../types';
import { unpackKey, unpackSpot } from '../../types';
import { CONTENT } from '../../content';
import { BREATH } from '../../content/particles';
import { heatAt } from './climate';

/** How far under the cold line the air is at (x, y) on ground height `g` (0: warm, or not under open sky); `night` 0..1. */
export function landChill(seed: number, x: number, y: number, g: number, open: boolean, night: number): number {
  if (!open) return 0;
  return Math.max(0, BREATH.cold + BREATH.night * night - heatAt(seed, x, y, g));
}

/** How cold `e` feels, 0..most (content/screenFeel.ts cold): the land's chill (worse soaked), cold on the body, less by a fire, none while warmed. */
export function feltCold(state: SimState, e: Entity, land: number): number {
  const C = CONTENT.screenFeel.cold;
  const st = e.status;
  if ((st[C.warmStatus] ?? 0) > 0) return 0;
  let c = ((land - C.start) / (C.full - C.start)) * ((st.wet ?? 0) > 0 ? C.wet : 1);
  for (const [id, v] of Object.entries(C.statuses)) if ((st[id] ?? 0) > 0) c = Math.max(c, v);
  if (c <= 0) return 0;
  let fire = 0;
  const r2 = C.reach * C.reach;
  const near = (x: number, y: number): void => {
    const dd = (x - e.pos.x) ** 2 + (y - e.pos.y) ** 2;
    if (dd < r2) fire += C.perFire * (1 - Math.sqrt(dd) / C.reach);
  };
  for (const k of state.burning) {
    const p = unpackKey(k);
    near(p.x, p.y);
  }
  for (const k of state.volume.burningCells) {
    const p = unpackSpot(k);
    near(p.x, p.y);
  }
  return Math.max(0, Math.min(C.most, c) * (1 - Math.min(1, fire)));
}
