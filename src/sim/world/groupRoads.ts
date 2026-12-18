// The roads a band on foot keeps to: ways already routed between places, joined end to end from the place nearest its start to the place nearest its goal
import type { Vec2 } from '../../types';
import { REGION_SIZE } from './siteKinds';
import { type Way, netOf } from './wayParts';

/** A place this far (m) from a way's end still counts as at it. */
const REACH = 450;
/** Points along the road at least this far apart (m): a band's waypoints, and what its record keeps. */
const STEP = 18;

/** Which end of a way belongs to which place: the end nearer that place's region middle. */
function ends(w: Way): { a: string; b: string; pa: Vec2; pb: Vec2 } | null {
  const [a, b] = w.key.split('~');
  const p0 = w.pts[0];
  const p1 = w.pts[w.pts.length - 1];
  if (!a || !b || !p0 || !p1) return null;
  const [ax, ay] = a.split(',').map(Number) as [number, number];
  const mx = (ax + 0.5) * REGION_SIZE;
  const my = (ay + 0.5) * REGION_SIZE;
  const first = Math.hypot(p0.x - mx, p0.y - my) <= Math.hypot(p1.x - mx, p1.y - my);
  return first ? { a, b, pa: p0, pb: p1 } : { a, b, pa: p1, pb: p0 };
}

/**
 * The road from `from` to `to` over ways already known (routed for the ground or the far view; nothing is routed here),
 * as points STEP apart; null when no known road joins places near both ends or it is far longer than going straight.
 */
export function roadVia(seed: number, from: Vec2, to: Vec2): Vec2[] | null {
  const ways = netOf(seed).ways;
  const edges = new Map<string, { to: string; w: Way; len: number; fwd: boolean }[]>();
  let start = '';
  let goal = '';
  let ds = REACH;
  let dg = REACH;
  for (const w of ways.values()) {
    if (!w || w.pts.length < 2) continue;
    const e = ends(w);
    if (!e) continue;
    let len = 0;
    for (let i = 1; i < w.pts.length; i++) len += Math.hypot((w.pts[i] as Vec2).x - (w.pts[i - 1] as Vec2).x, (w.pts[i] as Vec2).y - (w.pts[i - 1] as Vec2).y);
    const first = e.pa === w.pts[0];
    (edges.get(e.a) ?? edges.set(e.a, []).get(e.a))?.push({ to: e.b, w, len, fwd: first });
    (edges.get(e.b) ?? edges.set(e.b, []).get(e.b))?.push({ to: e.a, w, len, fwd: !first });
    for (const [k, p] of [[e.a, e.pa], [e.b, e.pb]] as const) {
      const s = Math.hypot(p.x - from.x, p.y - from.y);
      if (s < ds) [start, ds] = [k, s];
      const g = Math.hypot(p.x - to.x, p.y - to.y);
      if (g < dg) [goal, dg] = [k, g];
    }
  }
  if (!start || !goal || start === goal) return null;
  // Shortest road between the two places (few nodes: the known ways round the travellers).
  const best = new Map<string, number>([[start, 0]]);
  const came = new Map<string, { from: string; w: Way; fwd: boolean }>();
  const open = new Set([start]);
  while (open.size) {
    let n = '';
    let nd = Infinity;
    for (const k of open) if ((best.get(k) ?? Infinity) < nd) [n, nd] = [k, best.get(k) ?? Infinity];
    open.delete(n);
    if (n === goal) break;
    for (const ed of edges.get(n) ?? []) {
      const d = nd + ed.len;
      if (d >= (best.get(ed.to) ?? Infinity)) continue;
      best.set(ed.to, d);
      came.set(ed.to, { from: n, w: ed.w, fwd: ed.fwd });
      open.add(ed.to);
    }
  }
  const total = best.get(goal);
  if (total === undefined || total > Math.hypot(to.x - from.x, to.y - from.y) * 2.5 + 400) return null;
  const legs: { w: Way; fwd: boolean }[] = [];
  for (let k = goal; k !== start; ) {
    const c = came.get(k);
    if (!c) return null;
    legs.unshift({ w: c.w, fwd: c.fwd });
    k = c.from;
  }
  const out: Vec2[] = [];
  let last: Vec2 = from;
  for (const { w, fwd } of legs) {
    const pts = fwd ? w.pts : [...w.pts].reverse();
    for (const p of pts) {
      if (Math.hypot(p.x - last.x, p.y - last.y) < STEP) continue;
      out.push((last = { x: p.x, y: p.y }));
    }
  }
  return out.length ? out : null;
}
