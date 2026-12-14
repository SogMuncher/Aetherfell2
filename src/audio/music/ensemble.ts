// Sustained voices (strings, fiddle, cello, flute, ocarina, horns, pads) rendered once per whole tone from ensembleData: band-limited tone through a body, several players drifting and vibrating apart, breath or bow noise, then an onset and a crossfaded loop replayed by pitch.
import type { Synth } from './synth';
import { MODEL_RATE, resonate } from './models';
import { ENSEMBLES, RENDER } from './ensembleData';
import type { Ensemble, EnsembleId } from './ensembleData';

const TABLE = 2048;
/** One period of a sine, shared: the tone and the vibrato read it instead of calling Math.sin per sample. */
const SINE = new Float32Array(TABLE);
for (let i = 0; i < TABLE; i++) SINE[i] = Math.sin((2 * Math.PI * i) / TABLE);
const LN2_1200 = Math.LN2 / 1200;

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** Amplitude of harmonic k of a source, before the body. */
function source(e: Ensemble, k: number): number {
  switch (e.source) {
    case 'odd':
      return (k % 2 === 1 ? 1 : 0.15) / k;
    case 'flute':
      return k === 1 ? 1 : k === 2 ? 0.3 : 0.25 / Math.pow(k, 1.8);
    case 'brass':
      return 1 / Math.pow(k, 0.75);
    default:
      return 1 / k;
  }
}

/** The body's response at f: a floor of 1 plus its resonances, rolling off above `top`. */
function body(e: Ensemble, f: number): number {
  let g = 1;
  for (const [fr, q, lvl] of e.body) g += lvl / (1 + q * q * Math.pow(f / fr - fr / f, 2));
  return f > e.top ? g * Math.pow(e.top / f, 2) : g;
}

/** One period of the tone at `freq`, every harmonic below the safe limit, normalised to a peak of 1. */
export function waveTable(e: Ensemble, freq: number, bright: number, rate: number): Float32Array {
  const t = new Float32Array(TABLE);
  const limit = (rate * 0.45) / (1 + e.vibrato[1] / 1200 + e.spread / 1200 + 0.01);
  const tilt = e.tilt + e.brighter * bright;
  for (let k = 1; k * freq < limit && k <= 96; k++) {
    let a = source(e, k) * body(e, k * freq) * Math.pow(10, (tilt * Math.log2(k)) / 20);
    if (e.pos) a *= Math.abs(Math.sin(Math.PI * k * e.pos)) / Math.max(0.2, Math.abs(Math.sin(Math.PI * e.pos)));
    if (a < 1e-4) continue;
    const off = Math.round((((k * 1.7) % (2 * Math.PI)) / (2 * Math.PI)) * TABLE);
    for (let i = 0, j = off; i < TABLE; i++, j = (j + k) & (TABLE - 1)) t[i] = (t[i] ?? 0) + a * (SINE[j] ?? 0);
  }
  let peak = 0;
  for (let i = 0; i < TABLE; i++) peak = Math.max(peak, Math.abs(t[i] ?? 0));
  if (peak > 0) for (let i = 0; i < TABLE; i++) t[i] = (t[i] ?? 0) / peak;
  return t;
}

export interface EnsembleRender {
  /** One channel, or two for a section that sits wide. */
  data: Float32Array<ArrayBuffer>[];
  loopStart: number;
  loopEnd: number;
}

