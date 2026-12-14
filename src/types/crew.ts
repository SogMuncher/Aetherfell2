// Ships' crews as data: the posts a crew member keeps aboard, who crews which kind of ship, and the walkways between decks
import type { ThingId } from './defs/ids';

/** One post aboard: the fittings it is kept at, and how. Crew members are ordinary people; this only says where they go while all is calm. */
export interface CrewPostDef {
  /** Fittings (thing ids) it is kept by: the first not already taken by a shipmate on the same post. */
  at: readonly ThingId[];
  /** Works the station it stands at: at the helm, it flies the ship's course with the wheel and levers. */
  works?: boolean;
  /** Kept at night too; otherwise its keeper sleeps in a hammock after dark (`rest`). */
  night?: boolean;
  /** Seconds between moving on to another of its fittings (a deckhand going about the ship); absent: stays put. */
  roam?: number;
  /** Faces out over the side rather than toward its fitting (a lookout). */
  lookout?: boolean;
}

/** A ship's company: who they are, which posts they keep (one person each, in this order), and the ship they sail. */
export interface CrewDef {
  person: ThingId;
  posts: readonly string[];
  ship: ThingId;
  /** Where off-watch hands sleep after dark. */
  rest: ThingId;
}

/** A crew member: their craft and post; `fit` the fitting they are kept by now and when they next move on; `via` the next walkway point (craft metres). */
export interface CrewData {
  craft: number;
  post: string;
  fit?: number;
  next?: number;
  via?: readonly [number, number, number] | null;
  /** On the rope ladder, going up. */
  climb?: boolean;
}

/** Where a crewed ship is bound: flown by whoever is at its helm (null: holds where it is). `land` settles there. */
export interface CourseData {
  x: number;
  y: number;
  land: boolean;
}

/** Walkways between a ship's decks (craft metres: x, y, deck height): points, and which pairs are joined by a clear way. */
export interface DeckWalk {
  points: readonly (readonly [number, number, number])[];
  links: readonly (readonly [number, number])[];
}
