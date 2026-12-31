// Poses a built body for one picture: walking, resting, knocked down, a swing (content/moves.ts) or a body state (content/postures.ts), breathing, cloth and hair in the air
import type { ArtDef, MoveId, PostureDef, Turn } from '../../types';
import { CONTENT, wieldMoves, wieldOf } from '../../content';
import { IDENT, type Xform, about, apply, compose, mul, rollM, tiltM, yawM } from './bodyMath';
import type { Solid } from './artGrow';
import type { Assembled } from './assembler';
import { type Moment, clothsOf, drape, runCloth } from './cloth';
import { type Limb, type Spot, at as spotOf, bend, blowSpots, hipDrop, inverse, legsOf, plant, strideSpots, walkLow } from './footing';

/**
 * What a thing is doing in a picture: 'idle', 'walk', 'down', a body move, a body state, `legs*move` (a move played on the
 * roles it names over the rest of the body walking, sidestepping or standing guard) or `base+state` (a state laid over a pose).
 */
export type Pose = string;
const POSE_FRAMES: Readonly<Record<string, number>> = { idle: 4, walk: 8, down: 1 };
/**
 * Pictures along a move, each [from key, to key, share]: key -1 = what the body was doing, 0 wound up, 1 release, 2 follow-through.
 * Spaced as a blow is: slow into the wind-up, held (and strained a little past, share over 1), few pictures in the cut, eased out of the follow-through.
 */
const MOVE_STEPS: readonly (readonly [number, number, number])[] = [
  [-1, 0, 0.22], [-1, 0, 0.5], [-1, 0, 0.74], [-1, 0, 0.91], [-1, 0, 1], [-1, 0, 1.07],
  [0, 1, 0.3], [0, 1, 0.7], [1, 1, 0],
  [1, 2, 0.32], [1, 2, 0.66], [1, 2, 0.93], [1, 2, 1.06], [2, -1, 0.15], [2, -1, 0.34], [2, -1, 0.52], [2, -1, 0.7], [2, -1, 0.87],
];
export const MOVE_FRAMES = MOVE_STEPS.length;
/** Named pictures among them: wound up, straining, let go, landed, and carried through. */
export const MOVE_AT = { wound: 4, strain: 5, cut: 6, strike: 8, follow: 9 } as const;
export const isMove = (pose: string): pose is MoveId => Object.hasOwn(CONTENT.moves, pose);

/** A pose's own part and the state laid over it. */
export function splitPose(pose: Pose): [string, PostureDef | undefined] {
  const i = pose.indexOf('+');
  return i < 0 ? [pose, undefined] : [pose.slice(0, i), CONTENT.postures[pose.slice(i + 1)]];
}
/** Steps of a leg cycle under a move (a blow is over in moments: its legs need few pictures). */
const LEG_KEYS = 4;
/** A pose's legs and the move played over them (`legs*move`), or the pose alone. */
function layers(base: string): [string, string | undefined] {
  const i = base.indexOf('*');
  return i < 0 ? [base, undefined] : [base.slice(0, i), base.slice(i + 1)];
}
const plainFrames = (base: string): number => POSE_FRAMES[base] ?? (isMove(base) ? MOVE_FRAMES : (CONTENT.postures[base]?.frames ?? 1));
const legKeys = (legs: string): number => (CONTENT.postures[legs]?.poise ? 1 : Math.min(LEG_KEYS, plainFrames(legs)));
function baseFrames(base: string): number {
  const [legs, move] = layers(base);
  return move ? legKeys(legs) * MOVE_FRAMES : plainFrames(base);
}
/** Frames of the legs under a move (its pictures are legs frame × MOVE_FRAMES + move frame). */
export const movingLegFrames = (def: ArtDef, legs: string): number => (def.gait ? legKeys(legs) : 1);
/** Frames in a pose: only things with a gait move. A laid-over state multiplies them (base frame × its frames + its frame). */
/** A body stretched out on its back: looked down on like furniture, not seen level like one on its feet. */
export const liesFlat = (pose: string): boolean => (CONTENT.postures[pose]?.tilt?.[0] ?? 0) < -80;

