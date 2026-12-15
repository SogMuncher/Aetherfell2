// Where ground bands are by the clock, and which raiders are near a place; read by the town records, raids and talk
import type { Band, SimState, Vec2 } from '../types';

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
