// Each voice's loudness trim in dB, so every instrument comes through at a like level and the styles' layer levels mean what they say.
import type { InstrumentId } from './instruments';

/**
 * Measured, not guessed: each voice rendered offline at vel 0.8 (three pitches for tones), loudest 400 ms of K-weighted
 * level, set to -24 dB (tones) / -22 dB (drums). Swooshes and booms (fx) are left as made. Re-measure after changing a patch.
 */
export const TRIM_DB: Partial<Record<InstrumentId, number>> = {
  harp: 2.5,
  lute: 7,
  celesta: 1,
  bell: 3,
  glass: -4,
  marimba: -1,
  dulcimer: 8,
  pizzicato: 8,
  flute: -3.5,
  ocarina: -2.5,
  panpipe: -1.5,
  reed: 7.5,
  fiddle: 1.5,
  tuba: -2,
  organ: -1.5,
  strings: 2.5,
  spiccato: 6.5,
  choir: 14.5,
  psaltery: 11.5,
  oud: 8,
  theorbo: 4,
  cimbalom: 7,
  throatSong: 3,
  cello: -3.5,
  drone: -1.5,
  warmPad: -2,
  bowl: -2,
  hurdyGurdy: 11,
  duduk: -5,
  boneFlute: 3,
  wraith: -2,
  monks: 10.5,
  musicBox: 3.5,
  lyre: 6.5,
  warHorn: -3.5,
  bowedBass: -3,
  darkPad: 1,
  windDrone: 4,
  hollowWind: -2.5,
  lowChoir: 9,
  ritualDrum: -11.5,
  lowTom: -3,
  bones: 15,
  chains: 12,
  taiko: -10,
  timpani: -8.5,
  bodhran: 1.5,
  darbuka: 6.5,
  shaker: 15,
  tambourine: 15,
  clap: 15,
  woodblock: 13.5,
  snare: 4,
  anvil: 8.5,
};

/** The gain that brings `id` to the common level. */
export function trimOf(id: InstrumentId): number {
  return Math.pow(10, (TRIM_DB[id] ?? 0) / 20);
}

/** Each voice plays through its own trim into a channel: one gain node per channel and voice, made on first use. */
export class VoiceTrims {
  private nodes = new WeakMap<AudioNode, Map<InstrumentId, GainNode>>();

  constructor(private ctx: BaseAudioContext) {}

  into(dst: AudioNode, inst: InstrumentId): AudioNode {
    const level = trimOf(inst);
    if (Math.abs(level - 1) < 0.05) return dst;
    let m = this.nodes.get(dst);
    if (!m) this.nodes.set(dst, (m = new Map()));
    let g = m.get(inst);
    if (!g) {
      g = this.ctx.createGain();
      g.gain.value = level;
      g.connect(dst);
      m.set(inst, g);
    }
    return g;
  }
}
