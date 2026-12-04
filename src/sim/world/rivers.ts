// River courses from the seed: each springs high up, runs only downhill, can fork, and ends in the sea, a lake or a pool it fills.
import type { WaterGenDef } from '../../types';
import { CONTENT } from '../../content';
import { fbm, hash2 } from './noise';

/**
 * Rivers are traced, not drawn from a noise field. Each source cell (`rivers.cell` m) may hold one spring at the highest
 * of a few seeded spots, if high enough. From there the river steps downhill: of a fan of headings round its course it
 * takes the lowest ground, and its surface never rises (it cuts through a rise of at most `climb` m; behind a higher
 * one it looks round for lower ground within `escape` m, else it fills a pool and ends). It ends where it meets the sea
 * or a lake. Width grows with length (with a per-river size and a slow wobble); now and then a river forks, the arm
 * keeping its own heading for a while and then finding its own way down (more often on low land near the coast: deltas).
 * A course reads only the land and seeded hashes, so it is the same whatever order courses are traced in.
 * The pieces are kept per seed in 128 m buckets; `riverPieces` hands back those round a point.
 */

/** The little the water needs to know of the land. */
export interface LandShape {
  readonly seed: number;
  rawGround(x: number, y: number, octaves?: number): number;
}

/** One straight piece of a course: surface level and half width at each end. A `pool` is round (centre a, radius ha). */
export interface RiverPiece {
  ax: number; ay: number; bx: number; by: number;
  la: number; lb: number; ha: number; hb: number;
  /** Bank widths: wider where the river cuts deep, so a gorge has slopes, not walls. */
  ka: number; kb: number;
  pool: boolean;
  /** Seeded phases for a pool's wobbly rim. */
  p: number;
}

interface Point { x: number; y: number; level: number; half: number; bank: number }

const R = (): WaterGenDef['rivers'] => CONTENT.world.water.rivers;
const BUCKET = 128;

interface SeedRivers {
  buckets: Map<number, RiverPiece[]>;
  traced: Set<number>;
  ready: Set<number>;
}
const bySeed = new Map<number, SeedRivers>();

function riversOf(seed: number): SeedRivers {
  let s = bySeed.get(seed);
  if (!s) {
    if (bySeed.size > 4) bySeed.clear();
    s = { buckets: new Map(), traced: new Set(), ready: new Set() };
    bySeed.set(seed, s);
  }
  return s;
}

const key = (i: number, j: number): number => (i + 32768) * 65536 + (j + 32768);

/** The broad lie of the land a river finds its way by (small ridges it cuts through). */
function ground(land: LandShape, x: number, y: number): number {
  return land.rawGround(x, y, R().octaves);
}

/** The land itself, which the surface always stays under. */
function fine(land: LandShape, x: number, y: number): number {
  return land.rawGround(x, y);
}

/** Is this point in a seeded lake (water.ts passes its test in, so the two files don't import each other)? */
export type InLake = (x: number, y: number) => boolean;

function addPiece(sr: SeedRivers, p: RiverPiece): void {
  const m = Math.max(p.ha, p.hb) * (p.pool ? 1.6 : 1) + Math.max(p.ka, p.kb) + 4;
  const i0 = Math.floor((Math.min(p.ax, p.bx) - m) / BUCKET), i1 = Math.floor((Math.max(p.ax, p.bx) + m) / BUCKET);
  const j0 = Math.floor((Math.min(p.ay, p.by) - m) / BUCKET), j1 = Math.floor((Math.max(p.ay, p.by) + m) / BUCKET);
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const k = key(i, j);
      const list = sr.buckets.get(k);
      if (list) list.push(p);
      else sr.buckets.set(k, [p]);
    }
  }
}

/** Smooths a stepped course (two rounds of corner cutting), keeping its ends and a surface that never rises and stays under the land. */
function smooth(land: LandShape, pts: Point[]): Point[] {
  let cur = pts;
  for (let round = 0; round < 2 && cur.length > 2; round++) {
    const out: Point[] = [cur[0]];
    for (let i = 0; i + 1 < cur.length; i++) {
      const a = cur[i], b = cur[i + 1];
      const mix = (t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, level: a.level + (b.level - a.level) * t, half: a.half + (b.half - a.half) * t, bank: a.bank + (b.bank - a.bank) * t });
      out.push(mix(0.25), mix(0.75));
    }
    out.push(cur[cur.length - 1]);
    cur = out;
  }
  // Cut corners cross a little other land: the surface stays under it there too.
  for (let i = 0; i < cur.length; i++) cur[i].level = Math.min(cur[i].level, fine(land, cur[i].x, cur[i].y) - R().below, i > 0 ? cur[i - 1].level : Infinity);
  return cur;
}

interface Course { salt: number; size: number; forks: number }

