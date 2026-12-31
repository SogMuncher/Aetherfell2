// Where things of the world stand in the view, for the hands that go to them (entities/viewDeed.ts), and where what they carry is held
import type { Entity, SimState } from '../types';
import { CONTENT, thingDef } from '../content';
import { HAND_FEEL } from '../content/handDeeds';
import { lyingItem } from './entities/itemLying';
import { solidBox } from './entities/posing';
import type { ViewFrame } from './entities/viewFrame';
import { camBasis } from './gpu/glUtil';
import type { Projection } from './raycaster/camera';
import type { Still } from './raycaster/stillness';

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
type Side = { aside: number; ahead: number };
/** The left and right edge of a thing at the height hands take it by, `aside` and `ahead` of its foot (m), as it is turned to the view. */
interface Edges { left: Side; right: Side; up: number }
/** A thing in your arms as your own view has it: turned and moved with the view itself, not a tick behind. */
export interface HeldAt { id: number; x: number; y: number; z: number; yaw: number; /** Drawn with the hand it lies in instead. */ inHand: boolean }

/** Where a place in the world is seen, for the hands to go to (viewFrame.ts `place`). */
export function placer(p: Projection): NonNullable<ViewFrame['place']> {
  // As the graphics card tilts the view, which toScreen only slides.
  const { fwd, right, up } = eyeOf(p);
  const focal = p.F / p.H;
  return (x, y, z) => {
    const d = [x - p.cam.x, y - p.cam.y, z - p.cam.z] as const;
    const along = (v: readonly [number, number, number]): number => v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
    const depth = along(fwd);
    return depth < 0.15 ? null : { x: (along(right) / depth) * focal, y: (along(up) / depth) * focal, depth, focal };
  };
}
const eyeOf = (p: Projection): ReturnType<typeof camBasis> => camBasis(p.cam.yaw, p.cam.pitch, (Math.atan((0.5 * p.H) / p.F) * 360) / Math.PI, 1, p.cam.roll ?? 0);

export class HeldLoad {
  /** For the picture of the thing, and for the hands on it. */
  at: HeldAt | null = null;
  view: NonNullable<ViewFrame['load']> | null = null;
  /** How far a small thing is up in the one hand (0..1). */
  private up = 0;
  private known: { of: unknown; turn: number; away: number; edges: Edges } | null = null;

  /** `still`: the thing's solid pixels as last drawn (none yet: its body stands for it). */
  step(state: SimState, me: Entity | null | undefined, p: Projection, alphaOf: (e: Entity) => number, dt: number, still?: Still | null): void {
    const o = me?.actor?.holding != null ? state.entities.get(me.actor.holding) : undefined;
    if (!me || !o) {
      this.at = this.view = this.known = null;
      this.up = 0;
      return;
    }
    const F = HAND_FEEL.load;
    const [a, b] = [alphaOf(o), alphaOf(me)];
    let [x, y, z] = [lerp(o.prev.x, o.pos.x, a), lerp(o.prev.y, o.pos.y, a), lerp(o.prevZ, o.z, a)];
    let yaw = o.angle;
    const cam = Math.atan2(p.FY, p.FX);
    const one = small(o, still);
    if (!o.hoist) {
      // The sim turns it once a tick; the view turns every frame, and it is in the view's own hands.
      const turn = cam - me.angle;
      const [mx, my] = [lerp(me.prev.x, me.pos.x, b), lerp(me.prev.y, me.pos.y, b)];
      const way = Math.atan2(o.pos.y - me.pos.y, o.pos.x - me.pos.x) + turn;
      const off = Math.hypot(x - mx, y - my);
      yaw += turn;
      [x, y] = [mx + Math.cos(way) * off, my + Math.sin(way) * off];
      if (one) {
        this.up += (1 - this.up) * (1 - Math.exp(-F.one.rate * dt));
        const v = eyeOf(p);
        const at = (k: 0 | 1 | 2): number => v.fwd[k] * F.one.ahead - v.right[k] * F.one.left - v.up[k] * F.one.down;
        [x, y, z] = [lerp(x, p.cam.x + at(0), this.up), lerp(y, p.cam.y + at(1), this.up), lerp(z, p.cam.z + at(2), this.up)];
      }
    }
    const item = one && !o.hoist ? (o.item?.id ?? null) : null;
    this.at = { id: o.id, x, y, z, yaw, inHand: item !== null };
    const e = this.edges(o, yaw - cam, Math.hypot(x - p.cam.x, y - p.cam.y), still);
    const put = (s: Side): { x: number; y: number; z: number } => ({ x: x + p.FX * s.ahead + p.RX * s.aside, y: y + p.FY * s.ahead + p.RY * s.aside, z: z + e.up });
    this.view = { left: put(e.left), right: put(e.right), foot: { x, y, z }, one, item };
  }

