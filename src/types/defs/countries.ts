// A country: a stretch of the world some kilometres across whose land, air, folk and customs are all its own.
import type { RGB } from '../tiles';
import type { ShoreRule } from '../worldgen';
import type { Effect } from '../effects';
import type { Lean } from './hearts';

/**
 * Far from the start the world is cut into countries (content/world.ts `countries`). A country shifts the climate (so its
 * biomes, weather, seasons, crops and cold follow), leans the land as a heart does (`lean`), and says how its folk live.
 * Everything comes in over its border: nothing at the edge, all of it well inside. Which country a spot lies in is pure of
 * the seed (sim/world/countries.ts).
 */
export interface CountryDef {
  /** As folk call it ("the White Reach"). */
  readonly name: string;
  /** How much warmer (colder below 0) and wetter (drier below 0) its land is, on the world's 0..1 scales. */
  readonly warm: number;
  readonly wet: number;
  /** What everything there leans toward (warmth is `warm`, never a lean). */
  readonly lean: Lean;
  /** Its colour on the map's edges and in its people's talk of it (default: its biomes' own). */
  readonly map?: RGB;
  /** Ground at the water's edge there, before the world's own rules. */
  readonly shore?: readonly ShoreRule[];
  /** What a traveller is told on coming well into it, and on coming home out of it. */
  readonly enter: string;
  readonly leave: string;
  /** What it is, for the journal and for talk of it: what it does to you, and what is only to be had there. */
  readonly about: string;
  /** What folk elsewhere say of it, before which way it lies. */
  readonly tell: readonly string[];
  /** The chance of lights in the sky on a clear night (0.5 anywhere else). */
  readonly lights?: number;
  /** What an hour asleep on its bare ground does to a traveller, besides resting them. */
  readonly rough?: readonly Effect[];
  readonly folk: CountryFolk;
}

/** How the people of a country live: everything here is laid over what the place, the building or the role says. */
export interface CountryFolk {
  /** What houses are built of, by material slot (a building's own `materials`). */
  readonly build: Readonly<Record<string, readonly string[]>>;
  /** The ground a village lays round its houses and along its lanes. */
  readonly ground?: string;
  readonly path?: string;
  /** What its fields grow (null: nothing will, and there are none). */
  readonly fields?: { readonly crop: string; readonly between: string } | null;
  /** The food its larders are filled with at first. */
  readonly larder: string;
  /** What a day's work brings in, by role, in place of the role's own (a hunter's meat where no field will grow). */
  readonly yields?: Readonly<Record<string, readonly { readonly id: string; readonly count: number }[]>>;
  /** Name styles (content/names.ts) of its places and its people. */
  readonly places: string;
  readonly names: string;
  /** What its people wear, by colour slot of a person's look, whatever their trade. */
  readonly dress: Readonly<Record<string, readonly string[]>>;
  /** How far their day is turned from the sun's (0.5: they rise at dusk and sleep at noon). */
  readonly hours?: number;
  /** How a stranger is met at first (added to regard: below 0 warily). */
  readonly welcome: number;
  /** What things are worth there, by item, tag or category (1: as anywhere). The first of those named wins. */
  readonly worth: Readonly<Record<string, number>>;
  /** Goods of the country on every rack, by role (`any`: whoever trades). */
  readonly wares: Readonly<Record<string, readonly { readonly id: string; readonly count: number }[]>>;
  /** How heavily each crime weighs there (content/rules.ts `law.crimes`; 1: as anywhere, 0: nobody minds). */
  readonly crimes: Readonly<Record<string, number>>;
}
