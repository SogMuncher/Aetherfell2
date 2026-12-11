// Positioned sound outputs: a fixed pool of 3D channels (HRTF) shared by importance, each muffled by distance and walls.

/** Where a sound is and how it reaches the ear: metres in the listener's frame, `open` 0 walled off .. 1 clear, `prio` its weight. */
export interface Placement {
  right: number;
  up: number;
  ahead: number;
  open: number;
  prio: number;
}

const POOL = {
  /** Channels at most; each keeps its own panner so none is built per sound. */
  size: 48,
  /** Seconds a channel stays taken even if no note was scheduled into it. */
  minHold: 0.4,
  /** Seconds an outplayed sound takes to fade when its channel is taken by a more important one. */
  steal: 0.03,
  /** Loudness falls as 1 / (1 + d / falloff). */
  falloff: 7,
  /** Through a wall: what is left of the level, and the lowpass when fully shut off (Hz). */
  wallLevel: 0.28,
  wallTone: 380,
  /** Extra echo for a sound that only reaches you round walls (heard by its reflections). */
  wallEcho: 0.45,
};

interface Slot {
  lp: BiquadFilterNode;
  level: GainNode;
  panner: PannerNode;
  echo: GainNode;
  use: Use | null;
}

interface Use {
  gain: GainNode;
  score: number;
  until: number;
  slot: Slot;
}

export class Emitters {
  private readonly slots: Slot[] = [];
  private readonly uses = new WeakMap<AudioNode, Use>();
  /** Sounds dropped because every channel held something more important (console: aetherfellMusic.sounds()). */
  dropped = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly out: AudioNode,
    private readonly echoOut: AudioNode,
  ) {}

  /** A channel for one sound, or null when every channel holds something that matters more. */
  take(p: Placement): AudioNode | null {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const d = Math.hypot(p.right, p.up, p.ahead);
    const open = Math.max(0, Math.min(1, p.open));
    const level = (1 / (1 + d / POOL.falloff)) * (POOL.wallLevel + (1 - POOL.wallLevel) * open);
    const score = level * p.prio;
    const slot = this.pick(now, score);
    if (!slot) {
      this.dropped++;
      return null;
    }
    const old = slot.use;
    if (old) {
      // A sound still ringing gives way with a quick fade, never a click.
      if (old.until > now) {
        old.gain.gain.setValueAtTime(1, now);
        old.gain.gain.linearRampToValueAtTime(0, now + POOL.steal);
      }
      const g = old.gain;
      setTimeout(() => g.disconnect(), Math.max(0, old.until - now) * 1000 + 100);
    }
    const tone = Math.min(Math.max(600, 16000 / (1 + d / 10)), POOL.wallTone * Math.pow(18000 / POOL.wallTone, open * open));
    slot.lp.frequency.setValueAtTime(tone, now);
    slot.level.gain.setValueAtTime(level, now);
    slot.echo.gain.setValueAtTime(Math.min(1, d / (d + 12) + (1 - open) * POOL.wallEcho), now);
    // Right on top of the listener a direction means nothing: ease toward straight ahead.
    const near = Math.min(1, d / 1.5);
    slot.panner.positionX.setValueAtTime(p.right * near, now);
    slot.panner.positionY.setValueAtTime(p.up * near, now);
    slot.panner.positionZ.setValueAtTime(-(p.ahead * near + (1 - near)), now);
    const gain = ctx.createGain();
    gain.connect(slot.lp);
    const use: Use = { gain, score, until: now + POOL.minHold, slot };
    slot.use = use;
    this.uses.set(gain, use);
    return gain;
  }

  /** A note was scheduled into `dst` until `end`: its channel stays taken till then. */
  hold(dst: AudioNode, end: number): void {
    const u = this.uses.get(dst);
    if (u && u.slot.use === u && end > u.until) u.until = end;
  }

  /** How much the sound playing into `dst` matters (undefined for outputs that are not positioned). */
  scoreOf(dst: AudioNode): number | undefined {
    return this.uses.get(dst)?.score;
  }

  /** Channels holding a sound right now. */
  busy(): number {
    const now = this.ctx.currentTime;
    return this.slots.filter((s) => s.use !== null && s.use.until > now).length;
  }

  private pick(now: number, score: number): Slot | null {
    let worst: Slot | null = null;
    let worstScore = Infinity;
    for (const s of this.slots) {
      const u = s.use;
      if (!u || u.until <= now) return s;
      // A sound near its end is worth less than one just begun.
      const left = Math.max(0.25, Math.min(1, u.until - now));
      const v = u.score * left;
      if (v < worstScore) {
        worstScore = v;
        worst = s;
      }
    }
    if (this.slots.length < POOL.size) return this.make();
    return worst && worstScore < score ? worst : null;
  }

  private make(): Slot {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.5;
    const level = ctx.createGain();
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    // Loudness by distance is ours (level), so the panner only places the sound.
    panner.rolloffFactor = 0;
    const echo = ctx.createGain();
    lp.connect(level);
    level.connect(panner);
    panner.connect(this.out);
    level.connect(echo);
    echo.connect(this.echoOut);
    const s: Slot = { lp, level, panner, echo, use: null };
    this.slots.push(s);
    return s;
  }
}