  private edges(o: Entity, turn: number, away: number, still?: Still | null): Edges {
    const of = still?.points ?? o.item?.id ?? o.def;
    if (this.known?.of === of && Math.abs(this.known.turn - turn) < 0.02 && Math.abs(this.known.away - away) < 0.05) return this.known.edges;
    const edges = edgesOf(o, turn, away, still);
    this.known = { of, turn, away, edges };
    return edges;
  }
}

/** Fits one hand: no wider or taller than a palm and fingers go round. */
function small(o: Entity, still?: Still | null): boolean {
  const F = HAND_FEEL.load.one;
  const b = boxOf(o);
  if (b) return Math.max(b.long, b.wide) <= F.wide && b.high <= F.high;
  const s = still?.points;
  return !!s && s.reach * 2 <= F.wide && s.top <= F.high;
}

function boxOf(o: Entity): { long: number; wide: number; high: number } | null {
  const asm = o.item && lyingItem(o.item.id);
  if (!asm?.solids.length) return null;
  const { min, max } = solidBox(asm.solids);
  return { long: max[0] - min[0], high: max[1] - min[1], wide: max[2] - min[2] };
}

function edgesOf(o: Entity, turn: number, away: number, still?: Still | null): Edges {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const F = HAND_FEEL.load;
  const p = still?.points;
  if (!p) {
    const b = boxOf(o);
    const { radius, height } = thingDef(CONTENT, o.def).body;
    const half = b ? (Math.abs(s) * b.long + Math.abs(c) * b.wide) / 2 : radius;
    return { left: { aside: -half, ahead: 0 }, right: { aside: half, ahead: 0 }, up: (b?.high ?? height) * F.up };
  }
  const up = p.top * F.up;
  const mirror = still.mirrored ? -1 : 1;
  const stride = p.data.length / p.n;
  // What is there within a hand's breadth of that height; a thing with nothing there (a trestle) is taken by all it has.
  for (const near of [F.hand, Infinity]) {
    const [left, right] = [{ aside: 0, ahead: 0 }, { aside: 0, ahead: 0 }];
    let [lo, hi] = [Infinity, -Infinity];
    for (let i = 0; i < p.n; i++) {
      const k = i * stride;
      const cell = (j: 0 | 1 | 2): number => p.at[j] + (p.data[k + j] as number) * p.cell;
      if (Math.abs(cell(1) - up) > near) continue;
      const [f, r] = [cell(0), cell(2) * mirror];
      const aside = s * f + c * r;
      const ahead = c * f - s * r;
      // As the eye sees it: of a box's two corners on one side, the near one stands out further.
      const seen = aside / Math.max(0.2, away + ahead);
      if (seen < lo) (lo = seen), (left.aside = aside), (left.ahead = ahead);
      if (seen > hi) (hi = seen), (right.aside = aside), (right.ahead = ahead);
    }
    if (hi >= lo) return { left, right, up };
  }
  return { left: { aside: 0, ahead: 0 }, right: { aside: 0, ahead: 0 }, up };
}
