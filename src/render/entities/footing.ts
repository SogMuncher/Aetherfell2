// Keeps feet where they are put: each leg is bent to reach a spot on the ground (a stride's steps, a blow's), and the hips ride as low as that needs; a hand likewise onto what it holds
import type { MoveDef, TreadDef, Vec3 } from '../../types';
import type { Joint, Solid } from './artGrow';
import { IDENT, type M3, type Xform, apply, compose, mul, tiltM } from './bodyMath';

type V = [number, number, number];
/** Two bones on joints: thigh and shin, or upper arm and forearm. `end`: what is put on its spot (an ankle, a sole, a palm). */
export interface Limb {
  /** Joints of its two halves, and of the foot on it (-1: none, the end turns with the lower half). */
  upper: number;
  lower: number;
  foot: number;
  side: number;
  role: string;
  hip: Vec3;
  knee: Vec3;
  end: Vec3;
  /** Where its foot stands under it at rest, on the ground, and the toe it rolls over. */
  sole: Vec3;
  toe: Vec3;
}
export interface Legs {
  all: Limb[];
  /** Hip to end, bones straight: every length in a move's footwork is a share of it. */
  long: number;
}

/** A foot's spot this moment: its sole (forward, up, side), how far it is rolled up onto its toe (degrees), and whether it bears. */
export interface Spot {
  at: V;
  roll: number;
  down: boolean;
}

const LOWER: Readonly<Record<string, string>> = { leg: 'shin', foreleg: 'forelegLow', hindleg: 'hindlegLow' };
/** A leg is never locked quite straight. */
const STRAIGHT = 0.995;
/** A step in a blow rises this share of the leg, one in a walk this; bounding on (`run`: a share of the way it flies) higher, up to `most`. */
const LIFT = { blow: 0.09, walk: 0.13, run: 0.09, most: 0.34 } as const;
/** Share of a stride each foot bears, at most, and how far one step reaches at most (shares of the leg). */
const STEP = { bears: 0.56, reach: 1.02, low: 0.02 } as const;
/** From this far through its time on the ground a foot rolls up onto its toe, to this many degrees. */
const TOE_OFF = { from: 0.62, turn: 34 } as const;
/** A foot this near (share of the leg) where a blow wants it stays where it is. */
const NEAR = 0.12;

const sub = (a: Vec3, b: Vec3): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): V => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: Vec3, b: Vec3): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerp = (a: Vec3, b: Vec3, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const at = (x: Xform, p: Vec3): V => {
  const q = apply(x.a, p[0], p[1], p[2]);
  return [q[0] + x.b[0], q[1] + x.b[1], q[2] + x.b[2]];
};
export function inverse(x: Xform): Xform {
  const a: M3 = [x.a[0]!, x.a[3]!, x.a[6]!, x.a[1]!, x.a[4]!, x.a[7]!, x.a[2]!, x.a[5]!, x.a[8]!];
  const b = apply(a, -x.b[0], -x.b[1], -x.b[2]);
  return { a, b };
}
/** The frame whose up runs from `lo` to `hi`, its front as near `ref` as that lets it. */
function frame(hi: Vec3, lo: Vec3, ref: Vec3): M3 {
  const y = unit(sub(hi, lo));
  const k = dot(ref, y);
  const x = unit([ref[0] - y[0] * k, ref[1] - y[1] * k, ref[2] - y[2] * k]);
  const z = cross(x, y);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}
const turned = (from: M3, to: M3): M3 => mul(to, [from[0]!, from[3]!, from[6]!, from[1]!, from[4]!, from[7]!, from[2]!, from[5]!, from[8]!]);
const placedOn = (a: M3, p: Vec3, to: Vec3): Xform => {
  const q = apply(a, p[0], p[1], p[2]);
  return { a, b: [to[0] - q[0], to[1] - q[1], to[2] - q[2]] };
};

/** Turns a limb whose root stands at `root` so its end comes to `to`, its middle joint bent toward `ref`: where its two halves go. */
export function bend(l: Pick<Limb, 'hip' | 'knee' | 'end'>, root: Vec3, to: Vec3, ref: Vec3, rest: Vec3 = ref): [Xform, Xform] {
  const [a, b] = [len(sub(l.knee, l.hip)), len(sub(l.end, l.knee))];
  const way = sub(to, root);
  const d = Math.min((a + b) * 0.9995, Math.max(Math.abs(a - b) * 1.02 + 1e-4, len(way)));
  const u = unit(way);
  const k = dot(ref, u);
  const n = unit([ref[0] - u[0] * k, ref[1] - u[1] * k, ref[2] - u[2] * k]);
  const along = (a * a - b * b + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, a * a - along * along));
  const knee: V = [root[0] + u[0] * along + n[0] * out, root[1] + u[1] * along + n[1] * out, root[2] + u[2] * along + n[2] * out];
  const end: V = [root[0] + u[0] * d, root[1] + u[1] * d, root[2] + u[2] * d];
  return [
    placedOn(turned(frame(l.hip, l.knee, rest), frame(root, knee, ref)), l.hip, root),
    placedOn(turned(frame(l.knee, l.end, rest), frame(knee, end, ref)), l.knee, knee),
  ];
}