/** Renders one note: an onset (vibrato yet to bloom, the bow's scratch or the breath's chiff) then a loopable sustain. Pure. */
export function renderEnsemble(id: EnsembleId, freq: number, bright: number, rate = MODEL_RATE): EnsembleRender {
  const e: Ensemble = ENSEMBLES[id];
  const onset = Math.round(rate * RENDER.onset);
  const fade = Math.round(rate * RENDER.fade);
  const loop = Math.round(rate * RENDER.loop);
  const len = onset + fade + loop;
  const stereo = e.width > 0 && e.players > 1;
  const data = [new Float32Array(len), ...(stereo ? [new Float32Array(len)] : [])];
  const table = waveTable(e, freq, bright, rate);
  const rnd = rng(Math.round(freq * 100) + Math.round(bright * 13) + id.length * 7919);
  const [vRate, vDepth, vDelay] = e.vibrato;
  // Read once: the voices differ in shape, and reading them in the sample loop would be slow.
  const wander = e.drift;
  const lip = e.scoop ?? 0;
  const share = 1 / e.players;
  for (let p = 0; p < e.players; p++) {
    const detune = e.players > 1 ? ((p / (e.players - 1)) * 2 - 1) * e.spread + (rnd() - 0.5) * e.spread * 0.3 : 0;
    const pan = e.players > 1 ? ((p / (e.players - 1)) * 2 - 1) * e.width : 0;
    const gl = Math.cos(((pan + 1) * Math.PI) / 4);
    const gr = Math.sin(((pan + 1) * Math.PI) / 4);
    const vr = vRate * (0.92 + rnd() * 0.16);
    const vd = vDepth * (0.8 + rnd() * 0.4);
    const delay = vDelay * (0.85 + rnd() * 0.3);
    let vph = rnd() * TABLE;
    const vStep = (vr / rate) * TABLE;
    let ph = rnd() * TABLE;
    let drift = 0;
    let driftTo = (rnd() - 0.5) * 2 * wander;
    const left = data[0] as Float32Array;
    const right = data[1];
    const toPhase = (freq / rate) * TABLE;
    const bloomAt = Math.round(delay * rate);
    const bloomStep = 1 / (0.2 * rate);
    const scoopFall = Math.exp(-1 / (0.035 * rate));
    let scoop = -lip;
    let bloom = 0;
    for (let i = 0; i < len; i++) {
      if ((i & 511) === 0 && rnd() < 0.08) driftTo = (rnd() - 0.5) * 2 * wander;
      drift += (driftTo - drift) * 0.0004;
      if (i > bloomAt && bloom < 1) bloom = Math.min(1, bloom + bloomStep);
      scoop *= scoopFall;
      vph += vStep;
      if (vph >= TABLE) vph -= TABLE;
      const vib = SINE[vph | 0] as number;
      // Cents to a ratio: for a few tens of cents, 1 + c + c²/2 (c in nepers) is within a hundredth of a cent of 2^(cents/1200).
      const c = (detune + drift + scoop + vd * bloom * vib) * LN2_1200;
      ph += toPhase * (1 + c + c * c * 0.5);
      while (ph >= TABLE) ph -= TABLE;
      const k = ph | 0;
      const fr = ph - k;
      const x0 = table[k] as number;
      // The bow presses as the hand rocks: loudness breathes a little with the vibrato.
      const y = (x0 + ((table[(k + 1) & (TABLE - 1)] as number) - x0) * fr) * (1 + 0.04 * bloom * vib) * share;
      if (right) {
        left[i] = (left[i] as number) + y * gl;
        right[i] = (right[i] as number) + y * gr;
      } else left[i] = (left[i] as number) + y;
    }
  }
  // Breath or bow hair: noise in a band around the pitch, with a burst at the start (scratch, chiff).
  const [lvl, centre, q, burst] = e.noise;
  if (lvl > 0 || burst > 0) {
    const white = new Float32Array(len);
    const n = rng(Math.round(freq * 7) + 3);
    const fall = Math.exp(-1 / (rate * 0.04));
    let b = burst;
    for (let i = 0; i < len; i++, b *= fall) white[i] = (n() * 2 - 1) * (lvl + b);
    const band = new Float32Array(len);
    resonate(white, rate, Math.min(rate * 0.4, freq * centre), q, 1, band);
    for (const ch of data) for (let i = 0; i < len; i++) ch[i] = (ch[i] ?? 0) + (band[i] ?? 0) * 2;
  }
  // Loop: the end of the sustain fades into what came just before the loop's start, so the join is seamless.
  const loopStart = onset + fade;
  const loopEnd = len;
  for (const ch of data) {
    for (let i = 0; i < fade; i++) {
      const w = i / fade;
      const at = loopEnd - fade + i;
      ch[at] = (ch[at] ?? 0) * Math.cos((w * Math.PI) / 2) + (ch[onset + i] ?? 0) * Math.sin((w * Math.PI) / 2);
    }
  }
  let peak = 0;
  for (const ch of data) for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(ch[i] ?? 0));
  if (peak > 0) for (const ch of data) for (let i = 0; i < len; i++) ch[i] = (ch[i] ?? 0) / peak;
  return { data, loopStart: loopStart / rate, loopEnd: loopEnd / rate };
}

interface Rendered {
  buf: AudioBuffer;
  loopStart: number;
  loopEnd: number;
}

/** Cached renders, one per voice, whole tone and two brightnesses; a note in between is a nudge of playback rate. */
export class EnsembleBank {
  private cache = new Map<string, Rendered>();
  constructor(
    private ctx: BaseAudioContext,
    private cap = 48,
  ) {}

  get(id: EnsembleId, freq: number, bright: number): Rendered & { rate: number } {
    const midi = 69 + 12 * Math.log2(freq / 440);
    const root = Math.round(midi / 2) * 2;
    const b = bright > 0.55 ? 1 : 0;
    const key = `${id}|${root}|${b}`;
    let hit = this.cache.get(key);
    if (hit) this.cache.delete(key);
    else {
      const r = renderEnsemble(id, 440 * Math.pow(2, (root - 69) / 12), b ? 0.85 : 0.3);
      const buf = this.ctx.createBuffer(r.data.length, r.data[0]?.length ?? 1, MODEL_RATE);
      r.data.forEach((d, c) => buf.copyToChannel(d, c));
      hit = { buf, loopStart: r.loopStart, loopEnd: r.loopEnd };
      if (this.cache.size >= this.cap) {
        const oldest = this.cache.keys().next().value;
        if (oldest !== undefined) this.cache.delete(oldest);
      }
    }
    this.cache.set(key, hit);
    return { ...hit, rate: Math.pow(2, (midi - root) / 12) };
  }
}

/** Envelope at playback: attack, decay, sustain level and release (seconds), as the old oscillator patches had. */
export interface Swell {
  a: number;
  d: number;
  s: number;
  r: number;
}

/** Plays a rendered voice: one looping buffer source through one gain, a fraction of the cost of an oscillator stack. */
export function playEnsemble(s: Synth, out: AudioNode, id: EnsembleId, t: number, freq: number, dur: number, peak: number, bright: number, env: Swell): void {
  const { buf, loopStart, loopEnd, rate } = s.ensembles.get(id, freq, bright);
  const g = s.ctx.createGain();
  g.connect(out);
  const end = s.adsr(g.gain, t, dur, peak, env.a, env.d, env.s, env.r);
  const src = s.buffer(buf, t, end, g);
  src.loop = true;
  src.loopStart = loopStart;
  src.loopEnd = loopEnd;
  src.playbackRate.value = rate;
}
