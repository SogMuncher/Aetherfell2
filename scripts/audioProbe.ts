// Diagnostic only (never merged): measures what the game's sound costs to render in a real Chromium.
import { GameAudio } from '../src/audio/gameAudio';
import { world, find, visit, run } from './siteKit';
import { spawner, arena } from './smokeKit';
import { emptyInput } from '../src/types';
import { Emitters } from '../src/audio/emitters';
const origPoint = (Emitters.prototype as unknown as Record<string, unknown>).point;

const SR = 48000;
type Mk = (c: OfflineAudioContext, i: number) => void;
async function timeRender(sec: number, n: number, mk: Mk): Promise<number> {
  const c = new OfflineAudioContext(2, SR * sec, SR);
  for (let i = 0; i < n; i++) mk(c, i);
  const t = performance.now();
  await c.startRendering();
  return ((performance.now() - t) * 1000) / ((sec * SR) / 128);
}
const osc = (c: BaseAudioContext): OscillatorNode => { const o = c.createOscillator(); o.start(); return o; };
async function micro(): Promise<Record<string, number>> {
  const S = 4;
  const base = (await timeRender(S, 100, (c) => { osc(c).connect(c.destination); })) / 100;
  const out: Record<string, number> = { osc: base };
  const tests: Record<string, [number, Mk]> = {
    gain: [100, (c) => { const g = c.createGain(); osc(c).connect(g).connect(c.destination); }],
    gainRamp: [100, (c) => { const g = c.createGain(); g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(1, S); osc(c).connect(g).connect(c.destination); }],
    biquad: [100, (c) => { const f = c.createBiquadFilter(); osc(c).connect(f).connect(c.destination); }],
    biquadSweep: [100, (c) => { const f = c.createBiquadFilter(); f.frequency.setValueAtTime(200, 0); f.frequency.exponentialRampToValueAtTime(8000, S); osc(c).connect(f).connect(c.destination); }],
    hrtf: [30, (c, i) => { const p = c.createPanner(); p.panningModel = 'HRTF'; p.positionX.value = (i % 7) - 3; p.positionZ.value = -1; osc(c).connect(p).connect(c.destination); }],
    hrtfMoving: [30, (c, i) => { const p = c.createPanner(); p.panningModel = 'HRTF'; for (let t = 0; t < S; t += 0.05) p.positionX.setTargetAtTime(Math.sin(t * 3 + i) * 3, t, 0.01); p.positionZ.value = -1; osc(c).connect(p).connect(c.destination); }],
    equalpower: [100, (c, i) => { const p = c.createPanner(); p.panningModel = 'equalpower'; p.positionX.value = (i % 7) - 3; p.positionZ.value = -1; osc(c).connect(p).connect(c.destination); }],
    stereoPanner: [100, (c) => { const p = c.createStereoPanner(); p.pan.value = 0.3; osc(c).connect(p).connect(c.destination); }],
    delay: [100, (c) => { const d = c.createDelay(1); d.delayTime.value = 0.05; osc(c).connect(d).connect(c.destination); }],
    compressor: [30, (c) => { const x = c.createDynamicsCompressor(); osc(c).connect(x).connect(c.destination); }],
    buffer: [100, (c) => { const b = c.createBuffer(1, SR, SR); b.getChannelData(0).fill(0.1); const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.start(); s.connect(c.destination); }],
    conv3s: [4, (c) => { const cv = c.createConvolver(); const b = c.createBuffer(2, SR * 3.2, SR); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() - 0.5) * Math.exp((-i / SR) * 2); } cv.buffer = b; osc(c).connect(cv).connect(c.destination); }],
  };
  for (const [k, [n, mk]] of Object.entries(tests)) out[k] = ((await timeRender(S, n, mk)) - base * n) / n;
  return out;
}

