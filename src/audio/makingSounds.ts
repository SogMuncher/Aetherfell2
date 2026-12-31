// Making a traveller, heard: what each thing on the road gives back, the traveller's own steps, clothes and voice, and the night about them (fire, wind, crickets, owl, first birds)
import type { Entity, HandAct, ItemId, RoadHeard } from '../types';
import { CONTENT, bodyOf, itemDef, weaponStats, thingDef } from '../content';
import type { AudioEngine } from './engine';
import type { GameAudio } from './gameAudio';
import { paper, pen } from './handSounds';
import { clink } from './poseSounds';
import { cry, jit, leather, moodCry, type PersonVoice, rnd, rustle, step, strike, swing } from './sfx';

/** How loud a voice so near is, how loud the feet are, and how far before you they stand (m): their voice and leather cross that air like anyone's. */
const NEAR = { voice: 0.8, step: 0.12, away: 2 };

/** The mouth of whoever is being made. */
function voiced(e: AudioEngine, out: AudioNode, t: number, act: HandAct, pv: PersonVoice): void {
  if (act === 'heave') cry(e, out, t, pv, 'effort', NEAR.voice);
  else if (act === 'awe') cry(e, out, t, pv, 'gasp', NEAR.voice);
  else if (act === 'laugh') cry(e, out, t, pv, 'laugh', NEAR.voice);
  else if (act === 'breath') moodCry(e, out, t, pv, 'brace', NEAR.voice, 0, 0.3);
  else moodCry(e, out, t, pv, 'wary', NEAR.voice);
}

