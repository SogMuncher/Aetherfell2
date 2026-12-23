// How cold the air is and how cold a body feels in it: the breath mist, the frost on your view and a traveller's cold all read this
import type { Entity, SimState } from '../../types';
import { unpackKey, unpackSpot } from '../../types';
import { CONTENT, fireIn } from '../../content';
import { airChill } from '../../content/skyWeather';
import { seasonWarmth } from '../../content/yearClock';
import { heatAt } from './climate';
import { biomeOf } from './underBiome';
import { underDepth } from './underDepth';
import { PITCH } from './underPlan';

/**
 * How far under the cold line the air is at (x, y) on ground height `g` (0: warm); `night` 0..1. On the land only under an
 * open sky (a roof shelters); below, the air of the rock is everywhere: its biome's warmth and damp (`air`), warmer deeper down.
 */
export function landChill(state: Pick<SimState, 'seed' | 'realm' | 'weather' | 'hearts'>, x: number, y: number, g: number, open: boolean, night: number): number {
  const L = CONTENT.realms[state.realm]?.lattice;
  if (L?.air) {
    const a = biomeOf(state.seed, Math.floor(x / PITCH), Math.floor(y / PITCH)).def.air ?? L.air;
    const heat = a.heat + L.air.deep * underDepth(state.seed, x, y, state.realm);
    return Math.max(0, airChill(heat, 0)) * (1 + a.damp * (CONTENT.screenFeel.cold.wet - 1));
  }
  if (!open) return 0;
  return Math.max(0, airChill(heatAt(state.seed, x, y, g) + seasonWarmth(state.weather), night));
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
  // A campfire, a hearth, a ship's stove, anything alight.
  for (const o of state.entities.values()) if ((o.pos.x - e.pos.x) ** 2 + (o.pos.y - e.pos.y) ** 2 < r2 && fireIn(CONTENT, [o], e)) near(o.pos.x, o.pos.y);
  return Math.max(0, Math.min(C.most, c) * (1 - Math.min(1, fire)));
}
