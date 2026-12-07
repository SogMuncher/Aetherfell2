// People talking to each other: one asks, the other answers through the same topics a traveller asks, aloud, so news spreads where you can hear it
import type { Chat, DialogueOption, Entity, SimContext } from '../../types';
import { feelingOf } from '../../content';
import { dice, lineFor, nameOf, utter } from './barks';
import { reply } from './answers';
import { talks } from './news';

/**
 * Once a second a free talker (no foe, not busy with a traveller, doing one of `together.while`) may strike up talk with
 * someone beside them they do not dislike; more likely the more they want company. A conversation is a few exchanges,
 * the two taking turns to ask: the asker says its `ask.<topic>` line, the other answers with `reply` (the very answers
 * a traveller gets, charisma and tone included), and the asker reacts (`heard` for news, else `react.<topic>`). Lines
 * come `gap` seconds apart and are only voiced near a traveller; news is passed on either way. Overheard news goes in
 * the journal of a traveller standing close.
 */
export function chatStep(ctx: SimContext): void {
  const { state, content } = ctx;
  const C = content.talk.together;
  const busy = new Set<number>();
  for (const id of Object.values(state.players)) {
    const d = state.entities.get(id)?.player?.dialogue;
    if (d) busy.add(d.speaker);
  }
  for (const e of ctx.query.lively()) {
    const ch = e.ai?.chat;
    if (ch) {
      if (ch.lead) step(ctx, e, ch, busy);
      continue;
    }
    if ((state.tick + e.id) % 20 !== 0 || busy.has(e.id) || !free(ctx, e)) continue;
    const want = C.chance * (1 + (e.actor?.sheet.needs?.company ?? 0) * C.company);
    if (dice(state.tick, e.id, 41) >= want) continue;
    const o = ctx.query.near(e.pos.x, e.pos.y, C.reach).find((o) => o !== e && !busy.has(o.id) && free(ctx, o) && feelingOf(state.factions, e, o) >= 0 && feelingOf(state.factions, o, e) >= 0);
    if (o) begin(ctx, e, o);
  }
}

function free(ctx: SimContext, e: Entity): boolean {
  return !!e.ai && !e.ai.chat && e.ai.target === null && talks(ctx, e) && ctx.content.talk.together.while.includes(e.ai.doing ?? '') && ctx.content.talk.together.modes.includes(e.ai.mode);
}

/** Plans the topics (weighted, by the leader's dice); an opinion asks after someone the asker has feelings about. */
function begin(ctx: SimContext, e: Entity, o: Entity): void {
  const C = ctx.content.talk.together;
  const all = Object.entries(C.topics);
  const total = all.reduce((s, [, w]) => s + w, 0);
  const topics: string[] = [];
  for (let i = 0; i < C.turns; i++) {
    let r = dice(ctx.state.tick, e.id, 50 + i) * total;
    const t = all.find(([, w]) => (r -= w) < 0)?.[0] ?? 'rumour';
    topics.push(t);
  }
  const about = Object.keys(e.ai?.feels ?? {}).map(Number).find((id) => id !== o.id && ctx.state.entities.get(id)?.actor);
  const start = ctx.state.tick;
  if (e.ai) e.ai.chat = { with: o.id, lead: true, step: 0, next: start, topics, about };
  if (o.ai) o.ai.chat = { with: e.id, lead: false, step: 0, next: start, topics };
}

function end(e: Entity, o: Entity | undefined): void {
  if (e.ai) e.ai.chat = undefined;
  if (o?.ai?.chat?.with === e.id) o.ai.chat = undefined;
}

/** Holds both still facing each other and says the next line when its time comes. */
function step(ctx: SimContext, e: Entity, ch: Chat, busy: Set<number>): void {
  const { state, content } = ctx;
  const C = content.talk.together;
  const o = state.entities.get(ch.with);
  const apart = o ? Math.hypot(o.pos.x - e.pos.x, o.pos.y - e.pos.y) : Infinity;
  if (!o || o.dead || e.dead || apart > C.reach + 2 || busy.has(e.id) || busy.has(o.id) || e.ai?.target !== null || o.ai?.target !== null || o.ai?.chat?.with !== e.id) return end(e, o);
  for (const [a, b] of [[e, o], [o, e]] as const) {
    if (!a.ai) continue;
    a.ai.mode = 'idle';
    a.ai.goal = null;
    a.ai.think = Math.max(a.ai.think, 10);
    a.angle = Math.atan2(b.pos.y - a.pos.y, b.pos.x - a.pos.x);
  }
  if (state.tick < ch.next) return;
  const turn = Math.floor(ch.step / 3);
  const topic = ch.topics[turn];
  if (topic === undefined) return end(e, o);
  const [asker, other] = turn % 2 === 0 ? [e, o] : [o, e];
  const part = ch.step % 3;
  ch.step++;
  ch.next = state.tick + C.gap / ctx.dt;
  const about = topic === 'opinion' && ch.about !== undefined ? state.entities.get(ch.about) : undefined;
  if (topic === 'opinion' && !about) return;
  if (part === 0) {
    utter(ctx, asker, lineFor(ctx, asker, `ask.${topic}`, about ?? other, { who: nameOf(content, about ?? other) }) ?? '');
    return;
  }
  if (part === 1) {
    const opt: DialogueOption = { label: topic, action: topic as DialogueOption['action'], arg: about ? String(about.id) : undefined };
    const said = reply(ctx, other, asker, opt, dice(state.tick, other.id, 61));
    utter(ctx, other, said.text);
    ch.heard = said.news ? said.news.doer : undefined;
    if (said.news) overheard(ctx, asker, other, said.text);
    return;
  }
  const doer = ch.heard !== undefined ? state.entities.get(ch.heard) : undefined;
  const line = lineFor(ctx, asker, doer ? 'heard' : `react.${topic}`, doer ?? about ?? other);
  if (line) utter(ctx, asker, line);
  else ch.next = state.tick;
}

/** A traveller standing close writes down the news they overheard. */
function overheard(ctx: SimContext, asker: Entity, teller: Entity, text: string): void {
  const { state, content } = ctx;
  const r = content.talk.together.overhear;
  for (const id of Object.values(state.players)) {
    const p = state.entities.get(id);
    if (!p || p.dead || (p.pos.x - teller.pos.x) ** 2 + (p.pos.y - teller.pos.y) ** 2 > r * r) continue;
    state.journal.push({ tick: state.tick, day: state.weather.day, text: `Overheard ${nameOf(content, teller)} tell ${nameOf(content, asker)}: ${text}` });
    return;
  }
}