export function made(e: AudioEngine, act: HandAct, item?: ItemId, who?: Entity, pv?: PersonVoice | null): void {
  const out = e.sfx;
  const t = e.now;
  const there = (): AudioNode => e.spatial(0, 0, NEAR.away) ?? out;
  switch (act) {
    case 'hm':
    case 'heave':
    case 'breath':
    case 'awe':
    case 'laugh':
      return pv ? voiced(e, there(), t + 0.05, act, pv) : undefined;
    case 'pen':
      return pen(e, out, t);
    case 'step': {
      // Their own weight on trodden earth, and whatever they have on shifting with it.
      const mass = who ? bodyOf(CONTENT, 0, who).mass : 70;
      step(e, out, t, { cls: 'soft', names: ['road'] }, { level: NEAR.step, mass, wet: 0, foot: Math.random() < 0.5 ? 0 : 1, pace: 1.1 });
      clink(e, out, t, who, 1);
      return rustle(e, out, t + 0.03, 0.018, 0.14);
    }
    case 'touch':
      // A fingertip finding something: hardly there.
      return e.burst(out, t, jit(0.022, 0.2), 0.05, 'bandpass', jit(1900, 0.12), { q: 2.2, attack: 0.002 });
    case 'notch':
      strike(e, out, t, 'wood', { strength: 0.09, mass: 0.4 });
      return e.burst(out, t, 0.014, 0.09, 'bandpass', jit(2300, 0.1), { q: 3, attack: 0.001 });
    case 'strap':
      e.burst(out, t, 0.05, 0.05, 'bandpass', jit(900, 0.2), { q: 1.2, to: 1300, attack: 0.012 });
      return leather(e, there(), t, 0.03);
    case 'turn':
      return rustle(e, out, t, 0.05, 0.16);
    case 'worn':
      // Settled on the body: a tug, and straps taking the weight.
      rustle(e, out, t, 0.08, 0.2);
      leather(e, there(), t + 0.06, 0.05);
      return clink(e, out, t + 0.04, who, 1.2);
    case 'cloth':
      e.burst(out, t, jit(0.16, 0.2), 0.12, 'bandpass', jit(900, 0.2), { q: 0.7, to: 2200, attack: 0.05 });
      return e.burst(out, t + 0.11, 0.07, 0.08, 'bandpass', jit(1500, 0.2), { q: 0.9, to: 700, attack: 0.01 });
    case 'hat':
      // Felt set down on hair, and pulled straight.
      e.burst(out, t, 0.06, 0.16, 'lowpass', jit(520, 0.12), { q: 0.8, attack: 0.006 });
      return rustle(e, out, t + 0.09, 0.05, 0.1);
    case 'cape':
      // Swung round the shoulders: a wide breath of air, the snap at its hem, then it falls.
      e.burst(out, t, 0.3, 0.17, 'bandpass', jit(420, 0.12), { q: 0.8, to: 1500, attack: 0.16 });
      e.burst(out, t + 0.27, 0.05, 0.16, 'bandpass', jit(1800, 0.15), { q: 0.9, to: 700, attack: 0.002 });
      return rustle(e, out, t + 0.34, 0.07, 0.26);
    case 'hair':
      // Shears, twice, and a hand drawn through.
      for (const at of [0, 0.13]) {
        e.burst(out, t + at, 0.035, 0.07, 'highpass', jit(5200, 0.1), { q: 1.4, attack: 0.012 });
        e.burst(out, t + at + 0.04, 0.012, 0.09, 'bandpass', jit(3600, 0.1), { q: 5, attack: 0.001 });
      }
      return e.burst(out, t + 0.24, 0.16, 0.05, 'bandpass', jit(2400, 0.15), { q: 0.7, to: 1500, attack: 0.05 });
    case 'swing': {
      const w = item && who ? weaponStats(CONTENT, thingDef(CONTENT, who.def), item) : null;
      const kg = item ? (itemDef(CONTENT, item)?.weight ?? 1) : 1;
      return swing(e, out, t, { reach: w?.reach ?? 1.4, speed: 1 / Math.max(0.5, w?.speed ?? 1), level: 0.2 + Math.min(0.12, kg * 0.03), edge: w?.kind === 'cut' ? 0.8 : 0.2, lands: 0.2 + 0.25 * (w?.speed ?? 1) });
    }
    case 'dye':
      // Fingers out of the bowl, a drop through the air, the slap of it.
      e.burst(out, t, 0.05, 0.14, 'bandpass', jit(700, 0.15), { q: 3, to: 1500, attack: 0.004 });
      return e.burst(out, t + 0.36, jit(0.12, 0.2), 0.2, 'lowpass', jit(1300, 0.15), { q: 1.2, to: 300, attack: 0.002 });
    case 'wood':
      return strike(e, out, t, 'wood', { strength: 0.3, mass: 3 });
    case 'buckle':
      strike(e, out, t + 0.07, 'metal', { strength: 0.14, mass: 0.12 });
      return e.burst(out, t, 0.09, 0.1, 'bandpass', jit(800, 0.2), { q: 1.2, to: 1300, attack: 0.02 });
    case 'stone':
      // The stone wakes: a knock deep in it, it tears free of the earth, and a low note opens out as it hangs there.
      strike(e, out, t, 'stone', { strength: 0.4, mass: 60 });
      e.burst(out, t + 0.05, jit(0.5, 0.2), 0.16, 'lowpass', 150, { q: 3, to: 420, attack: 0.18 });
      for (const [k, lv] of [[1, 0.09], [1.5, 0.05], [2.01, 0.035]] as const) e.tone(out, 'sine', 98 * k, t + 0.12, 1.5, lv, { attack: 0.35, tremolo: 0.3, tremoloRate: 4.5 });
      return e.burst(out, t + 0.12, jit(0.35, 0.2), 0.05, 'highpass', 2800, { q: 0.6, attack: 0.05 });
    case 'sleep':
      // Let go, it drops back into its own hole.
      e.tone(out, 'sine', 98, t, 0.4, 0.06, { to: 55, attack: 0.02 });
      strike(e, out, t + 0.16, 'stone', { strength: 0.5, mass: 90 });
      return e.burst(out, t + 0.17, 0.22, 0.24, 'lowpass', 170, { q: 0.9, to: 70, attack: 0.004 });
    case 'dice':
      for (let i = 0; i < 5; i++) strike(e, out, t + i * 0.075 + rnd(0, 0.04), 'bone', { strength: 0.26 - i * 0.03, mass: 0.05 });
      return;
    case 'slab':
      // Off to the next: a hand slapped on wood, the pack hitched up.
      strike(e, out, t, 'wood', { strength: 0.2, mass: 1.4 });
      return rustle(e, out, t + 0.05, 0.07, 0.2);
    case 'unroll':
      paper(e, out, t, 1.3);
      return e.burst(out, t + 0.02, 0.3, 0.07, 'bandpass', 1400, { q: 0.7, to: 3400, attack: 0.12 });
    case 'fold':
      return paper(e, out, t, 1);
    case 'wax':
      // Wax runs down off the stick in thick drops, then the seal goes into it.
      for (let i = 0; i < 4; i++) e.burst(out, t + i * 0.09 + rnd(0, 0.03), 0.05, 0.13, 'lowpass', jit(420, 0.2), { q: 3.5, to: 210, attack: 0.008 });
      e.burst(out, t + 0.5, 0.12, 0.26, 'lowpass', 380, { q: 1, to: 120, attack: 0.015 });
      return e.burst(out, t + 0.66, 0.06, 0.09, 'bandpass', 950, { q: 2.5, to: 1700, attack: 0.02 });
    case 'seal':
      // The letter folded and put away, and a hand clapped over it.
      paper(e, out, t, 1.2);
      paper(e, out, t + 0.16, 0.9);
      e.burst(out, t + 0.36, 0.1, 0.24, 'lowpass', 420, { q: 1, to: 140, attack: 0.012 });
      return strike(e, out, t + 0.37, 'soft', { strength: 0.3, mass: 4 });
  }
}

