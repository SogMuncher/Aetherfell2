import type { DamageKind, SoundClass, ThingDef } from '../../types';
import type { AudioEngine } from '../engine';
import { clamp, jit, rint, rnd } from './vary';

/**
 * What stuff sounds like when it is struck, dropped, broken or walked on, as one small recipe per
 * material sound class. Every tile and thing made of a material sounds the same way, and heavier
 * things sound lower and longer. A new material picks a sound class and is done.
 */
interface StrikeRecipe {
  /** Evens the classes out: how much louder than its layers alone a blow on it is. */
  gain?: number;
  /** Body thump in Hz (0 = none). */
  thud: number;
  /** Resonant partials as ratios of `ring` Hz; empty = it does not ring. */
  partials: readonly number[];
  ring: number;
  /** Seconds the ring lasts. */
  ringDecay: number;
  /** The noisy part of the strike. */
  noise: { type: BiquadFilterType; freq: number; q: number; to?: number };
  /** Little bits rattling loose (splinters, grit, glass). */
  debris: number;
  debrisBand: [number, number];
  /** Underfoot: how long and how soft a step is; `grit` = tiny crunches per step (snow, sand, gravel, grass). */
  step: { dur: number; attack: number; level: number; grit: number };
}

const RECIPES: Readonly<Record<SoundClass, StrikeRecipe>> = {
  soft: { gain: 1.35, thud: 90, partials: [], ring: 0, ringDecay: 0, noise: { type: 'bandpass', freq: 1100, q: 0.7 }, debris: 0, debrisBand: [800, 1500], step: { dur: 0.1, attack: 0.01, level: 1.4, grit: 3 } },
  wood: { thud: 160, partials: [1, 2.3], ring: 380, ringDecay: 0.12, noise: { type: 'bandpass', freq: 900, q: 2 }, debris: 3, debrisBand: [600, 1800], step: { dur: 0.07, attack: 0.003, level: 2, grit: 0 } },
  stone: { thud: 110, partials: [1, 3.1], ring: 1300, ringDecay: 0.05, noise: { type: 'highpass', freq: 1900, q: 0.8 }, debris: 4, debrisBand: [1500, 4000], step: { dur: 0.05, attack: 0.002, level: 2.1, grit: 1 } },
  metal: { thud: 140, partials: [1, 2.76, 5.4, 8.9], ring: 620, ringDecay: 0.9, noise: { type: 'highpass', freq: 3000, q: 0.8 }, debris: 1, debrisBand: [2500, 5000], step: { dur: 0.05, attack: 0.002, level: 2, grit: 0 } },
  flesh: { gain: 1.7, thud: 80, partials: [], ring: 0, ringDecay: 0, noise: { type: 'lowpass', freq: 500, q: 0.7 }, debris: 0, debrisBand: [500, 900], step: { dur: 0.09, attack: 0.01, level: 0.9, grit: 0 } },
  water: { gain: 1.35, thud: 70, partials: [], ring: 0, ringDecay: 0, noise: { type: 'bandpass', freq: 900, q: 1.2, to: 300 }, debris: 4, debrisBand: [600, 1400], step: { dur: 0.18, attack: 0.01, level: 1.3, grit: 0 } },
  glass: { thud: 0, partials: [1, 2.4, 4.2, 6.8], ring: 2200, ringDecay: 0.25, noise: { type: 'highpass', freq: 4000, q: 1 }, debris: 6, debrisBand: [2500, 5500], step: { dur: 0.04, attack: 0.002, level: 1.8, grit: 2 } },
  snow: { gain: 1.4, thud: 60, partials: [], ring: 0, ringDecay: 0, noise: { type: 'bandpass', freq: 1700, q: 0.6 }, debris: 0, debrisBand: [1200, 2200], step: { dur: 0.16, attack: 0.03, level: 1, grit: 6 } },
  ice: { thud: 120, partials: [1, 2.9], ring: 1100, ringDecay: 0.08, noise: { type: 'highpass', freq: 3600, q: 1.5 }, debris: 3, debrisBand: [3000, 5000], step: { dur: 0.05, attack: 0.002, level: 1.9, grit: 1 } },
  sand: { gain: 1.3, thud: 70, partials: [], ring: 0, ringDecay: 0, noise: { type: 'bandpass', freq: 2800, q: 0.6 }, debris: 0, debrisBand: [2000, 3500], step: { dur: 0.12, attack: 0.02, level: 1, grit: 5 } },
};

function recipe(cls: string): StrikeRecipe {
  return RECIPES[cls as SoundClass] ?? RECIPES.soft;
}

/**
 * Ground that shares a sound class but not a feel underfoot, by material id: grass swishes, peat squelches, ash crunches.
 * Only the step changes (a blow to the ground still sounds like its class); `wet` is how soaked it always is.
 */
