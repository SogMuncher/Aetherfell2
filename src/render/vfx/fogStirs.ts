// What stirs the surface fog this frame: moving bodies, events (swings, spells, blasts) and the wind, from SurfaceFogDef.stirs rows.
import { CONTENT } from '../../content';
import type { FogStirDef, ReadonlyTiles, SimEvent, SimState } from '../../types';
import type { NearBody } from './wakes';

/** Most stirs sent to the card a frame (two vec4 each). */
export const MAX_STIRS = 32;
const MAX_PULSES = 24;
/** A body more than this over the ground (flying, on a roof) leaves the fog be. */
const LOW = 1.2;

interface Pulse {
  x: number;
  y: number;
  dx: number;
  dy: number;
  at: number;
  row: FogStirDef;
}

export class FogStirs {
  /** Per stir: x, y, radius, clear; then push x, push y, outward push, 0. */
  readonly data = new Float32Array(MAX_STIRS * 8);
  count = 0;
  readonly wind = { x: 0, y: 0 };
  private readonly pulses: Pulse[] = [];
  private readonly rows = new Map<string, FogStirDef[]>();

  constructor() {
    for (const r of CONTENT.surfaceFog.stirs) {
      const list = this.rows.get(r.from) ?? [];
      list.push(r);
      this.rows.set(r.from, list);
    }
  }

  onEvent(e: SimEvent, state: SimState, time: number): void {
    const rows = this.rows.get(e.type);
    if (!rows) return;
    const ev = e as { x?: number; y?: number; tx?: number; ty?: number; entity?: number };
    const who = ev.entity !== undefined ? state.entities.get(ev.entity) : undefined;
    const x = ev.x ?? who?.pos.x;
    const y = ev.y ?? who?.pos.y;
    if (x === undefined || y === undefined) return;
    for (const row of rows) {
      let dx = who ? Math.cos(who.angle) : 0;
      let dy = who ? Math.sin(who.angle) : 0;
      if (ev.tx !== undefined && ev.ty !== undefined) {
        // Along a line (a beam): stirs spaced down its length, each pushing along it.
        const lx = ev.tx - x;
        const ly = ev.ty - y;
        const len = Math.hypot(lx, ly);
        const n = Math.min(6, Math.max(1, Math.ceil(len / (row.radius * 2))));
        for (let i = 0; i < n; i++) this.pulse({ x: x + (lx * (i + 0.5)) / n, y: y + (ly * (i + 0.5)) / n, dx: lx / (len || 1), dy: ly / (len || 1), at: time, row });
        continue;
      }
      const a = row.ahead ?? 0;
      if (!who) dx = dy = 0;
      this.pulse({ x: x + dx * a, y: y + dy * a, dx, dy, at: time, row });
    }
  }

  private pulse(p: Pulse): void {
    this.pulses.push(p);
    if (this.pulses.length > MAX_PULSES) this.pulses.shift();
  }

  /** Gathers this frame's stirs: live event pulses first, then the nearest bodies on the ground. */
  collect(bodies: readonly NearBody[], tiles: ReadonlyTiles, wind: { x: number; y: number } | null, time: number): void {
    this.count = 0;
    const w = this.rows.get('wind')?.[0]?.push ?? 0;
    this.wind.x = (wind?.x ?? 0) * w;
    this.wind.y = (wind?.y ?? 0) * w;
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i]!;
      const f = 1 - (time - p.at) / (p.row.last ?? 0.3);
      if (f <= 0) {
        this.pulses.splice(i, 1);
        continue;
      }
      const k = p.row.push * f;
      if (p.row.burst === true) this.put(p.x, p.y, p.row.radius, (p.row.clear ?? 0) * f, 0, 0, k);
      else this.put(p.x, p.y, p.row.radius, (p.row.clear ?? 0) * f, p.dx * k, p.dy * k, k * (p.row.spread ?? 0));
    }
    const row = this.rows.get('bodies')?.[0];
    if (!row) return;
    for (const b of bodies) {
      if (this.count >= MAX_STIRS) break;
      if (b.vx * b.vx + b.vy * b.vy < 0.04 || b.z - tiles.ground(b.x, b.y) > LOW) continue;
      this.put(b.x, b.y, b.radius * row.radius, 0, b.vx * row.push, b.vy * row.push, Math.hypot(b.vx, b.vy) * row.push * (row.spread ?? 0));
    }
  }

  private put(x: number, y: number, r: number, clear: number, px: number, py: number, out: number): void {
    if (this.count >= MAX_STIRS) return;
    const d = this.data;
    const o = this.count++ * 8;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = Math.max(0.2, r);
    d[o + 3] = clear;
    d[o + 4] = px;
    d[o + 5] = py;
    d[o + 6] = out;
    d[o + 7] = 0;
  }
}