export function poseFrames(def: ArtDef, pose: Pose): number {
  if (!def.gait) return 1;
  const [base, over] = splitPose(pose);
  return baseFrames(base) * (over?.frames ?? 1);
}

/** Air past a body as a picture key: 0 still, else 1..8 = two strengths from four sides of the body (forward, left, back, right). */
export function airKey(fwd: number, side: number): number {
  const s = Math.hypot(fwd, side);
  if (s < 0.7) return 0;
  const dir = ((Math.round(Math.atan2(side, fwd) / (Math.PI / 2)) % 4) + 4) % 4;
  return 1 + (s < 3 ? 0 : 4) + dir;
}
/** The air a key stands for: [forward, side] m/s, the way it blows. */
function airOf(key: number): [number, number] {
  if (key <= 0) return [0, 0];
  const s = key > 4 ? 4.5 : 1.8;
  const a = ((key - 1) % 4) * (Math.PI / 2);
  return [Math.cos(a) * s, Math.sin(a) * s];
}
/** The air keys that reach furthest (for the room a picture needs). */
export const AIR_EXTREMES: readonly number[] = [0, 5, 6, 7, 8];

/** Where cycle point u falls among n evenly spread keys: [key, next key, share]; looped, or end to end. */
function spot(n: number, u: number, loop: boolean): [number, number, number] {
  if (n <= 1) return [0, 0, 0];
  const x = loop ? (((u % 1) + 1) % 1) * n : Math.min(1, Math.max(0, u)) * (n - 1);
  const i = Math.floor(x);
  return loop ? [i % n, (i + 1) % n, x - i] : [Math.min(i, n - 1), Math.min(i + 1, n - 1), x - i];
}
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
function turnAt(keys: readonly Turn[], u: number, loop: boolean): Turn {
  const [i, j, f] = spot(keys.length, u, loop);
  const a = keys[i] ?? ZERO;
  const b = keys[j] ?? a;
  return [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)];
}
function numAt(keys: readonly number[] | undefined, u: number, loop: boolean): number {
  if (!keys?.length) return 0;
  const [i, j, f] = spot(keys.length, u, loop);
  return mix(keys[i] ?? 0, keys[j] ?? 0, f);
}

const ZERO: Turn = [0, 0, 0];
/** Roles a big or small gesture shows in. */
const REACHES = new Set(['arm', 'fore', 'off', 'offFore']);
/** Key k of a move for one role. */
const keyTurn = (keys: { windup: Turn; strike: Turn; follow: Turn }, k: number): Turn => (k === 0 ? keys.windup : k === 1 ? keys.strike : keys.follow);
/** What stands on the ground: a move turns these only while the feet are free. */
const FEET: ReadonlySet<string> = new Set(['leg', 'shin', 'foreleg', 'forelegLow', 'hindleg', 'hindlegLow']);
/** What walking (or flying) keeps busy. */
const BUSY: ReadonlySet<string> = new Set([...FEET, 'wing']);
/** A joint's row in a table of roles: its own side's (`leg.l`), else its role's. */
const rowOf = <T>(rows: Readonly<Record<string, T>>, role: string, side: number): T | undefined => rows[`${role}${side < 0 ? '.r' : '.l'}`] ?? rows[role];
/** The role a row turns, whichever side it is for. */
export const roleOf = (row: string): string => row.replace(/\.[lr]$/, '');
const standing = new WeakMap<object, number>();

