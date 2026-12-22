// What travelling groups mean to the places round them: who keeps a place (its foes), which places a patrol wards, and word sent to a group's home town
import { landRealm } from './homes';
import type { Content, Group, Location, SimContext, SimState, Vec2 } from '../types';

/** Where a group is now by its record: along its leg (there: at its end). */
function at(g: Group, tick: number): Vec2 {
  if (g.stage === 'there' || g.end <= g.start) return g.to;
  const k = Math.max(0, Math.min(1, (tick - g.start) / (g.end - g.start)));
  return { x: g.from.x + (g.to.x - g.from.x) * k, y: g.from.y + (g.to.y - g.from.y) * k };
}

/** The group that keeps a spot on guard: within `wards` of one on a warding journey, where it is now or where it is bound (none: undefined). */
export function wardOf(state: SimState, content: Content, spot: Vec2): Group | undefined {
  for (const g of state.groups?.list ?? []) {
    const w = g.lost ? undefined : content.journeys[g.journey]?.wards;
    if (!w) continue;
    const p = at(g, state.tick);
    if (Math.hypot(p.x - spot.x, p.y - spot.y) < w || Math.hypot(g.to.x - spot.x, g.to.y - spot.y) < w) return g;
  }
  return undefined;
}

/** Is a spot on guard (bands choosing where to go pass it over). */
export const warded = (state: SimState, content: Content, spot: Vec2): boolean => wardOf(state, content, spot) !== undefined;

/** Living things that keep a place and would fall on folk (a ruin's hexer, its wolves, raiders camped there), awake or asleep. */
export function foesAt(state: SimState, content: Content, l: Location): number {
  const folk = content.rules.factions.folk;
  let n = 0;
  const count = (e: { site?: number; dead?: boolean; actor?: unknown; npc?: unknown; faction: string }): void => {
    if (e.site === l.id && !e.dead && e.actor && !e.npc && (state.factions[e.faction]?.[folk] ?? 0) < -0.25) n++;
  };
  for (const e of state.entities.values()) count(e);
  for (const list of state.asleep.values()) for (const e of list) count(e);
  return n;
}

/** The group's home town: the nearest place of its kind's homes to its camp. */
export function homeTown(ctx: SimContext, g: Group): Location | undefined {
  const homes = ctx.content.groups[g.kind]?.homes ?? [];
  let best: Location | undefined;
  let bd = Infinity;
  for (const l of ctx.state.locations) {
    if (!homes.includes(l.kind)) continue;
    const d = Math.hypot(l.pos.x - g.home.x, l.pos.y - g.home.y);
    if (d < bd) [best, bd] = [l, d];
  }
  return best;
}

/** Word of a group to its home town's record (`what` a row of content/places.ts); `spot` where it happened. */
export function tellHome(ctx: SimContext, g: Group, what: string | undefined, spot?: Vec2, by?: string): void {
  const home = what ? homeTown(ctx, g) : undefined;
  // Something that lives out there took them: the place's own word for it, if it has one (content/places.ts `foe`).
  const foe = by !== undefined && by in ctx.content.things ? by : undefined;
  if (home && what) ctx.state.queues.places.push({ place: home.id, what: (foe && ctx.content.places[what]?.beast) || what, ...(foe ? { foe, n: 1 } : {}), by: g.name, ...(spot ? { at: { x: spot.x, y: spot.y }, realm: landRealm(ctx.content) } : {}) });
}
