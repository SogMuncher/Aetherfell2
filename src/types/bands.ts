// Ground companies roaming the land: raider bands and caravans as data, and each band's record (a unit by the clock far off)
import type { SiteId, ThingId } from './defs/ids';
import type { Vec2 } from './math';

/** One kind of trip a band makes (content/bands.ts): its needs pick it, it decides where they go, there they stay a while. */
export interface TripDef {
  /** A known place of one of `sites` (not the one they are at), or their own camp. */
  to: 'place' | 'home';
  sites?: readonly SiteId[];
  /** Game hours they stay once there. */
  stay: readonly [number, number];
  /** Places whose safety is below this are on guard (raided lately): the band looks elsewhere. */
  wary?: number;
  /** How much of each need being there eases (0..1). */
  eases: Readonly<Record<string, number>>;
  /** Chance, far from anyone, that it goes badly and the band loses some of its number (all of them: it is gone). */
  risk: number;
  /** Notes left on the place's record on getting there (content/places.ts): `note` when it goes well, `fails` when it does not. */
  note?: string;
  fails?: string;
  /** Raids: the raid (content/raids.ts) it is when it falls on a place a traveller is at. */
  raid?: string;
  /** It carries word: the bad deeds heard of at one stop told at the next (rules.law). */
  word?: true;
  /** What folk say of a band on it: {name} the band, {place} where it is bound, {dir} which way it is. */
  told: string;
}

/** One kind of band (content/bands.ts). */
export interface BandDef {
  names: readonly string[];
  /** How many of them roam the land at once. */
  bands: number;
  /** Kinds of place they make camp by, and how far out (m) from its middle. */
  homes: readonly SiteId[];
  camp: readonly [number, number];
  /** What their camp holds, set out round its middle when a traveller comes near (sim/places/bandLive.ts); a `stash` holds their plunder and is only there while not taken. */
  pitch: readonly { thing: ThingId; at: readonly [number, number]; stash?: true }[];
  /** Who they are and how many, [low, high]. */
  member: ThingId;
  size: readonly [number, number];
  /** Metres a second on the road, far off. */
  pace: number;
  /** How fast each need grows, per game hour. */
  needs: Readonly<Record<string, number>>;
  trips: readonly string[];
  /** Game hours before a band that is gone is replaced by a new one. */
  renew: number;
}

export type BandStage = 'out' | 'there';

/** A band: one record, its leg by the clock far from anyone (types like a sky company's, sim/craft/skies.ts). */
export interface Band {
  id: number;
  kind: string;
  name: string;
  home: Vec2;
  needs: Record<string, number>;
  trip: string;
  stage: BandStage;
  from: Vec2;
  to: Vec2;
  start: number;
  end: number;
  /** The place (location id) it is bound for. */
  target?: number;
  /** How many of them are left. */
  size: number;
  /** It fell on its target live (near a traveller) this stay: once is enough. */
  hit?: boolean;
  /** Near a traveller: the ids of its members and its camp's things, about for real (sim/places/bandLive.ts). */
  live?: number[];
  /** Its stash was taken; a raid that went its way fills it again. `stash`: the id of the one set out at its camp now. */
  looted?: boolean;
  stash?: number;
  /** How many trips it has come to the end of, and whether the last was seen by a traveller (an escort). */
  came?: number;
  seen?: boolean;
  /** A caravan's word: bad deeds (row, by whom, of whom) it heard of at its last stop, told at the next. */
  word?: { what: string; by: string; of: number }[];
  /** Gone: a new band of its kind takes its place at `end`. */
  lost?: boolean;
}

/** Every band of the land realm (kept with the town records, host only), and the next id to give. */
export interface Bands {
  list: Band[];
  next: number;
}

/** How bands are kept (rules.bands). */
export interface BandRules {
  /** Ticks between looks at every band. */
  every: number;
  /** A place raid near a traveller comes from a raider band whose unit is within this many metres of the place. */
  reach: number;
  /** A band bound for a place with a traveller within this many metres of it does not fall on it far off (the live raid does). */
  near: number;
  /** Townsfolk speak of bands within this many metres. */
  talk: number;
  /** Ticks between looks at which bands should be about for real: within `show` metres of a traveller they are, beyond `fold` they are a record again, at most `most` at once. */
  look: number;
  show: number;
  fold: number;
  most: number;
}
