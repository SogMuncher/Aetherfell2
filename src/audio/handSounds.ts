// What your own hands do in the windows, heard close and quiet by you alone: goods laid down by what they are made of, a bag's buckle, paper unfolding, a pen
import type { HandAct, ItemId } from '../types';
import { CONTENT, itemDef } from '../content';
import type { AudioEngine } from './engine';
import { jit, rnd, strike } from './sfx';
import { asItem } from './struck';


const LAY = { level: 0.16, heavy: 6 };

export function coins(e: AudioEngine, out: AudioNode, t: number, count: number): void {
  for (let i = Math.min(6, Math.max(2, count)); i > 0; i--) strike(e, out, t + rnd(0, 0.12), { cls: 'metal', names: ['coin'], own: Math.floor(rnd(0, 40)) }, { strength: rnd(0.08, 0.2), mass: rnd(0.09, 0.16) });
}

export function paper(e: AudioEngine, out: AudioNode, t: number, level = 1): void {
  let tt = t;
  for (let i = 0; i < 3; i++) {
    e.burst(out, tt, jit(0.09, 0.4), 0.08 * level * rnd(0.6, 1), 'highpass', rnd(2600, 4200), { q: 0.7, attack: 0.015 });
    e.burst(out, tt + 0.01, 0.05, 0.06 * level, 'bandpass', rnd(900, 1500), { q: 1.2, attack: 0.008 });
    tt += rnd(0.05, 0.12);
  }
}

/** A line written: short strokes of a nib on rough paper. */
export function pen(e: AudioEngine, out: AudioNode, t: number): void {
  let tt = t;
  for (let i = 0, n = 5 + Math.floor(Math.random() * 4); i < n; i++) {
    const len = rnd(0.03, 0.09);
    e.burst(out, tt, len, rnd(0.05, 0.1), 'bandpass', rnd(3200, 5200), { q: 1.8, to: rnd(2600, 5600), attack: 0.008 });
    tt += len + rnd(0.015, 0.08);
  }
}

export function lay(e: AudioEngine, out: AudioNode, t: number, id: ItemId, k = 1): void {
  const it = itemDef(CONTENT, id);
  if (!it) return;
  if (it.category === 'currency') return coins(e, out, t, 3);
  if (it.writes) return paper(e, out, t);
  const w = it.weight ?? 1;
  strike(e, out, t, asItem(id), { strength: LAY.level * k * (1 + Math.min(1, w / LAY.heavy)), mass: Math.max(0.3, w * 4) });
}

export function handled(e: AudioEngine, act: HandAct, item?: ItemId): void {
  const t = e.now;
  if (act === 'press') {
    // A fingertip on a wooden peg: it gives and comes back.
    e.burst(e.sfx, t, jit(0.035, 0.2), 0.34, 'bandpass', jit(1500, 0.14), { q: 2.5, attack: 0.001 });
    e.burst(e.sfx, t + jit(0.055, 0.25), 0.03, jit(0.18, 0.3), 'bandpass', jit(1100, 0.14), { q: 2.5, attack: 0.001 });
  } else if (act === 'paper') paper(e, e.sfx, t);
  else if (act === 'lay') {
    if (item) lay(e, e.sfx, t, item);
  } else if (act === 'take') {
    // Fingers in among leather and cloth, and the thing knocking softly on its way out.
    e.burst(e.sfx, t, jit(0.09, 0.3), 0.07, 'bandpass', jit(900, 0.25), { q: 0.8, to: 1500, attack: 0.02 });
    if (item) lay(e, e.sfx, t + 0.04, item, 0.45);
  } else if (act !== 'bag') made(e, act, t);
  else {
    // The buckle's tongue, then the flap dragging over what is under it.
    strike(e, e.sfx, t, 'metal', { strength: 0.1, mass: 0.15 });
    e.burst(e.sfx, t + jit(0.06, 0.2), jit(0.22, 0.2), 0.05, 'bandpass', jit(1100, 0.2), { q: 0.8, to: 700, attack: 0.05 });
  }
}

/** Making a traveller: what each thing on the road gives back when it is chosen. */
function made(e: AudioEngine, act: HandAct, t: number): void {
  const out = e.sfx;
  switch (act) {
    case 'pen':
      return pen(e, out, t);
    case 'step':
      // A boot on trodden earth: the heel, then grit under the sole.
      e.burst(out, t, jit(0.07, 0.2), 0.16, 'lowpass', jit(210, 0.2), { q: 0.9, attack: 0.004 });
      return e.burst(out, t + 0.03, jit(0.08, 0.3), 0.05, 'bandpass', jit(2100, 0.25), { q: 0.8, attack: 0.01 });
    case 'cloth':
      e.burst(out, t, jit(0.16, 0.2), 0.12, 'bandpass', jit(900, 0.2), { q: 0.7, to: 2200, attack: 0.05 });
      return e.burst(out, t + 0.11, 0.07, 0.08, 'bandpass', jit(1500, 0.2), { q: 0.9, to: 700, attack: 0.01 });
    case 'swing':
      return e.burst(out, t + 0.3, jit(0.17, 0.15), 0.2, 'bandpass', jit(700, 0.15), { q: 1.4, to: 1900, attack: 0.07 });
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
      // The stone wakes: a knock deep in it, then grit running down.
      strike(e, out, t, 'stone', { strength: 0.4, mass: 60 });
      e.burst(out, t + 0.05, jit(0.5, 0.2), 0.12, 'lowpass', 150, { q: 3, to: 420, attack: 0.18 });
      return e.burst(out, t + 0.12, jit(0.35, 0.2), 0.04, 'highpass', 2800, { q: 0.6, attack: 0.05 });
    case 'dice':
      for (let i = 0; i < 5; i++) strike(e, out, t + i * 0.075 + rnd(0, 0.04), 'bone', { strength: 0.26 - i * 0.03, mass: 0.05 });
      return;
    case 'seal':
      // Paper folded, the press coming down through the wax.
      paper(e, out, t, 1.2);
      e.burst(out, t + 0.16, 0.1, 0.24, 'lowpass', 420, { q: 1, to: 140, attack: 0.012 });
      return strike(e, out, t + 0.17, 'wood', { strength: 0.42, mass: 5 });
  }
}
