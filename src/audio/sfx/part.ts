// Plays one voice of a sound given as data (AmbientPart): a tone or a noise burst, repeated and drifting as its row says
import type { AmbientPart } from '../ambientSounds';
import type { AudioEngine } from '../engine';
import { rnd } from './vary';

export function playPart(e: AudioEngine, out: AudioNode, p: AmbientPart, t0: number): void {
  const n = p.count ? Math.round(rnd(p.count[0], p.count[1])) : 1;
  let f = rnd(p.freq[0], p.freq[1]);
  let t = t0;
  for (let i = 0; i < n; i++) {
    if (p.wave) {
      e.tone(out, p.wave, f, t, p.dur, p.level, {
        from: p.from ? f * p.from : undefined,
        glide: p.glide,
        to: p.to ? f * p.to : undefined,
        vibrato: p.vibrato,
        vibratoRate: p.vibratoRate,
        tremolo: p.tremolo,
        tremoloRate: p.tremoloRate,
        band: p.band ? { freq: p.band, q: p.q ?? 2 } : undefined,
        attack: p.attack,
        hold: p.hold,
      });
    } else if (p.noise) {
      e.burst(out, t, p.dur, p.level, p.noise, f, { q: p.q, to: p.to ? f * p.to : undefined, attack: p.attack, hold: p.hold });
    }
    f *= p.drift ?? 1;
    t += (p.gap ?? 0) * rnd(0.85, 1.15);
  }
}