const UNDERFOOT: Readonly<Record<string, { like: SoundClass; noise?: StrikeRecipe['noise']; step?: Partial<StrikeRecipe['step']>; wet?: number }>> = {
  grass: { like: 'soft', noise: { type: 'bandpass', freq: 1900, q: 0.5 }, step: { dur: 0.13, attack: 0.02, level: 0.85, grit: 4 } },
  peat: { like: 'soft', noise: { type: 'lowpass', freq: 650, q: 0.7, to: 300 }, step: { dur: 0.16, attack: 0.02, level: 0.75, grit: 0 }, wet: 0.6 },
  ash: { like: 'soft', noise: { type: 'bandpass', freq: 1400, q: 0.6 }, step: { dur: 0.1, grit: 4 } },
};

/** What to walk on: the ground's own material when it has a feel of its own, else its sound class. */
export function underfoot(surface: string, material: string | undefined): string {
  const u = material ? UNDERFOOT[material] : undefined;
  return u && u.like === surface ? material ?? surface : surface;
}

function stepRecipe(ground: string): { r: StrikeRecipe; wet: number } {
  const u = UNDERFOOT[ground];
  if (!u) return { r: recipe(ground), wet: 0 };
  const base = RECIPES[u.like];
  return { r: { ...base, noise: u.noise ?? base.noise, step: { ...base.step, ...u.step } }, wet: u.wet ?? 0 };
}

/** Heavier things sound lower: 40 kg is ×1, a 300 kg campfire stone ×0.6, a 2 kg torch ×1.9. */
function massPitch(mass: number): number {
  return clamp(Math.pow(Math.max(0.2, mass) / 40, -0.22), 0.55, 2);
}

export interface StrikeOpts {
  /** 0..1 how hard. */
  strength: number;
  mass: number;
  /** What did the striking, if anything: edges ring and swish, points click, clubs thump. */
  weapon?: DamageKind;
  /** Breaking apart: lots more debris. */
  breaks?: boolean;
}

export function strike(e: AudioEngine, out: AudioNode, t: number, cls: string, o: StrikeOpts): void {
  const r = recipe(cls);
  const s = clamp(o.strength, 0.05, 1);
  const mp = massPitch(o.mass) * jit(1, 0.07);
  const L = (0.06 + s * 0.24) * (r.gain ?? 1);
  // A coin or a buckle has little to ring with: its ring is short and thin beside a blade's.
  const small = clamp(Math.pow(o.mass / 4, 0.35), 0.3, 1);
  // The mass of the thing: a dull noise thump with only a quick drop in pitch (a long glide sounds like a toy).
  if (r.thud > 0) {
    e.burst(out, t, 0.07 + s * 0.1, L * 0.8, 'lowpass', r.thud * mp * 3, { q: 0.8, to: r.thud * mp * 1.5 });
    e.tone(out, 'sine', r.thud * mp, t, 0.05 + s * 0.08, L * 0.4, { from: r.thud * mp * 1.25, glide: 0.012 });
  }
  e.burst(out, t, 0.04 + s * 0.1, L, r.noise.type, r.noise.freq * mp * jit(1, 0.1), { q: r.noise.q, to: r.noise.to, attack: 0.001 });
  if (r.partials.length) {
    // Inharmonic modes; soft blows barely wake the high ones, and long-ringing stuff beats against a twin.
    const base = r.ring * mp * jit(1, 0.05);
    for (const m of r.partials) {
      const f = base * m * jit(1, 0.02);
      if (f > 16000) continue;
      const decay = (r.ringDecay * small * (0.6 + s * 0.6) * jit(1, 0.15)) / Math.sqrt(m) + 0.03;
      const lv = ((L * 0.35 * small) / m) * (m > 2 ? s : 1);
      e.tone(out, 'sine', f, t, decay, lv, { attack: 0.001 });
      if (r.ringDecay > 0.5) e.tone(out, 'sine', f * rnd(1.002, 1.006), t, decay * 0.8, lv * 0.5, { attack: 0.001 });
    }
  }
  if (o.weapon === 'cut') e.burst(out, t, 0.08, L * 0.4, 'highpass', rnd(3500, 5000), { to: 7000 });
  else if (o.weapon === 'pierce') e.burst(out, t, 0.025, L * 0.5, 'bandpass', rnd(2200, 3200), { q: 4 });
  else if (o.weapon === 'blunt') e.burst(out, t, 0.12, L * 0.6, 'lowpass', 180 * mp, { q: 1.2, to: 90 * mp });
  const bits = r.debris === 0 ? 0 : o.breaks ? rint(r.debris * 2, r.debris * 3) : s > 0.5 ? rint(0, r.debris) : 0;
  const tinkles = r.partials.length > 0 && r.ringDecay > 0.1;
  for (let i = 0; i < bits; i++) {
    // Each piece lands, then bounces a time or two, each bounce quicker and quieter.
    let tt = t + rnd(0.01, o.breaks ? 0.35 : 0.15);
    let gap = rnd(0.05, 0.14);
    let lv = L * rnd(0.2, 0.45);
    const f = rnd(r.debrisBand[0], r.debrisBand[1]);
    for (let b = o.breaks ? rint(1, 3) : 1; b > 0; b--) {
      if (tinkles) e.tone(out, 'sine', f * jit(1, 0.03), tt, rnd(0.03, 0.09), lv * 0.3, { attack: 0.001 });
      e.burst(out, tt, rnd(0.01, 0.04), lv, 'bandpass', f * jit(1, 0.1), { q: rnd(2, 5), attack: 0.001 });
      tt += gap;
      gap *= 0.6;
      lv *= 0.5;
    }
  }
  if (o.breaks) e.burst(out, t, 0.3, L * 0.6, 'lowpass', 300 * mp);
}

