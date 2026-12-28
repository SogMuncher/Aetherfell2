// Fake AudioContext: virtual clock, writes every call down so a browser can play the very same tape offline.
export const bufs = new Map<number, { n: number; r: number; d: Float32Array[] }>(); export const used = new Set<number>();
export const clock = { t: 0 };
export const tape: unknown[][] = []; let ids = 0; export const recOn = { on: true };
const log = (...a: unknown[]): void => { if (recOn.on) tape.push([+clock.t.toFixed(5), ...a]); };
const ends: { t: number; f: () => void }[] = [];
const timers: { t: number; f: () => void }[] = [];
export function advance(dt: number): void {
  clock.t += dt;
  for (const q of [ends, timers]) for (let i = q.length - 1; i >= 0; i--) if (q[i].t <= clock.t) { const f = q[i].f; q.splice(i, 1); f(); }
}
(globalThis as any).setTimeout = (f: () => void, ms = 0) => { timers.push({ t: clock.t + ms / 1000, f }); return timers.length; };
const clean = (v: unknown): unknown => (typeof v === 'number' ? +v.toPrecision(6) : v instanceof Float32Array ? Array.from(v) : v);
class Param {
  v: number; constructor(readonly n: number, readonly name: string, v: number) { this.v = v; }
  get value() { return this.v; } set value(x: number) { this.v = x; log('pv', this.n, this.name, clean(x)); }
  private r: string = 'a-rate'; get automationRate() { return this.r; } set automationRate(x: string) { this.r = x; log('rate', this.n, this.name, x); }
  op(m: string, a: unknown[]) { this.v = a[0] as number; log('p', this.n, this.name, m, ...a.map(clean)); return this; }
  setValueAtTime(...a: unknown[]) { return this.op('setValueAtTime', a); } linearRampToValueAtTime(...a: unknown[]) { return this.op('linearRampToValueAtTime', a); }
  exponentialRampToValueAtTime(...a: unknown[]) { return this.op('exponentialRampToValueAtTime', a); } setTargetAtTime(...a: unknown[]) { return this.op('setTargetAtTime', a); }
  setValueCurveAtTime(...a: unknown[]) { log('p', this.n, this.name, 'setValueCurveAtTime', ...a.map(clean)); return this; }
  cancelScheduledValues(...a: unknown[]) { log('p', this.n, this.name, 'cancelScheduledValues', ...a.map(clean)); return this; } cancelAndHoldAtTime(...a: unknown[]) { log('p', this.n, this.name, 'cancelAndHoldAtTime', ...a.map(clean)); return this; }
}
class Node_ {
  id = ids++; onended: (() => void) | null = null; from = 0;
  constructor(readonly kind: string, params: Record<string, number>, args: unknown[] = []) { log('n', this.id, kind, ...args); for (const k in params) (this as any)[k] = new Param(this.id, k, params[k]); }
  connect(d: any, o = 0, i = 0) { log('c', this.id, d instanceof Param ? [d.n, d.name] : d.id, o, i); return d; }
  disconnect(d?: any) { log('d', this.id, d ? (d instanceof Param ? [d.n, d.name] : d.id) : undefined); }
  start(...a: unknown[]) { log('start', this.id, ...a.map(clean)); this.from = Number(a[0] ?? 0); if (this.kind === 'BufferSource' && a[2] !== undefined) this.end(this.from + Number(a[2])); else if (this.kind === 'BufferSource' && !(this as any).loop) this.end(this.from + ((this as any).buffer?.duration ?? 0)); }
  stop(t = 0) { log('stop', this.id, clean(t)); this.end(t); }
  private e: { t: number; f: () => void } | null = null;
  private end(t: number) { if (this.e) { this.e.t = Math.min(this.e.t, t); return; } this.e = { t, f: () => this.onended?.() }; ends.push(this.e); }
  setPeriodicWave(w: any) { log('wave', this.id, w.r, w.i); }
}
const props = ['type', 'loop', 'loopStart', 'loopEnd', 'normalize', 'channelCount', 'channelCountMode', 'panningModel', 'rolloffFactor', 'curve', 'oversample', 'buffer', 'fftSize'];
for (const p of props) Object.defineProperty(Node_.prototype, p, { get() { return this['_' + p]; }, set(x) { this['_' + p] = x; if (p === 'buffer' && x) used.add(x.id); log('s', this.id, p, p === 'buffer' ? { b: x?.id, n: x?.length, c: x?.numberOfChannels, r: x?.sampleRate } : clean(x)); } });
const biq = { frequency: 350, Q: 1, gain: 0, detune: 0 };
export class FakeCtx {
  sampleRate = 48000; baseLatency = 0.02; outputLatency = 0.03; state = 'running'; destination = new Node_('Destination', {}); listener = {};
  audioWorklet = { addModule: () => Promise.reject(new Error('none')) };
  get currentTime() { return Math.floor(clock.t * 375) / 375; }
  resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); }
  createGain() { return new Node_('Gain', { gain: 1 }); } createBiquadFilter() { return new Node_('BiquadFilter', biq); }
  createOscillator() { return new Node_('Oscillator', { frequency: 440, detune: 0 }); } createBufferSource() { return new Node_('BufferSource', { playbackRate: 1, detune: 0 }); }
  createPanner() { return new Node_('Panner', { positionX: 0, positionY: 0, positionZ: 0, orientationX: 1, orientationY: 0, orientationZ: 0 }); }
  createStereoPanner() { return new Node_('StereoPanner', { pan: 0 }); } createDelay(m = 1) { return new Node_('Delay', { delayTime: 0 }, [m]); }
  createDynamicsCompressor() { return new Node_('DynamicsCompressor', { threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25 }); }
  createConvolver() { return new Node_('Convolver', {}); } createWaveShaper() { return new Node_('WaveShaper', {}); } createConstantSource() { return new Node_('ConstantSource', { offset: 1 }); }
  createChannelMerger(n = 6) { return new Node_('ChannelMerger', {}, [n]); } createChannelSplitter(n = 6) { return new Node_('ChannelSplitter', {}, [n]); }
  createAnalyser() { return new Node_('Analyser', {}); }
  createBuffer(c: number, n: number, r: number) { const d = Array.from({ length: c }, () => new Float32Array(n)); const id = ids++; bufs.set(id, { n, r, d }); return { id, numberOfChannels: c, length: n, sampleRate: r, duration: n / r, getChannelData: (i: number) => d[i], copyToChannel: (s: Float32Array, i: number) => d[i].set(s.subarray(0, n)) }; }
  createPeriodicWave(r: Float32Array, i: Float32Array) { return { r: Array.from(r), i: Array.from(i) }; }
}
(globalThis as any).AudioContext = FakeCtx; (globalThis as any).GainNode = class { static [Symbol.hasInstance](x: any) { return x?.kind === 'Gain'; } };
