// What a place's folk say of their own town's record and how the place feels now
import type { Entity, SimContext } from '../../types';
import { standingOf } from '../../types';
import { fillText } from '../../content';
import { wealthOf } from '../stores';

/** The newest event of the speaker's place still fresh enough to tell (the `roll`-th of the last few), in their words. */
export function placeNews(ctx: SimContext, npc: Entity, roll: number): string | null {
  const { state, content } = ctx;
  const loc = npc.npc ? state.locations[npc.npc.locationId] : undefined;
  const b = loc ? state.ledger?.books[loc.id] : undefined;
  if (!loc || !b) return null;
  const fresh = b.log.filter((e) => state.weather.day - e.day <= content.rules.places.fresh && content.places[e.what]?.told);
  const e = fresh[fresh.length - 1 - Math.floor(roll * Math.min(2, fresh.length))];
  const told = e ? content.places[e.what]?.told : undefined;
  if (!e || !told) return null;
  const when = content.talk.gossip.when[Math.min(2, Math.max(0, state.weather.day - e.day))] ?? '';
  const text = fillText(told, { by: e.by ?? 'someone', when, place: loc.name });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A word on how the speaker's place stands: afraid after trouble, what it thinks of you, or how its times are ('' when nothing stands out). */
export function placeMood(ctx: SimContext, npc: Entity, pl: Entity): string {
  const { state, content } = ctx;
  const b = npc.npc ? state.ledger?.books[npc.npc.locationId] : undefined;
  const T = content.talk.town;
  if (!b) return '';
  const pick = (l: readonly string[]): string => l[npc.id % l.length] ?? '';
  const st = standingOf(b, pl.player?.name);
  if (st <= T.bad) return ` ${pick(T.hated)}`;
  if (b.safety < T.afraid) return ` ${pick(T.uneasy)}`;
  if (st >= T.good) return ` ${pick(T.liked)}`;
  const w = npc.npc ? wealthOf(state, content, npc.npc.locationId) : 1;
  if (w < T.lean) return ` ${pick(T.poor)}`;
  if (w >= T.rich) return ` ${pick(T.flush)}`;
  return '';
}