export interface StepOpts {
  level: number;
  mass: number;
  /** 0..1 how wet the ground is: soft ground squelches, hard ground slaps. */
  wet: number;
  /** Alternates for left and right feet. */
  foot: 0 | 1;
  /** Speed against the walker's own walking speed: 1 walks, ~1.7 sprints, ~0.5 creeps behind a raised guard. */
  pace?: number;
  /** What it walks on (ThingDef.tread); none = a foot or a boot. */
  tread?: ThingDef['tread'];
}

/** What a foot of each kind does to a step: how loud it is, how slowly it is laid down, and the hard clop of horn on hard ground (its dull thump on soft). */
const TREADS: Readonly<Record<NonNullable<ThingDef['tread']> | 'foot', { level: number; ease: number; clop: number }>> = {
  foot: { level: 1, ease: 1, clop: 0 },
  paw: { level: 0.5, ease: 2.5, clop: 0 },
  hoof: { level: 0.9, ease: 0.6, clop: 0.9 },
};

/** How pace changes a step: louder by pace^`loud`, brighter and snappier by `bright` per unit of pace, within `range`. */
const PACE = { loud: 0.7, bright: 0.18, range: [0.4, 1.8] as const };

/** One footstep on a sound class or an `UNDERFOOT` material, by something of this weight: heel, then the roll onto the ball of the foot. */
export function step(e: AudioEngine, out: AudioNode, t: number, cls: string, o: StepOpts): void {
  const { r, wet: soaked } = stepRecipe(cls);
  const wet = Math.max(o.wet, soaked);
  const pace = clamp(o.pace ?? 1, PACE.range[0], PACE.range[1]);
  const lift = 1 + (pace - 1) * PACE.bright;
  const mp = massPitch(o.mass) * (o.foot ? 1.03 : 0.97) * jit(1, 0.05) * lift;
  const tread = TREADS[o.tread ?? 'foot'];
  const v = o.level * tread.level * r.step.level * clamp(Math.sqrt(o.mass / 70), 0.15, 1.6) * Math.pow(pace, PACE.loud) * jit(1, 0.12);
  const dur = r.step.dur * jit(1, 0.15) / Math.sqrt(mp) / lift;
  const type = r.noise.type === 'highpass' ? 'bandpass' : r.noise.type;
  const roll = rnd(0.03, 0.07) * clamp(Math.sqrt(o.mass / 70), 0.4, 1.3);
  for (const [at, lv] of [[0, 1], [roll, rnd(0.35, 0.6)]] as const) {
    e.burst(out, t + at, dur, v * lv, type, r.noise.freq * mp * jit(1, 0.12), { q: r.noise.q, to: r.noise.to, attack: r.step.attack * tread.ease });
    if (r.thud > 0) e.burst(out, t + at, dur * 0.9, v * lv * 0.5, 'lowpass', r.thud * mp * 2.2, { q: 0.8 });
  }
  if (tread.clop > 0) {
    const hard = r.partials.length > 0;
    if (hard) e.tone(out, 'sine', jit(760, 0.08) * mp, t, 0.045, v * tread.clop * 0.5, { attack: 0.001, to: 560 * mp });
    e.burst(out, t, hard ? 0.03 : 0.08, v * tread.clop, hard ? 'bandpass' : 'lowpass', (hard ? 1250 : 190) * mp, { q: hard ? 3 : 1, attack: 0.001 });
  }
  // Only stuff that really rings (boards, metal, glass) sounds hollow underfoot.
  if (r.ringDecay >= 0.1 && Math.random() < 0.6) e.tone(out, 'sine', r.ring * mp * jit(1, 0.06), t, Math.min(0.08, r.ringDecay), v * 0.12, { attack: 0.001 });
  for (let i = r.step.grit; i > 0; i--) {
    if (Math.random() < 0.3) continue;
    e.burst(out, t + rnd(0, dur + roll), rnd(0.006, 0.016), v * rnd(0.2, 0.45), 'bandpass', r.noise.freq * rnd(0.7, 1.7), { q: rnd(2, 4), attack: 0.001 });
  }
  if (cls === 'water') {
    for (let i = rint(0, 2); i > 0; i--) {
      const f = rnd(600, 1300);
      e.tone(out, 'sine', f, t + rnd(0.03, 0.15), 0.05, v * 0.2, { to: f * 1.6 });
    }
  } else if (wet > 0.3) {
    // Rain-soaked ground: a wet slap or squelch on top of the dry step.
    e.burst(out, t + 0.01, dur * 1.3, v * wet * 0.9, 'bandpass', rnd(600, 900), { q: 1.4, to: 300 });
  }
}

