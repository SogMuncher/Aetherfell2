// Physically modelled notes (plucked/hammered strings, struck bars, bells, skins) rendered once to a buffer and replayed by pitch.
import type { Synth } from './synth';

/** A string: a Karplus-Strong loop, tuned to the cent with an allpass, plucked at `pos`, sounding through a wooden body. */
export interface StringModel {
  kind: 'string';
  /** Seconds to fall silent at A3; higher notes die sooner, as on real strings. */
  ring: number;
  /** 0..0.5 along the string: near the end is thin and bright, the middle round and hollow. */
  pos: number;
  /** 0..1 how bright the pluck is (finger 0.2 .. plectrum 0.7 .. hammer 1). */
  hard: number;
  /** Pairs of strings a hair apart (lute courses, dulcimer), shimmering against each other. */
  courses?: number;
  /** Body resonances: [Hz, Q, level]. */
  body?: readonly (readonly [number, number, number])[];
  /** Hammered rather than plucked: a soft round blow instead of a noisy snap. */
  hammer?: boolean;
  /** Seconds the player's hand takes to damp the string after the note's length (absent = let ring). */
  damp?: number;
}

/** A struck body: a bank of resonant modes (bars, bells, tines, skins) hit by a mallet of some hardness. */
export interface ModalModel {
  kind: 'modal';
  /** [frequency ratio, level, seconds to silence]. */
  modes: readonly (readonly [number, number, number])[];
  /** 0..1 mallet hardness: soft yarn .. bare metal. */
  hard: number;
  /** Level of the mallet's own knock (a click of noise). */
  knock?: number;
  damp?: number;
}

export type Model = StringModel | ModalModel;

const MEMBRANE: readonly (readonly [number, number, number])[] = [[1, 1, 0.5], [1.594, 0.6, 0.3], [2.136, 0.45, 0.22], [2.296, 0.35, 0.2], [2.653, 0.25, 0.14], [2.918, 0.2, 0.12], [3.156, 0.12, 0.1]];

export const MODELS = {
  harp: { kind: 'string', ring: 4.5, pos: 0.3, hard: 0.3, body: [[180, 2, 0.5], [420, 3, 0.3]] },
  lute: { kind: 'string', ring: 1.8, pos: 0.14, hard: 0.55, courses: 2, body: [[120, 3, 0.6], [240, 4, 0.5], [450, 4, 0.3]] },
  lyre: { kind: 'string', ring: 2.6, pos: 0.22, hard: 0.25, body: [[160, 2, 0.6], [330, 3, 0.3]] },
  dulcimer: { kind: 'string', ring: 3, pos: 0.12, hard: 0.85, courses: 2, hammer: true, body: [[260, 3, 0.4], [600, 4, 0.3]] },
  pluckBass: { kind: 'string', ring: 2.4, pos: 0.25, hard: 0.2, body: [[90, 2, 0.7], [180, 3, 0.3]] },
  pizzicato: { kind: 'string', ring: 0.7, pos: 0.2, hard: 0.35, body: [[280, 4, 0.6], [460, 4, 0.5], [1000, 3, 0.25]] },
  psaltery: { kind: 'string', ring: 3.6, pos: 0.1, hard: 0.7, courses: 2, body: [[300, 3, 0.4], [700, 4, 0.25]] },
  oud: { kind: 'string', ring: 1.5, pos: 0.18, hard: 0.5, body: [[100, 3, 0.7], [210, 4, 0.5], [330, 4, 0.3]] },
  theorbo: { kind: 'string', ring: 3.2, pos: 0.2, hard: 0.3, body: [[80, 2, 0.7], [170, 3, 0.4]] },
  cimbalom: { kind: 'string', ring: 4, pos: 0.09, hard: 1, courses: 2, hammer: true, body: [[220, 3, 0.4], [520, 3, 0.3], [1400, 4, 0.15]] },
  marimba: { kind: 'modal', hard: 0.3, knock: 0.15, modes: [[1, 1, 1.3], [3.99, 0.35, 0.45], [10.65, 0.12, 0.15]] },
  celesta: { kind: 'modal', hard: 0.6, knock: 0.05, modes: [[1, 1, 1.9], [2.0, 0.15, 1.2], [5.4, 0.2, 0.35], [8.9, 0.06, 0.15]] },
  musicBox: { kind: 'modal', hard: 0.9, knock: 0.08, modes: [[1, 1, 1.7], [5.4, 0.22, 0.4], [13.3, 0.08, 0.12]] },
  bell: { kind: 'modal', hard: 0.8, knock: 0.05, modes: [[0.5, 0.5, 7], [1, 1, 4.5], [1.183, 0.6, 3.2], [1.506, 0.4, 2.6], [2, 0.5, 2.2], [2.514, 0.2, 1.4], [2.662, 0.15, 1.2], [3.011, 0.12, 1]] },
  handbell: { kind: 'modal', hard: 0.5, knock: 0.03, modes: [[1, 1, 3.2], [2.92, 0.3, 1.6], [5.73, 0.12, 0.7]] },
  tubularBell: { kind: 'modal', hard: 0.7, knock: 0.06, modes: [[1, 1, 6], [2.08, 0.55, 4.5], [2.83, 0.4, 3.5], [3.86, 0.25, 2.5], [5.03, 0.15, 1.5]] },
  bodhran: { kind: 'modal', hard: 0.35, knock: 0.35, modes: MEMBRANE, damp: 0.25 },
  darbuka: { kind: 'modal', hard: 0.9, knock: 0.5, modes: [[1, 1, 0.35], [1.594, 0.5, 0.2], [2.136, 0.5, 0.15], [2.653, 0.4, 0.1], [3.5, 0.3, 0.06]] },
} satisfies Record<string, Model>;

