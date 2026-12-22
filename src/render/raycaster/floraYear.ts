// How a plant's picture looks at a time of year: its colours turned, and how much of its leaves, flowers and fruit it has
import type { ArtDef, RealmId, WeatherState } from '../../types';
import { CONTENT } from '../../content';
import { seasonWarmth, turnAt, turnPhase, yearIn, yearPhase } from '../../content/yearClock';
import { pack } from '../color';

export interface FloraYear {
  phase: number;
  /** The season's warmth, to take off a spot's air for the land's own. */
  warmth: number;
}

/** Steps a year is drawn in, steps leaves thin out in (each is another picture), and how far neighbours are apart (share of a year). */
const STEPS = 256;
const THIN = 5;
const APART = 0.035;

export const yearStep = (phase: number): number => Math.floor(phase * STEPS);

/** The year over this realm, or null where there is no sky. */
export function floraYear(w: WeatherState, realm: RealmId): FloraYear | null {
  return yearIn(CONTENT.realms, realm) ? { phase: yearPhase(w), warmth: seasonWarmth(w) } : null;
}

/** `own` colours turned for land this warm; `keep` per colour region, null while it has everything. `luck` (0..1) sets it ahead of or behind its neighbours. */
export function yearLook(form: ArtDef, own: Uint32Array, year: FloraYear, land: number, luck: number): { colours: Uint32Array; keep: number[] | null } | null {
  if (!form.turns) return null;
  const colours = own.slice();
  const keep = [1];
  const p = turnPhase(year.phase, land) + (luck - 0.5) * APART;
  Object.keys(form.colors).forEach((slot, i) => {
    const id = form.turns?.[slot];
    const t = id ? turnAt(id, p) : null;
    keep.push(t ? Math.round(t[3] * THIN) / THIN : 1);
    const c = own[i + 1] ?? 0;
    if (t) colours[i + 1] = pack(Math.min(255, (c & 255) * t[0]), Math.min(255, ((c >>> 8) & 255) * t[1]), Math.min(255, ((c >>> 16) & 255) * t[2]));
  });
  return { colours, keep: keep.some((k) => k < 1) ? keep : null };
}
