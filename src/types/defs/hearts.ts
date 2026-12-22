// A heart: a thing whose mere presence turns the land round it (a wonder's, or anything else marked with one).
import type { FactionId } from './ids';
import type { Stats } from '../player';

/**
 * How a stretch of land leans, whatever makes it lean: a heart standing in it or the country it lies in (countries.ts).
 * Every number is a pull on something else in the world, and all that act on a spot act together.
 */
export interface Lean {
  /** How many of a kind roam there, by whose kind they are (2 = twice as many, 0 = none; 1 where left out). */
  herds?: Readonly<Record<FactionId, number>>;
  /** How often raiders fall on travellers and places there. */
  raids?: number;
  /** Nobody sleeps there: what they are told when they lie down. */
  wakeful?: string;
  /** How many times faster what grows there grows, wild things creep over what is bare (content/tiles.ts `later`, `wild`), and the fields of its places bear. */
  grow?: number;
  /** Share of its whole health that anything with blood in it gets back each minute there: friend, foe and beast alike. */
  mend?: number;
  /** 0..1: how much of full daylight falls on everyone there however dark it is. Nobody creeps up, and every deed is seen. */
  seen?: number;
  /** 0..1: how much of the daylight never gets down to them. */
  dusk?: number;
  /** 0..1: how plainly folk trade there: prices close in on what a thing is worth, and neither liking nor loathing moves them. */
  fair?: number;
  /** How far sound carries (0: not at all, and no spell can be spoken). */
  sound?: number;
  /** How heavily everything falls, hangs and is lifted (0.4: not half its weight). */
  weight?: number;
  /** How fiercely fire takes: it spreads that many times faster, burns that many times longer, and rain does little to it. */
  blaze?: number;
  /** Grade steps better that work comes out there, by the workplace it is done at (`any`: every one). */
  work?: Readonly<Record<string, number>>;
  /** What a spell costs there, in times its cost anywhere else. */
  spell?: number;
  /** How many times faster a body burns its food there. */
  hunger?: number;
  /** 0..1: how fast the open sky dries a body out by day (rules.travel.parch); shade, a roof and water put it right. */
  parch?: number;
  /** How many times likelier a fed couple there is to have a child. */
  brood?: number;
  /** How many times faster the years pass over everyone who lives there: children grow, and the old go, that much sooner. */
  age?: number;
}

/** One thing asked of how a heart leans: that it does so at all, more than `over` or less than `under`. */
export interface LeanTest {
  of: keyof Lean | 'warm';
  over?: number;
  under?: number;
}

/**
 * The land leans a heart's way as far as `near` metres round it, and `rise` more for each metre it stands over the ground:
 * full by it, none at the edge. Two hearts over one land work on it together. Every number is a pull on something else in
 * the world, so a new heart is a new row.
 */
export interface HeartDef extends Lean {
  near: number;
  rise: number;
  /** How much warmer the air is, on the ground's 0..1 heat scale (colder below 0): what grows, freezes, wilts and shivers follows from it. */
  warm?: number;
  /** Seconds between its beats, heard as far as it reaches by foot (`near`). */
  beat?: number;
  /** A blow struck in time with its beat: how many times harder it lands, whoever strikes it. */
  onBeat?: number;
  /** The note (Hz) its wonder gives, across its whole land, as its heart leaves it or comes home. */
  toll?: number;
  /** What everyone in its land is told as it is carried off, and as it comes to rest somewhere (`{name}`: the wonder). */
  gone: string;
  set: string;
  /** What a lived-in place there makes of losing it, and of having it (content/places.ts). */
  folk?: { gone?: string; set?: string };
  /** What being born in its land leaves in someone for life: added to what their body can do, and how they tell it. They take its being carried off hard. */
  born?: { stats?: Partial<Stats>; word: string };
}
