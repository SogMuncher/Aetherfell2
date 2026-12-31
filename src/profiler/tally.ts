// What the profiler keeps of the frames it sees: never the frames themselves, only sums, spreads and the worst moments, so an hour costs no more than a minute
import type { FrameTimes } from './meter';

/** How a time is spread, to within a few percent, in steps that grow with it (0.02 ms .. minutes). */
export class Spread {
  private static readonly LOW = 0.02;
  private static readonly STEP = Math.log(1.06);
  private readonly bins = new Uint32Array(280);
  n = 0;
  sum = 0;
  max = 0;

  add(ms: number): void {
    const b = ms <= Spread.LOW ? 0 : Math.min(this.bins.length - 1, Math.ceil(Math.log(ms / Spread.LOW) / Spread.STEP));
    this.bins[b] = (this.bins[b] ?? 0) + 1;
    this.n++;
    this.sum += ms;
    if (ms > this.max) this.max = ms;
  }

  join(o: Spread): void {
    for (let i = 0; i < this.bins.length; i++) this.bins[i] = (this.bins[i] ?? 0) + (o.bins[i] ?? 0);
    this.n += o.n;
    this.sum += o.sum;
    this.max = Math.max(this.max, o.max);
  }

  get mean(): number {
    return this.n ? this.sum / this.n : 0;
  }

  /** The time a share `p` of them stay within. */
  at(p: number): number {
    let left = Math.ceil(this.n * p);
    for (let i = 0; i < this.bins.length; i++) {
      left -= this.bins[i] ?? 0;
      if (left <= 0 && this.n) return Math.min(this.max, Spread.LOW * Math.exp(Spread.STEP * (i - 0.5)));
    }
    return this.max;
  }

  /** Mean of the slowest share `p`: "1% low" as frames a second is 1000 over it. */
  slowest(p: number): number {
    const want = Math.max(1, Math.round(this.n * p));
    let [left, sum] = [want, 0];
    for (let i = this.bins.length - 1; i >= 0 && left > 0; i--) {
      const n = Math.min(left, this.bins[i] ?? 0);
      sum += n * Math.min(this.max, Spread.LOW * Math.exp(Spread.STEP * (i - 0.5)));
      left -= n;
    }
    return sum / want;
  }
}

/** Where and in what state the game is, looked at a few times a second. */
export interface Scene {
  place: string;
  x: number;
  y: number;
  hour: number;
  rain: number;
  things: number;
  /** Things that move or think. */
  lively: number;
  /** Background work waiting for a core. */
  jobs: number;
  /** Lines drawn (the picture's height). */
  lines: number;
}

/** A stretch of the session, or all the time spent in one kind of place. */
export interface Stretch {
  from: number;
  to: number;
  frame: Spread;
  cpu: number;
  gpu: number;
  gpuN: number;
  self: Float64Array;
  scene: Scene;
}

export interface Moment {
  at: number;
  t0: number;
  ms: number;
  gpu: number;
  page: number;
  steps: number;
  /** ms no part, paint or graphics time accounts for: how the browser itself held the page. */
  unknown: number;
  cause: string;
  parts: [string, number][];
  place: string;
  note: string;
}

/** Slow: this many times the usual frame, and never less than `LEAST` ms. */
const SLOW = 1.8;
const LEAST = 25;
const WORST = 10;
/** Worst moments lie at least this far apart (s), or one bad spot would fill the list. */
const APART = 3;
const ROWS = 24;
const ROW_SECONDS = 5;

const newStretch = (at: number, n: number, scene: Scene): Stretch => ({ from: at, to: at, frame: new Spread(), cpu: 0, gpu: 0, gpuN: 0, self: new Float64Array(n), scene });

export class Tally {
  readonly frame = new Spread();
  readonly cpu = new Spread();
  readonly gpu = new Spread();
  readonly page = new Spread();
  readonly parts: Spread[] = [];
  /** Graphics time by pass, over the frames that asked. */
  readonly passes: Spread[] = [];
  readonly places = new Map<string, Stretch>();
  rows: Stretch[] = [];
  private rowSeconds = ROW_SECONDS;
  readonly causes = new Map<string, { n: number; over: number; worst: number }>();
  worst: Moment[] = [];
  over = { ms33: 0, ms50: 0, ms100: 0 };
  /** Frames that ran several world steps to catch up. */
  caughtUp = 0;
  slow = 0;
  private usual = 16.7;

  constructor(private readonly names: readonly string[]) {}

  /** A frame of this length is a hitch. */
  isSlow(ms: number): boolean {
    return ms > Math.max(LEAST, this.usual * SLOW);
  }

