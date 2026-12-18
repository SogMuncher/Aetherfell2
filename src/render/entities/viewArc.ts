// First-person swing paths at any analog angle: cuts made from one recipe by the way the blade moves, blended into the thrust.
import type { ArcKey, SwingArcDef, ViewmodelDef } from '../../types';
import { blendShape, thrustShare } from '../../content';
import { swingOut, type Pose3 } from './viewPose';

type V3 = [number, number, number];

/**
 * A cut whose blade moves along screen angle `a` (radians, 0 = right, PI/2 = down). The sweep's plane holds the line of
 * sight and that screen way, so the whole blade slides across the view at one steady slant: hand, blade and forearm turn
 * as one stiff piece on a wide arc about a pivot far behind, so it nearly slides: the forearm pulls ahead and the blade trails `lead` rad back.
 */
export function cutArc(vm: ViewmodelDef, a: number): SwingArcDef {
  const c = vm.cut;
  const m: V3 = [Math.cos(a), -Math.sin(a), 0];
  const n: V3 = [-m[1], m[0], 0];
  // Nudged off the eye toward the shoulder, so the blade shows a sliver of depth instead of a perfect line.
  const sd = shoulderSide(vm, n) * c.drop;
  const P: V3 = [n[0] * sd + m[0] * c.side, n[1] * sd + m[1] * c.side, c.back];
  const roll = -m[0] * c.roll.side + Math.abs(m[1]) * c.roll.down;
  const key = (an: number): ArcKey => {
    const o: V3 = [m[0] * Math.sin(an), m[1] * Math.sin(an), Math.cos(an)];
    return { at: [P[0] + o[0] * c.reach, P[1] + o[1] * c.reach, P[2] + o[2] * c.reach], d: bladeOn(vm, n, o), roll };
  };
  return { pivot: P, from: key(-c.sweep.from), hit: key(0), to: key(c.sweep.to) };
}

/** +1 or -1: which side of a sweep turning about `n` the shoulder is on. */
const shoulderSide = (vm: ViewmodelDef, n: V3): number => {
  const s = vm.hands.arm.shoulder;
  return n[0] * s.x + n[1] * s.y + n[2] * s.z >= 0 ? 1 : -1;
};

/** The blade's way for a hand `o` (unit, from the pivot) round a sweep turning about `n`: `cut.lead` rad ahead of straight out. */
export function bladeOn(vm: ViewmodelDef, n: V3, o: V3): V3 {
  const l = vm.cut.lead;
  const t = cross3(n, o);
  return norm3([o[0] * Math.cos(l) + t[0] * Math.sin(l), o[1] * Math.cos(l) + t[1] * Math.sin(l), o[2] * Math.cos(l) + t[2] * Math.sin(l)]);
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
  /** 0 for a thrust, 1 for a full sweep: how much the true edge leads. */
  sweep: number;
  /** The sweep's pivot: the blade's way is set from where the hand is round it. */
  p: V3;
  roll: number;
  /** The hit's blade and the forearm the hand holds there. */
  d: V3;
  f: V3;
  /** Rad the wrist has the tip cocked back against the cut's way (negative: flung on past). */
  c: number;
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
  const d = norm3([...h.d]);
  lock.n = n;
  lock.roll = h.roll;
  // The forearm runs from the blade's line `cut.low` of the way round toward the shoulder, so it leaves the view low and
  // never crosses it; at least `cut.wrist` rad off the line, which the grip's slant takes up (the wrist stays straight).
  const sh = vm.hands.arm.shoulder;
  const sw = norm3([sh.x - at.x, sh.y - at.y, sh.z - at.z]);
  const kd = -dot3(sw, d);
  const us = norm3([sw[0] + d[0] * kd, sw[1] + d[1] * kd, sw[2] + d[2] * kd]);
  // A thrust's forearm runs on the blade's line, just above it (the pommel under the wrist, thumb on top); from the shoulder side the palm would face up.
  const ku = -d[1];
  const uu = norm3([d[0] * ku, 1 + d[1] * ku, d[2] * ku]);
  const k = lock.sweep;
  const u = norm3([uu[0] + (us[0] - uu[0]) * k, uu[1] + (us[1] - uu[1]) * k, uu[2] + (us[2] - uu[2]) * k]);
  const an = vm.cut.stab + (Math.max(vm.cut.wrist, Math.acos(Math.max(-1, Math.min(1, kd))) * vm.cut.low) - vm.cut.stab) * k;
  const cq = Math.cos(an);
  const sq = Math.sin(an);
  lock.d = d;
  const f: V3 = [-d[0] * cq + u[0] * sq, -d[1] * cq + u[1] * sq, -d[2] * cq + u[2] * sq];
  // Never aimed much straight back at the eye: end-on, its cut end shows as a club.
  // A thrust's runs straight back at you, as a real arm's does; the fade past the wrist keeps it a stub.
  const fz = Math.max(f[2], -(1 + (vm.cut.face - 1) * k));
  const fl = Math.hypot(f[0], f[1]) || 1;
  const fs = Math.sqrt(1 - fz * fz) / fl;
  lock.f = [f[0] * fs, f[1] * fs, fz];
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
  // The hit's forearm turned with the blade about the blow's axis: stiff, so the wrist never bends.
  const D: V3 = [p.dx, p.dy, p.dz];
  const F = rot(lock.f, lock.n, Math.atan2(dot3(lock.n, cross3(lock.d, D)), dot3(lock.d, D)));
  // The wrist alone cocks the tip back in the wind-up and flings it past after the hit; the forearm stays where it was.
  const ck = lock.c * lock.k * lock.sweep;
  if (ck !== 0) {
    const B = rot(D, lock.n, -ck);
    p.dx = B[0];
    p.dy = B[1];
    p.dz = B[2];
  }
  p.roll += (lock.roll - p.roll) * lock.k;
  fore.x = F[0];
  fore.y = F[1];
  fore.z = F[2];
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
