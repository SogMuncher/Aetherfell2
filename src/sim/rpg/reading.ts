// Reading a written thing: its words are made from the record it names (a band's camp, home and road), and what they tell goes on the map and in the journal
import type { Entity, Group, ItemId, Location, SimContext } from '../../types';
import { writOf } from '../../types';
import { direction, fillText, itemDef } from '../../content';
import { homeTown } from '../groupMarks';

/** Reads it to whoever holds it; true when it was a written thing. */
export function readWrit(ctx: SimContext, e: Entity, id: ItemId): boolean {
  const def = itemDef(ctx.content, id);
  const w = def?.writes;
  if (!def || !w) return false;
  const { state } = ctx;
  const ref = writOf(id);
  const g = ref === undefined ? undefined : state.groups?.list.find((x) => x.id === ref);
  let text = w.gone;
  if (g) {
    const home = homeTown(ctx, g);
    const to = g.target !== undefined && ctx.content.journeys[g.journey]?.to === 'place' ? state.locations.find((l) => l.id === g.target) : undefined;
    const far = home ? Math.hypot(g.home.x - home.pos.x, g.home.y - home.pos.y) - home.radius : 0;
    const dist = (ctx.content.talk.dist.find(([m]) => far < m) ?? ctx.content.talk.dist[ctx.content.talk.dist.length - 1])?.[1] ?? 'a long road';
    text = fillText(w.words, { name: g.name, n: g.size ?? 1, home: home?.name ?? 'the wilds', to: to?.name ?? 'the open road', dir: home ? direction(home.pos, g.home) : 'out', dist });
    for (const f of w.finds) {
      if (f === 'camp' && home) markCamp(home, g);
      const l = f === 'home' ? home : f === 'to' ? to : undefined;
      if (l && !l.discovered) {
        l.discovered = true;
        l.discoveredAt = state.tick;
        ctx.emit({ type: 'discovered', locationId: l.id, name: l.name, x: l.pos.x, y: l.pos.y });
      }
    }
  }
  const line = `${def.name}: "${text}"`;
  // Read once into the journal: reading it again adds nothing new.
  if (!state.journal.some((j) => j.text === line)) {
    state.journal.push({ tick: state.tick, day: state.weather.day, text: line });
    ctx.emit({ type: 'journal', text: line });
  }
  if (e.player) ctx.emit({ type: 'notice', player: e.id, text: `${text} (J, M)` });
  return true;
}

/** The camp goes on the map by the town it lies out from. */
function markCamp(home: Location, g: Group): void {
  const name = `camp of ${g.name}`;
  const heard = (home.heard ??= []);
  const had = heard.find((h) => h.name === name);
  if (had) [had.x, had.y] = [g.home.x, g.home.y];
  else heard.push({ x: g.home.x, y: g.home.y, name });
}