export type ModelId = keyof typeof MODELS;
const TABLE: Readonly<Record<string, Model>> = MODELS;

/** Rendered at a modest rate: the notes keep their body and sparkle while the cache stays small. */
export const MODEL_RATE = 32000;
const RING_CAP = 6;

/** A one-pole-pair resonator (RBJ bandpass) run over a block, mixed back in at `lvl`. */
export function resonate(x: Float32Array, rate: number, f: number, q: number, lvl: number, out: Float32Array): void {
  if (f >= rate * 0.45) return;
  const w = (2 * Math.PI * f) / rate;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i] ?? 0;
    const y = b0 * xi - b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = xi; y2 = y1; y1 = y;
    out[i] = (out[i] ?? 0) + y * lvl;
  }
}

/** Seeded noise so a cached note sounds the same each time it is rebuilt. */
function noise(seed: number): () => number {
  // State in a typed array: a 32-bit value kept in a closure would not stay a small integer, and renders would slow.
  const st = new Int32Array([seed | 0 || 1]);
  return () => {
    let s = st[0] as number;
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    st[0] = s;
    return ((s >>> 0) / 4294967296) * 2 - 1;
  };
}

function pluck(m: StringModel, freq: number, bright: number, out: Float32Array, rate: number, detune: number, seed: number): void {
  const f = freq * detune;
  const period = rate / f;
  const n = Math.max(2, Math.floor(period - 0.6));
  const d = period - 0.5 - n;
  const c = (1 - d) / (1 + d);
  // Each trip round the loop loses this much, so the note falls 60 dB in `ring` seconds (shorter up high).
  const ring = Math.min(RING_CAP, m.ring * Math.pow(220 / f, 0.45));
  const loss = Math.pow(10, -3 / (ring * f));
  const buf = new Float32Array(n);
  const rnd = noise(seed);
  const hard = Math.min(1, m.hard * (0.6 + bright * 0.8));
  const smooth = 1 - hard * 0.9;
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const x = m.hammer ? Math.sin((Math.PI * i) / n) * (0.6 + 0.4 * rnd()) : rnd();
    lp += (x - lp) * (1 - smooth);
    buf[i] = lp;
  }
  // Plucking at `pos` cancels the harmonics with a node there.
  const p = Math.max(1, Math.round(m.pos * n));
  const shaped = buf.slice();
  for (let i = 0; i < n; i++) shaped[i] = (buf[i] ?? 0) - (buf[(i + p) % n] ?? 0) * 0.9;
  buf.set(shaped);
  let idx = 0, prev = 0, apIn = 0, apOut = 0;
  for (let i = 0; i < out.length; i++) {
    const cur = buf[idx] ?? 0;
    const avg = loss * 0.5 * (cur + prev);
    prev = cur;
    const ap = c * avg + apIn - c * apOut;
    apIn = avg;
    apOut = ap;
    buf[idx] = ap;
    out[i] = (out[i] ?? 0) + cur;
    idx = idx + 1 === n ? 0 : idx + 1;
  }
}

