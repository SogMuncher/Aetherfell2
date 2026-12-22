// What the hearts of the wonders change in the view: which wonders stand withered, where the snow gives way or creeps in, and the lights carried off from their towers.
import type { SimState } from '../types';
import { CONTENT, thingDef } from '../content';
import { heartDef, landReach, realmShare } from '../sim/hearts';
import { FAR_LIGHT } from './lighting';
import { cellKey } from './gpu/gpuFarForms';
import { HEARTS_DRAWN } from './gpu/gpuYear';

/** The size of a region (m). */
const REGION = 256;

export interface HeartView {
  /** Wonders (by place key) without their heart. The same set until one changes. */
  spent: ReadonlySet<number>;
  /** x, y, reach, warmth for each heart that warms or chills the land (reach 0: none), and the coldest of them. */
  land: Float32Array;
  coldest: number;
  /** Hearts out of their seats, as far lights (lighting.ts `FAR_LIGHT.stride`). */
  glows: Float32Array;
  count: number;
}

export function heartViews(): (state: SimState, x: number, y: number) => HeartView {
  const v = { spent: new Set<number>() as ReadonlySet<number>, land: new Float32Array(HEARTS_DRAWN * 4), coldest: 0, glows: new Float32Array(HEARTS_DRAWN * FAR_LIGHT.stride), count: 0 };
  let was = '';
  return (state, x, y) => {
    v.land.fill(0);
    v.coldest = v.count = 0;
    const all = state.hearts;
    if (!all?.length || CONTENT.realms[state.realm]?.ground !== 'surface') return v;
    const gone = all.filter((h) => h.seat && (h.away || h.lost)).map((h) => cellKey(Math.floor((h.seat?.cx ?? 0) / REGION), Math.floor((h.seat?.cy ?? 0) / REGION)));
    if (gone.join() !== was) (was = gone.join()), (v.spent = new Set(gone));
    const near = all.filter((h) => !h.lost).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    let n = 0;
    for (const h of near) {
      const def = heartDef(CONTENT, h);
      if (def?.warm && n < HEARTS_DRAWN) {
        v.land.set([h.x, h.y, landReach(CONTENT, def, h), def.warm * realmShare(state, CONTENT, h)], n++ * 4);
        v.coldest = Math.min(v.coldest, def.warm);
      }
      const l = thingDef(CONTENT, h.thing).light;
      if (h.away && !h.realm && l && v.count < HEARTS_DRAWN) v.glows.set([h.x, h.y, h.z + (l.at ?? 1), l.radius, ...[l.r, l.g, l.b].map((c) => c * 2 * (1 + (h.chorus ?? 0) * 0.5))], v.count++ * FAR_LIGHT.stride);
    }
    return v;
  };
}
