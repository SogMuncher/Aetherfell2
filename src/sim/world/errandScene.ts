// What someone out on an errand is found doing when the party comes upon them at the spot: their camp laid, their quarry about
import type { Entity, SimContext } from '../../types';
import { thingDef } from '../../content';

/** Laid once per errand, the first time the live world has them at the spot (arriving there, or woken there). */
export function meetScene(ctx: SimContext, e: Entity): void {
  const er = e.errand;
  const def = er ? ctx.content.errands[er.kind] : undefined;
  const spot = er?.way[er.way.length - 1];
  if (!er || !def || !spot || er.met) return;
  er.met = true;
  // The party's camp and quarry are laid once, by its leader.
  if (er.band?.slot) return;
  const { tiles, state, rng, content } = ctx;
  if (def.camp) {
    const x = spot.x + rng.range(-1.5, 1.5);
    const y = spot.y + rng.range(-1.5, 1.5);
    if (!tiles.blocked(x, y)) {
      const z = state.volume.standAt(x, y, tiles.ground(x, y), thingDef(content, def.camp).body.height);
      // Belongs to their place, so it sleeps with it when nobody is near.
      ctx.spawn(def.camp, x, y, { z, prevZ: z, ...(e.site !== undefined ? { site: e.site } : {}) });
    }
  }
  if (!er.prey || !def.quarry) return;
  const hab = content.habitats.find((h) => h.thing === er.prey);
  const [lo, hi] = def.quarry;
  for (let n = lo + rng.int(hi - lo + 1); n > 0; n--) {
    for (let tries = 0; tries < 6; tries++) {
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(12, 22);
      const x = e.pos.x + Math.cos(a) * d;
      const y = e.pos.y + Math.sin(a) * d;
      if (tiles.blocked(x, y) || tiles.info(x, y).liquid || (hab && tries < 5 && !hab.tiles.includes(tiles.kind(x, y)))) continue;
      const z = tiles.ground(x, y);
      ctx.spawn(er.prey, x, y, { z, prevZ: z });
      break;
    }
  }
}
