// News: people remember deeds they see (who hurt or killed whom, where), pass them on when they meet, and are swayed by what they hear
import type { Entity, News, SimContext, SimSystem } from '../../types';
import { feelingOf, fillText, isCreature, sway, thingDef } from '../../content';
import { dice, nameOf, sentences, speak } from './barks';

/**
 * A deed (`NewsRules.deeds`) is remembered by every talker within `rules.people.witness` of it, victim included (their
 * own side's feelings come from ecology). Once a second someone with news may tell the freshest piece another person
 * beside them lacks; the listener keeps it and feels differently about the doer by how they feel about the one it was
 * done to. News lives on the person (`ai.news`), so it goes wherever they go.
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
  for (const e of ctx.query.lively()) {
    const mine = e.ai?.news;
    if ((state.tick + e.id) % 20 !== 0 || !mine?.length || !talks(ctx, e) || dice(state.tick, e.id, 31) >= N.chance) continue;
    for (const o of ctx.query.near(e.pos.x, e.pos.y, N.reach)) {
      if (o === e || !talks(ctx, o) || feelingOf(state.factions, e, o) < 0) continue;
      const n = [...mine].reverse().find((x) => x.doer !== o.id && !o.ai?.news?.some((y) => same(x, y)));
      if (!n) continue;
      speak(ctx, e, `tell.${n.did}`, undefined, { doer: n.doerName, whom: n.whomName, place: n.place });
      remember(ctx, o, n);
      const doer = state.entities.get(n.doer);
      if (doer && doer !== o && n.whom !== o.id) {
        const toWhom = o.ai?.feels?.[n.whom] ?? (n.whomSide === o.faction ? 1 : (state.factions[o.faction]?.[n.whomSide] ?? 0));
        sway(state.factions, content.rules.people.remember, o, doer, -(N.deeds[n.did] ?? 0) * toWhom);
        speak(ctx, o, 'heard', doer);
      }
      break;
    }
  }
};

/** Someone who keeps and tells news: a living person with bark lines, not a traveller. */
function talks(ctx: SimContext, e: Entity): boolean {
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
