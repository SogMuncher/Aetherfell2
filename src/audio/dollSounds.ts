// The paperdoll's hologram heard as it builds and goes home: breath drawn up out of the chest, corners and limbs locking with weight, runes ticking along the rim, letters pattering down, and all of it drunk back in with a thump
import type { HoloHeard } from '../types';
import type { AudioEngine } from './engine';
import type { GameAudio } from './gameAudio';
import { jit, rnd } from './sfx';

/** Letters heard at once at most, however many land in a frame. */
const PATTER = 2;

function rises(e: AudioEngine, o: AudioNode, t: number): void {
  e.tone(o, 'sine', jit(58, 0.04), t, 0.85, 0.12, { to: 128, attack: 0.12 });
  e.burst(o, t, 0.36, 0.13, 'bandpass', jit(360, 0.1), { q: 1.3, to: 1900, attack: 0.09 });
  e.burst(o, t + 0.3, 0.7, 0.04, 'bandpass', jit(900, 0.1), { q: 1.1, to: 2400, attack: 0.3 });
}

/** Everything torn loose, and the breath drawn in after it. */
function sinks(e: AudioEngine, o: AudioNode, t: number): void {
  e.burst(o, t, 0.74, 0.13, 'bandpass', jit(420, 0.08), { q: 1.4, to: 2300, attack: 0.55 });
  e.tone(o, 'sine', 118, t, 0.74, 0.1, { to: 54, attack: 0.3 });
}

/** Struck home in the frame: a hard edge, and the weight behind it. */
function locks(e: AudioEngine, o: AudioNode, t: number, hard: number, pitch: number): void {
  e.burst(o, t, 0.03, 0.2 * hard, 'bandpass', jit(1500 * pitch, 0.06), { q: 2.6, attack: 0.001 });
  e.burst(o, t, 0.1, 0.24 * hard, 'lowpass', jit(320 * pitch, 0.08), { attack: 0.002 });
  e.tone(o, 'sine', jit(112 * pitch, 0.03), t, 0.13, 0.13 * hard, { to: 72 * pitch, attack: 0.002 });
}

export class DollSounds {
  private back = true;
  private up = false;
  private spot: AudioNode | null = null;
  private until = 0;
  /** Your own chest is close: it is held under what a fight sounds like. */
  private near: GainNode | null = null;

  follow(a: GameAudio, h: HoloHeard | null): void {
    const e = a.e;
    if (!e) return;
    if (!h) {
      this.up = false;
      this.back = true;
      return;
    }
    const t = e.now;
    if (!this.near) {
      this.near = e.ctx.createGain();
      this.near.gain.value = 0.62;
      this.near.connect(e.sfx);
    }
    // One place in the room for a run of it: asked for piece by piece it would take every channel there is.
    if (h.at && t >= this.until && (h.beats.length || !this.up || h.back !== this.back)) {
      this.spot = a.at(h.at.x, h.at.y, 20, h.at.z);
      this.until = t + 0.4;
    }
    const o = (h.at ? this.spot : null) ?? this.near;
    if (!this.up && !h.back) rises(e, o, t);
    else if (this.up && h.back !== this.back) (h.back ? sinks : rises)(e, o, t);
    this.up = true;
    this.back = h.back;
    for (const b of h.beats) {
      const at = t + rnd(0, 0.012);
      const part = b.n > 1 ? b.i / (b.n - 1) : 0;
      if (b.kind === 'text') {
        // A nib's patter, higher down the page as it fills; going, a rustle.
        if (b.what !== (h.back ? 'leave' : 'land')) continue;
        for (let i = 0; i < Math.min(PATTER, b.n); i++) e.burst(o, t + rnd(0, 0.016), rnd(0.008, 0.018), rnd(0.03, 0.055), 'bandpass', rnd(2300, 3900), { q: 2.2, attack: 0.001 });
      } else if (b.what === 'land' && !h.back) {
        if (b.kind === 'corner') locks(e, o, at, 0.85, 1.12 - part * 0.24);
        else if (b.kind === 'rune') e.burst(o, at, 0.02, 0.055, 'bandpass', 1250 + part * 900, { q: 4, attack: 0.001 });
        else if (b.kind === 'pane') e.burst(o, t, 0.24, 0.1, 'bandpass', jit(700, 0.1), { q: 1, to: 2600, attack: 0.05 });
        else if (b.kind === 'rail') e.burst(o, t, 0.07, 0.12, 'bandpass', jit(2100, 0.06), { q: 2, attack: 0.002 });
        else if (b.kind === 'part') locks(e, o, at, 0.75 + (b.i === b.n - 1 ? 0.35 : 0), 0.62 + part * 0.5);
      } else if (h.back && b.what === 'leave' && (b.kind === 'part' || b.kind === 'corner')) {
        e.burst(o, at, 0.045, 0.1, 'bandpass', jit(1350 - part * 500, 0.08), { q: 2.2, to: 500, attack: 0.002 });
      } else if (b.what === 'home' && (b.kind === 'part' || b.kind === 'corner')) {
        // The last corner shuts the chest on all of it.
        const last = b.kind === 'corner' && b.i === 0;
        e.tone(o, 'sine', last ? 96 : jit(74, 0.08), at, last ? 0.26 : 0.09, last ? 0.26 : 0.09, { to: last ? 42 : 52, attack: 0.003 });
        e.burst(o, at, last ? 0.12 : 0.05, last ? 0.2 : 0.07, 'lowpass', last ? 260 : 340, { attack: 0.002 });
      }
    }
  }
}
