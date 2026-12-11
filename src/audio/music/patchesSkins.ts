// Struck skins as data: a drum is a membrane's modes (pitch sagging after the strike), a beater's click and maybe snare wires.
import type { Patch } from './synth';

interface Skin {
  /** Fundamental (Hz) when played at middle C; a layer's pitch scales it. */
  hz: number;
  /** The strike stretches the skin: pitch starts this much higher (at full force) and settles over `settle` s. */
  sag: number;
  settle: number;
  /** Seconds the fundamental rings. */
  ring: number;
  /** Overtone modes of a round membrane: [ratio, level, ring as a share of the fundamental's]. */
  modes: readonly (readonly [number, number, number])[];
  /** The beater or hand: a burst of filtered noise. */
  beater: { hz: number; q: number; level: number; ring: number };
  /** Snare wires buzzing under the skin. */
  wires?: { hz: number; level: number; ring: number };
  peak: number;
}

const C4 = 261.63;
const ROUND: readonly (readonly [number, number, number])[] = [[1.594, 0.45, 0.55], [2.136, 0.28, 0.4], [2.653, 0.14, 0.3]];

export const SKINS = {
  taiko: { hz: 64, sag: 0.45, settle: 0.12, ring: 0.95, modes: ROUND, beater: { hz: 1500, q: 0.8, level: 0.3, ring: 0.05 }, peak: 0.5 },
  ritualDrum: { hz: 41, sag: 0.6, settle: 0.25, ring: 1.6, modes: ROUND.slice(0, 2), beater: { hz: 520, q: 0.7, level: 0.25, ring: 0.1 }, peak: 0.6 },
  lowTom: { hz: 108, sag: 0.3, settle: 0.07, ring: 0.45, modes: ROUND, beater: { hz: 2600, q: 1, level: 0.18, ring: 0.025 }, peak: 0.32 },
  snare: { hz: 190, sag: 0.12, settle: 0.03, ring: 0.16, modes: ROUND.slice(0, 2), beater: { hz: 3800, q: 0.9, level: 0.35, ring: 0.025 }, wires: { hz: 2400, level: 0.55, ring: 0.2 }, peak: 0.2 },
  frameDum: { hz: 150, sag: 0.25, settle: 0.08, ring: 0.3, modes: ROUND.slice(0, 2), beater: { hz: 900, q: 1, level: 0.2, ring: 0.05 }, peak: 0.3 },
} satisfies Record<string, Skin>;

/** Plays a skin: harder strokes sag further, ring longer and click brighter. */
export const skin = (k: Skin): Patch => (s, out, n) => {
  const v = Math.max(0, Math.min(1, n.vel));
  const f0 = k.hz * (n.freq / C4);
  const modes: readonly (readonly [number, number, number])[] = [[1, 1, 1], ...k.modes];
  for (const [ratio, level, share] of modes) {
    const g = s.gain(out);
    const ring = k.ring * share * (0.75 + 0.25 * v);
    const end = s.adsr(g.gain, n.t, 0.01, v * k.peak * level, 0.002, ring, 0.0001, ring * 0.3);
    const f = f0 * ratio;
    const o = s.osc('sine', f * (1 + k.sag * v), n.t, end, g, 0, ratio === 1);
    o.frequency.exponentialRampToValueAtTime(f, n.t + k.settle);
  }
  const bg = s.gain(out);
  const bEnd = s.adsr(bg.gain, n.t, 0.01, v * k.peak * k.beater.level * (0.6 + 0.4 * (n.bright ?? 0.5)), 0.001, k.beater.ring, 0.0001, k.beater.ring * 0.5);
  s.noiseSrc(n.t, bEnd, s.filter('bandpass', k.beater.hz * (0.8 + 0.4 * v), k.beater.q, bg));
  if (k.wires) {
    const wg = s.gain(out);
    const wEnd = s.adsr(wg.gain, n.t + 0.004, 0.01, v * k.peak * k.wires.level, 0.003, k.wires.ring * (0.7 + 0.3 * v), 0.0001, 0.05);
    s.noiseSrc(n.t + 0.004, wEnd, s.filter('highpass', k.wires.hz, 0.7, wg));
  }
};

export const taiko = skin(SKINS.taiko);
export const ritualDrum = skin(SKINS.ritualDrum);
export const lowTom = skin(SKINS.lowTom);
export const snare = skin(SKINS.snare);
const frameDum = skin(SKINS.frameDum);

/** Hand frame drum: "dum" (the skin) when low, "tek" (a fingertip at the rim) when bright. */
export const frameDrum: Patch = (s, out, n) => {
  if ((n.bright ?? 0.3) <= 0.5) {
    frameDum(s, out, n);
    return;
  }
  const g = s.gain(out);
  const end = s.adsr(g.gain, n.t, 0.01, n.vel * 0.14, 0.001, 0.06, 0.0001, 0.06);
  s.noiseSrc(n.t, end, s.filter('bandpass', 2800, 1.4, g));
};
