// How a body's parts turn one after another in its pictures: the head leads (and watches its foe), the chest follows, the hips and legs come last and settle; sidesteps and backing off
import type { Entity, MotionDef } from '../../types';
import { TICK_DT } from '../../types';

const DEG = Math.PI / 180;
const wrap = (a: number): number => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
const clamp = (v: number, m: number): number => Math.max(-m, Math.min(m, v));
/** Degrees of the whole upper body's twist between the pictures painted for it, and how far past halfway to the next before it changes (no flicker). */
const TWIST_STEP = 20;
const TWIST_STICK = 0.7;
/** Most steps of twist either way. */
const TWIST_LEVELS = 4;
const TWIST_KEYS = Array.from({ length: TWIST_LEVELS * 2 + 1 }, (_, i) => (i === TWIST_LEVELS ? '' : `t${i - TWIST_LEVELS}`));
/** How far to the side of where it faces (degrees) the way it goes must be before it sidesteps, and before it backs off. */
const SIDESTEP = 50;
const BACKING = 125;
/** Springiness of the hips settling (under 1 swings a little past, then back: follow-through). */
const SETTLE = 0.72;
/** Standing, the feet stay put until the body above has turned this share of its twist; then they step round under it. */
const PLANT = 0.85;
/** Once stepping round, how near (radians) the feet come under the body before they stop. */
const SETTLED = 0.08;

/** A body's turning, kept between pictures (render side only). */
export interface BodyTurn {
  /** Where the hips and legs face (world radians), and how fast they turn. */
  hips: number;
  spin: number;
  /** Its facing at the last sim step it was seen at, and how fast that facing turned (radians a second, smoothed). */
  was: number;
  age: number;
  rate: number;
  /** How far the upper body is twisted over the hips, in steps of TWIST_STEP degrees. */
  level: number;
  /** Standing, it has begun stepping its feet round under itself and goes on until they are there. */
  stepping: boolean;
}

/** What its picture shows this moment. */
export interface Turned {
  /** World radians the whole picture faces (its hips). */
  facing: number;
  /** Yaw of each joint role over the hips (degrees, a body's own left positive) and the picture key for it. */
  twist: Readonly<Record<string, number>>;
  key: string;
  /** Walking backwards (its walk plays in reverse), stepping sideways, or shuffling round on the spot (radians a second). */
  back: boolean;
  side: boolean;
  shuffle: number;
}

const out: { facing: number; twist: Record<string, number>; key: string; back: boolean; side: boolean; shuffle: number } = { facing: 0, twist: {}, key: '', back: false, side: false, shuffle: 0 };

/**
 * Turns `t` on by `dt` seconds for body `e` with motion row `m`; `foe` is where whatever it fights stands (it looks
 * there while it can). Reads only what every friend's game has (facing, speed, its target), so all see the same.
 */
export function turnBody(t: BodyTurn | undefined, e: Entity, m: MotionDef, dt: number, foe: { x: number; y: number } | undefined): [BodyTurn, Turned] {
  const look = e.angle;
  if (!t) t = { hips: look, spin: 0, was: look, age: e.age, rate: 0, level: 0, stepping: false };
  if (e.age !== t.age) {
    const raw = wrap(look - t.was) / (Math.max(1, e.age - t.age) * TICK_DT);
    t.rate = t.rate * 0.4 + raw * 0.6;
    t.was = look;
    t.age = e.age;
  }
  const reach = m.reach * DEG;
  // The head leads a turn by where the turn is heading, or watches the foe while it is within the neck's reach.
  let head = look + clamp(t.rate * m.lead, reach * 0.6);
  if (foe) {
    const at = Math.atan2(foe.y - e.pos.y, foe.x - e.pos.x);
    if (Math.abs(wrap(at - look)) < reach) head = at;
  }
  // Where the hips want to face: toward the way it goes (a sidestep turns them only so far), or planted while standing.
  const speed = Math.hypot(e.vel.x, e.vel.y);
  let want = t.hips;
  let back = false;
  let side = false;
  const hips = m.hips * DEG;
  if (speed > 0.3) {
    const rel = wrap(Math.atan2(e.vel.y, e.vel.x) - look);
    const off = Math.abs(rel) / DEG;
    back = off > BACKING;
    side = !back && off > SIDESTEP && hips > 0;
    want = back ? look + clamp(wrap(rel + Math.PI), hips) : side ? look + clamp(rel, hips * 0.4) : look + clamp(rel, hips);
  } else {
    const off = Math.abs(wrap(look - t.hips));
    t.stepping = off > (t.stepping ? SETTLED : Math.max(hips, reach * PLANT));
    if (t.stepping) want = look;
  }
  if (speed > 0.3) t.stepping = false;
  // Hips follow on a spring over `lag` seconds, a little past and back.
  const w = 2 / Math.max(0.02, m.lag);
  const steps = Math.max(1, Math.ceil(dt / 0.01));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    t.spin += (w * w * wrap(want - t.hips) - 2 * SETTLE * w * t.spin) * h;
    t.hips = wrap(t.hips + t.spin * h);
  }
  // Never twisted further than the body bends: past it, the hips are dragged round.
  const over = wrap(look - t.hips);
  if (Math.abs(over) > reach) t.hips = wrap(look - clamp(over, reach));

  // One twist for the whole upper body (so a picture is one of a few, not one per mix of joints), shared out by the
  // body's row: the chest takes its share of the turn over the hips, the neck and head the rest and the lead.
  const body = wrap(look - t.hips) / DEG;
  const lead = clamp(wrap(head - look), reach) / DEG;
  const total = body + lead;
  const was = t.level;
  t.level = Math.abs(total / TWIST_STEP - was) > 0.5 + TWIST_STICK * 0.5 ? clamp(Math.round(total / TWIST_STEP), TWIST_LEVELS) : was;
  const tw = out.twist;
  for (const r in tw) delete tw[r];
  if (t.level !== 0) {
    const all = t.level * TWIST_STEP;
    const chest = m.twist.torso ?? 0;
    let upper = 0;
    for (const r in m.twist) if (r !== 'torso') upper += m.twist[r] ?? 0;
    // Our angles grow to the right; a body's own yaw grows to its left.
    for (const r in m.twist) tw[r] = -(r === 'torso' ? chest * all : ((m.twist[r] ?? 0) / (upper || 1)) * (1 - chest) * all);
  }
  const key = TWIST_KEYS[t.level + TWIST_LEVELS] ?? '';
  out.facing = t.hips;
  out.key = key;
  out.back = back;
  out.side = side;
  out.shuffle = speed > 0.3 ? 0 : Math.abs(t.spin);
  return [t, out];
}