  /** `note`: what was going on, asked for only when the frame is one of the worst. */
  add(f: FrameTimes, at: number, scene: Scene, note: string): void {
    const n = this.names.length;
    let cpu = 0;
    for (let i = 0; i < n; i++) {
      const v = f.self[i] ?? 0;
      cpu += v;
      (this.parts[i] ??= new Spread()).add(v);
      if (f.split) (this.passes[i] ??= new Spread()).add(f.passes[i] ?? 0);
    }
    if (this.isSlow(f.ms)) this.hitch(f, at, cpu, scene, note);
    this.frame.add(f.ms);
    this.cpu.add(cpu);
    this.page.add(f.page);
    if (f.gpu >= 0) this.gpu.add(f.gpu);
    if (f.ms > 33.5) this.over.ms33++;
    if (f.ms > 50) this.over.ms50++;
    if (f.ms > 100) this.over.ms100++;
    if (f.steps > 1) this.caughtUp++;
    if (this.frame.n % 60 === 0) this.usual = this.frame.at(0.5);
    let p = this.places.get(scene.place);
    if (!p) this.places.set(scene.place, (p = newStretch(at, n, scene)));
    this.fill(p, f, at, cpu);
    let row = this.rows[this.rows.length - 1];
    if (!row || at - row.from >= this.rowSeconds) {
      if (this.rows.length >= ROWS) this.fold();
      this.rows.push((row = newStretch(at, n, scene)));
    }
    this.fill(row, f, at, cpu);
  }

  private fill(s: Stretch, f: FrameTimes, at: number, cpu: number): void {
    s.to = at;
    s.frame.add(f.ms);
    s.cpu += cpu;
    if (f.gpu >= 0) {
      s.gpu += f.gpu;
      s.gpuN++;
    }
    for (let i = 0; i < s.self.length; i++) s.self[i] = (s.self[i] ?? 0) + (f.self[i] ?? 0);
  }

  /** The session has grown long: each two rows become one, twice as long. */
  private fold(): void {
    const out: Stretch[] = [];
    for (let i = 0; i < this.rows.length; i += 2) {
      const [a, b] = [this.rows[i], this.rows[i + 1]];
      if (!a) continue;
      out.push(a);
      if (!b) continue;
      // The scene shown is the one of the slower half.
      if (b.frame.mean > a.frame.mean) a.scene = b.scene;
      a.to = b.to;
      a.frame.join(b.frame);
      a.cpu += b.cpu;
      a.gpu += b.gpu;
      a.gpuN += b.gpuN;
      for (let k = 0; k < a.self.length; k++) a.self[k] = (a.self[k] ?? 0) + (b.self[k] ?? 0);
    }
    this.rows = out;
    this.rowSeconds *= 2;
  }

  /** What made this frame long: whatever took the most more than it usually does. */
  private hitch(f: FrameTimes, at: number, cpu: number, scene: Scene, note: string): void {
    this.slow++;
    const over = f.ms - this.usual;
    const extra: [string, number][] = [];
    for (let i = 0; i < this.names.length; i++) {
      const more = (f.self[i] ?? 0) - (this.parts[i]?.mean ?? 0);
      if (more > 0.5) extra.push([this.names[i] ?? '', more]);
    }
    const parts = extra.sort((a, b) => b[1] - a[1]).slice(0, 4);
    const unknown = Math.max(0, f.ms - Math.max(cpu + f.page, f.gpu, this.usual));
    const suspects: [string, number][] = [...parts, ['GPU', f.gpu >= 0 ? f.gpu - this.gpu.mean : 0], ['page layout/paint', f.page - this.page.mean], ['outside the game (browser, driver, memory clean-up, other programs)', unknown]];
    const top = suspects.reduce((a, b) => (b[1] > a[1] ? b : a));
    // Many small things a little slower at once: no one part is to blame.
    const cause = top[1] < over * 0.25 ? 'many parts a little' : top[0];
    const c = this.causes.get(cause) ?? { n: 0, over: 0, worst: 0 };
    this.causes.set(cause, c);
    c.n++;
    c.over += over;
    c.worst = Math.max(c.worst, f.ms);
    const m: Moment = { at, t0: f.t0, ms: f.ms, gpu: f.gpu, page: f.page, steps: f.steps, unknown, cause, parts, place: scene.place, note };
    const near = this.worst.find((w) => Math.abs(w.at - at) < APART);
    if (near && near.ms >= m.ms) return;
    if (near) this.worst.splice(this.worst.indexOf(near), 1);
    this.worst.push(m);
    this.worst.sort((a, b) => b.ms - a.ms);
    this.worst.length = Math.min(this.worst.length, WORST);
  }
}
