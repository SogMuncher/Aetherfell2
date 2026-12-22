// The open sea's swell at a spot now, for whatever floats in it that is no boat (swimmers, floats, driftwood)
import type { SimContext } from '../types';
import { TICK_RATE, swellAt, swellShare, swellWaves } from '../types';
import { rainAt } from '../content';

/** How far the water stands above its still level here (0 off the open sea). */
export function seaLift(ctx: SimContext, x: number, y: number): number {
  const R = ctx.content.rules.sea.swell;
  const share = swellShare(ctx.tiles, R, x, y);
  if (share <= 0) return 0;
  const w = ctx.state.weather;
  return share * swellAt(swellWaves(R, w.wind, rainAt(ctx.content.sky, w, x, y, 0), ctx.state.tick / TICK_RATE), x, y);
}
