// Sky companies roaming the world: voyages as data, and each company's record (a unit far off, a ship and crew near)
import type { SiteId } from './defs/ids';
import type { Vec2 } from './math';

/**
 * One kind of voyage a company makes. Its needs pick it (the voyage that eases the most pressing ones), it decides
 * where they fly, and once there they stay a while and those needs are eased.
 */
export interface VoyageDef {
  name: string;
  /** Where to: a known place of one of `sites` (not the one they are at), their own home, or another company's ship (`prey`). */
  to: 'place' | 'home' | 'prey';
  sites?: readonly SiteId[];
  /** Companies it hunts (crew ids), for `to: 'prey'`. */
  prey?: readonly string[];
  /** Sets down there (moored at the edge of the place) or holds over it. */
  land: boolean;
  /** How far from the place's middle they set down or hold, in its radii (1: at its edge). */
  off: number;
  /** Posts whose keepers go ashore while they are there (set down): hands to the market, adventurers into the ruin, raiders to plunder. */
  ashore?: readonly string[];
  /** Game hours they stay once there. */
  stay: readonly [number, number];
  /** How much of each need being there eases (0..1). */
  eases: Readonly<Record<string, number>>;
  /** Hunting: how much each need of a robbed prey grows (it lost its goods and coin). */
  robs?: Readonly<Record<string, number>>;
  /** Chance, far from anyone, that it goes badly and the company is lost (hunted prey: the chance the prey is). */
  risk: number;
  /** A note it leaves on the record of the place it calls at (content/places.ts). */
  note?: string;
  /** What townsfolk say of a company on it: {name} the company, {place} where it is bound, {prey} the company it hunts, {dir} and {dist} where it is. */
  told: string;
}

export type FleetStage = 'out' | 'there';

/**
 * A sky company. Far from everyone it is only this record, flying a straight leg by the clock (nothing steps, nothing
 * is sent but the leg); near a player its ship and crew are built (`live`: the craft's id) and fly the same leg for real.
 */
export interface Fleet {
  id: number;
  crew: string;
  name: string;
  home: Vec2;
  /** 0 (met) .. 1 (pressing), by need id (the crew's `needs`). */
  needs: Record<string, number>;
  voyage: string;
  stage: FleetStage;
  /** The leg: from where, to where, from tick to tick (`stage` 'there': waiting at `to` until `end`). */
  from: Vec2;
  to: Vec2;
  start: number;
  end: number;
  /** The place (location id) or company (fleet id, hunting) it is bound for. */
  target?: number;
  /** The craft entity while it is near a player. */
  live?: number;
  /** Flying this leg up in the clouds: the height it cruises at (m), coming down near its end. */
  high?: number;
  /** Gone (sunk, taken, its crew dead): a new company takes its place at `end`. */
  lost?: boolean;
}

/** Every sky company of the land realm, and the next id to give. */
export interface Skies {
  fleets: Fleet[];
  next: number;
}

/** How the sky companies are kept (rules.skies). Distances in metres, times in ticks unless named. */
export interface SkyRules {
  /** Ticks between looks at every company (far legs, arrivals, who comes near). */
  every: number;
  /** A company's ship and crew are built when a player in the land realm comes this near its unit... */
  show: number;
  /** ...and folded back into a unit once nobody is this near (and nobody is aboard). */
  fold: number;
  /** At most this many companies' ships are built at once (the nearest first); the rest stay units, drawn far off. */
  most: number;
  /** Far, they fly this share of their ship's full speed. */
  pace: number;
  /** Within this of where they are bound they have arrived. */
  near: number;
  /** Game hours before a lost company is replaced by a new one at its home. */
  renew: number;
  /** Seconds a company waits for its crew to come back aboard before it leaves without them. */
  recall: number;
  /** A called ship (the cheat) is set this far from whoever called, flying past them. */
  call: number;
  /** Heights (m) a leg flown up in the clouds is cruised at, lowest and highest (a crew's `clouds` says how often). */
  clouds: readonly [number, number];
  /** Townsfolk speak of companies whose unit or ship is within this many metres (sim/social/skyTalk.ts). */
  talk: number;
}

/** True for a well-formed Skies from a save or another computer (anything else is dropped and the companies start anew). */
export function isSkies(v: unknown): v is Skies {
  if (typeof v !== 'object' || v === null) return false;
  const { fleets, next } = v as { fleets?: unknown; next?: unknown };
  const n = (x: unknown): boolean => typeof x === 'number' && Number.isFinite(x);
  const pt = (x: unknown): boolean => typeof x === 'object' && x !== null && n((x as Vec2).x) && n((x as Vec2).y);
  return (
    Number.isInteger(next) &&
    Array.isArray(fleets) &&
    fleets.length <= 256 &&
    fleets.every((f: unknown) => {
      if (typeof f !== 'object' || f === null) return false;
      const o = f as Record<string, unknown>;
      return Number.isInteger(o.id) && typeof o.crew === 'string' && typeof o.name === 'string' && typeof o.voyage === 'string' && (o.stage === 'out' || o.stage === 'there') &&
        pt(o.home) && pt(o.from) && pt(o.to) && n(o.start) && n(o.end) && (o.high === undefined || n(o.high)) && typeof o.needs === 'object' && o.needs !== null;
    })
  );
}
