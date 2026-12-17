// First-person swing paths at any analog angle: cuts made from one recipe by the way the blade moves, blended into the thrust.
import type { ArcKey, SwingArcDef, ViewmodelDef } from '../../types';
import { blendShape, thrustShare } from '../../content';
import { swingOut, type Pose3 } from './viewPose';
import { elbowOf } from './viewArm';

type V3 = [number, number, number];

/**
 * A cut whose blade moves along screen angle `a` (radians, 0 = right, PI/2 = down): drawn back against that way, through
 * the hit in front, out the other side, the hand curving about a pivot behind it (below it for a chop).
 */
export function cutArc(vm: ViewmodelDef, a: number): SwingArcDef {
  const c = vm.cut;
  // The way it moves in view terms (x right, y up).
  const mx = Math.cos(a);
  const my = -Math.sin(a);
  const down = Math.max(0, -my);
  const hand = (s: number, sink: number): V3 => [c.hit[0] + mx * c.travel * s, c.hit[1] + my * c.travel * s, c.hit[2] - sink];
  const blade = (k: readonly [number, number, number]): V3 => [mx * k[0], my * k[0] + k[2] * down, k[1]];
  const roll = -mx * c.roll.side + Math.abs(my) * c.roll.down;
  const key = (at: V3, d: V3): ArcKey => ({ at, d, roll });
  return {
    pivot: [c.hit[0], c.hit[1] - c.drop * Math.abs(my), c.hit[2] - c.back],
    from: key(hand(-1, c.sink), blade(c.blade.from)),
    hit: key(hand(0, 0), blade(c.blade.hit)),
    to: key(hand(c.follow.travel, c.sink * c.follow.sink), blade(c.blade.to)),
  };
}

/**
 * The path for analog angle `a`, `wind` (0..1) of the way from the thrust to it: angles near straight up are the
 * thrust, and a blow barely leaning any way (a slow turn of the view) stays mostly a thrust.
 */
export function arcFor(vm: ViewmodelDef, a: number, wind = 1): SwingArcDef {
  const k = 1 - (1 - thrustShare(a)) * Math.max(0, Math.min(1, wind));
  if (k >= 1) return vm.thrust;
  return k <= 0 ? cutArc(vm, a) : blendShape(cutArc(vm, a), vm.thrust, k);
}

/** A blow's hold on the wrist: how much it counts, the plane the blade sweeps (unit normal), which way round it the forearm lies, and the roll. */
export interface BladeLock {
  k: number;
  n: V3;
  s: number;
  /** 0 for a thrust, 1 for a full sweep: how much the true edge leads. */
  sweep: number;
  roll: number;
}

/** Takes `arc`'s sweep as the blow's hold on the wrist, easing `lock.k` toward `want` (0..1) and its roll from the hit. */
export function lockTo(vm: ViewmodelDef, arc: SwingArcDef, lock: BladeLock, want: number, rate: number, dt: number): void {
  const a = norm3([...arc.from.d]);
  const b = norm3([...arc.to.d]);
  const c: V3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const t = Math.min(1, Math.hypot(...c) / 0.5);
  lock.sweep = t * t * (3 - 2 * t);
  let n = norm3(c);
  // A thrust sweeps no plane: the forearm lies below the blade.
  if (Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) > 0.97) n = norm3([a[2], 0, -a[0]]);
  const h = arc.hit;
  const at = { x: h.at[0], y: h.at[1], z: h.at[2] };
  const E = elbowOf(at, 1, vm.hands.arm);
  const ik = norm3([E.x - at.x, E.y - at.y, E.z - at.z]);
  const d = norm3([...h.d]);
  const w = vm.motion.wrist;
  const plus = back(d, n, w);
  const minus = back(d, n, -w);
  lock.n = n;
  lock.s = dot3(plus, ik) >= dot3(minus, ik) ? 1 : -1;
  lock.roll = h.roll;
  lock.k += (want - lock.k) * (1 - Math.exp(-rate * dt));
}

/**
 * Holds the wrist through a blow (`lock.k` of the way): the forearm runs back from the hand `motion.wrist` rad off the
 * blade's line, turned in the sweep's plane, and the roll is kept, so hand, forearm and blade turn as one with no twist
 * from the end of the wind-up to the end of the swing. Writes the roll into `p` and the forearm's way into `fore`.
 */
export function lockBlade(vm: ViewmodelDef, p: Pose3, lock: BladeLock, fore: { x: number; y: number; z: number; k: number }): void {
  fore.k = lock.k;
  if (lock.k <= 1e-3) return;
  const F = back(norm3([p.dx, p.dy, p.dz]), lock.n, vm.motion.wrist * lock.s);
  p.roll += (lock.roll - p.roll) * lock.k;
  fore.x = F[0];
  fore.y = F[1];
  fore.z = F[2];
}

/** Back along blade `d`, turned `an` rad toward the sweep's plane normal `n` side (about the line square to both). */
function back(d: V3, n: V3, an: number): V3 {
  const k = dot3(n, d);
  const m = norm3([n[0] - d[0] * k, n[1] - d[1] * k, n[2] - d[2] * k]);
  return rot([-d[0], -d[1], -d[2]], m, an);
}
const dot3 = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** `v` turned `an` rad about unit `u`. */
function rot(v: V3, u: V3, an: number): V3 {
  const c = Math.cos(an);
  const s = Math.sin(an);
  const d = dot3(u, v);
  return [v[0] * c + (u[1] * v[2] - u[2] * v[1]) * s + u[0] * d * (1 - c), v[1] * c + (u[2] * v[0] - u[0] * v[2]) * s + u[1] * d * (1 - c), v[2] * c + (u[0] * v[1] - u[1] * v[0]) * s + u[2] * d * (1 - c)];
}

const norm3 = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** The follow-through `f` (0..1) of the way after the hit, into `cur`. */
export function followThrough(vm: ViewmodelDef, arc: SwingArcDef, f: number, cur: Pose3): void {
  const mo = vm.motion;
  Object.assign(cur, swingOut(arc, f, mo.whip, mo.edge, mo.settle, mo.turn));
}
