// Hulls meeting on the water: they shove each other off by their weight, and run together hard enough they stave each other's planks in
import type { CraftDef, Entity, FloatDef, SimContext } from '../../types';
import { thingDef } from '../../content';
import { aboard } from '../hullRoom';
import { crash } from './craftWreck';

/** Share of the keel's box that is really hull (bow and stern are rounded), and the most speed (m/s) they are eased apart at. */
const FULL = 0.86;
const EASE = 0.9;

interface Hull {
  e: Entity;
  cd: CraftDef;
  f: FloatDef;
  x: number;
  y: number;
  hx: number;
  hy: number;
  c: number;
  s: number;
}

function hullOf(e: Entity, cd: CraftDef, f: FloatDef): Hull {
  const [x0, y0, x1, y1] = f.keel;
  const m = aboard(e, cd, (x0 + x1) / 2, (y0 + y1) / 2);
  return { e, cd, f, x: m.x, y: m.y, hx: ((x1 - x0) / 2) * FULL, hy: ((y1 - y0) / 2) * FULL, c: Math.cos(e.angle), s: Math.sin(e.angle) };
}

const spread = (h: Hull, ax: number, ay: number): number => Math.abs(h.c * ax + h.s * ay) * h.hx + Math.abs(h.c * ay - h.s * ax) * h.hy;

/** The shortest way out of each other: a line from a to b and how far they overlap along it; null: clear of each other. */
function overlap(a: Hull, b: Hull): { x: number; y: number; by: number } | null {
  let best: { x: number; y: number; by: number } | null = null;
  for (const [ax, ay] of [[a.c, a.s], [-a.s, a.c], [b.c, b.s], [-b.s, b.c]] as const) {
    const d = (b.x - a.x) * ax + (b.y - a.y) * ay;
    const by = spread(a, ax, ay) + spread(b, ax, ay) - Math.abs(d);
    if (by <= 0) return null;
    if (!best || by < best.by) best = { x: d < 0 ? -ax : ax, y: d < 0 ? -ay : ay, by };
  }
  return best;
}

/** The corner of one run furthest into the other: where the blow lands. */
function where(a: Hull, b: Hull, n: { x: number; y: number }): { x: number; y: number } {
  let best = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  let deep = -Infinity;
  for (const [h, o, k] of [[a, b, 1], [b, a, -1]] as const) for (const i of [-1, 0, 1]) for (const j of [-1, 1]) {
    const p = { x: h.x + h.c * h.hx * i - h.s * h.hy * j, y: h.y + h.s * h.hx * i + h.c * h.hy * j };
    const [u, v] = [(p.x - o.x) * o.c + (p.y - o.y) * o.s, (p.y - o.y) * o.c - (p.x - o.x) * o.s];
    const d = Math.abs(u) <= o.hx + 0.3 && Math.abs(v) <= o.hy + 0.3 ? ((p.x - h.x) * n.x + (p.y - h.y) * n.y) * k : -Infinity;
    if (d > deep) [best, deep] = [p, d];
  }
  return best;
}

/** After every hull has worked out its speed: those that would run into each other share the blow, and are eased apart. One tied up gives no way. */
export function bump(ctx: SimContext, crafts: readonly Entity[]): void {
  const hulls: Hull[] = [];
  for (const e of crafts) {
    const cd = thingDef(ctx.content, e.def).craft;
    if (cd?.float && e.craft && !e.craft.bare && (e.craft.flood ?? 0) < 1) hulls.push(hullOf(e, cd, cd.float));
  }
  for (let i = 0; i < hulls.length; i++) for (let j = i + 1; j < hulls.length; j++) {
    const [a, b] = [hulls[i] as Hull, hulls[j] as Hull];
    const [p, q] = [a.e.craft, b.e.craft];
    if (!p || !q || (p.moor && q.moor) || Math.hypot(a.x - b.x, a.y - b.y) > a.hx + a.hy + b.hx + b.hy) continue;
    const n = overlap(a, b);
    if (!n) continue;
    const [wa, wb] = [p.moor ? 0 : 1 / a.f.bears, q.moor ? 0 : 1 / b.f.bears];
    const at = where(a, b, n);
    // Speeds where they touch, turning told in.
    const closing = (p.vel.x - p.spin * (at.y - a.e.pos.y) - q.vel.x + q.spin * (at.y - b.e.pos.y)) * n.x + (p.vel.y + p.spin * (at.x - a.e.pos.x) - q.vel.y - q.spin * (at.x - b.e.pos.x)) * n.y;
    const give = closing + Math.min(EASE, n.by * 1.5);
    if (closing > 0.3) crash(ctx, a.f.bears > b.f.bears ? b.e : a.e, a.f.bears > b.f.bears ? b.cd : a.cd, closing, at.x, at.y, Math.max(a.e.z, b.e.z) + 0.8);
    if (give <= 0) continue;
    for (const [c, e, w, k] of [[p, a.e, wa, -1], [q, b.e, wb, 1]] as const) {
      const v = (give * w * k) / (wa + wb);
      c.vel.x += n.x * v;
      c.vel.y += n.y * v;
      // Struck off her middle she is swung round by it.
      const turn = (at.x - e.pos.x) * n.y * v - (at.y - e.pos.y) * n.x * v;
      c.spin = Math.max(-0.5, Math.min(0.5, c.spin + turn * 0.012));
    }
  }
}