/** Traces one course from (x, y) heading `dir` with `left` metres to go; forks trace their own course the same way. */
function trace(land: LandShape, sr: SeedRivers, inLake: InLake, c: Course, x: number, y: number, dir: number, level: number, flow: number, run: number, left: number, stiff: number): void {
  const D = R();
  const B = D.branch;
  const pts: Point[] = [];
  const halfAt = (dist: number, px: number, py: number): number => {
    const wob = 0.75 + 0.5 * fbm(c.salt + 3, px / D.wobble, py / D.wobble, 2);
    return Math.max(D.width[0] / 2, Math.min(D.width[1] / 2, c.size * (D.spring + D.grow * Math.sqrt(dist / 1000)) * wob));
  };
  const bankAt = (px: number, py: number): number => Math.min(D.bank * 4, D.bank + Math.max(0, fine(land, px, py) - level - D.below - D.lip) * D.gorge);
  pts.push({ x, y, level, half: halfAt(run, x, y), bank: bankAt(x, y) });
  const pools: RiverPiece[] = [];
  const seen = new Set<number>([key(Math.floor(x / 40), Math.floor(y / 40))]);
  let sea = -1;
  let ended = false;
  for (let step = 0; left > 0; step++) {
    // A fork: an arm that keeps its own heading a while, only if that way also runs down.
    const g0 = ground(land, x, y);
    if (stiff <= 0 && run > B.after && c.forks < B.most) {
      const chance = g0 < B.delta ? B.deltaChance : B.chance;
      if (hash2(c.salt + 11, step, c.forks) < chance) {
        const side = hash2(c.salt + 12, step, c.forks) < 0.5 ? -1 : 1;
        const a = dir + side * B.angle;
        const ax = x + Math.cos(a) * D.step, ay = y + Math.sin(a) * D.step;
        if (ground(land, ax, ay) <= flow + D.climb * 0.5) {
          c.forks++;
          const arm: Course = { salt: c.salt * 31 + 7 + c.forks * 977, size: c.size * B.share, forks: B.most };
          c.size *= 1 - B.share * 0.4;
          trace(land, sr, inLake, arm, x, y, a, level, flow, run, left, B.stiff);
        }
      }
    }
    // The lowest ground in a fan round the heading; straight on costs least, a stiff arm only looks ahead.
    const fan = stiff > 0 ? 1 : D.fan;
    let best = Infinity, bx = 0, by = 0, bd = dir, bg = 0;
    for (let k = 0; k < fan; k++) {
      const u = fan === 1 ? 0 : (k / (fan - 1)) * 2 - 1;
      const a = dir + u * D.turn * (stiff > 0 ? 0.2 : 1);
      const px = x + Math.cos(a) * D.step, py = y + Math.sin(a) * D.step;
      const g = ground(land, px, py);
      const cost = g + Math.abs(u) * D.bend + (hash2(c.salt + 5, step, k) - 0.5) * D.jitter;
      if (cost < best) { best = cost; bx = px; by = py; bd = a; bg = g; }
    }
    stiff--;
    if (bg > flow + D.climb) {
      if (stiff >= 0) return; // an arm that can't run down its own way is no arm at all
      // Behind a rise: the way out over the lowest saddle in reach. A low one the river cuts through; a higher one it
      // fills the hollow up to (a pool), then runs on over it; none in reach, it ends in a pool.
      let saddle = Infinity;
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        let top = -Infinity;
        for (let t = D.step; t <= D.escape[1] && top < saddle; t += D.step) {
          const px = x + Math.cos(a) * t, py = y + Math.sin(a) * t;
          const g = ground(land, px, py);
          if (t >= D.escape[0] && g < top - 2) {
            if (seen.has(key(Math.floor(px / 40), Math.floor(py / 40)))) break; // never back into ground it ran over
            saddle = top; bx = px; by = py; bd = a; bg = g;
            break;
          }
          top = Math.max(top, g);
        }
      }
      if (saddle > flow + D.climb) {
        const fill = saddle - D.below;
        if (fill - flow > D.fill) break;
        // The pool reaches as far as the hollow holds it: the nearest rim above its surface.
        let r = D.pool[1];
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          for (let t = D.step; t < r; t += D.step / 2) if (ground(land, x + Math.cos(a) * t, y + Math.sin(a) * t) > fill + 0.5) r = t;
        }
        r = Math.max(D.pool[0], r);
        pools.push({ ax: x, ay: y, bx: x, by: y, la: level, lb: level, ha: r, hb: r, ka: D.bank, kb: D.bank, pool: true, p: hash2(c.salt + 9, step, 2) * 6.28 });
        flow = fill;
      }
    }
    const d = Math.hypot(bx - x, by - y);
    run += d;
    left -= d;
    x = bx; y = by; dir = bd;
    flow = Math.min(flow, bg - D.below);
    level = Math.min(level, fine(land, x, y) - D.below);
    pts.push({ x, y, level, half: halfAt(run, x, y), bank: bankAt(x, y) });
    seen.add(key(Math.floor(x / 40), Math.floor(y / 40)));
    if (sea >= 0) { if (++sea > 3) { ended = true; break; } continue; }
    if (bg < 0) { sea = 0; continue; }
    if (inLake(x, y)) { ended = true; break; }
  }
  const course = smooth(land, pts);
  for (let i = 0; i + 1 < course.length; i++) {
    const a = course[i], b = course[i + 1];
    addPiece(sr, { ax: a.x, ay: a.y, bx: b.x, by: b.y, la: a.level, lb: b.level, ha: a.half, hb: b.half, ka: a.bank, kb: b.bank, pool: false, p: 0 });
  }
  for (const p of pools) addPiece(sr, p);
  // No way on: the river fills the hollow it ran into.
  if (!ended && pts.length > 1) {
    const end = course[course.length - 1];
    const r = Math.max(D.pool[0], Math.min(D.pool[1], end.half * 5));
    addPiece(sr, { ax: end.x, ay: end.y, bx: end.x, by: end.y, la: end.level, lb: end.level, ha: r, hb: r, ka: D.bank, kb: D.bank, pool: true, p: hash2(c.salt + 9, 1, 2) * 6.28 });
  }
}

