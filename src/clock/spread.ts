// How much of the next step's early work each drawn frame takes on, so every frame does a little and none does a lot

/** The most a frame gives at once (ms), however little time is left: what remains is done with the step itself. */
const MOST = 12;
/** What the early work is taken to cost before any was timed (ms). */
const GUESS = 6;
const HEAVY = 30;

/**
 * Shares the early part of each step (Simulation.ahead) out over the frames drawn before it is due. What the work costs
 * is learnt from the steps before; a frame that had a step to run leaves the work to the next ones, if there are any.
 */
export class Spread {
  private cost = GUESS;
  private spent = 0;
  private done = false;
  private stepped = false;

  /** A step was run. */
  ran(): void {
    // Not all was done ahead: it costs more than thought.
    this.cost = this.done ? this.cost * 0.9 + this.spent * 0.1 : Math.min(HEAVY, Math.max(this.cost * 1.1, this.spent));
    this.spent = 0;
    this.done = false;
    this.stepped = true;
  }

  /** One frame's share of `work` (given how long it may go on, ms; true once all is done). `left`: ms until the step is due, `frame`: ms from one frame to the next. */
  frame(left: number, frame: number, work: (more: () => boolean) => boolean): void {
    const frames = Math.floor(left / Math.max(1, frame)) + 1;
    const busy = this.stepped && frames > 1;
    this.stepped = false;
    if (this.done || busy) return;
    const from = performance.now();
    const until = from + Math.min(MOST, Math.max(1, (this.cost - this.spent) / frames));
    this.done = work(() => performance.now() < until);
    this.spent += performance.now() - from;
  }
}
