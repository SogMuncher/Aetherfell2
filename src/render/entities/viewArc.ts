// First-person swing paths at any analog angle: cuts made from one recipe by the way the blade moves, blended into the thrust.
import type { ArcKey, SwingArcDef, ViewmodelDef } from '../../types';
import { blendShape, thrustShare } from '../../content';
import { swingOut, type Pose3 } from './viewPose';
import { elbowOf } from './viewArm';

type V3 = [number, number, number];

/**
 * A cut whose blade moves along screen angle `a` (radians, 0 = right, PI/2 = down): hand, blade and forearm turn as one
 * stiff piece about the body's pivot, the forearm running back toward it and the blade `lead` rad ahead of straight out, from drawn back through the hit in front
 * to the follow-through, so nothing turns at the wrist and the edge leads the whole way.
 */
export function cutArc(vm: ViewmodelDef, a: number): SwingArcDef {
  const c = vm.cut;
  const P = c.pivot;
  const r: V3 = [c.hit[0] - P[0], c.hit[1] - P[1], c.hit[2] - P[2]];
  const R = Math.hypot(...r);
  const u = norm3([...r]);
  // The way it moves in view terms (x right, y up), squared to the arm.
  const m0: V3 = [Math.cos(a), -Math.sin(a), 0];
  const k = dot3(m0, u);
  const m = norm3([m0[0] - u[0] * k, m0[1] - u[1] * k, m0[2] - u[2] * k]);
  const my = m0[1];
  const roll = -m0[0] * c.roll.side + Math.abs(my) * c.roll.down;
  const way = (an: number): V3 => [u[0] * Math.cos(an) + m[0] * Math.sin(an), u[1] * Math.cos(an) + m[1] * Math.sin(an), u[2] * Math.cos(an) + m[2] * Math.sin(an)];
  const n = cross3(u, m);
  const key = (an: number): ArcKey => {
    const o = way(an);
    return { at: [P[0] + o[0] * R, P[1] + o[1] * R, P[2] + o[2] * R], d: bladeOn(vm, n, o), roll };
  };
  return { pivot: [P[0], P[1], P[2]], from: key(-c.sweep.from), hit: key(0), to: key(c.sweep.to) };
}

/**
 * The blade's way for a hand `o` (unit, from the pivot) round a sweep turning about `n`: `cut.lead` rad ahead of straight
 * out, lifted `cut.rise` rad off the sweep toward the upper left, so the point runs higher than the hands (a cone, not a disc).
 */
export function bladeOn(vm: ViewmodelDef, n: V3, o: V3): V3 {
  const c = vm.cut;
  const t = cross3(n, o);
  const a: V3 = [o[0] * Math.cos(c.lead) + t[0] * Math.sin(c.lead), o[1] * Math.cos(c.lead) + t[1] * Math.sin(c.lead), o[2] * Math.cos(c.lead) + t[2] * Math.sin(c.lead)];
  const up = n[0] * 0.5 - n[1] >= 0 ? -1 : 1;
  const cr = Math.cos(c.rise);
  const sr = Math.sin(c.rise) * up;
  return norm3([a[0] * cr + n[0] * sr, a[1] * cr + n[1] * sr, a[2] * cr + n[2] * sr]);
}
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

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
  /** The sweep's pivot: the blade's way is set from where the hand is round it. */
  p: V3;
  roll: number;
}

/** Takes `arc`'s sweep as the blow's hold on the wrist, easing `lock.k` toward `want` (0..1) and its roll from the hit. */
export function lockTo(vm: ViewmodelDef, arc: SwingArcDef, lock: BladeLock, want: number, rate: number, dt: number): void {
  // From the drawn-back blade to the hit's: a full sweep may pass half a turn, which would cross from and to the wrong way.
  const a = norm3([...arc.from.d]);
  const b = norm3([...arc.hit.d]);
  const c: V3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const t = Math.min(1, Math.hypot(...c) / 0.5);
  lock.sweep = t * t * (3 - 2 * t);
  // The turn axis is the hands' (they circle the pivot; a lifted blade sweeps a cone, whose ends cross off the axis).
  const pv = arc.pivot;
  const ha = norm3([arc.from.at[0] - pv[0], arc.from.at[1] - pv[1], arc.from.at[2] - pv[2]]);
  const hb = norm3([arc.hit.at[0] - pv[0], arc.hit.at[1] - pv[1], arc.hit.at[2] - pv[2]]);
  const hc = cross3(ha, hb);
  let n = Math.hypot(...hc) > 0.3 ? norm3(hc) : norm3(c);
  // A thrust sweeps no plane: the forearm lies below the blade.
  if (Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) > 0.97) n = norm3([a[2], 0, -a[0]]);
  lock.p = [pv[0], pv[1], pv[2]];
  const h = arc.hit;
  const at = { x: h.at[0], y: h.at[1], z: h.at[2] };
  const E = elbowOf(at, 1, vm.hands.arm);
  const ik = norm3([E.x - at.x, E.y - at.y, E.z - at.z]);
  const d = norm3([...h.d]);
  const w = vm.motion.wrist;
  const plus = back(d, n, w);
  const minus = back(d, n, -w);
  lock.n = n;
  // A sweep's forearm trails the blade so the knuckles lead; a thrust's lies on the side the shoulder puts it.
  lock.s = lock.sweep > 0.5 || dot3(plus, ik) >= dot3(minus, ik) ? 1 : -1;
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
  if (lock.sweep > 0) {
    // The blade's way follows only where the hand is round the pivot: the wrist cannot turn while the arc runs.
    const n = lock.n;
    const r: V3 = [p.x - lock.p[0], p.y - lock.p[1], p.z - lock.p[2]];
    const kn = dot3(r, n);
    const o = norm3([r[0] - n[0] * kn, r[1] - n[1] * kn, r[2] - n[2] * kn]);
    const D = bladeOn(vm, n, o);
    const k = lock.k * lock.sweep;
    const d = norm3([p.dx + (D[0] - p.dx) * k, p.dy + (D[1] - p.dy) * k, p.dz + (D[2] - p.dz) * k]);
    p.dx = d[0];
    p.dy = d[1];
    p.dz = d[2];
  }
  const B = back(norm3([p.dx, p.dy, p.dz]), lock.n, vm.motion.wrist * lock.s);
  // In a sweep it also angles off the plane toward the lower right by `cut.tuck`: fixed through the blow, so still stiff.
  const n = lock.n;
  const q = vm.cut.tuck * lock.sweep * (n[0] * 0.5 - n[1] >= 0 ? 1 : -1);
  const F = norm3([B[0] + n[0] * q, B[1] + n[1] * q, B[2] + n[2] * q]);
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
