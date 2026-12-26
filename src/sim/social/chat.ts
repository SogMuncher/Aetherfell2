// People talking to each other: one asks, the other answers through the same topics a traveller asks, aloud, so news spreads where you can hear it
import type { Chat, DialogueOption, Entity, SimContext } from '../../types';
import { feelingOf, fillText, isFollower, isYoung, itemDef, knowsOf, seasonOf, sway } from '../../content';
import { landOf, crowded, dice, fresh, lineFor, nameOf, utter } from './barks';
import { reply } from './answers';
import { talks } from './news';
import { folkBuy, folkDeal } from './trade';
import { larderAt } from '../stores';
import { talkedWell } from './familyTalk';

/**
 * Once a second a free talker (no foe, not busy with a traveller, doing one of `together.while`) may strike up talk with
 * someone beside them they do not dislike; more likely the more they want company. A conversation is a greeting, a few
 * exchanges with the two taking turns to ask (the asker says its `ask.<topic>` line, the other answers with `reply`, the
 * very answers a traveller gets, and the asker reacts to how it went: `heard` for news, else `react.<topic>.<kind>`), then
 * goodbyes. A 'trade' turn is one buying from the other what eases a pressing need, at the seller's price. Lines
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
    const want = C.chance * knowsOf(content, e).talk * (1 + (e.actor?.sheet.needs?.company ?? 0) * C.company);
    if (dice(state.tick, e.id, 41) >= want) continue;
    const o = ctx.query.near(e.pos.x, e.pos.y, C.reach).find((o) => o !== e && !busy.has(o.id) && free(ctx, o) && feelingOf(state.factions, e, o) >= 0 && feelingOf(state.factions, o, e) >= 0);
    if (o) begin(ctx, e, o);
  }
}

function free(ctx: SimContext, e: Entity): boolean {
  return !!e.ai && !e.ai.chat && !e.ai.tend && e.ai.target === null && talks(ctx, e) && !isYoung(e) && atEase(ctx, e) && ctx.content.talk.together.modes.includes(e.ai.mode);
}

/** Doing nothing that a talk would keep it from. Talkers keep their eyes and ears open: whatever makes one do something else ends the talk. */
function atEase(ctx: SimContext, e: Entity): boolean {
  return ctx.content.talk.together.while.includes(e.ai?.doing ?? '') || (e.ai?.doing === 'follow' && !isFollower(ctx.content, e));
}

/** Plans distinct topics (weighted, by the leader's dice); each turn's asker fills in its own details when it comes. */
function begin(ctx: SimContext, e: Entity, o: Entity): void {
  const C = ctx.content.talk.together;
  const all = Object.entries(C.topics).map(([t, w]): [string, number] => [t, t === 'rumour' ? w * knowsOf(ctx.content, e).gossip : w]);
  const topics: string[] = [];
  for (let i = 0; i < C.turns && all.length; i++) {
    let r = dice(ctx.state.tick, e.id, 50 + i) * all.reduce((s, [, w]) => s + w, 0);
    const k = Math.max(0, all.findIndex(([, w]) => (r -= w) < 0));
    topics.push((all.splice(k, 1)[0] as [string, number])[0]);
  }
  const start = ctx.state.tick;
  // One conversation at a time is voiced where folk stand close; the others talk on unheard.
  const A = ctx.content.barkRules.airtime;
  const hushed = crowded(ctx, e) || ctx.query.near(e.pos.x, e.pos.y, A.within).some((n) => n.ai?.chat && !n.ai.chat.hushed) || undefined;
  if (e.ai) e.ai.chat = { with: o.id, lead: true, step: 0, next: start, topics, hushed };
  if (o.ai) o.ai.chat = { with: e.id, lead: false, step: 0, next: start, topics, hushed };
}

function end(e: Entity, o: Entity | undefined): void {
  if (e.ai) e.ai.chat = undefined;
  if (o?.ai?.chat?.with === e.id) o.ai.chat = undefined;
}

