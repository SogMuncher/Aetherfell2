// First-person view feel, headless: frames drawn between world steps move the view evenly at any refresh rate.
import { TickClock } from '../src/clock';
import { makeRng, check } from './smokeKit';

const STEP = 50;
const SPEED = 5;

/**
 * Walks a body at a steady speed and draws it at `hz` while a background ticker (every ~15 ms, late by up to `late` ms)
 * and every frame both run due steps. Returns the worst and the spread of each frame's move against the steady one.
 */
function frames(hz: number, late: number, seed: number): { worst: number; spread: number } {
  const rng = makeRng(seed);
  const clock = new TickClock(STEP, 0);
  let prev = 0;
  let pos = 0;
  const step = (now: number): void => {
    for (let n = clock.advance(now, true); n > 0; n--) {
      prev = pos;
      pos += SPEED * (STEP / 1000);
    }
  };
  // The ticker wakes every ~15 ms, each wake up to `late` ms after it was meant to (a busy page).
  let tick = rng.range(0, 15);
  let wake = tick + rng.range(0, late);
  let drawn: number | null = null;
  let worst = 0;
  let sum = 0;
  let sq = 0;
  let count = 0;
  const frameMs = 1000 / hz;
  for (let k = 1; k < hz * 6; k++) {
    const t = k * frameMs;
    while (wake < t) {
      step(wake);
      tick += 15 + rng.range(-1, 2);
      wake = Math.max(wake, tick + rng.range(0, late));
    }
    // A frame runs the steps due by its own time, then draws at that time.
    step(t);
    const x = prev + (pos - prev) * clock.alpha(t);
    if (drawn !== null && k > hz) {
      const err = (x - drawn) / ((SPEED * frameMs) / 1000) - 1;
      worst = Math.max(worst, Math.abs(err));
      sum += err;
      sq += err * err;
      count++;
    }
    drawn = x;
  }
  const mean = sum / count;
  return { worst, spread: Math.sqrt(sq / count - mean * mean) };
}

for (const hz of [60, 75, 120, 144, 240]) {
  const r = frames(hz, 4, hz);
  // Timed from when a step ran (not when it fell due), frames lurched by up to two thirds of their move at 144 Hz.
  check(`walking at ${hz} Hz moves the view evenly each frame`, r.worst < 0.1 && r.spread < 0.05, `worst ${(r.worst * 100).toFixed(0)}% off, spread ${(r.spread * 100).toFixed(0)}%`);
}

const c = new TickClock(STEP, 0);
check('a long stall is dropped, not caught up in a burst', c.advance(2000, true) <= 5 && c.advance(2001, true) === 0);
check('a paused clock runs no steps and draws at the newest step', c.advance(3000, false) === 0 && c.alpha(3000) === 0);
