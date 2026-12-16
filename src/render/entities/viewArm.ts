// Your own arm and hand in first person: its colours (your skin and sleeve, or the piece worn on your arms), where the arm runs, and the hand posed on it
import type { Entity, HandGestureDef, HandGripDef, HandShape, Surface, ViewmodelDef } from '../../types';
import type { HeldCover } from './heldCover';
import { CONTENT, thingDef } from '../../content';
import { artColours } from './artGrow';
import { lookDress } from './artSprites';
import { wornLook, type WornLook } from './gearArt';
import { hex } from '../color';
import { paintHand } from './viewFist';
import { BAR } from './viewFistLook';
import { WRIST, dot, gestureFrame, gripFrame, poseHand, type HandFrame, type HandPart } from './handRig';

/** How your arms look: packed colours of your own skin and sleeve, and the piece worn on them (if any). */
export interface ArmLook {
  sleeve: number;
  /** The plain glove's colour and texture, when nothing is worn on the arms. */
  glove: number;
  gloveTex: Surface;
  piece: WornLook | null;
}

type Pt = { x: number; y: number; z: number };

const PLAIN: ArmLook = { sleeve: 0xff32465a, glove: 0xff324a5c, gloveTex: 'skin', piece: null };
let last: { key: string; look: ArmLook } | null = null;

/** `e`'s arms as you see them: its own body colours (as others see it), dressed in what it wears on its arms. */
export function armLook(e: Entity, def: ViewmodelDef['hands']['arm']): ArmLook {
  const look = e.player?.look;
  const worn = e.worn?.[def.region] ?? '';
  const key = `${e.id}|${e.def}|${worn}|${look ? Object.values(look.colors).join('') : ''}`;
  if (last?.key === key) return last.look;
  const id = thingDef(CONTENT, e.def).sprite;
  const art = id ? CONTENT.art[id] : undefined;
  let out: ArmLook = { ...PLAIN, glove: hex(def.glove.rgb), gloveTex: def.glove.surface };
  if (art) {
    const colours = artColours(art, e.id * 31 + 7, lookDress(look, undefined));
    const slots = Object.keys(art.colors);
    const at = (slot: string, or: number): number => colours[slots.indexOf(slot) + 1] ?? or;
    const piece = worn ? wornLook(worn) : null;
    out = { ...out, sleeve: at(def.sleeve, PLAIN.sleeve), piece };
  }
  last = { key, look: out };
  return out;
}

/** One stretch of the arm on screen: from (x0, y0) to (x1, y1), `r0`/`r1` px thick at each end; `t0`/`t1` its place along the forearm (0 wrist, 1 elbow, more past it). */
export interface ArmSpan {
  x0: number;
  y0: number;
  r0: number;
  x1: number;
  y1: number;
  r1: number;
  t0: number;
  t1: number;
  /** How far ahead of the eye each end is (m). */
  z0: number;
  z1: number;
}

const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len = (a: Pt): number => Math.hypot(a.x, a.y, a.z);
const along = (a: Pt, d: Pt, k: number): Pt => ({ x: a.x + d.x * k, y: a.y + d.y * k, z: a.z + d.z * k });

/** The elbow of the arm reaching to `hand` (m right, up and ahead of the eye; `side` 1 right, -1 left): from the shoulder and the two bone lengths, bent toward `bend`. */
export function elbowOf(hand: Pt, side: number, def: ViewmodelDef['hands']['arm']): Pt {
  const S = { x: def.shoulder.x * side, y: def.shoulder.y, z: def.shoulder.z };
  const D = sub(hand, S);
  const d = Math.max(1e-4, len(D));
  const u = { x: D.x / d, y: D.y / d, z: D.z / d };
  if (d >= def.upper + def.fore - 1e-4) return along(hand, u, -def.fore);
  // Law of cosines: the elbow's distance along the shoulder-hand line and out from it, toward the bend.
  const a = (def.upper * def.upper - def.fore * def.fore + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, def.upper * def.upper - a * a));
  const b0 = { x: def.bend.x * side, y: def.bend.y, z: def.bend.z };
  const k = b0.x * u.x + b0.y * u.y + b0.z * u.z;
  const b = { x: b0.x - u.x * k, y: b0.y - u.y * k, z: b0.z - u.z * k };
  const bl = Math.max(1e-4, len(b));
  return along(along(S, u, a), b, h / bl);
}

