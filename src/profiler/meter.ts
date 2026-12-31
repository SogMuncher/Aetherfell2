// The profiler's stopwatch: time of each measured part by itself (without the parts inside it), on the processor and the graphics card

/** More frames than this waiting for the graphics card's answer: the oldest goes on without it. */
const LATE = 10;
/** One frame in this many asks the graphics card for the time of every pass; the others only for the whole. */
const SPLIT = 16;

/** One frame, from its start to the next one's. */
export interface FrameTimes {
  /** Start (ms, the page's clock) and length (ms). */
  t0: number;
  ms: number;
  /** ms by section, each without what was measured inside it. */
  self: Float64Array;
  /** Graphics card ms: the whole frame (-1: no answer), and by section on the few frames that ask (`split`). */
  gpu: number;
  split: boolean;
  passes: Float64Array;
  /** The browser's own work after the frame's scripts: style, layout, paint. */
  page: number;
  /** World steps run in it. */
  steps: number;
}

interface Timer {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

interface Asked {
  q: WebGLQuery;
  frame: FrameTimes;
  /** The pass timed; -1 the whole frame. */
  pass: number;
}

export class Meter {
  readonly names: string[] = [];
  private readonly stack: number[] = [];
  private mark = 0;
  private cur: FrameTimes | null = null;
  private readonly closed: FrameTimes[] = [];
  private readonly spare: FrameTimes[] = [];
  private frames = 0;

  private gl: WebGL2RenderingContext | null = null;
  private timer: Timer | null = null;
  private readonly asked: Asked[] = [];
  private readonly free: WebGLQuery[] = [];
  private readonly passes: number[] = [];
  private open = false;

  constructor(private readonly now: () => number = () => performance.now()) {}

  section(name: string): number {
    const at = this.names.indexOf(name);
    return at >= 0 ? at : this.names.push(name) - 1;
  }

  /** The graphics card can be timed (never known before the first picture). */
  get timesGpu(): boolean {
    return this.timer !== null;
  }

  useCard(gl: WebGL2RenderingContext | null): void {
    if (gl === this.gl) return;
    this.dropAsked();
    this.gl = gl;
    this.timer = gl ? (gl.getExtension('EXT_disjoint_timer_query_webgl2') as Timer | null) : null;
  }

  begin(i: number): void {
    const t = this.now();
    const top = this.stack[this.stack.length - 1];
    if (top !== undefined && this.cur) this.cur.self[top] = (this.cur.self[top] ?? 0) + t - this.mark;
    this.stack.push(i);
    this.mark = t;
  }

  end(): void {
    const t = this.now();
    const top = this.stack.pop();
    if (top !== undefined && this.cur) this.cur.self[top] = (this.cur.self[top] ?? 0) + t - this.mark;
    this.mark = t;
  }

  /** Drawing starts (`i` stands for what no pass inside claims). Only one of the card's stopwatches runs at a time, so passes are timed as stretches laid end to end. */
  beginDraw(i: number): void {
    this.begin(i);
    this.passes.push(i);
    if (this.passes.length === 1) this.ask(this.cur?.split ? i : -1);
    else if (this.cur?.split) this.ask(i);
  }

  endDraw(): void {
    this.passes.pop();
    const outer = this.passes[this.passes.length - 1];
    if (outer === undefined) this.stopAsking();
    else if (this.cur?.split) this.ask(outer);
    this.end();
  }

  /** ms measured so far in this frame. */
  get spent(): number {
    let sum = 0;
    if (this.cur) for (const v of this.cur.self) sum += v;
    return sum;
  }

  step(): void {
    if (this.cur) this.cur.steps++;
  }

  page(ms: number): void {
    if (this.cur) this.cur.page = ms;
  }

  /** A frame starts at `now`: the one before it is over (returned as it stands, its graphics time still to come). */
  next(now: number): FrameTimes | null {
    const was = this.cur;
    if (was) {
      was.ms = now - was.t0;
      this.closed.push(was);
    }
    const n = this.names.length;
    let f = this.spare.pop();
    if (!f || f.self.length !== n) f = { t0: 0, ms: 0, self: new Float64Array(n), gpu: -1, split: false, passes: new Float64Array(n), page: 0, steps: 0 };
    f.self.fill(0);
    f.passes.fill(0);
    Object.assign(f, { t0: now, ms: 0, gpu: -1, page: 0, steps: 0, split: this.timer !== null && ++this.frames % SPLIT === 0 });
    this.cur = f;
    return was;
  }

  /** Hands over every closed frame whose graphics time is known, oldest first (`all`: ready or not). Each is only good during the call. */
  settle(take: (f: FrameTimes) => void, all = false): void {
    this.read();
    for (let f = this.closed[0]; f; f = this.closed[0]) {
      const waits = this.asked.some((a) => a.frame === f);
      if (waits && !all && this.closed.length <= LATE) return;
      if (waits) {
        for (const a of this.asked.filter((x) => x.frame === f)) this.letGo(a);
        f.gpu = -1;
        f.split = false;
      }
      this.closed.shift();
      take(f);
      this.spare.push(f);
    }
  }

  /** Forgets the frame under way and those not handed over (the page was hidden, the game was not running). */
  skip(): void {
    this.dropAsked();
    this.closed.length = 0;
    this.cur = null;
  }

  dispose(): void {
    this.skip();
    for (const q of this.free) this.gl?.deleteQuery(q);
    this.free.length = 0;
  }

  private ask(pass: number): void {
    const { gl, timer, cur } = this;
    this.stopAsking();
    if (!gl || !timer || !cur) return;
    const q = this.free.pop() ?? gl.createQuery();
    if (!q) return;
    gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
    this.open = true;
    this.asked.push({ q, frame: cur, pass });
  }

  private stopAsking(): void {
    if (this.open && this.gl && this.timer) this.gl.endQuery(this.timer.TIME_ELAPSED_EXT);
    this.open = false;
  }

  private read(): void {
    const { gl, timer } = this;
    if (!gl || !timer) return;
    for (let a = this.asked[0]; a && a.frame !== this.cur; a = this.asked[0]) {
      if (!gl.getQueryParameter(a.q, gl.QUERY_RESULT_AVAILABLE)) return;
      // The card's clock jumped (it changed speed or was taken away): what it says of these frames is worth nothing.
      if (gl.getParameter(timer.GPU_DISJOINT_EXT)) return this.dropAsked();
      const ms = (gl.getQueryParameter(a.q, gl.QUERY_RESULT) as number) / 1e6;
      a.frame.gpu = Math.max(0, a.frame.gpu) + ms;
      if (a.pass >= 0) a.frame.passes[a.pass] = (a.frame.passes[a.pass] ?? 0) + ms;
      this.letGo(a);
    }
  }

  private letGo(a: Asked): void {
    this.asked.splice(this.asked.indexOf(a), 1);
    this.free.push(a.q);
  }

  private dropAsked(): void {
    this.stopAsking();
    for (const a of this.asked) {
      a.frame.gpu = -1;
      a.frame.split = false;
      this.gl?.deleteQuery(a.q);
    }
    this.asked.length = 0;
  }
}