interface SceneOpts { kind: string; secs: number; panning?: PanningModelType; music?: boolean; sfx?: boolean; noMusic?: boolean; noRoom?: boolean; noAmb?: boolean; noBeds?: boolean; bypass?: boolean; noFollow?: boolean; sfxCap?: number; musicCap?: number; pannerValue?: boolean; tag?: string }
async function scene(o: SceneOpts): Promise<Record<string, number | string>> {
  const { sim, me } = world();
  if (o.kind === 'fight') {
    arena(sim, me);
    const { spawn } = spawner(sim);
    sim.state.weather.wind = { x: 9, y: 3 };
    sim.state.weather.windTarget = { x: 9, y: 3 };
    const X = me.pos.x, Y = me.pos.y;
    for (let i = 0; i < 8; i++) spawn('wolf', X + 6 + (i % 4), Y - 4 + Math.floor(i / 4) * 3);
    for (let i = 0; i < 6; i++) spawn('guard', X - 4 + i, Y + 3);
    for (let i = 0; i < 4; i++) spawn('boar', X + 2 + i, Y - 7);
    run(sim, 10);
  } else {
    const s = find(sim, o.kind);
    if (s) visit(sim, me, s);
    run(sim, 20 * 30);
  }
  const W = window as unknown as Record<string, unknown>;
  const RealPanner = OfflineAudioContext.prototype.createPanner;
  if (o.panning) OfflineAudioContext.prototype.createPanner = function (this: OfflineAudioContext) { const p = RealPanner.call(this); p.panningModel = o.panning!; Object.defineProperty(p, 'panningModel', { set() {}, get: () => o.panning }); return p; } as typeof RealPanner;
  const frames = o.secs * SR;
  W.AudioContext = class extends OfflineAudioContext { constructor() { super(2, frames, SR); } };
  const audio = new GameAudio();
  audio.setMix({ master: 0.7, music: o.music === false ? 0 : 0.8, effects: o.sfx === false ? 0 : 1, ambience: 1 });
  const EP = Emitters.prototype as unknown as Record<string, unknown>;
  EP.point = o.pannerValue
    ? function (this: unknown, slot: { panner: PannerNode }, p: { right: number; up: number; ahead: number }, d: number): void {
        const near = Math.min(1, d / 1.5);
        slot.panner.positionX.value = p.right * near;
        slot.panner.positionY.value = p.up * near;
        slot.panner.positionZ.value = -(p.ahead * near + (1 - near));
      }
    : origPoint;
  audio.start();
  const A = audio as unknown as Record<string, unknown>;
  const e = A.e as { ctx: OfflineAudioContext; live: number; emitters: { busy(): number }; room: { input: AudioNode; update: () => void } };
  if (o.noMusic) A.music = null;
  if (o.noBeds) for (const l of Object.values((A.ambience as { layers: Record<string, { gain: GainNode }> }).layers)) l.gain.disconnect();
  const em = e.emitters as unknown as Record<string, unknown>;
  if (o.bypass) em.take = function (this: { ctx: AudioContext; out: AudioNode }): AudioNode { const g = this.ctx.createGain(); g.connect(this.out); return g; };
  if (o.noFollow) em.follow = (): void => {};
  if (o.sfxCap) { const E = e as unknown as { admit: (d: AudioNode, end: number) => boolean; voices: number }; const adm = E.admit.bind(E); E.admit = (d, end) => E.voices < o.sfxCap! && adm(d, end); }
  if (o.musicCap && A.music) ((A.music as Record<string, unknown>).synth as { budget: number }).budget = o.musicCap;
  if (o.noRoom) { e.room.input.disconnect(); e.room.update = (): void => {}; }
  if (o.noAmb) (A.ambience as { update: () => void }).update = (): void => {};
  const ctx = e.ctx;
  let js = 0, tick = 0, f = 0, maxLive = 0, maxBusy = 0;
  const stepQ = 6; // 6 quanta = 16 ms
  const stepT = (stepQ * 128) / SR;
  const steps = Math.floor(frames / (stepQ * 128)) - 1;
  for (let k = 1; k <= steps; k++) {
    void ctx.suspend(k * stepT).then(() => {
      const a = performance.now();
      if (f++ % 3 === 0) {
        sim.enqueue({ type: 'input', playerId: 'local', input: { ...emptyInput(tick, 0), forward: tick % 200 < 120 ? 1 : 0 } });
        const evs = sim.step();
        tick++;
        for (const ev of evs) if (o.sfx !== false) audio.onEvent(ev, sim.state, me.id);
      }
      audio.update(sim.state, sim.tiles, sim.matter, me, stepT);
      maxLive = Math.max(maxLive, e.live);
      maxBusy = Math.max(maxBusy, e.emitters.busy());
      js += performance.now() - a;
      void ctx.resume();
    });
  }
  const t0 = performance.now();
  const buf = await ctx.startRendering();
  const wall = performance.now() - t0;
  OfflineAudioContext.prototype.createPanner = RealPanner;
  let peak = 0, over = 0;
  for (let ch = 0; ch < 2; ch++) for (const v of buf.getChannelData(ch)) { const a = Math.abs(v); if (a > peak) peak = a; if (a >= 1) over++; }
  const render = wall - js;
  return { scene: `${o.tag ?? ''} ${o.kind}${o.panning ? ' ' + o.panning : ''}${o.music === false ? ' no-music' : ''}${o.sfx === false ? ' no-sfx' : ''}`, audioSec: o.secs, renderMs: Math.round(render), loadPct: Math.round((render / (o.secs * 1000)) * 1000) / 10, usPerQuantum: Math.round((render * 1000) / (frames / 128)), jsMs: Math.round(js), maxLive, maxBusy, peakDb: Math.round(20 * Math.log10(peak + 1e-9) * 10) / 10, over };
}

(window as unknown as Record<string, unknown>).__probe = async (): Promise<unknown> => {
  const res: unknown[] = [];
  const F = { kind: 'fight', secs: 10 };
  const SX = { ...F, noMusic: true, noAmb: true, noRoom: true };
  const MX = { ...F, sfx: false, noAmb: true, noRoom: true };
  const IX = { ...F, sfx: false, noMusic: true, noAmb: true };
  for (const o of [
    { ...F, tag: 'full' },
    { ...SX, tag: 'sfx' },
    { ...SX, tag: 'sfx bypass', bypass: true },
    { ...SX, tag: 'sfx noFollow', noFollow: true },
    { ...SX, tag: 'sfx cap60', sfxCap: 60 },
    { ...MX, tag: 'music' },
    { ...MX, tag: 'music cap60', musicCap: 60 },
    { ...IX, tag: 'idle' },
    { ...IX, tag: 'idle noRoom', noRoom: true },
    { ...IX, tag: 'idle noBeds', noBeds: true },
    { ...IX, tag: 'idle noRoom noBeds', noRoom: true, noBeds: true },
  ] as SceneOpts[]) {
    try { res.push(await scene(o)); } catch (err) { res.push({ scene: o.kind, error: String(err) }); }
  }
  return res;
};