/**
 * The forearm behind a wrist at `hand` toward `E`, running straight on past it (no elbow shown): both stretches projected (cut where they come nearer the eye than
 * `near` m), moved so the wrist lands on the screen point (`hx`, `hy`). Writes into `out`; returns how many.
 */
export function armSpans(hand: Pt, E: Pt, hx: number, hy: number, W: number, H: number, focal: number, def: ViewmodelDef['hands']['arm'], out: ArmSpan[]): number {
  const sc0 = (focal * H) / Math.max(def.near, hand.z);
  const ox = hx - (W / 2 + hand.x * sc0);
  const oy = hy - (H / 2 - hand.y * sc0);
  let n = 0;
  const span = (p: Pt, q: Pt, rp: number, rq: number, tp: number, tq: number): boolean => {
    if (p.z <= def.near) return false;
    let cut = 1;
    if (q.z < def.near) cut = (p.z - def.near) / Math.max(1e-4, p.z - q.z);
    const qq = cut < 1 ? along(p, sub(q, p), cut) : q;
    const sp = (focal * H) / p.z;
    const sq = (focal * H) / qq.z;
    const o = out[n] ?? (out[n] = { x0: 0, y0: 0, r0: 0, x1: 0, y1: 0, r1: 0, t0: 0, t1: 0, z0: 0, z1: 0 });
    o.x0 = W / 2 + p.x * sp + ox;
    o.y0 = H / 2 - p.y * sp + oy;
    o.r0 = rp * sp;
    o.x1 = W / 2 + qq.x * sq + ox;
    o.y1 = H / 2 - qq.y * sq + oy;
    o.r1 = (rp + (rq - rp) * cut) * sq;
    o.t0 = tp;
    o.t1 = tp + (tq - tp) * cut;
    o.z0 = p.z;
    o.z1 = qq.z;
    n++;
    return cut === 1;
  };
  const upper = def.upper > 0 ? 1 + def.upper / def.fore : 1;
  const L = len(sub(E, hand)) || 1;
  if (span(hand, E, def.wrist, def.elbow, -def.inHand, 1)) span(E, along(E, sub(E, hand), def.upper / L), def.elbow, def.elbow * 1.15, 1, upper);
  return n;
}

const spans: ArmSpan[] = [];
const parts: HandPart[] = [];

/** One of your hands to draw: held up at `at` (m from the eye), seen at `sx`/`sy` on screen. */
export interface HandHold {
  at: Pt;
  sx: number;
  sy: number;
  /** 1 right, -1 left. */
  side: number;
  look: ArmLook;
  r: number;
  g: number;
  b: number;
  /** Closed round a thing running along `axis` (unit, past the index finger) through `at`, as `def` says. */
  grip?: { axis: Pt; def: HandGripDef };
  /** Else a free hand held this way, its middle at `at`. */
  gesture?: HandGestureDef;
  shape: HandShape;
  /** The forearm's way (unit, from the wrist) the grip takes its turn from, `k` (0..1) of it over where the shoulder puts the elbow: a swing holding its edge. */
  fore?: { x: number; y: number; z: number; k: number };
  /** The plane a blow sweeps through (unit normal), `k` (0..1) of the way: the forearm kept in it so the hand never rolls. */
  plane?: { x: number; y: number; z: number; k: number };
  /** A bar through the fist along the grip (a glider's brake), packed colour. */
  bar?: number;
  /** Size against the usual. */
  scale?: number;
  /** A held item painted just before: the hand closes round it, nearer parts over it, farther ones hidden behind. */
  cover?: HeldCover;
}

const norm = (v: Pt): Pt => {
  const l = len(v) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
};