const found = new WeakMap<object, Legs | null>();
/** The legs of a built body that bend at a knee (null: it has none, or hangs them from its trunk). */
export function legsOf(asm: { solids: readonly Solid[]; joints: readonly Joint[] }): Legs | null {
  const had = found.get(asm);
  if (had !== undefined) return had;
  const all: Limb[] = [];
  asm.joints.forEach((j, upper) => {
    const role = j.part.act ?? '';
    const low = LOWER[role];
    if (!low || j.parent >= 0) return;
    const lower = asm.joints.findIndex((k) => k.parent === upper && k.part.act === low);
    if (lower < 0) return;
    const foot = asm.joints.findIndex((k) => k.parent === lower && k.part.act === 'foot');
    // Its sole: the lowest thing that hangs from the shin.
    let sole: V = [0, Infinity, 0];
    let toe: V = [0, 0, 0];
    asm.solids.forEach((s) => {
      const own = s.joint === lower || s.joint === foot || asm.joints[s.joint]?.parent === lower || (foot >= 0 && asm.joints[s.joint]?.parent === foot);
      const reach = Math.hypot(s.a[3]! * s.size[0], s.a[4]! * s.size[1], s.a[5]! * s.size[2]);
      if (own && s.c[1] - reach < sole[1]) [sole, toe] = [[s.c[0], s.c[1] - reach, s.c[2]], [s.c[0] + s.size[0] * (s.shape === 'box' ? 1 : 0.5), s.c[1] - reach, s.c[2]]];
    });
    const knee = asm.joints[lower]!.pivot;
    all.push({ upper, lower, foot, side: j.side, role, hip: j.pivot, knee, end: foot >= 0 ? asm.joints[foot]!.pivot : sole, sole, toe });
  });
  const legs = all.length ? { all, long: Math.min(...all.map((l) => len(sub(l.knee, l.hip)) + len(sub(l.end, l.knee)))) } : null;
  found.set(asm, legs);
  return legs;
}

/** Each foot's spot at `p` (0..1) of a stride of `stride` metres: on the ground it goes back just as fast as the body goes on over it. */
export function strideSpots(legs: Legs, joints: readonly Joint[], p: number, stride: number, tread?: TreadDef): Spot[] {
  const reach = Math.min(STEP.bears * stride, STEP.reach * legs.long * (tread?.reach ?? 1));
  const bears = reach / stride;
  const high = Math.max(LIFT.walk * legs.long, Math.min(LIFT.most * legs.long, LIFT.run * (stride - 2 * reach)));
  return legs.all.map((l) => {
    const u = (((p + 0.75 - (joints[l.upper]?.phase ?? 0)) % 1) + 1) % 1;
    const down = u < bears;
    const k = down ? u / bears : (u - bears) / (1 - bears);
    const on = down ? 0.5 - k : -0.5 + k * k * (3 - 2 * k);
    const up = down ? 0 : Math.sin(Math.PI * k) * high;
    const roll = tread?.across ? 0 : down ? Math.max(0, (k - TOE_OFF.from) / (1 - TOE_OFF.from)) * TOE_OFF.turn : (1 - k) * (1 - k) * TOE_OFF.turn;
    const off = on * reach;
    return { at: [l.sole[0] + (tread?.across ? 0 : off), up, l.sole[2] * (tread?.apart ?? 1) + (tread?.across ? off : 0)], roll, down };
  });
}

