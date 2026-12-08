// Wild calls for the voice gestures chirp (songbirds), caw (crows), bark (foxes), squeal (hares), and wingbeats for anything that flies
import type { AudioEngine } from '../engine';
import { clamp, jit, rint, rnd } from './vary';
import type { Utterance, VoiceProfile } from './voices';

type Out = AudioNode;

/** One song note: a quick frequency sweep with a touch of breath, the way small birds sing. */
function note(e: AudioEngine, out: Out, t: number, f: number, dur: number, lv: number, bend: number): void {
  e.tone(out, 'sine', f * bend, t, dur, lv, { from: f, glide: dur * 0.7, attack: Math.min(0.006, dur * 0.2) });
  e.tone(out, 'sine', f * bend * 2.02, t, dur * 0.8, lv * 0.12, { from: f * 2.02, glide: dur * 0.6, attack: 0.004 });
}

/** A songbird: phrases of sweeping notes, now and then rolled into a trill; alarm ticks when frightened. */
function chirp(e: AudioEngine, out: Out, t: number, v: VoiceProfile, what: Utterance, lv: number): void {
  const p = jit(v.pitch, 0.06);
  if (what === 'call') {
    let tt = t;
    const notes = rint(3, 8);
    for (let i = 0; i < notes; i++) {
      const f = p * rnd(0.8, 1.3) * (1 + (i / notes) * rnd(-0.2, 0.15));
      const dur = rnd(0.03, 0.08);
      note(e, out, tt, f, dur, lv * 0.05 * rnd(0.6, 1), rnd(0.65, 1.45));
      tt += dur + rnd(0.03, 0.09);
    }
    if (Math.random() < 0.5) {
      const f = p * rnd(0.7, 1.1);
      for (let i = rint(5, 12); i > 0; i--) {
        note(e, out, tt, f * jit(1, 0.02), 0.025, lv * 0.035, rnd(0.7, 0.8));
        tt += rnd(0.04, 0.06);
      }
    }
    return;
  }
  if (what === 'death') {
    note(e, out, t, p * 1.1, 0.12, lv * 0.04, 0.6);
    return;
  }
  // Alarm: hard 'tsik' ticks, quick and repeated.
  for (let i = rint(2, 4); i > 0; i--) {
    const tt = t + i * rnd(0.06, 0.1);
    e.tone(out, 'sine', p * 1.3, tt, 0.02, lv * 0.05, { from: p * 1.9, glide: 0.012, attack: 0.002 });
    e.burst(out, tt, 0.012, lv * 0.02, 'highpass', 5000, { q: 1 });
  }
}

/** A crow: harsh nasal caws, rough from fast flutter in the throat, a breathy edge on each. */
function caw(e: AudioEngine, out: Out, t: number, v: VoiceProfile, what: Utterance, lv: number, rough: number): void {
  const p = jit(v.pitch, 0.06);
  const count = what === 'call' ? rint(2, 4) : what === 'death' ? 1 : rint(1, 3);
  let tt = t;
  for (let i = 0; i < count; i++) {
    const f = (what === 'hurt' ? p * rnd(1.2, 1.4) : p) * (i === count - 1 ? rnd(0.88, 0.95) : 1);
    const dur = jit(what === 'death' ? v.length * 1.8 : v.length, 0.15);
    const opts = { from: f * 0.92, glide: dur * 0.2, to: f * (what === 'death' ? 0.6 : rnd(0.78, 0.88)), tremolo: 0.45 + rough * 0.4, tremoloRate: rnd(55, 85), band: { freq: v.mouth, q: 3, to: v.mouth * 0.85 }, attack: 0.02 };
    e.tone(out, 'sawtooth', f, tt, dur, lv * 0.06, opts);
    e.tone(out, 'square', f * 1.01, tt, dur * 0.9, lv * 0.02, { ...opts, band: { freq: v.mouth * 1.7, q: 4 } });
    e.burst(out, tt, dur, lv * 0.05 * v.breath, 'bandpass', v.mouth * 1.4, { q: 2, attack: 0.02 });
    tt += dur + rnd(0.15, 0.4);
  }
}

