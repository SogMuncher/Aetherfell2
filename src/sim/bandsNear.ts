// Ground bands: where they are by the clock, which are near a spot, and what a live raid or a death does to one (town records, raids, talk)
import type { Band, Bands, SimContext, SimState, Vec2 } from '../types';
import { ticksPerHour } from '../content';

/** Where a band far from anyone is now: along its leg by the clock (there: at its end). */
export function bandAt(b: Band, tick: number): Vec2 {
  if (b.stage === 'there' || b.end <= b.start) return { x: b.to.x, y: b.to.y };
  const k = Math.max(0, Math.min(1, (tick - b.start) / (b.end - b.start)));
  return { x: b.from.x + (b.to.x - b.from.x) * k, y: b.from.y + (b.to.y - b.from.y) * k };
}

/** The nearest band of a kind within `reach` of a spot (none: no record, or none about). */
export function bandNear(state: SimState, kind: string, at: Vec2, reach: number): Band | undefined {
  let best: Band | undefined;
  let bd = reach;
  for (const b of state.ledger?.bands?.list ?? []) {
    if (b.lost || b.kind !== kind) continue;
    const p = bandAt(b, state.tick);
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    if (d < bd) [best, bd] = [b, d];
  }
  return best;
}

/** Gone (killed to the last, scattered): a new band of its kind takes its place after `renew` hours. */
export function lose(ctx: SimContext, b: Band): void {
  b.lost = true;
  b.size = 0;
  delete b.live;
  b.start = ctx.state.tick;
  b.end = ctx.state.tick + Math.round((ctx.content.bands[b.kind]?.renew ?? 48) * ticksPerHour(ctx.content));
}

/** A live raid by a band on a place near a traveller (sim/world/raids.ts): it stays there a while, its stash full again, then goes on as if it had come by the clock. */
export function struck(ctx: SimContext, b: Band, place: number): void {
  const trip = Object.entries(ctx.content.trips).find(([k, t]) => t.raid && ctx.content.bands[b.kind]?.trips.includes(k));
  const at = bandAt(b, ctx.state.tick);
  b.trip = trip?.[0] ?? b.trip;
  b.target = place;
  b.stage = 'there';
  b.from = at;
  b.to = at;
  b.hit = true;
  delete b.looted;
  b.start = ctx.state.tick;
  b.end = ctx.state.tick + Math.round((trip?.[1].stay[0] ?? 1) * ticksPerHour(ctx.content));
}

/** One of a band was killed (one about for real is counted where it stands: sim/places/bandLive.ts): a band killed to the last is gone. */
export function fell(ctx: SimContext, B: Bands, id: number, who: number): void {
  const b = B.list.find((x) => x.id === id && !x.lost);
  if (!b || b.live?.includes(who)) return;
  b.size--;
  if (b.size <= 0) lose(ctx, b);
}
