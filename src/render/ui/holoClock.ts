// When each piece of the paperdoll's hologram is out: one clock that runs them out of the chest and home again, turned round at any moment, and the path each flies
import type { HoloBeat } from '../../types';
import { HOLO as D, type HoloKind } from '../../content/holoDoll';

export interface HoloPiece {
  kind: Exclude<HoloKind, 'text'>;
  i: number;
  /** 0 in the owner's chest, 1 settled in its place. */
  u: number;
}
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

/** When number `i` of `n` of a kind starts. */
export function startOf(kind: HoloKind, i: number, n: number, back: boolean): number {
  const w = (back ? D.shut : D.open)[kind];
  const step = Math.min(w.step, w.spread / Math.max(1, n - 1));
  return w.at + (back ? n - 1 - i : i) * step;
}

/** `u` moved on by `dt`, `t` s into opening or shutting, for number `i` of `n`. */
export function moved(u: number, kind: HoloKind, i: number, n: number, back: boolean, t: number, dt: number): number {
  const on = t - startOf(kind, i, n, back);
  if (on <= 0) return u;
  const by = Math.min(dt, on) / (back ? D.shut : D.open)[kind].fly;
  return clamp(back ? u - by : u + by);
}

export class HoloClock {
  t = 0;
  back = false;
  readonly pieces: HoloPiece[] = [];
  beats: HoloBeat[] = [];

  constructor(readonly runes: number) {
    this.add('corner', 4);
    this.add('rune', runes);
    for (const k of ['rail', 'pane', 'ring'] as const) this.add(k, 1);
  }

  private add(kind: HoloPiece['kind'], n: number): void {
    for (let i = 0; i < n; i++) this.pieces.push({ kind, i, u: 0 });
  }

  /** How many parts the body comes in. */
  body(n: number): void {
    const own = this.pieces.filter((p) => p.kind === 'part');
    if (own.length === n) return;
    // A limb more or less while it stands: the new one is simply there.
    const u = own.length ? Math.min(...own.map((p) => p.u)) : 0;
    this.pieces.splice(0, Infinity, ...this.pieces.filter((p) => p.kind !== 'part'));
    for (let i = 0; i < n; i++) this.pieces.push({ kind: 'part', i, u: own[i]?.u ?? u });
  }

  turn(back: boolean): void {
    if (this.back === back) return;
    this.back = back;
    this.t = 0;
  }

  step(dt: number): void {
    this.t += dt;
    this.beats = [];
    const n = { corner: 4, rune: this.runes, rail: 1, pane: 1, ring: 1, part: this.pieces.filter((p) => p.kind === 'part').length };
    for (const p of this.pieces) {
      const was = p.u;
      p.u = moved(was, p.kind, p.i, n[p.kind], this.back, this.t, dt);
      const beat = (what: HoloBeat['what']): number => this.beats.push({ kind: p.kind, what, i: p.i, n: n[p.kind] });
      if (!this.back && was === 0 && p.u > 0) beat('leave');
      if (this.back && was === 1 && p.u < 1) beat('leave');
      if (was < D.flight.arrive && p.u >= D.flight.arrive) beat('land');
      if (was > 0 && p.u === 0) beat('home');
    }
  }

  u(kind: HoloPiece['kind'], i = 0): number {
    return this.pieces.find((p) => p.kind === kind && p.i === i)?.u ?? 0;
  }

  /** Every piece is home. */
  get home(): boolean {
    return this.pieces.every((p) => p.u === 0);
  }
}

export interface Flight {
  x: number;
  y: number;
  size: number;
  /** Pure light on the way, itself once it has struck home. */
  light: number;
  /** Drawn out along the way it goes by this, at this angle. */
  stretch: number;
  angle: number;
}

/**
 * A piece `u` of its way from the chest to its place: it gathers speed out of the chest on a bowed path, arrives fast,
 * runs a little past and settles. Run backward that is a pull outward, then a plunge home.
 */
export function flight(u: number, from: { x: number; y: number }, to: { x: number; y: number }, bow: number, H: number): Flight {
  const F = D.flight;
  const w = Math.min(1, u / F.arrive);
  const t = w * w * (2 - w);
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const far = Math.hypot(dx, dy) || 1;
  // The bow leans outward: up and over from below, so neighbours fly as one fan.
  const cx = from.x + dx * 0.5 - dy * bow;
  const cy = from.y + dy * 0.5 + dx * bow;
  const at = (a: number, b: number, c: number): number => (1 - t) * (1 - t) * a + 2 * t * (1 - t) * b + t * t * c;
  const [ex, ey] = [to.x - cx, to.y - cy];
  const end = Math.hypot(ex, ey) || 1;
  const q = u > F.arrive ? (u - F.arrive) / (1 - F.arrive) : 0;
  const over = F.over * H * Math.sin(Math.PI * q) * (1 - q) * 1.7 * Math.min(1, far / (0.3 * H));
  const [vx, vy] = [2 * (1 - t) * (cx - from.x) + 2 * t * ex, 2 * (1 - t) * (cy - from.y) + 2 * t * ey];
  return {
    x: at(from.x, cx, to.x) + (ex / end) * over,
    y: at(from.y, cy, to.y) + (ey / end) * over,
    size: F.from + (1 - F.from) * t,
    light: q > 0 ? Math.max(0, 1 - q * 1.3) ** 1.5 : 1,
    stretch: 1 + F.stretch * Math.sin(Math.PI * w),
    angle: Math.atan2(vy, vx),
  };
}