/** A fox: short hoarse barks ('wow'), now and then the long eerie scream; a thin yelp when hurt. */
function bark(e: AudioEngine, out: Out, t: number, v: VoiceProfile, what: Utterance, lv: number, rough: number): void {
  const p = jit(v.pitch, 0.06);
  if (what === 'call' && Math.random() < 0.35) {
    const dur = jit(0.8, 0.25);
    e.tone(out, 'sawtooth', p * 1.5, t, dur, lv * 0.05, { from: p * 1.1, glide: dur * 0.2, to: p * 1.05, vibrato: 0.03, vibratoRate: rnd(9, 13), tremolo: 0.4 + rough * 0.3, tremoloRate: rnd(45, 70), band: { freq: v.mouth * 1.3, q: 2.5 }, attack: 0.05, hold: 0.5 });
    e.burst(out, t, dur, lv * 0.04 * v.breath, 'bandpass', v.mouth * 1.6, { q: 1.5, attack: 0.05 });
    return;
  }
  const count = what === 'call' ? rint(2, 4) : 1;
  for (let i = 0; i < count; i++) {
    const tt = t + i * rnd(0.45, 0.8);
    const f = what === 'hurt' ? p * rnd(1.5, 1.8) : p;
    const dur = jit(what === 'death' ? 0.6 : what === 'hurt' ? 0.18 : v.length, 0.15);
    e.tone(out, 'sawtooth', f, tt, dur, lv * 0.06, { from: f * 0.75, glide: dur * 0.3, to: f * (what === 'death' ? 0.5 : 0.7), tremolo: 0.3 + rough * 0.5, tremoloRate: rnd(40, 70), band: { freq: v.mouth, q: 2.2, to: v.mouth * 0.7 }, attack: 0.012 });
    e.burst(out, tt, dur * 0.8, lv * 0.05 * v.breath, 'bandpass', v.mouth * 1.2, { q: 1.4, attack: 0.01 });
  }
}

/** A hare: silent but for a sniff, until hurt; then a piercing, wavering scream. */
function squeal(e: AudioEngine, out: Out, t: number, v: VoiceProfile, what: Utterance, lv: number): void {
  const p = jit(v.pitch, 0.08);
  if (what === 'call') {
    e.burst(out, t, 0.05, lv * 0.02, 'bandpass', jit(3500, 0.2), { q: 2 });
    return;
  }
  const dur = what === 'death' ? jit(0.9, 0.2) : jit(0.32, 0.2);
  e.tone(out, 'triangle', p, t, dur, lv * 0.06, { from: p * 0.8, glide: 0.04, to: p * (what === 'death' ? 0.55 : 0.9), vibrato: rnd(0.05, 0.08), vibratoRate: rnd(9, 14), band: { freq: v.mouth, q: 2 }, attack: 0.015 });
  e.tone(out, 'sawtooth', p * 2, t, dur * 0.7, lv * 0.012, { to: p * 1.7, band: { freq: v.mouth * 2, q: 3 } });
  e.burst(out, t, dur, lv * 0.03, 'bandpass', v.mouth * 1.5, { q: 1.5 });
}

/** True when this gesture is one of the wild calls played here. */
export function isWild(g: VoiceProfile['gesture']): boolean {
  return g === 'chirp' || g === 'caw' || g === 'bark' || g === 'squeal';
}

export function wildCall(e: AudioEngine, out: Out, t: number, v: VoiceProfile, what: Utterance, lv: number, rough: number): void {
  // Birds and hares do not snarl: a growl or a strike is an alarm instead.
  const w: Utterance = (what === 'growl' || what === 'attack') && v.gesture !== 'bark' ? 'hurt' : what;
  if (v.gesture === 'chirp') chirp(e, out, t, v, w, lv);
  else if (v.gesture === 'caw') caw(e, out, t, v, w, lv, rough);
  else if (v.gesture === 'bark') bark(e, out, t, v, w, lv, rough);
  else squeal(e, out, t, v, w, lv);
}

/**
 * Wingbeats of something that flies, by its weight: small birds whirr fast and light, big ones beat slow
 * and deep. `rise` > 0 swells the flurry (lifting off), < 0 fades it (settling).
 */
export function wings(e: AudioEngine, out: Out, t: number, mass: number, seconds: number, level: number, rise = 0): void {
  const m = Math.max(0.02, mass);
  const rate = clamp(5 * Math.pow(0.5 / m, 0.45), 2.5, 22) * jit(1, 0.08);
  const f = clamp(700 * Math.pow(0.5 / m, 0.12), 250, 1400);
  const beats = Math.max(1, Math.round(seconds * rate));
  const len = Math.min(0.12, 0.75 / rate);
  for (let i = 0; i < beats; i++) {
    const k = beats > 1 ? i / (beats - 1) : 0;
    const shape = rise > 0 ? 1 - k * 0.6 : rise < 0 ? 0.4 + k * 0.6 : 1;
    const tt = t + i / rate + rnd(-0.008, 0.008);
    const lv = level * shape * jit(1, 0.2);
    e.burst(out, tt, len, lv, 'bandpass', f * jit(1, 0.15), { q: 0.9, to: f * 0.6, attack: len * 0.35 });
    if (m > 0.2) e.burst(out, tt, len * 1.2, lv * 0.6, 'lowpass', 220 * jit(1, 0.1), { attack: len * 0.3 });
  }
}
