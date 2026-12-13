// First-person view feel, headless: the view moves evenly between world steps, and blows and landings jolt it smoothly and gently.
import { TickClock } from '../src/clock';
import { CameraJolt } from '../src/render/cameraJolt';
import { CONTENT } from '../src/content';
import type { SimEvent } from '../src/types';
import { check, makeRng, spawner, world } from './smokeKit';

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

// --- Jolts of the view (render/cameraJolt.ts, content/viewFeel.ts).
const feel = CONTENT.viewFeel;
const { sim, me } = world();
const foe = spawner(sim).spawn('wolf', me.pos.x, me.pos.y + 2);
me.angle = 0;
type Track = { peak: { yaw: number; pitch: number; roll: number }; end: number; worstStep: number; path: number };
function track(events: SimEvent[], hz: number, seconds = 1.5, scale = 1): Track {
  const j = new CameraJolt();
  for (const e of events) j.onEvent(e, sim.state, me, feel);
  const peak = { yaw: 0, pitch: 0, roll: 0 };
  let last = { yaw: 0, pitch: 0, roll: 0 };
  let worstStep = 0;
  let path = 0;
  let end = 0;
  for (let k = 0; k < seconds * hz; k++) {
    const o = { ...j.step(1 / hz, feel, scale) };
    for (const a of ['yaw', 'pitch', 'roll'] as const) if (Math.abs(o[a]) > Math.abs(peak[a])) peak[a] = o[a];
    const d = Math.hypot(o.yaw - last.yaw, o.pitch - last.pitch, o.roll - last.roll);
    worstStep = Math.max(worstStep, d * hz);
    path += d;
    last = o;
    end = Math.hypot(o.yaw, o.pitch, o.roll);
  }
  return { peak, end, worstStep, path };
}
const deg = (r: number): string => `${((r * 180) / Math.PI).toFixed(2)}°`;
const hit = (damage: number, source = foe.id): SimEvent => ({ type: 'hit', target: me.id, source, damage, blocked: false, parried: false, x: me.pos.x, y: me.pos.y, z: me.z + 1 });
const left = track([hit(10)], 60);
check('a blow from your right turns the view away to the left and leans it, then it settles', left.peak.yaw < -0.01 && left.peak.yaw > -0.05 && left.peak.roll < 0 && left.end < 0.002, `turn ${deg(left.peak.yaw)}, lean ${deg(left.peak.roll)}, after 1.5 s ${deg(left.end)}`);
const big = track([hit(200)], 60);
check('even a huge blow keeps the view within a few degrees', Math.abs(big.peak.yaw) < 0.06 && Math.abs(big.peak.pitch) < 0.06 && Math.abs(big.peak.roll) < 0.06, `${deg(big.peak.yaw)} ${deg(big.peak.pitch)} ${deg(big.peak.roll)}`);
const slow = track([hit(25)], 50);
const fast = track([hit(25)], 240);
check('the same blow moves the view alike at 50 and 240 frames a second (smooth, not a fresh jump each frame)', Math.abs(slow.path - fast.path) / fast.path < 0.25 && fast.worstStep < 1.5, `path ${deg(slow.path)} vs ${deg(fast.path)}, fastest ${deg(fast.worstStep)}/s`);
const land = (speed: number): SimEvent => ({ type: 'land', entity: me.id, speed });
check('a plain jump lands without shaking the view; a long fall does', track([land(7.3)], 60).path < 1e-6 && track([land(14)], 60).path > 0.005);
check('screen shake off stills every jolt', track([hit(40), land(16)], 60, 1.5, 0).path === 0);
const mine: SimEvent = { type: 'hit', target: foe.id, source: me.id, damage: 12, blocked: false, parried: false, x: foe.pos.x, y: foe.pos.y, z: 1, power: 0.5 };
const landed = track([mine], 60);
check('your own blow landing only trembles the view a little', landed.path > 0 && Math.hypot(landed.peak.yaw, landed.peak.pitch, landed.peak.roll) < 0.01, deg(Math.hypot(landed.peak.yaw, landed.peak.pitch, landed.peak.roll)));