/** The spring of one source cell, if it has one: the highest of a few seeded spots, high enough and damp enough. */
function traceCell(land: LandShape, sr: SeedRivers, inLake: InLake, i: number, j: number): void {
  const D = R();
  const s = land.seed + D.salt;
  let hx = 0, hy = 0, hg = -Infinity;
  for (let k = 0; k < D.tries; k++) {
    const x = (i + hash2(s + k * 2, i, j)) * D.cell, y = (j + hash2(s + k * 2 + 1, i, j)) * D.cell;
    const g = ground(land, x, y);
    if (g > hg) { hg = g; hx = x; hy = y; }
  }
  if (hg < D.source) return;
  const m = CONTENT.world.moisture;
  const damp = fbm(land.seed + m.salt, hx / m.scale, hy / m.scale, m.octaves);
  const wet = Math.max(0, Math.min(1, (damp - D.wet.from) / (D.wet.to - D.wet.from)));
  if (hash2(s + 50, i, j) >= D.chance * (0.35 + 0.65 * wet)) return;
  // Set off down the steepest way from the spring.
  let dir = 0, low = Infinity;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const g = ground(land, hx + Math.cos(a) * D.step * 2, hy + Math.sin(a) * D.step * 2);
    if (g < low) { low = g; dir = a; }
  }
  const size = D.size[0] + (D.size[1] - D.size[0]) * hash2(s + 51, i, j) ** 1.5;
  trace(land, sr, inLake, { salt: s + key(i, j) * 13, size, forks: 0 }, hx, hy, dir, Math.min(hg, fine(land, hx, hy)) - D.below, hg - D.below, 0, D.reach, 0);
}

/** Traces every course that may reach the source cell (ci, cj); `budget` caps the new courses (false: more to do). */
function readyCell(land: LandShape, sr: SeedRivers, inLake: InLake, ci: number, cj: number, budget = { left: Infinity }): boolean {
  const k0 = key(ci, cj);
  if (sr.ready.has(k0)) return true;
  const K = Math.ceil(R().reach / R().cell);
  for (let j = cj - K; j <= cj + K; j++) {
    for (let i = ci - K; i <= ci + K; i++) {
      const k = key(i, j);
      if (sr.traced.has(k)) continue;
      if (budget.left-- <= 0) return false;
      sr.traced.add(k);
      traceCell(land, sr, inLake, i, j);
    }
  }
  sr.ready.add(k0);
  return true;
}

/** The river pieces that may touch the box round (x, y) widened by `spread`. */
export function riverPieces(land: LandShape, inLake: InLake, x: number, y: number, spread: number, out: RiverPiece[]): RiverPiece[] {
  out.length = 0;
  const sr = riversOf(land.seed);
  const C = R().cell;
  const i0 = Math.floor((x - spread) / BUCKET), i1 = Math.floor((x + spread) / BUCKET);
  const j0 = Math.floor((y - spread) / BUCKET), j1 = Math.floor((y + spread) / BUCKET);
  for (let cj = Math.floor((y - spread) / C); cj <= Math.floor((y + spread) / C); cj++) {
    for (let ci = Math.floor((x - spread) / C); ci <= Math.floor((x + spread) / C); ci++) readyCell(land, sr, inLake, ci, cj);
  }
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const list = sr.buckets.get(key(i, j));
      if (list) for (const p of list) if (!out.includes(p)) out.push(p);
    }
  }
  return out;
}

/** Traces the courses under a box a few at a time (far ground asks before it samples); true once all are there. */
export function warmRivers(land: LandShape, inLake: InLake, x0: number, y0: number, x1: number, y1: number, budget: number): boolean {
  const sr = riversOf(land.seed);
  const C = R().cell;
  const left = { left: budget };
  for (let cj = Math.floor(y0 / C); cj <= Math.floor(y1 / C); cj++) {
    for (let ci = Math.floor(x0 / C); ci <= Math.floor(x1 / C); ci++) {
      if (!readyCell(land, sr, inLake, ci, cj, left)) return false;
    }
  }
  return true;
}
