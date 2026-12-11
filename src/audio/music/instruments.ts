// The instrument table: every patch with the traits the band and the cues read (never instrument ids).
import type { Patch } from './synth';
import { anvil, bones, chains, cluster, crash, drip, heartbeat, rise, scrape, shaker, swell, timpani, whisper } from './patchesPercussion';
import { frameDrum, lowTom, ritualDrum, snare, taiko } from './patchesSkins';
import { glass } from './patchesTuned';
import { choir } from './patchesChoir';
import { bell, bodhran, celesta, cimbalom, darbuka, dulcimer, handbell, harp, lute, lyre, marimba, musicBox, oud, pizzicato, pluckBass, psaltery, theorbo, tubularBell } from './patchesModelled';
import { gamba, lowWhistle, shawm, throatSong } from './patchesFolk';
import { cello, drone, fiddle, flute, horn, ocarina, spiccato, strings, warmPad } from './patchesSustained';
import { boneFlute, bowedBass, darkPad, duduk, hurdyGurdy, monks, warHorn, wraith } from './patchesDark';
import { hollowWind, lowChoir, windDrone } from './patchesDrones';
import { bowl, clap, gong, organ, panpipe, reed, tambourine, tuba, woodblock } from './patchesExtra';

/**
 * tone: plays the pitch it is given. drum: unpitched hit. tuned: a drum that follows the chord root.
 * fx: a swoosh, boom or swell (pitch barely matters).
 */
export type InstrumentKind = 'tone' | 'drum' | 'tuned' | 'fx';

export interface Instrument {
  patch: Patch;
  kind: InstrumentKind;
  /** Rolls into the next section on the last beats of a phrase. */
  roll?: boolean;
  /** Seconds between the strings of a chord as a hand spreads it (plucked and hammered only). */
  strum?: number;
}

const tone = (patch: Patch): Instrument => ({ patch, kind: 'tone' });
const drum = (patch: Patch, roll = false): Instrument => ({ patch, kind: 'drum', roll });
const plucked = (patch: Patch, strum = 0.018): Instrument => ({ patch, kind: 'tone', strum });
const fx = (patch: Patch): Instrument => ({ patch, kind: 'fx' });

export const INSTRUMENTS = {
  harp: plucked(harp, 0.03),
  lute: plucked(lute),
  celesta: tone(celesta),
  bell: tone(bell),
  glass: tone(glass),
  marimba: tone(marimba),
  dulcimer: plucked(dulcimer, 0.012),
  pizzicato: plucked(pizzicato, 0.01),
  flute: tone(flute),
  ocarina: tone(ocarina),
  panpipe: tone(panpipe),
  reed: tone(reed),
  fiddle: tone(fiddle),
  horn: tone(horn),
  tuba: tone(tuba),
  organ: tone(organ),
  strings: tone(strings),
  spiccato: tone(spiccato),
  choir: tone(choir),
  pluckBass: plucked(pluckBass, 0.01),
  psaltery: plucked(psaltery, 0.02),
  oud: plucked(oud),
  theorbo: plucked(theorbo, 0.03),
  cimbalom: plucked(cimbalom, 0.012),
  handbell: tone(handbell),
  tubularBell: tone(tubularBell),
  shawm: tone(shawm),
  lowWhistle: tone(lowWhistle),
  gamba: tone(gamba),
  throatSong: tone(throatSong),
  cello: tone(cello),
  drone: tone(drone),
  warmPad: tone(warmPad),
  bowl: tone(bowl),
  cluster: tone(cluster),
  hurdyGurdy: tone(hurdyGurdy),
  duduk: tone(duduk),
  boneFlute: tone(boneFlute),
  wraith: tone(wraith),
  monks: tone(monks),
  musicBox: tone(musicBox),
  lyre: plucked(lyre, 0.025),
  warHorn: tone(warHorn),
  bowedBass: tone(bowedBass),
  darkPad: tone(darkPad),
  windDrone: tone(windDrone),
  hollowWind: tone(hollowWind),
  lowChoir: tone(lowChoir),
  ritualDrum: drum(ritualDrum, true),
  lowTom: drum(lowTom),
  bones: drum(bones),
  chains: drum(chains),
  taiko: drum(taiko, true),
  timpani: { patch: timpani, kind: 'tuned', roll: true },
  frameDrum: drum(frameDrum),
  bodhran: drum(bodhran, true),
  darbuka: drum(darbuka),
  shaker: drum(shaker),
  tambourine: drum(tambourine),
  clap: drum(clap),
  woodblock: drum(woodblock),
  snare: drum(snare, true),
  heartbeat: drum(heartbeat),
  anvil: drum(anvil),
  gong: fx(gong),
  swell: fx(swell),
  crash: fx(crash),
  scrape: fx(scrape),
  whisper: fx(whisper),
  drip: fx(drip),
  rise: fx(rise),
} satisfies Record<string, Instrument>;

export type InstrumentId = keyof typeof INSTRUMENTS;
