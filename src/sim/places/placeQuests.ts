// Event quests: a place puts what befell it to travellers (rout the raiders, fill the larder, find the lost), one at a time, and lets old ones go
import type { EventQuestDef, Entity, PlaceBook, PlaceEvent, Quest, SimContext } from '../../types';
import { fillText, thingDef, ticksPerHour } from '../../content';
import { takeFrom } from '../stores';

/**
 * Runs with the stores' upkeep for a place whose folk are about. Its open quest is let go once done, lost or left
 * untaken for `quests.stale` days (the shared quest list stays short); then, if it has none, its newest event no older
 * than `quests.fresh` days that a row of content/eventQuests.ts takes up, and that nobody was asked about yet, becomes
 * one, put by the first of its folk whose job the row names. The reward is set aside from the place's purse.
 */
export function putQuests(ctx: SimContext, id: number, b: PlaceBook, folk: readonly Entity[]): void {
  const { state, content } = ctx;
  const Q = content.rules.places.quests;
  const perDay = ticksPerHour(content) * 24;
  if (b.quest) {
    const q = state.quests.find((x) => x.id === b.quest?.id);
    // An escort is only to be had while its caravan is still in town.
    const band = q?.kind === 'escort' ? state.groups?.list.find((x) => x.id === q.band) : undefined;
    const left = q?.kind === 'escort' && q.state === 'offered' && (!band || band.lost || band.stage !== 'there' || band.target !== id);
    const open = q && !left && (q.state === 'active' || (q.state === 'offered' && state.tick - b.quest.at < Q.stale * perDay));
    if (open) return;
    if (q) state.quests.splice(state.quests.indexOf(q), 1);
    delete b.quest;
  }
  const today = state.weather.day;
  for (let i = b.log.length - 1; i >= 0; i--) {
    const ev = b.log[i];
    if (!ev || ev.asked || today - ev.day > Q.fresh) continue;
    for (const [key, def] of Object.entries(content.eventQuests)) {
      if (!def.on.includes(ev.what)) continue;
      const giver = def.givers.map((r) => folk.find((f) => f.npc?.role === r && !f.dead && !f.errand)).find((f) => !!f);
      const q = giver && make(ctx, id, key, def, ev, giver);
      if (!q) continue;
      ev.asked = true;
      state.quests.push(q);
      b.quest = { id: q.id, at: state.tick };
      return;
    }
  }
}

function make(ctx: SimContext, id: number, key: string, def: EventQuestDef, ev: PlaceEvent, giver: Entity): Quest | undefined {
  const { state } = ctx;
  const loc = state.locations[id];
  if (!loc || !giver.npc) return undefined;
  const target = def.kind === 'cull' ? ev.foe : def.kind === 'fetch' ? def.item : ev.by;
  if (!target || (def.kind === 'find' && !ev.at)) return undefined;
  // Escort: the caravan it names must still be in town.
  const band = def.kind === 'escort' ? state.groups?.list.find((x) => x.id === ev.band) : undefined;
  if (def.kind === 'escort' && (!band || band.lost || band.stage !== 'there' || band.target !== id)) return undefined;
  const needed = def.kind === 'cull' ? Math.max(1, Math.min(def.most ?? 6, ev.n ?? 1)) : def.kind === 'fetch' ? (def.count ?? 1) : 1;
  // Pay by the job: so much a head (scaled by how hard the foe is to bring down) or a portion, on top of the base.
  const hard = def.kind === 'cull' ? (thingDef(ctx.content, target)?.health?.hp ?? 100) / 100 : 1;
  const reward = takeFrom(state, ctx.content, id, ctx.content.rules.currency, Math.round(def.reward + (def.each ?? 0) * needed * hard));
  return {
    id: state.nextQuestId++,
    title: fillText(def.title, { place: loc.name, by: ev.by ?? '' }),
    giver: giver.id,
    giverName: giver.npc.name,
    kind: def.kind,
    event: key,
    targetKind: target,
    targetLocation: id,
    needed,
    progress: 0,
    state: 'offered',
    reward,
    ...(ev.at ? { at: { x: ev.at.x, y: ev.at.y }, realm: ev.realm } : {}),
    ...(band ? { band: band.id, came: band.came ?? 0 } : {}),
  };
}