export interface SwingOpts {
  /** Metres of reach: longer weapons swish longer. */
  reach: number;
  /** Weapon speed multiplier: heavy weapons are slow and deep. */
  speed: number;
  level: number;
}

/** The whoosh of a blow through the air: pitch climbs as it comes at the ear and falls as it passes; heavy weapons push a low rush of air. */
export function swing(e: AudioEngine, out: AudioNode, t: number, o: SwingOpts): void {
  const dur = clamp((0.1 + o.reach * 0.07) / Math.max(0.4, o.speed), 0.1, 0.45) * jit(1, 0.12);
  const f = 400 * clamp(o.speed, 0.5, 1.6) * jit(1, 0.12);
  const peak = f * rnd(2.5, 3.5);
  const q = rnd(1.2, 2.2);
  const lv = o.level * jit(1, 0.1);
  e.burst(out, t, dur * 0.6, lv, 'bandpass', f, { q, to: peak, attack: dur * 0.5 });
  e.burst(out, t + dur * 0.5, dur * 0.6, lv * 0.75, 'bandpass', peak, { q, to: f * 0.8, attack: 0.01 });
  if (o.speed < 1) e.burst(out, t, dur, lv * 0.6 * (1.2 - o.speed), 'lowpass', jit(280, 0.15), { attack: dur * 0.4 });
}

/** Its resonances let little of the buzz through: this brings a creak up beside the knock that goes with it. */
const CREAK = 2.2;

/** A stick-slip creak (hinge, lid, strained wood or rope): a buzz of slips whose rate wanders, through the wood's own ring. */
export function creak(e: AudioEngine, out: AudioNode, t: number, dur: number, level: number, rate = jit(60, 0.3), rise = rnd(0.7, 1.5), wood = 1100): void {
  const body = jit(wood, 0.12);
  level *= CREAK;
  const opts = { to: rate * rise, vibrato: rnd(0.08, 0.15), vibratoRate: rnd(2.5, 6), tremolo: rnd(0.4, 0.7), tremoloRate: rnd(6, 13), attack: dur * 0.15 };
  e.tone(out, 'sawtooth', rate, t, dur, level, { ...opts, band: { freq: body, q: 7, to: body * jit(1, 0.15) } });
  e.tone(out, 'sawtooth', rate * 1.01, t, dur, level * 0.5, { ...opts, band: { freq: body * 2.3, q: 9 } });
}

/** A bowstring let go: its slap on the stave and short low thrum, and with a shaft away its hiss (`power` 0..1 how far it was drawn). */
export function twang(e: AudioEngine, out: AudioNode, t: number, power: number, flew: boolean, level: number): void {
  const f = jit(92, 0.12) * (1 + power * 0.35);
  e.tone(out, 'triangle', f * 1.7, t, 0.2 + power * 0.08, level * (0.5 + power * 0.5), { to: f, tremolo: 0.55, tremoloRate: rnd(26, 38), attack: 0.003 });
  e.burst(out, t, 0.05, level * (0.6 + power * 0.6), 'bandpass', jit(1400, 0.2), { q: 1.4, to: 600, attack: 0.002 });
  e.burst(out, t, 0.08, level * 0.45, 'lowpass', jit(260, 0.15), { attack: 0.003 });
  if (flew) e.burst(out, t + 0.02, 0.16, level * (0.25 + power * 0.35), 'bandpass', jit(2600, 0.15), { q: 3, to: 1300, attack: 0.03 });
}

/** A shaft gone in and left standing: the bite of its point (as `strike` gives it), then the shaft quivering. */
export function quiver(e: AudioEngine, out: AudioNode, t: number, level: number): void {
  e.tone(out, 'triangle', jit(68, 0.2), t + 0.01, jit(0.32, 0.2), level, { tremolo: 0.85, tremoloRate: rnd(17, 26), attack: 0.004 });
}
