// News: people remember deeds they see (who hurt or killed whom, where), pass them on when they meet, and are swayed by what they hear
import type { Entity, News, SimContext, SimSystem } from '../../types';
import { fillText, isCreature, sway, thingDef } from '../../content';
import { nameOf, sentences } from './barks';
import { chatStep } from './chat';

/**
 * A deed (`NewsRules.deeds`) is remembered by every talker within `rules.people.witness` of it, victim included (their
 * own side's feelings come from ecology). It is passed on in conversation (chat.ts: asked for news, they tell the
 * freshest piece the asker lacks, aloud). News lives on the person (`ai.news`), so it goes wherever they go.
 */
export const newsSystem: SimSystem = (ctx: SimContext) => {
  const { state, content } = ctx;
  const N = content.barkRules.news;
  const seen = (did: string, doer: Entity | undefined, whom: Entity | undefined): void => {
    if (!doer || !whom || doer === whom || N.deeds[did] === undefined) return;
    const n = deed(ctx, did, doer, whom);
    for (const o of ctx.query.near(whom.pos.x, whom.pos.y, content.rules.people.witness)) if (o !== doer && talks(ctx, o)) remember(ctx, o, n);
  };
  for (const k of state.queues.kills) seen('killed', state.entities.get(k.killer), state.entities.get(k.victim));
  for (const ev of ctx.heard) {
    if (ev.type !== 'hit' || ev.blocked || ev.parried) continue;
    const t = state.entities.get(ev.target);
    if (t?.actor && !t.dead) seen('hurt', state.entities.get(ev.source), t);
  }
  chatStep(ctx);
};

/** Takes in a piece of news told by someone: keeps it, and feels differently about the doer by how they feel about the one it was done to. */
export function hear(ctx: SimContext, o: Entity, n: News): void {
  const { state, content } = ctx;
  remember(ctx, o, n);
  const doer = state.entities.get(n.doer);
  if (!doer || doer === o || n.whom === o.id) return;
  const toWhom = o.ai?.feels?.[n.whom] ?? (n.whomSide === o.faction ? 1 : (state.factions[o.faction]?.[n.whomSide] ?? 0));
  sway(state.factions, content.rules.people.remember, o, doer, -(content.barkRules.news.deeds[n.did] ?? 0) * toWhom);
}

/** Someone who keeps and tells news: a living person with bark lines, not a traveller. */
export function talks(ctx: SimContext, e: Entity): boolean {
  return !e.player && !e.dead && isCreature(e) && !!thingDef(ctx.content, e.def).speech?.barks;
}

function same(a: News, b: News): boolean {
  return a.did === b.did && a.doer === b.doer && a.whom === b.whom;
}

function deed(ctx: SimContext, did: string, doer: Entity, whom: Entity): News {
  const { state, content } = ctx;
  const N = content.barkRules.news;
  let place = N.wilds;
  let best = N.placeReach * N.placeReach;
  for (const l of state.locations) {
    const d = (l.pos.x - whom.pos.x) ** 2 + (l.pos.y - whom.pos.y) ** 2;
    if (d < best) [best, place] = [d, l.name];
  }
  return { did, doer: doer.id, doerName: nameOf(content, doer), whom: whom.id, whomName: nameOf(content, whom), whomSide: whom.faction, place, day: state.weather.day };
}

/** Keeps a piece of news (a killing replaces the beating that led to it); the oldest are forgotten. */
function remember(ctx: SimContext, o: Entity, n: News): void {
  if (!o.ai) return;
  const list = (o.ai.news ??= []);
  if (list.some((x) => same(x, n))) return;
  if (n.did === 'killed') o.ai.news = list.filter((x) => x.doer !== n.doer || x.whom !== n.whom);
  o.ai.news.push({ ...n });
  while (o.ai.news.length > ctx.content.barkRules.news.keep) o.ai.news.shift();
}

/** What a person would say of a deed when asked for news ({when} from its day). */
export function gossip(ctx: SimContext, n: News, pick: number): string {
  const g = ctx.content.talk.gossip;
  const lines = g.lines[n.did] ?? [];
  const ago = ctx.state.weather.day - n.day;
  return sentences(fillText(lines[Math.floor(pick * lines.length)] ?? '', { doer: n.doerName, whom: n.whomName, place: n.place, when: g.when[Math.min(2, Math.max(0, ago))] ?? '' }));
}
