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
  /** How many times faster what grows there grows, wild things creep over what is bare (content/tiles.ts `later`, `wild`), and the fields of its places bear. */
  grow?: number;
  /** Share of its whole health that anything with blood in it gets back each minute there: friend, foe and beast alike. */
  mend?: number;
  /** 0..1: how much of full daylight falls on everyone there however dark it is. Nobody creeps up, and every deed is seen. */
  seen?: number;
  /** 0..1: how plainly folk trade there: prices close in on what a thing is worth, and neither liking nor loathing moves them. */
  fair?: number;
  /** A blow struck in time with its beat: how many times harder it lands, whoever strikes it. */
  onBeat?: number;
  /** How far sound carries (0: not at all, and no spell can be spoken). */
  sound?: number;
  /** How heavily everything falls, hangs and is lifted (0.4: not half its weight). */
  weight?: number;
  /** How fiercely fire takes: it spreads that many times faster, burns that many times longer, and rain does little to it. */
  blaze?: number;
  /** Grade steps better that work comes out there, by the workplace it is done at (`any`: every one). */
  work?: Readonly<Record<string, number>>;
  /** The note (Hz) its wonder gives, across its whole land, as its heart leaves it or comes home. */
  toll?: number;
  /** What everyone in its land is told as it is carried off, and as it comes to rest somewhere (`{name}`: the wonder). */
  gone: string;
  set: string;
  /** What a lived-in place there makes of losing it, and of having it (content/places.ts). */
  folk?: { gone?: string; set?: string };
}
