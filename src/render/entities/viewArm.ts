// Your own arm in first person: its colours (your skin and sleeve, or the piece worn on your arms) and where the forearm runs on screen
import type { Entity, Surface, ViewmodelDef } from '../../types';
import { CONTENT, thingDef } from '../../content';
import { artColours } from './artGrow';
import { lookDress } from './artSprites';
import { wornLook, type WornLook } from './gearArt';
import { paintHand } from './viewFist';

/** How your arms look: packed colours of your own skin and sleeve, and the piece worn on them (if any). */
export interface ArmLook {
  skin: number;
  sleeve: number;
  piece: WornLook | null;
  /** Share of the back of the hand the piece reaches over (by its texture: wraps cover the knuckles). */
  overHand: number;
}

type Pt = { x: number; y: number; z: number };

const PLAIN: ArmLook = { skin: 0xff5a8cc0, sleeve: 0xff32465a, piece: null, overHand: 0 };
let last: { key: string; look: ArmLook } | null = null;

/** `e`'s arms as you see them: its own body colours (as others see it), dressed in what it wears on its arms. */
export function armLook(e: Entity, def: ViewmodelDef['hands']['arm']): ArmLook {
  const look = e.player?.look;
  const worn = e.worn?.[def.region] ?? '';
  const key = `${e.id}|${e.def}|${worn}|${look ? Object.values(look.colors).join('') : ''}`;
  if (last?.key === key) return last.look;
  const id = thingDef(CONTENT, e.def).sprite;
  const art = id ? CONTENT.art[id] : undefined;
  let out = PLAIN;
  if (art) {
    const colours = artColours(art, e.id * 31 + 7, lookDress(look, undefined));
    const slots = Object.keys(art.colors);
    const at = (slot: string, or: number): number => colours[slots.indexOf(slot) + 1] ?? or;
    const piece = worn ? wornLook(worn) : null;
    out = { skin: at(def.skin, PLAIN.skin), sleeve: at(def.sleeve, PLAIN.sleeve), piece, overHand: piece ? def.overHand[piece.surface as Surface] ?? 0 : 0 };
  }
  last = { key, look: out };
  return out;
}

/** One stretch of the arm on screen: from (x0, y0) to (x1, y1), `r0`/`r1` px thick at each end; `t0`/`t1` its place along the forearm (0 wrist, 1 elbow, more up the upper arm). */
export interface ArmSpan {
  x0: number;
  y0: number;
  r0: number;
  x1: number;
  y1: number;
  r1: number;
  t0: number;
  t1: number;
}

const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len = (a: Pt): number => Math.hypot(a.x, a.y, a.z);
const along = (a: Pt, d: Pt, k: number): Pt => ({ x: a.x + d.x * k, y: a.y + d.y * k, z: a.z + d.z * k });

/**
 * The arm behind a hand at `hand` (m right, up and ahead of the eye; `side` 1 right, -1 left): the elbow found from the
 * shoulder and the two bone lengths, bent toward `bend`; both stretches projected (cut where they come nearer the eye than
 * `near` m), moved so the wrist lands on the hand's screen point (`hx`, `hy`). Writes into `out`; returns how many.
 */
export function armSpans(hand: Pt, side: number, hx: number, hy: number, W: number, H: number, focal: number, def: ViewmodelDef['hands']['arm'], out: ArmSpan[]): number {
  const S = { x: def.shoulder.x * side, y: def.shoulder.y, z: def.shoulder.z };
  const D = sub(hand, S);
  const d = Math.max(1e-4, len(D));
  const u = { x: D.x / d, y: D.y / d, z: D.z / d };
  let E: Pt;
  if (d >= def.upper + def.fore - 1e-4) E = along(hand, u, -def.fore);
  else {
    // Law of cosines: the elbow's distance along the shoulder-hand line and out from it, toward the bend.
    const a = (def.upper * def.upper - def.fore * def.fore + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, def.upper * def.upper - a * a));
    const b0 = { x: def.bend.x * side, y: def.bend.y, z: def.bend.z };
    const dot = b0.x * u.x + b0.y * u.y + b0.z * u.z;
    const b = { x: b0.x - u.x * dot, y: b0.y - u.y * dot, z: b0.z - u.z * dot };
    const bl = Math.max(1e-4, len(b));
    E = along(along(S, u, a), b, h / bl);
  }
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
    const o = out[n] ?? (out[n] = { x0: 0, y0: 0, r0: 0, x1: 0, y1: 0, r1: 0, t0: 0, t1: 0 });
    o.x0 = W / 2 + p.x * sp + ox;
    o.y0 = H / 2 - p.y * sp + oy;
    o.r0 = rp * sp;
    o.x1 = W / 2 + qq.x * sq + ox;
    o.y1 = H / 2 - qq.y * sq + oy;
    o.r1 = (rp + (rq - rp) * cut) * sq;
    o.t0 = tp;
    o.t1 = tp + (tq - tp) * cut;
    n++;
    return cut === 1;
  };
  const upper = def.upper > 0 ? 1 + def.upper / def.fore : 1;
  // The forearm's line starts inside the hand: its first stretch (the cuff of what is worn) shows past the wrist.
  if (span(hand, E, def.wrist, def.elbow, -def.inHand, 1)) span(E, S, def.elbow, def.elbow * 1.15, 1, upper);
  return n;
}

const spans: ArmSpan[] = [];

/**
 * Paints one of your hands at `at` (m from the eye; on screen at `sx`, `sy`, `size` px to the knuckles) with its arm behind it,
 * in light `r`/`g`/`b`: the back of the fist, or wrapped round a thing held along `grip` (screen way, past the thumb).
 */
export function drawHand(vp: { width: number; height: number; pixels: Uint32Array }, at: Pt, sx: number, sy: number, size: number, side: number, look: ArmLook, r: number, g: number, b: number, grip: { x: number; y: number } | null = null, bar?: number): void {
  const vm = CONTENT.viewmodel;
  const n = armSpans(at, side, sx, sy, vp.width, vp.height, vm.focal, vm.hands.arm, spans);
  paintHand(vp, { x: sx, y: sy, size, side, grip, ...(bar !== undefined ? { bar } : {}), r, g, b, arm: spans, arms: n }, look, vm.hands.arm.cuff, vm.hands.arm.texels);
}