function strike(m: ModalModel, freq: number, bright: number, out: Float32Array, rate: number, seed: number): void {
  const hard = Math.min(1, m.hard * (0.6 + bright * 0.8));
  // A softer mallet stays in contact longer and so cannot excite the high modes.
  const contact = Math.max(2, Math.round(rate * (0.004 - hard * 0.0035)));
  for (const [ratio, lvl, secs] of m.modes) {
    const f = freq * ratio;
    if (f >= rate * 0.45) continue;
    const w = (2 * Math.PI * f) / rate;
    const r = Math.exp(-6.9 / (Math.max(0.02, secs) * rate));
    const a1 = 2 * r * Math.cos(w);
    const a2 = -r * r;
    // sin(w) evens out the resonators, which would otherwise ring louder the lower they sit.
    const tame = Math.pow(1 / ratio, 1.2 - hard) * Math.sin(w);
    let y1 = 0, y2 = 0;
    for (let i = 0; i < out.length; i++) {
      const x = i < contact ? Math.sin((Math.PI * i) / contact) : 0;
      const y = x * lvl * tame + a1 * y1 + a2 * y2;
      y2 = y1; y1 = y;
      out[i] = (out[i] ?? 0) + y;
      if (i > contact && i % 4096 === 0 && Math.abs(y) < 1e-5 && Math.abs(y2) < 1e-5) break;
    }
  }
  if (!m.knock) return;
  const rnd = noise(seed);
  const knock = Math.round(rate * 0.012);
  let lp = 0;
  for (let i = 0; i < knock && i < out.length; i++) {
    lp += (rnd() - lp) * (0.15 + hard * 0.6);
    out[i] = (out[i] ?? 0) + lp * m.knock * 8 * (1 - i / knock) * (1 - i / knock);
  }
}

/** Renders one note, normalised to a peak of 1. Pure, so it can be checked without WebAudio. */
export function renderModel(id: ModelId, freq: number, bright: number, rate = MODEL_RATE, cap = RING_CAP): Float32Array<ArrayBuffer> {
  const m = TABLE[id] as Model;
  const longest = m.kind === 'string' ? Math.min(RING_CAP, m.ring * Math.pow(220 / freq, 0.45)) : Math.max(...m.modes.map((x) => x[2]));
  const len = Math.max(1, Math.round(rate * Math.min(cap, longest * 1.05 + 0.05)));
  const out = new Float32Array(len);
  const seed = Math.round(freq * 100) + Math.round(bright * 7);
  if (m.kind === 'string') {
    const courses = m.courses ?? 1;
    for (let k = 0; k < courses; k++) pluck(m, freq, bright, out, rate, 1 + k * 0.0016, seed + k * 977);
    if (m.body) {
      const dry = out.slice();
      for (const [f, q, lvl] of m.body) resonate(dry, rate, f, q, lvl * 2.5, out);
    }
  } else strike(m, freq, bright, out, rate, seed);
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(out[i] ?? 0));
  if (peak > 0) for (let i = 0; i < len; i++) out[i] = (out[i] ?? 0) / peak;
  // A short fade so a buffer never ends on a click.
  const tail = Math.min(len, Math.round(rate * 0.03));
  for (let i = 0; i < tail; i++) out[len - 1 - i] = (out[len - 1 - i] ?? 0) * (i / tail);
  return out;
}

/** Cached renders, one per model, whole tone and two brightnesses; a note in between is a nudge of playback rate. */
/** Rendering time one frame may spend on new notes before a note borrows a render a tone or two away (ms). */
const FRAME_MS = 4;
const BORROW = [2, -2, 4, -4];
/**
 * Throwaway renders made between the first frames, short then longer (seconds of ring), so the renderer is compiled
 * before a real note needs it: a cold first render takes tens of milliseconds, a warm one a few.
 */
