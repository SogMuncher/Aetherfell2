// First-person swing paths at any analog angle: cuts made from one recipe by the way the blade moves, blended into the thrust.
import type { ArcKey, SwingArcDef, ViewmodelDef } from '../../types';
import { blendShape, thrustShare } from '../../content';
import { arcAt, heldWay, swingOut, type Pose3 } from './viewPose';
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

/**
 * Eases `out` (a unit way, `k` how much it counts) toward the plane the blade sweeps through on `arc`, `want` of it: the
 * hand turns in that plane and its back never rolls over (sign is free, so a cut back the other way keeps it).
 * A sweep under ~30 degrees (a thrust) leaves the wrist free.
 */
export function sweepPlane(arc: SwingArcDef, out: { x: number; y: number; z: number; k: number }, want: number, rate: number, dt: number): void {
  const a = arc.from.d;
  const b = arc.to.d;
  let x = a[1] * b[2] - a[2] * b[1];
  let y = a[2] * b[0] - a[0] * b[2];
  let z = a[0] * b[1] - a[1] * b[0];
  const l = Math.hypot(x, y, z) / ((Math.hypot(...a) * Math.hypot(...b)) || 1);
  const e = 1 - Math.exp(-rate * dt);
  if (l > 1e-3) {
    if (x * out.x + y * out.y + z * out.z < 0) [x, y, z] = [-x, -y, -z];
    const m = Math.hypot(x, y, z);
    const w = out.k > 0.01 ? e : 1;
    const nx = out.x + (x / m - out.x) * w;
    const ny = out.y + (y / m - out.y) * w;
    const nz = out.z + (z / m - out.z) * w;
    const nl = Math.hypot(nx, ny, nz) || 1;
    out.x = nx / nl;
    out.y = ny / nl;
    out.z = nz / nl;
  }
  const t = Math.min(1, l / 0.5);
  out.k += (want * t * t * (3 - 2 * t) - out.k) * e;
}

/** The follow-through `f` (0..1) of the way after the hit, into `cur`, and the forearm's way the grip keeps through it (heldWay). */
export function followThrough(vm: ViewmodelDef, arc: SwingArcDef, f: number, cur: Pose3, wrist: { x: number; y: number; z: number; k: number }): void {
  const mo = vm.motion;
  Object.assign(cur, swingOut(arc, f, mo.whip, mo.edge, mo.settle, mo.turn));
  const h = arcAt(arc, 1);
  const E = elbowOf(h, 1, vm.hands.arm);
  const l = Math.hypot(E.x - h.x, E.y - h.y, E.z - h.z) || 1;
  heldWay(arc, f, mo.edge, mo.settle, mo.turn, [(E.x - h.x) / l, (E.y - h.y) / l, (E.z - h.z) / l], wrist);
}