/** What a built body holds decides how it fights: that kind's own moves, and where its other hand goes. */
const fights = new WeakMap<object, { moves: ReturnType<typeof wieldMoves>; off?: Limb; both: number }>();
function fightOf(asm: Pick<Assembled, 'solids' | 'joints'>): { moves: ReturnType<typeof wieldMoves>; off?: Limb; both: number } {
  let f = fights.get(asm);
  if (f) return f;
  const w = wieldOf(CONTENT, asm.solids.find((s) => s.card)?.card);
  const upper = asm.joints.findIndex((j) => j.part.act === 'off');
  const lower = asm.joints.findIndex((j) => j.part.act === 'offFore' && j.parent === upper);
  const palm = asm.solids.find((s) => asm.joints[s.joint]?.parent === lower && lower >= 0 && s.shape === 'ball');
  const [u, l] = [asm.joints[upper], asm.joints[lower]];
  f = { moves: wieldMoves(w), both: w.both ?? 0, ...(w.both && palm && u && l ? { off: { upper, lower, foot: -1, side: u.side, role: 'off', hip: u.pivot, knee: l.pivot, end: palm.c, sole: palm.c, toe: palm.c } } : {}) };
  fights.set(asm, f);
  return f;
}
/** Which way an elbow points: back, down and out. */
const ELBOW = [0.1, -0.9, 0.5] as const;

/** Seconds a picture of a blow lasts, about: winding up, in the cut, on the way home (what cloth on it has to move in). */
const MOVE_TIMES = [0.08, 0.04, 0.12] as const;
/** Clothed bodies' cloth through each pose they were seen in: the points of each cloth at every frame. */
const draped = new WeakMap<object, Map<string, ReturnType<typeof runCloth>[]>>();
/** Lays the cloth of a posed body: run through the pose from its start (twice round one that loops), so it is where the moves before this one left it. */
function clothe(asm: Parameters<typeof poseSolids>[0], out: Solid[], pose: Pose, frame: number, air: number, twist?: Readonly<Record<string, number>>): Solid[] {
  const cloths = clothsOf(asm);
  if (!cloths.length) return out;
  const [whole, over] = splitPose(pose);
  const [base, layered] = layers(whole);
  const no = over?.frames ?? 1;
  const of = frame % no;
  const af = Math.floor(frame / no);
  const move = layered ?? (isMove(base) ? base : undefined);
  const lead = layered ? Math.floor(af / MOVE_FRAMES) * MOVE_FRAMES : 0;
  const post = CONTENT.postures[base];
  const nb = move ? MOVE_FRAMES : baseFrames(base);
  const loop = !move && post?.drive !== 'rise';
  const key = `${pose}|${lead}|${of}|${air}|${twist ? JSON.stringify(twist) : ''}`;
  let kept = draped.get(asm);
  if (!kept) draped.set(asm, (kept = new Map()));
  let runs = kept.get(key);
  if (!runs) {
    const [af0, as0] = airOf(air);
    const g = asm.def.gait;
    const pace = base === 'walk' ? (g?.stride ?? 1.3) / Math.max(1.4, Math.hypot(af0, as0)) / nb : post && post.drive === 'time' ? post.pace / nb : 0.12;
    const moment = (i: number): Moment => {
      const joints = new Map<number, Xform>();
      const solids = poseBody(asm, pose, (lead + i) * no + of, air, twist, joints);
      // Falling, the air comes up from below.
      const up = post?.drive === 'rise' ? -post.pace * (1 - (2 * i) / Math.max(1, nb - 1)) : 0;
      return { solids, joint: (j) => joints.get(j) ?? { a: IDENT, b: [0, 0, 0] }, air: [af0, up, as0], time: move ? MOVE_TIMES[i < MOVE_AT.cut ? 0 : i < MOVE_AT.follow ? 1 : 2] : pace, turn: i / nb };
    };
    const cycle = Array.from({ length: nb }, (_, i) => moment(i));
    runs = cloths.map((h) => runCloth(asm, h, loop ? [...cycle, ...cycle] : cycle).slice(-nb));
    if (kept.size > 48) kept.clear();
    kept.set(key, runs);
  }
  cloths.forEach((h, i) => drape(h, asm, runs[i]![af - lead]!, out));
  return out;
}

/** A body posed for a picture (see poseBody), its cloth hung on it; `rough`: the cloth left stiff, where only the body's room matters. */
export function poseSolids(asm: Pick<Assembled, 'solids' | 'joints' | 'def' | 'manner'>, pose: Pose, frame: number, air = 0, twist?: Readonly<Record<string, number>>, rough = false): Solid[] {
  const out = poseBody(asm, pose, frame, air, twist);
  return rough || !asm.def.gait ? out : clothe(asm, out, pose, frame, air, twist);
}