/** Holds both still facing each other and says the next line when its time comes: hello, the turns (ask, answer, reaction), goodbye. */
function step(ctx: SimContext, e: Entity, ch: Chat, busy: Set<number>): void {
  const { state, content } = ctx;
  const C = content.talk.together;
  const o = state.entities.get(ch.with);
  const apart = o ? Math.hypot(o.pos.x - e.pos.x, o.pos.y - e.pos.y) : Infinity;
  if (!o || o.dead || e.dead || apart > C.reach + 2 || busy.has(e.id) || busy.has(o.id) || e.ai?.target !== null || o.ai?.target !== null || o.ai?.chat?.with !== e.id || e.ai.tend || o.ai.tend || !atEase(ctx, e) || !atEase(ctx, o)) return end(e, o);
  for (const [a, b] of [[e, o], [o, e]] as const) {
    if (!a.ai) continue;
    a.ai.mode = 'idle';
    a.ai.goal = null;
    a.angle = Math.atan2(b.pos.y - a.pos.y, b.pos.x - a.pos.x);
  }
  if (state.tick < ch.next) return;
  const s = ch.step++;
  ch.next = state.tick + C.gap / ctx.dt;
  const turns = ch.topics.length * 3;
  const say = (a: Entity, moment: string, who: Entity, vars?: Record<string, string>): boolean => {
    const line = lineFor(ctx, a, moment, who, vars);
    if (line) utter(ctx, a, line);
    return !!line;
  };
  if (s === 0) return void say(e, 'chat.hello', o, { who: nameOf(content, o) });
  if (s === 1) return void say(o, 'chat.helloBack', e, { who: nameOf(content, e) });
  if (s === turns + 2) {
    const felt = ch.sour ? -C.loss : C.gain;
    sway(state.factions, content.rules.people.remember, e, o, felt);
    sway(state.factions, content.rules.people.remember, o, e, felt);
    talkedWell(ctx, e, o, !ch.sour);
    return void say(e, 'chat.bye', o);
  }
  if (s === turns + 3) return void say(o, 'chat.byeBack', e);
  if (s > turns + 3) return end(e, o);
  const turn = Math.floor((s - 2) / 3);
  const part = (s - 2) % 3;
  const [asker, other] = turn % 2 === 0 ? [e, o] : [o, e];
  if (part === 0) return ask(ctx, ch, turn, asker, other);
  const topic = ch.topics[turn] ?? 'self';
  const about = ch.about !== undefined ? state.entities.get(ch.about) : undefined;
  if (part === 1) return answerOf(ctx, ch, topic, asker, other, about);
  const doer = ch.heard !== undefined ? state.entities.get(ch.heard) : undefined;
  if (topic === 'trade' && ch.deal && ch.kind === 'price') folkBuy(ctx, asker, other, ch.deal);
  const who = doer ?? about ?? other;
  if (!(doer ? say(asker, 'heard', doer) : say(asker, `react.${topic}.${ch.kind ?? ''}`, who) || say(asker, `react.${topic}`, who))) ch.next = state.tick;
}

/** How the larder is spoken of here, now. */
function larderTalk(ctx: SimContext, e: Entity): SimContext['content']['talk']['larder'][number] | undefined {
  const season = seasonOf(ctx.state.weather).id;
  const land = landOf(ctx, e) ?? 'plain';
  return ctx.content.talk.larder.find((s) => (!s.season || s.season === season) && (!s.land || s.land === land));
}

/** The asker's question: an opinion of someone they have feelings about, goods they need from the other, how full their town's larder is, or the topic as planned. */
function ask(ctx: SimContext, ch: Chat, turn: number, asker: Entity, other: Entity): void {
  const { state, content } = ctx;
  let topic = ch.topics[turn] ?? 'self';
  ch.about = ch.heard = ch.kind = ch.deal = undefined;
  if (topic === 'opinion') {
    ch.about = Object.keys(asker.ai?.feels ?? {}).map(Number).find((id) => id !== other.id && id !== asker.id && state.entities.get(id)?.actor);
    if (ch.about === undefined) topic = 'self';
  }
  if (topic === 'trade') {
    ch.deal = folkDeal(ctx, asker, other);
    if (!ch.deal) topic = 'larder';
  }
  // Only a townsperson's larder is there to speak of.
  if (topic === 'larder' && larderAt(state, content, other) === undefined) topic = 'need';
  ch.topics[turn] = topic;
  const about = ch.about !== undefined ? state.entities.get(ch.about) : undefined;
  if (topic === 'larder') {
    const lines = larderTalk(ctx, other)?.ask ?? [];
    utter(ctx, asker, lines.length ? fresh(ctx, lines, dice(state.tick, asker.id, 44)) : '');
    return;
  }
  const item = ch.deal ? (itemDef(content, ch.deal.id)?.name ?? ch.deal.id).toLowerCase() : '';
  utter(ctx, asker, lineFor(ctx, asker, `ask.${topic}`, about ?? other, { who: nameOf(content, about ?? other), item }) ?? '');
}

/** The other's answer, through the same `reply` a traveller gets; the larder and selling to each other use their own lines. */
function answerOf(ctx: SimContext, ch: Chat, topic: string, asker: Entity, other: Entity, about: Entity | undefined): void {
  const { state, content } = ctx;
  const roll = dice(state.tick, other.id, 61);
  const pick = (l: readonly string[]): string => (l.length ? fresh(ctx, l, roll) : '');
  if (topic === 'trade') {
    const d = folkDeal(ctx, asker, other);
    ch.kind = d && ch.deal && d.id === ch.deal.id ? 'price' : 'no';
    if (d) ch.deal = d;
    const item = (itemDef(content, ch.deal?.id ?? '')?.name ?? '').toLowerCase();
    utter(ctx, other, fillText(pick(ch.kind === 'price' ? content.talk.trade.folk.price : content.talk.trade.folk.none), { item, price: String(ch.deal?.price ?? 0) }));
    return;
  }
  if (topic === 'larder') {
    ch.kind = (larderAt(state, content, other) ?? 0) >= content.talk.together.fed ? 'good' : 'bad';
    utter(ctx, other, pick(larderTalk(ctx, other)?.[ch.kind as 'good' | 'bad'] ?? []));
    return;
  }
  const opt: DialogueOption = { label: topic, action: topic as DialogueOption['action'], arg: about ? String(about.id) : undefined };
  const said = reply(ctx, other, asker, opt, roll);
  ch.kind = said.kind;
  if (said.kind === 'no') ch.sour = true;
  utter(ctx, other, said.text);
  ch.heard = said.news ? said.news.doer : undefined;
  if (said.news && !ch.hushed) overheard(ctx, asker, other, said.text);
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
