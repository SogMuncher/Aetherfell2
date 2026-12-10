// Glass harmonica (the plucked and struck voices are modelled in patchesModelled.ts).
import type { Patch } from './synth';

/** Glass harmonica: two slightly beating sines that bloom slowly. */
export const glass: Patch = (s, out, n) => {
  const g = s.gain(out);
  const end = s.adsr(g.gain, n.t, n.dur, n.vel * 0.09, Math.min(0.8, n.dur * 0.4), 0.5, 0.8, 1.5);
  s.osc('sine', n.freq, n.t, end, g);
  s.osc('sine', n.freq * 1.0035, n.t, end, g, 0, false);
  const g3 = s.gain(g);
  g3.gain.value = 0.15;
  s.osc('sine', n.freq * 3, n.t, end, g3, 0, false);
};