/** Places every solid for frame `frame` of `pose` in air `air` (airKey), parts turned over the hips by `twist` (degrees per role): joints swing about their pivots, the body bounces, lunges, tips or lies down. */
function poseBody(asm: Pick<Assembled, 'solids' | 'joints' | 'def' | 'manner'>, pose: Pose, frame: number, air = 0, twist?: Readonly<Record<string, number>>, joints?: Map<number, Xform>): Solid[] {
  const def = asm.def;
  const g = def.gait;
  const [whole, over] = splitPose(pose);
  const [base, layered] = layers(whole);
  const no = over?.frames ?? 1;
  const af0 = Math.floor(frame / no);
  const nb = g ? (layered ? legKeys(base) : baseFrames(base)) : 1;
  const bf = layered ? Math.floor(af0 / MOVE_FRAMES) % nb : af0;
  const mf = layered ? af0 % MOVE_FRAMES : af0;
  // A walk runs its cycle backwards: tilts tip the top forward, so a falling wave is the foot swinging forward (lifted, knee bent).
  const t = (base === 'walk' ? -bf : bf) / nb;
  const moveId = layered ?? base;
  const fight = fightOf(asm);
  const move = isMove(moveId) ? fight.moves[moveId] : undefined;
  const post = move && !layered ? undefined : CONTENT.postures[base];
  const loop = post?.drive !== 'rise';
  const pu = post && !loop ? (nb > 1 ? bf / (nb - 1) : 0) : bf / nb;
  const oneWay = over?.drive === 'cast';
  const ou = over ? (frame % no) / (oneWay ? Math.max(1, no - 1) : no) : 0;
  const step = MOVE_STEPS[mf] ?? MOVE_STEPS[0]!;
  const [af, as] = airOf(air);
  const airSpeed = Math.hypot(af, as);
  const breath = move ? 0 : Math.sin(pu * Math.PI * 2);
  const mn = asm.manner;
  // Awake and on its feet, it carries itself as it always does; a blow is thrown the one way it lands.
  const upright = !!mn && base !== 'down' && asm.joints.some((j) => j.part.act === 'arm');
  // Walking, sidestepping or swimming, the legs have work of their own; standing (squared up or not) they step into the blow.
  const free = !layered || !!post?.poise;
  // Feet set on the ground: under a stride, a stance or a blow. A hopper leaves it altogether, and swimming or riding there is none.
  const legs = g ? legsOf(asm) : null;
  const strides = !!legs && ((base === 'walk' && !g?.hop) || !!post?.tread);
  const stands = !!legs && !strides && free && (!!post?.poise || (!!move && (!layered || !!post?.poise)));
  const placed: (Xform | undefined)[] = new Array<Xform | undefined>(asm.joints.length);
  const place = (j: number, depth: number): Xform => {
    const hit = placed[j];
    if (hit) return hit;
    const jt = asm.joints[j];
    if (!jt) return { a: IDENT, b: [0, 0, 0] };
    const p = jt.part;
    let swing = 0;
    let flap = 0;
    let turn = ZERO;
    const role = p.act ?? '';
    const wave = Math.sin((t + jt.phase) * Math.PI * 2);
    const laid = over && p.act ? rowOf(over.roles, p.act, jt.side) : undefined;
    const keys = move && p.act && (free || !BUSY.has(p.act)) ? rowOf(move.roles, p.act, jt.side) : undefined;
    if (laid) turn = turnAt(laid, ou, !oneWay);
    else {
      if (base === 'walk' && p.stride?.roll) flap = p.stride.swing * (1 + wave) * jt.side;
      else if (base === 'walk' && p.stride) swing += p.stride.swing * (mn?.stride ?? 1) * (p.stride.fold ? Math.max(0, wave) : wave);
      if (base === 'idle' && p.idle) swing += p.idle * wave;
      const own = post && p.act ? rowOf(post.roles, p.act, jt.side) : undefined;
      if (own) turn = turnAt(own, pu, loop);
      else if (post?.stride && p.stride && !p.stride.roll) {
        const w = Math.sin((pu + jt.phase) * Math.PI * 2);
        swing += p.stride.swing * post.stride * (p.stride.fold ? Math.max(0, w) : w);
      }
    }
    if (mn) {
      const k = REACHES.has(role) ? mn.reach : role === 'torso' ? mn.bend : 1;
      if (k !== 1 && turn !== ZERO) turn = [turn[0] * k, turn[1] * k, turn[2] * k];
      if (upright && base !== 'asleep') swing += role === 'torso' ? mn.stoop : role === 'head' ? mn.nod - mn.stoop : 0;
    }
    // A blow leaves from the turn the joint had and comes back to it.
    if (keys) {
      const had: Turn = [turn[0] + swing, turn[1], turn[2] + flap];
      const a = step[0] < 0 ? had : keyTurn(keys, step[0]);
      const b = step[1] < 0 ? had : keyTurn(keys, step[1]);
      turn = [mix(a[0], b[0], step[2]), mix(a[1], b[1], step[2]), mix(a[2], b[2], step[2])];
      swing = flap = 0;
    }
    // Cloth and hair: blown downwind (a hanging part's top tipping forward swings its end back), fluttering as it goes.
    if (p.flow && airSpeed > 0) {
      const most = p.flow.most;
      const lean = (k: number): number => Math.max(-most, Math.min(most, k));
      const blown = lean(-af * p.flow.drag) + p.flow.flutter * airSpeed * Math.sin((pu + 0.25 + jt.phase) * Math.PI * 2);
      swing += Math.max(-(p.flow.fore ?? Infinity), blown);
      flap += lean(-as * p.flow.drag);
    }
    const tw = twist && p.act ? (twist[p.act] ?? 0) : 0;
    let own = about(mul(yawM(turn[1] * jt.side + tw), mul(tiltM(swing + turn[0]), rollM(turn[2] * jt.side + flap))), jt.pivot);
    const lift = (base === 'walk' ? (p.stride?.lift ?? 0) * Math.max(0, Math.cos((t + jt.phase) * Math.PI * 2)) : 0) + (p.breath ?? 0) * breath;
    if (lift) own = compose({ a: IDENT, b: [0, lift, 0] }, own);
    const held = jt.parent >= 0 && depth < 16 ? place(jt.parent, depth + 1) : undefined;
    let x = held ? compose(held, own) : own;
    if (held && p.plumb) {
      const at = apply(held.a, jt.pivot[0], jt.pivot[1], jt.pivot[2]);
      x = { a: IDENT, b: [at[0] + held.b[0] - jt.pivot[0], at[1] + held.b[1] - jt.pivot[1], at[2] + held.b[2] - jt.pivot[2]] };
    }
    placed[j] = x;
    return x;
  };
  let body: Xform = { a: IDENT, b: [0, 0, 0] };
  if (strides && base === 'walk') {
    // Carried over planted feet it rises and falls by itself.
    if (g?.sway) body = about(rollM(g.sway * 0.6 * Math.sin(t * Math.PI * 2)), [0, 0, 0]);
  } else if (base === 'walk' && g) {
    const bounce = g.bounce * (mn?.bounce ?? 1);
    const rise = g.hop ? bounce * Math.max(0, Math.sin(t * Math.PI * 2)) : bounce * (0.5 - 0.5 * Math.cos(t * Math.PI * 4));
    body = { a: IDENT, b: [0, rise, 0] };
    if (g.sway && !g.hop) body = compose(body, about(rollM(g.sway * Math.sin(t * Math.PI * 2)), [0, 0, 0]));
  } else if (base === 'down') {
    body = about(rollM(88), [0, 0, 0]);
  } else if (post?.tilt) {
    let h = standing.get(asm);
    if (h === undefined) standing.set(asm, (h = solidBox(asm.solids).max[1]));
    body = about(tiltM(numAt(post.tilt, pu, loop)), [0, h * (post.at ?? 0.5), 0]);
  }
  if (move && def.attack) {
    // The blow's lean and lunge on top of whatever the legs do (half the lunge while they walk or step: the feet carry it).
    const at = (k: number): number => (k < 0 ? 0 : (move.body[k] ?? 0));
    const k = mix(at(step[0]), at(step[1]), step[2]);
    const lunge = def.attack.lunge * k * (layered && (base === 'walk' || post?.drive === 'ground') ? 0.5 : 1);
    body = compose(body, compose({ a: IDENT, b: [lunge, 0, 0] }, about(tiltM(def.attack.lean * k), [0, 0, 0])));
  }
  if (def.tilt) body = compose(about(tiltM(def.tilt), [0, 0, 0]), body);
  if (legs && (strides || stands)) {
    let spots: Spot[];
    let low = walkLow(legs);
    if (strides) {
      spots = strideSpots(legs, asm.joints, bf / nb, post?.tread ? post.pace : (g?.stride ?? 1), post?.tread);
      if (post?.rise) low = Math.max(low, -numAt(post.rise, pu, loop));
    } else {
      // Where its stance has the feet (as its first picture stands), and how low.
      const stand = (u: number): [number, [number, number, number][]] => {
        const s = legs.all.map((l) => {
          const [up, dn] = ['upper', 'lower'].map((h) => {
            const jt = asm.joints[l[h as 'upper' | 'lower']]!;
            const row = post?.poise ? rowOf(post.roles, jt.part.act ?? '', jt.side) : undefined;
            const k = row ? turnAt(row, u, loop) : ZERO;
            return about(mul(yawM(k[1] * jt.side), mul(tiltM(k[0]), rollM(k[2] * jt.side))), jt.pivot);
          }) as [Xform, Xform];
          return spotOf(compose(up, dn), l.sole);
        });
        const floor = Math.min(...s.map((v) => v[1]));
        return [floor, s.map((v) => [v[0], 0, v[2]])];
      };
      const [, home] = stand(0);
      low = stand(pu)[0];
      if (move) {
        const hips = (k: number): Turn => (k < 0 || !move.hips ? [0, low / legs.long, 0] : keyTurn(move.hips, k));
        const [a, b] = [hips(step[0]), hips(step[1])];
        body = compose({ a: IDENT, b: [mix(a[0], b[0], step[2]) * legs.long, 0, mix(a[2], b[2], step[2]) * legs.long] }, body);
        low = mix(a[1], b[1], step[2]) * legs.long;
        spots = blowSpots(legs, home, move.feet, step[0], step[1], step[2]);
      } else spots = home.map((at) => ({ at, roll: 0, down: true }));
    }
    body = compose({ a: IDENT, b: [0, -hipDrop(legs, body, spots, low), 0] }, body);
    plant(legs, body, spots, placed);
  }
  // Legs that do not bend keep to the ground while the body moves over them.
  if (move && free) {
    const back = inverse(body);
    asm.joints.forEach((j, i) => {
      if (j.parent < 0 && FEET.has(j.part.act ?? '') && !placed[i]) placed[i] = back;
    });
  }
  // The other hand on the haft of what takes two: always in a blow and in its stance, coming up to it from wherever it hung.
  if (fight.off && (move || over?.poise)) {
    const o = fight.off;
    const card = asm.solids.find((s) => s.card)!;
    const x = place(card.joint, 0);
    const c = spotOf(x, card.c);
    const axis = apply(mul(x.a, card.a), 0, 1, 0);
    const up = asm.joints[o.upper]!.parent;
    const chest = up >= 0 ? place(up, 0) : { a: IDENT, b: [0, 0, 0] as [number, number, number] };
    const root = spotOf(chest, o.hip);
    const reach = (Math.hypot(...o.hip.map((v, i) => v - o.knee[i]!)) + Math.hypot(...o.knee.map((v, i) => v - o.end[i]!))) * 0.98;
    // As far up it as the arm will go.
    let d = fight.both;
    const on = (): [number, number, number] => [c[0] + axis[0] * d, c[1] + axis[1] * d, c[2] + axis[2] * d];
    while (d > 0.07 && Math.hypot(...on().map((v, i) => v - root[i]!)) > reach) d -= 0.03;
    const hung = spotOf(place(o.lower, 0), o.end);
    const w = over?.poise || !move ? 1 : step[0] < 0 ? Math.min(1, step[2]) : step[1] < 0 ? 1 - Math.min(1, step[2]) : 1;
    const to = on().map((v, i) => mix(hung[i]!, v, w)) as [number, number, number];
    const ref = apply(chest.a, ELBOW[0], ELBOW[1], ELBOW[2] * o.side);
    [placed[o.upper], placed[o.lower]] = bend(o, root, to, ref, [-1, 0, 0]);
  }
  const out: Solid[] = [];
  for (const s of asm.solids) {
    const x = s.joint >= 0 ? compose(body, place(s.joint, 0)) : body;
    if (joints && s.joint >= 0) joints.set(s.joint, x);
    const c = apply(x.a, s.c[0], s.c[1], s.c[2]);
    out.push({ ...s, c: [c[0] + x.b[0], c[1] + x.b[1], c[2] + x.b[2]], a: mul(x.a, s.a) });
  }
  const rise = post?.rise ? numAt(post.rise, pu, loop) : 0;
  if (strides || stands) {
    // What hangs plumb to the ground gathers on it as the hips come down.
    for (const s of out) if (asm.joints[s.joint]?.part.plumb && s.shape === 'drum' && !s.card) {
      const top = s.c[1] + s.size[1];
      if (top - 2 * s.size[1] < 0.02 && top > 0.1) (s.size = [s.size[0], (top - 0.02) / 2, s.size[2]]), (s.c[1] = (top + 0.02) / 2);
    }
  } else if (base === 'down' || rise || (move && free && asm.joints.some((j) => FEET.has(j.part.act ?? '')))) {
    // Down on the ground, or rearing on legs that do not bend: kneeling, sitting or lying, whatever the size of the body, it neither hovers nor sinks in.
    let low = 0;
    if (rise <= 0 && !post?.hangs) {
      low = Infinity;
      for (const s of out) low = Math.min(low, s.c[1] + extentMin(s, 1));
      if (!Number.isFinite(low)) low = 0;
    }
    const by = base === 'down' || (move && !rise) ? -low : post?.hangs || rise > 0 ? rise : Math.max(rise, Math.min(0, -low));
    for (const s of out) s.c[1] += by;
  }
  return out;
}