const WARM = [0.4, 0.2, 0.1, 0.04];

/**
 * Cached renders, one per model, whole tone and two brightnesses; a note in between is a nudge of playback rate.
 * A busy frame borrows a render a tone or two away and leaves the right one for `idle()` to make between frames.
 */
export class ModelBank {
  private cache = new Map<string, AudioBuffer>();
  private queue: [ModelId, number, number][] = [];
  private spent = 0;
  private warm = WARM.length * Object.keys(MODELS).length;
  constructor(
    private ctx: BaseAudioContext,
    private cap = 80,
  ) {}

  get(id: ModelId, freq: number, bright: number): { buf: AudioBuffer; rate: number } {
    const midi = 69 + 12 * Math.log2(freq / 440);
    const root = Math.round(midi / 2) * 2;
    const b = bright > 0.55 ? 1 : 0;
    let buf = this.take(id, root, b);
    let at = root;
    if (!buf && this.spent >= FRAME_MS) {
      for (const d of BORROW) {
        buf = this.take(id, root + d, b);
        if (buf) {
          at = root + d;
          if (this.queue.length < 16 && !this.queue.some((q) => q[0] === id && q[1] === root && q[2] === b)) this.queue.push([id, root, b]);
          break;
        }
      }
    }
    if (!buf) buf = this.make(id, root, b);
    return { buf, rate: Math.pow(2, (midi - at) / 12) };
  }

  /** Between frames: warm the renderer, make queued notes within `ms`, and open the next frame's budget. */
  idle(ms = 2): void {
    this.spent = 0;
    if (!this.queue.length && !this.warm) return;
    const until = performance.now() + ms;
    const ids = Object.keys(MODELS) as ModelId[];
    while (this.warm > 0 && performance.now() < until) {
      this.warm--;
      const id = ids[this.warm % ids.length] as ModelId;
      renderModel(id, this.warm % 3 ? 207.65 : 220, this.warm % 2 ? 0.8 : 0.35, MODEL_RATE, WARM[Math.floor(this.warm / ids.length)]);
    }
    while (this.queue.length && performance.now() < until) {
      const [id, root, b] = this.queue.shift() as [ModelId, number, number];
      if (!this.cache.has(`${id}|${root}|${b}`)) this.make(id, root, b);
    }
    this.spent = 0;
  }

  private take(id: ModelId, root: number, b: number): AudioBuffer | undefined {
    const key = `${id}|${root}|${b}`;
    const buf = this.cache.get(key);
    if (buf) {
      this.cache.delete(key);
      this.cache.set(key, buf);
    }
    return buf;
  }

  private make(id: ModelId, root: number, b: number): AudioBuffer {
    const t = performance.now();
    const data = renderModel(id, 440 * Math.pow(2, (root - 69) / 12), b ? 0.8 : 0.35);
    const buf = this.ctx.createBuffer(1, data.length, MODEL_RATE);
    buf.copyToChannel(data, 0);
    if (this.cache.size >= this.cap) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(`${id}|${root}|${b}`, buf);
    this.spent += performance.now() - t;
    return buf;
  }
}

/** Plays a modelled note: one buffer source through one gain, so it costs a fraction of an oscillator stack. */
export function playModel(s: Synth, out: AudioNode, id: ModelId, t: number, freq: number, dur: number, peak: number, bright: number, scoop = 0): void {
  const m = TABLE[id] as Model;
  const { buf, rate } = s.models.get(id, freq, bright);
  const g = s.ctx.createGain();
  g.gain.value = Math.max(0, Math.min(0.6, peak));
  g.connect(out);
  let end = t + buf.duration / rate;
  if (m.damp !== undefined) {
    const off = t + Math.max(0.03, dur);
    if (off < end) {
      g.gain.setValueAtTime(g.gain.value, off);
      g.gain.setTargetAtTime(0, off, m.damp / 4);
      end = Math.min(end, off + m.damp * 1.5);
    }
  }
  const src = s.buffer(buf, t, end, g);
  if (scoop) {
    src.playbackRate.setValueAtTime(rate * Math.pow(2, -scoop / 12), t);
    src.playbackRate.setTargetAtTime(rate, t + 0.01, 0.04);
  } else src.playbackRate.value = rate;
}
