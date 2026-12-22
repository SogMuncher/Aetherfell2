// A heart: a thing whose mere presence turns the land round it (a wonder's, or anything else marked with one).
import type { FactionId } from './ids';

/**
 * The land leans a heart's way as far as `near` metres round it, and `rise` more for each metre it stands over the ground:
 * full by it, none at the edge. Two hearts over one land work on it together. Every number is a pull on something else in
 * the world, so a new heart is a new row.
 */
export interface HeartDef {
  near: number;
  rise: number;
  /** How many of a kind roam there, by whose kind they are (2 = twice as many, 0 = none; 1 where left out). */
  herds?: Readonly<Record<FactionId, number>>;
  /** How often raiders fall on travellers and places there. */
  raids?: number;
  /** How much warmer the air is, on the ground's 0..1 heat scale (colder below 0): what grows, freezes, wilts and shivers follows from it. */
  warm?: number;
  /** Nobody sleeps there: what they are told when they lie down. */
  wakeful?: string;
  /** Seconds between its beats, heard as far as it reaches by foot (`near`). */
  beat?: number;
  /** What everyone in its land is told as it is carried off, and as it comes to rest somewhere (`{name}`: the wonder). */
  gone: string;
  set: string;
  /** What a lived-in place there makes of losing it, and of having it (content/places.ts). */
  folk?: { gone?: string; set?: string };
}