/** How far a solid reaches along axis k (0 forward, 1 up, 2 side): [centre offset, half extent]. */
export function extent(s: Solid, k: number): [number, number] {
  const r0 = s.a[k * 3] ?? 0;
  const r1 = s.a[k * 3 + 1] ?? 0;
  const r2 = s.a[k * 3 + 2] ?? 0;
  if (s.shape === 'ball') return [0, Math.hypot(r0 * s.size[0], r1 * s.size[1], r2 * s.size[2])];
  if (s.shape === 'box') return [0, Math.abs(r0 * s.size[0]) + Math.abs(r1 * s.size[1]) + Math.abs(r2 * s.size[2])];
  if (s.shape === 'drum') return [0, Math.abs(r1 * s.size[1]) + Math.hypot(r0 * s.size[0], r2 * s.size[2]) * (s.curve?.most ?? 1)];
  // Cone: a box from its base to its tip.
  return [r1 * s.size[1] * 0.5, Math.abs(r0 * s.size[0]) + Math.abs(r1 * s.size[1] * 0.5) + Math.abs(r2 * s.size[2])];
}
function extentMin(s: Solid, k: number): number {
  const [o, h] = extent(s, k);
  return o - h;
}

/** The box a set of solids fills: [min, max] along forward, up and side. */
export function solidBox(solids: readonly Solid[]): { min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const s of solids) {
    for (let k = 0; k < 3; k++) {
      const [o, h] = extent(s, k);
      min[k] = Math.min(min[k] ?? 0, (s.c[k] ?? 0) + o - h);
      max[k] = Math.max(max[k] ?? 0, (s.c[k] ?? 0) + o + h);
    }
  }
  return { min, max };
}