/**
 * Each foot's spot in a blow, going from key `a` to key `b` (-1 its stance, 0 wound up, 1 let go, 2 carried through) by share `s`: a foot goes
 * nowhere the move does not send it, and when more than one has to move they step one after another, the last to come first to go home.
 */
export function blowSpots(legs: Legs, home: readonly V[], feet: MoveDef['feet'], a: number, b: number, s: number): Spot[] {
  const rows = Object.entries(feet ?? {});
  const mine = (l: Limb): number => rows.findIndex(([r]) => r === l.role || r === `${l.role}${l.side < 0 ? '.r' : '.l'}`);
  const key = (l: Limb, i: number, k: number): V => {
    let p = home[i]!;
    const row = rows[mine(l)]?.[1];
    for (const [n, w] of (['windup', 'strike', 'follow'] as const).entries()) {
      const to = n <= k ? row?.[w] : undefined;
      if (!to) continue;
      const q: V = [l.hip[0] + to[0] * legs.long, to[2] * legs.long, l.hip[2] + to[1] * legs.long * l.side];
      if (to[2] || p[1] || Math.hypot(q[0] - p[0], q[2] - p[2]) > NEAR * legs.long) p = q;
    }
    return p;
  };
  const goes = legs.all.map((l, i) => len(sub(key(l, i, a), key(l, i, b))) > 1e-4);
  const order = [...new Set(legs.all.flatMap((l, i) => (goes[i] ? [mine(l)] : [])))].sort((x, y) => (b < 0 ? y - x : x - y));
  return legs.all.map((l, i) => {
    const from = key(l, i, a);
    if (!goes[i]) return { at: from, roll: 0, down: from[1] < 1e-4 };
    const to = key(l, i, b);
    const k = Math.min(1, Math.max(0, s * order.length - order.indexOf(mine(l))));
    const p = lerp(from, to, k * k * (3 - 2 * k));
    p[1] += Math.sin(Math.PI * k) * LIFT.blow * legs.long;
    return { at: p, roll: 0, down: p[1] < 1e-4 };
  });
}

/** How far the hips must come down under `body` for every foot to reach its spot (at least `least`). */
export function hipDrop(legs: Legs, body: Xform, spots: readonly Spot[], least: number): number {
  let drop = least;
  legs.all.forEach((l, i) => {
    const h = at(body, l.hip);
    const e = endOf(l, spots[i]!);
    const most = (len(sub(l.knee, l.hip)) + len(sub(l.end, l.knee))) * STRAIGHT;
    drop = Math.max(drop, h[1] - e[1] - Math.sqrt(Math.max(0, most * most - (h[0] - e[0]) ** 2 - (h[2] - e[2]) ** 2)));
  });
  return drop;
}
/** A walk is carried a little low, knees never locked. */
export const walkLow = (legs: Legs): number => STEP.low * legs.long;

/** The foot as it stands on its spot, rolled over its toe. */
function footOn(l: Limb, s: Spot): Xform {
  const a = tiltM(s.roll);
  const flat: V = [s.at[0] - l.sole[0], s.at[1] - l.sole[1], s.at[2] - l.sole[2]];
  return placedOn(a, l.toe, [l.toe[0] + flat[0], l.toe[1] + flat[1], l.toe[2] + flat[2]]);
}
const endOf = (l: Limb, s: Spot): V => (l.foot >= 0 ? at(footOn(l, s), l.end) : s.at);

/** Puts every foot on its spot under a body standing as `body` says: writes where its leg's joints go, in the body's own space. */
export function plant(legs: Legs, body: Xform, spots: readonly Spot[], placed: (Xform | undefined)[]): void {
  const back = inverse(body);
  const front = apply(IDENT, 1, 0, 0);
  legs.all.forEach((l, i) => {
    const s = spots[i]!;
    // Knees point the way the feet stand apart.
    const ref = unit([front[0], 0, Math.max(-0.5, Math.min(0.5, (s.at[2] - l.sole[2]) * 1.2))]);
    const [up, low] = bend(l, at(body, l.hip), endOf(l, s), ref, [1, 0, 0]);
    placed[l.upper] = compose(back, up);
    placed[l.lower] = compose(back, low);
    if (l.foot >= 0) placed[l.foot] = compose(back, footOn(l, s));
  });
}