const NIGHT = { roar: 0.05, hiss: 0.012, wind: 0.02, crackle: 7, cricket: 1.1, owl: 11, bird: 0.7 };

/** The road's own air: it lives as long as the screen does. */
export class RoadSounds {
  private beds: { roar: ReturnType<AudioEngine['layer']>; hiss: ReturnType<AudioEngine['layer']>; wind: ReturnType<AudioEngine['layer']> } | null = null;
  private last = 0;
  private wait = { cricket: 0.5, owl: 5, bird: 1 };

  follow(a: GameAudio, h: RoadHeard | null): void {
    const e = a.e;
    if (!e || (!h && !this.beds)) return;
    const t = e.now;
    this.beds ??= { roar: e.layer('lowpass', 210, 0.7, e.sfx), hiss: e.layer('bandpass', 2600, 0.6, e.sfx), wind: e.layer('bandpass', 380, 0.8, e.sfx, true) };
    const dt = Math.min(0.1, Math.max(0, t - this.last));
    this.last = t;
    const fire = h?.fire ?? 0;
    const gust = 0.6 + 0.4 * Math.sin(t * 0.5) * Math.sin(t * 0.23 + 1);
    const set = (l: ReturnType<AudioEngine['layer']>, v: number): unknown => l.gain.gain.setTargetAtTime(v, t, 0.25);
    set(this.beds.roar, NIGHT.roar * fire);
    set(this.beds.hiss, NIGHT.hiss * fire);
    set(this.beds.wind, h ? NIGHT.wind * gust : 0);
    if (!h || dt === 0) return;
    if (Math.random() < dt * NIGHT.crackle * fire) {
      const lv = rnd(0.02, 0.09) * fire;
      e.burst(e.sfx, t, rnd(0.008, 0.022), lv, 'highpass', rnd(1800, 4600), { q: 1, attack: 0.001 });
      if (Math.random() < 0.2) e.burst(e.sfx, t + 0.01, 0.05, lv * 1.4, 'bandpass', rnd(500, 900), { q: 2, attack: 0.001 });
    }
    for (const k of ['cricket', 'owl', 'bird'] as const) this.wait[k] -= dt;
    if (this.wait.cricket <= 0) {
      this.wait.cricket = jit(NIGHT.cricket, 0.4);
      const lv = 0.011 * Math.max(0, h.night * 1.3 - 0.3);
      const f = jit(4350, 0.03);
      if (lv > 0.001) for (let i = 0; i < 3; i++) e.tone(e.sfx, 'sine', f, t + i * 0.055, 0.04, lv, { attack: 0.01, tremolo: 0.8, tremoloRate: 70 });
    }
    if (this.wait.owl <= 0) {
      this.wait.owl = jit(NIGHT.owl, 0.5);
      if (h.night > 0.45) for (const [at, dur] of [[0, 0.22], [0.42, 0.14], [0.6, 0.5]] as const) e.tone(e.sfx, 'sine', jit(345, 0.01), t + at, dur, 0.018 * h.night, { to: 325, attack: 0.05, vibrato: 0.01, vibratoRate: 6 });
    }
    if (this.wait.bird <= 0) {
      this.wait.bird = jit(NIGHT.bird, 0.7);
      const lv = 0.03 * Math.max(0, 0.35 - h.night);
      const f = rnd(2300, 3900);
      if (lv > 0.001) for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++) e.tone(e.sfx, 'sine', f * rnd(0.9, 1.15), t + i * 0.1, 0.07, lv, { to: f * rnd(0.8, 1.3), attack: 0.012 });
    }
  }
}
