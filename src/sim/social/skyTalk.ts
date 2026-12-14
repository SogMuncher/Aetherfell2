// What townsfolk say of the sky companies about: who is flying where, as a rumour of the voyage they are on
import type { Entity, Fleet, SimContext, Vec2 } from '../../types';
import { fillText } from '../../content';
import { direction, distanceWords } from './topics';

/** Where a company is by the clock (sim/craft keeps the real one; a far unit moves along its leg). */
function whereNow(ctx: SimContext, f: Fleet): Vec2 {
  const ship = f.live !== undefined ? ctx.state.entities.get(f.live) : undefined;
  if (ship) return ship.pos;
  if (f.stage === 'there' || f.end <= f.start) return f.to;
  const k = Math.max(0, Math.min(1, (ctx.state.tick - f.start) / (f.end - f.start)));
  return { x: f.from.x + (f.to.x - f.from.x) * k, y: f.from.y + (f.to.y - f.from.y) * k };
}

/** A rumour of one company within `rules.skies.talk` of `npc` (`roll` picks which), or null when none is about. */
export function skyRumour(ctx: SimContext, npc: Entity, roll: number): string | null {
  const { state, content } = ctx;
  const near: { f: Fleet; at: Vec2 }[] = [];
  for (const f of state.skies?.fleets ?? []) {
    if (f.lost) continue;
    const at = whereNow(ctx, f);
    if (Math.hypot(at.x - npc.pos.x, at.y - npc.pos.y) <= content.rules.skies.talk) near.push({ f, at });
  }
  const pick = near[Math.floor(roll * near.length)];
  const v = pick ? content.voyages[pick.f.voyage] : undefined;
  if (!pick || !v) return null;
  const { f, at } = pick;
  const place = v.to === 'place' ? state.locations.find((l) => l.id === f.target)?.name : undefined;
  const prey = v.to === 'prey' ? state.skies?.fleets.find((o) => o.id === f.target)?.name : undefined;
  return fillText(v.told, { name: f.name, place: place ?? `somewhere ${direction(npc.pos, f.to)}`, prey: prey ?? 'traders', dir: direction(npc.pos, at), dist: distanceWords(ctx, Math.hypot(at.x - npc.pos.x, at.y - npc.pos.y)) });
}