/** Paints a hand (jointed, closed and turned as `hold` says) with its forearm behind it, bent at the wrist no more than its grip allows. */
export function drawHand(vp: { width: number; height: number; pixels: Uint32Array }, hold: HandHold): void {
  const vm = CONTENT.viewmodel;
  const hd = vm.hands;
  const def = hd.arm;
  const side = hold.side;
  const h = hd.size * (hold.scale ?? 1);
  const at = hold.at;
  let fore0 = norm(sub(elbowOf(at, side, def), at));
  const hf = hold.fore;
  if (hf && hf.k > 0) fore0 = norm({ x: fore0.x + (hf.x - fore0.x) * hf.k, y: fore0.y + (hf.y - fore0.y) * hf.k, z: fore0.z + (hf.z - fore0.z) * hf.k });
  const pl = hold.plane;
  const flat = (v: Pt): Pt => {
    if (!pl || pl.k <= 0) return v;
    const d = dot(v, pl) * pl.k;
    const w = { x: v.x - pl.x * d, y: v.y - pl.y * d, z: v.z - pl.z * d };
    return len(w) > 0.2 ? norm(w) : v;
  };
  fore0 = flat(fore0);
  let f: HandFrame;
  let o: Pt;
  let bend = hd.grips.default.bend;
  if (hold.grip) {
    f = gripFrame(hold.grip.axis, fore0, hold.grip.def.slant, side);
    // The thing runs through the hand below the knuckles: the knuckles sit off from it.
    o = { x: -(f.y.x * hd.hold.y + f.z.x * hd.hold.z) * h, y: -(f.y.y * hd.hold.y + f.z.y * hd.hold.z) * h, z: -(f.y.z * hd.hold.y + f.z.z * hd.hold.z) * h };
    bend = hold.grip.def.bend;
  } else {
    const g = hold.gesture ?? hd.gestures.rest;
    f = gestureFrame(g.fingers, g.back, side);
    o = { x: -f.y.x * h, y: -f.y.y * h, z: -f.y.z * h };
  }
  let n = poseHand(parts, f, o, hold.shape, h);
  if (hold.bar !== undefined) {
    const p = parts[n] ?? (parts[n] = { c: { x: 0, y: 0, z: 0 }, a: [f.x, f.y, f.z], r: [0, 0, 0], id: BAR });
    p.c = { x: 0, y: 0, z: 0 };
    p.a = [f.x, f.y, f.z];
    p.r = [h * 1.6, h * 0.2, h * 0.2];
    p.id = BAR;
    n++;
  }
  // The wrist, and the forearm off it: toward where the shoulder would put the elbow, turned back if the wrist would bend too far.
  const wr = { x: o.x + (f.y.x * WRIST.y + f.z.x * WRIST.z) * h, y: o.y + (f.y.y * WRIST.y + f.z.y * WRIST.z) * h, z: o.z + (f.y.z * WRIST.y + f.z.z * WRIST.z) * h };
  const Wp = { x: at.x + wr.x, y: at.y + wr.y, z: at.z + wr.z };
  let F = norm(sub(elbowOf(Wp, side, def), Wp));
  const th = Math.acos(Math.max(-1, Math.min(1, dot(F, f.y))));
  if (th > bend && th < 3.1) {
    const k = bend / th;
    const a = Math.sin((1 - k) * th) / Math.sin(th);
    const b = Math.sin(k * th) / Math.sin(th);
    F = norm({ x: f.y.x * a + F.x * b, y: f.y.y * a + F.y * b, z: f.y.z * a + F.z * b });
  }
  // A swing holding its edge turns hand and forearm as one, from the elbow.
  if (hf && hf.k > 0) F = norm({ x: F.x + (hf.x - F.x) * hf.k, y: F.y + (hf.y - F.y) * hf.k, z: F.z + (hf.z - F.z) * hf.k });
  const E = along(Wp, F, def.fore);
  const H = vp.height;
  const fh = vm.focal * H;
  const z = Math.max(def.near, at.z);
  const s = fh / z;
  const ax = at.x / z;
  const ay = at.y / z;
  const m = armSpans(Wp, E, hold.sx + s * (wr.x - ax * wr.z), hold.sy - s * (wr.y - ay * wr.z), vp.width, H, vm.focal, def, spans);
  paintHand(vp, { x: hold.sx, y: hold.sy, z, s, ax, ay, fh, parts, n, h, ...(hold.bar !== undefined ? { bar: hold.bar } : {}), r: hold.r, g: hold.g, b: hold.b, arm: spans, arms: m }, hold.look, def, hold.cover);
}
