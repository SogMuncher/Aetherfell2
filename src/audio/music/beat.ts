// Where the music is for one step (the section, the bar's plan, how reactions bend it), and placing degrees in a register.
import type { Channel } from './mixer';
import type { LayerDef } from './styles';
import type { Section } from './composer';
import type { Chord } from './theory';
import { degreeToSemis } from './theory';
import type { SwayNow } from './sway';

/** How important each role is when the orchestra is crowded (1 = never dropped). */
export const PRIORITY: Record<LayerDef['role'], number> = {
  melody: 1, bass: 1, pad: 1, drone: 1, perc: 0.8, stab: 0.7, ostinato: 0.7, counter: 0.6, arp: 0.55, texture: 0.3,
};

export interface BarPlan {
  t: number;
  chord: Chord;
  energy: number;
  active: boolean[];
  melodyRests: boolean;
  last: boolean;
}

/** Where the music is right now: what the band needs to play one step. */
export interface Beat {
  sec: Section;
  plan: BarPlan;
  bar: number;
  step: number;
  channel(i: number, l: LayerDef): Channel;
  /** True while a reaction is playing this role's part (the band leaves it the space). */
  quiet?(role: LayerDef['role'], t: number): boolean;
  /** How reactions are bending the band at `t` (cuePlayer + sway.ts). */
  sway?(t: number): SwayNow | null;
}

/** MIDI note of a scale degree, placed inside a register. */
export function midiOf(sec: Section, deg: number, lo: number, hi: number): number {
  const centre = (lo + hi) / 2;
  const base = sec.key + Math.round((centre - 5 - sec.key) / 12) * 12;
  let n = base + degreeToSemis(sec.mode, deg);
  while (n < lo) n += 12;
  while (n > hi) n -= 12;
  return n;
}
