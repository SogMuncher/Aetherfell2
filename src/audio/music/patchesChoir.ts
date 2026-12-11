// The choir: a few singers on each note, each a little out of step and tune, sung through vowel formants that turn as the note holds.
import type { Patch } from './synth';

/** Vowel formants: [Hz, Q, level] for F1..F4. */
const VOWELS = {
  ah: [[800, 8, 1], [1150, 10, 0.5], [2900, 12, 0.22], [3900, 14, 0.1]],
  eh: [[600, 8, 1], [1700, 10, 0.4], [2600, 12, 0.2], [3500, 14, 0.08]],
  oh: [[450, 8, 1], [800, 10, 0.35], [2830, 12, 0.1], [3800, 14, 0.05]],
  oo: [[325, 8, 1], [700, 10, 0.2], [2530, 12, 0.07], [3500, 14, 0.03]],
} satisfies Record<string, readonly (readonly [number, number, number])[]>;

type Vowel = keyof typeof VOWELS;

/** Dark notes start closed and open as they swell; bright ones start open and round off. */
const TURNS: readonly (readonly [Vowel, Vowel])[] = [['oo', 'oh'], ['oh', 'ah'], ['ah', 'oh'], ['eh', 'ah']];

const CHOIR = { singers: 4, cents: 9, stagger: 0.04, vibrato: 0.0055, breath: 0.08, peak: 0.12 };

export const choir: Patch = (s, out, n) => {
  const b = n.bright ?? 0.5;
  const turn = TURNS[Math.min(TURNS.length - 1, Math.floor(b * TURNS.length + Math.random() * 1.2 - 0.6))] ?? TURNS[1];
  const [from, to] = turn ?? ['oh', 'ah'];
  const g = s.gain(out);
  const end = s.adsr(g.gain, n.t, n.dur, n.vel * CHOIR.peak, Math.min(1, 0.25 + n.dur * 0.2), 0.5, 0.85, 1.2);
  const mix = s.ctx.createGain();
  const fa = VOWELS[from];
  const fb = VOWELS[to];
  fa.forEach(([f, q, lvl], k) => {
    const fg = s.gain(g);
    fg.gain.value = lvl;
    // High notes pull the first formant up to them, as singers open their mouths on high notes.
    const lift = k === 0 ? Math.max(1, (n.freq * 1.15) / f) : 1;
    const bp = s.filter('bandpass', f * lift, q, fg);
    const goal = (fb[k]?.[0] ?? f) * (k === 0 ? Math.max(1, (n.freq * 1.15) / (fb[0]?.[0] ?? f)) : 1);
    bp.frequency.linearRampToValueAtTime(goal, Math.max(n.t + 0.4, end - 0.6));
    mix.connect(bp);
  });
  for (let k = 0; k < CHOIR.singers; k++) {
    const t = n.t + Math.random() * CHOIR.stagger;
    const d = (k / (CHOIR.singers - 1) - 0.5) * 2 * CHOIR.cents + (Math.random() - 0.5) * 3;
    const sg = s.gain(mix);
    sg.gain.setValueAtTime(0, n.t);
    sg.gain.linearRampToValueAtTime(1 / Math.sqrt(CHOIR.singers), t + 0.12);
    const o = s.osc('sawtooth', n.freq, t, end, sg, d, k === 0);
    s.vibrato(o.frequency, n.freq, CHOIR.vibrato * (0.7 + Math.random() * 0.6), 4.6 + Math.random() * 1.1, t, 0.35, end);
  }
  const bg = s.gain(mix);
  bg.gain.value = CHOIR.breath;
  s.noiseSrc(n.t, end, bg);
};
