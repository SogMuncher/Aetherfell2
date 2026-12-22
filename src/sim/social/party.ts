// Hiring townsfolk into the party for a wage, paying them at dawn, how many one traveller can lead, and letting them go again
import { markScore } from '../scoreMarks';
import type { DialogueOption, Entity, SimContext } from '../../types';
import { bagOf, countItem, removeItem } from '../../types';
import { fillText, isFollower, sway } from '../../content';
import { regard } from './answers';
import { witness } from './news';

/**
 * Joining the party is only a change of side: a hired hand takes the travellers' faction, and their brain's
 * `follow` behaviour does the rest (goes with them, fights what threatens them). Their bag and body are
 * the same as any creature's, so a traveller can open them like a store and dress them on the paperdoll.
 * The wage comes from the person's own sheet (a skilled hand costs more), and the town they leave talks of it.
 */
export function partyOptions(ctx: SimContext, npc: Entity, pl: Entity, mood: number): DialogueOption[] {
  const words = ctx.content.talk.party;
  if (isFollower(ctx.content, npc)) return [{ label: words.gear, action: 'gear' }, { label: words.dismiss, action: 'dismiss' }];
  if (mood < ctx.content.talk.refuseBelow || !npc.ai) return [];
  return [{ label: fillText(words.hire, { fee: hireFee(ctx, npc, pl) }), action: 'hire' }];
}

/** A day's pay for this person: more for every skill level they have past the first. */
export function wageOf(ctx: SimContext, npc: Entity): number {
  const H = ctx.content.rules.hire;
  const levels = Object.values(npc.actor?.sheet.skills ?? {}).reduce((n, s) => n + Math.max(0, s.level - 1), 0);
  return Math.round(H.base + levels * H.perLevel);
}

/** Silver asked to join: `days` wages up front, less the warmer they are toward you. */
export function hireFee(ctx: SimContext, npc: Entity, pl: Entity): number {
  const H = ctx.content.rules.hire;
  const warm = Math.max(-1, Math.min(1, regard(ctx, npc, pl)));
  return Math.max(1, Math.round(wageOf(ctx, npc) * H.days * (1 - warm * H.regard)));
}

/** How many hands this traveller can lead: a few, and more the more they are listened to. */
function leads(ctx: SimContext, pl: Entity): number {
  const H = ctx.content.rules.hire;
  return H.most + Math.floor(((pl.actor?.sheet.skills.charisma.level ?? 1) - 1) / H.perCharisma);
}

function handsOf(ctx: SimContext, by: string): number {
  let n = 0;
  for (const o of ctx.state.entities.values()) if (!o.dead && o.npc?.hired?.by === by && isFollower(ctx.content, o)) n++;
  return n;
}

/** The words a hand in your pay opens with: their wage, and what you owe them. */
export function handWords(ctx: SimContext, npc: Entity): string {
  const h = npc.npc?.hired;
  const words = ctx.content.talk.party;
  if (!h) return '';
  return h.owed > 0 ? fillText(words.owed, { days: h.owed }) : fillText(words.wage, { wage: h.wage });
}

/** Does what a party option asks. Returns what the person says, or null when talk should end (their gear is opened). */
export function partyChoice(ctx: SimContext, npc: Entity, pl: Entity, action: 'hire' | 'dismiss' | 'gear'): string | null {
  const { content, state } = ctx;
  const words = content.talk.party;
  const name = npc.npc?.name ?? 'A stranger';
  if (action === 'gear') {
    if (!isFollower(content, npc)) return '';
    ctx.emit({ type: 'storeOpened', player: pl.id, entity: npc.id });
    return null;
  }
  if (action === 'dismiss') {
    if (!isFollower(content, npc)) return '';
    letGo(ctx, npc, `${name} left the party.`);
    return words.left;
  }
  if (isFollower(content, npc) || !pl.player) return '';
  if (handsOf(ctx, pl.player.peerId) >= leads(ctx, pl)) return words.full;
  const fee = hireFee(ctx, npc, pl);
  if (!removeItem(bagOf(pl), content.rules.currency, fee)) return fillText(words.broke, { fee });
  npc.faction = pl.faction;
  if (npc.npc) npc.npc.hired = { by: pl.player.peerId, wage: wageOf(ctx, npc), paid: state.weather.day, owed: 0 };
  if (npc.ai) {
    npc.ai.mode = 'idle';
    npc.ai.think = 0;
    delete npc.ai.path;
    delete npc.ai.aim;
  }
  // The town sees one of its own walk off with you: it becomes news there, and their work stands undone.
  witness(ctx, 'hired', pl, npc);
  state.journal.push({ tick: state.tick, day: state.weather.day, text: `${name} joined the party for ${fee} silver.` });
  ctx.emit({ type: 'journal', text: `${name} joined the party.` });
  return fillText(words.joined, { fee });
}

function letGo(ctx: SimContext, npc: Entity, line: string): void {
  npc.faction = ctx.content.rules.factions.folk;
  if (npc.npc) delete npc.npc.hired;
  ctx.state.journal.push({ tick: ctx.state.tick, day: ctx.state.weather.day, text: line });
}

/**
 * Each dawn a hand is paid a day's wage from the purse of whoever hired them (another traveller's if theirs is short).
 * Unpaid, they grumble aloud and think less of you; after `unpaid` dawns they go home, and say why when they get there.
 */
export function payHands(ctx: SimContext): void {
  const { state, content } = ctx;
  if (state.tick % 20 !== 0) return;
  const H = content.rules.hire;
  const words = content.talk.party;
  const coin = content.rules.currency;
  for (const npc of state.entities.values()) {
    const h = npc.npc?.hired;
    if (!h || npc.dead) continue;
    if (!isFollower(content, npc)) {
      delete npc.npc?.hired;
      continue;
    }
    if (h.paid >= state.weather.day) continue;
    h.paid = state.weather.day;
    const hirer = state.entities.get(state.players[h.by] ?? -1);
    const payer = [hirer, ...Object.values(state.players).map((id) => state.entities.get(id))].find((p) => p?.player && countItem(bagOf(p), coin) >= h.wage);
    const name = npc.npc?.name ?? 'Your hand';
    if (payer && removeItem(bagOf(payer), coin, h.wage)) {
      h.owed = 0;
      ctx.emit({ type: 'notice', player: payer.id, text: fillText(words.paid, { name, wage: h.wage }) });
      continue;
    }
    h.owed++;
    if (hirer) sway(state.factions, content.rules.people.remember, npc, hirer, -H.sour);
    const lines = h.owed >= H.unpaid ? words.quit : words.grumble;
    ctx.emit({ type: 'say', speaker: npc.id, text: lines[ctx.rng.int(lines.length)] ?? '' });
    if (h.owed < H.unpaid) continue;
    // They carry the story home: the town hears who worked them for nothing.
    witness(ctx, 'unpaid', hirer ?? npc, npc);
    letGo(ctx, npc, `${name} left the party, unpaid.`);
    if (hirer) markScore(ctx, npc, hirer, content.scores.unpaid);
  }
}
