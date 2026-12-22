// Quests in talk: which a person has for the party (their job's, or one their place put to travellers), taking one on and handing it in
import type { DialogueOption, Entity, Quest, QuestWords, SimContext } from '../../types';
import { addItem, bagOf } from '../../types';
import { fillText, itemDef, kindCount, pluralName, takeKind, thingDef } from '../../content';
import { direction, distanceWords } from './topics';

/** The quests this person has for travellers: one their place asked them to put (town records, sim/places), and their job's own. */
function questsOf(ctx: SimContext, npc: Entity): Quest[] {
  const n = npc.npc;
  if (!n) return [];
  // An event quest is known by its giver's name and place: they may have been remade from the seed with a new id.
  const ev = ctx.state.quests.find((q) => q.event && q.targetLocation === n.locationId && q.giverName === n.name && (q.state === 'offered' || q.state === 'active'));
  const own = n.questId != null ? ctx.state.quests.find((q) => q.id === n.questId) : undefined;
  return [ev, own].filter((q): q is Quest => !!q);
}

/** A quest's words: its event's row, or the one of the giver's job list they were given. */
function questWords(ctx: SimContext, npc: Entity, q: Quest): QuestWords | undefined {
  if (q.event) return ctx.content.eventQuests[q.event];
  return (npc.npc ? ctx.content.roles[npc.npc.role]?.quests : undefined)?.[q.template ?? 0];
}

/** What a quest asks, in a few words for the journal ("Kill 3 wolves", "Bring 2 wolf pelts"). */
function questGoal(ctx: SimContext, q: Quest): { goal: string; plural: string } {
  if (q.kind === 'cull') {
    const plural = pluralName(thingDef(ctx.content, q.targetKind));
    return { goal: `Kill ${q.needed} ${plural}`, plural };
  }
  if (q.kind === 'fetch') {
    const name = (itemDef(ctx.content, q.targetKind)?.name ?? q.targetKind).toLowerCase();
    const plural = q.needed > 1 && !name.endsWith('s') && itemDef(ctx.content, q.targetKind) ? `${name}s` : name;
    return { goal: `Bring ${q.needed} ${plural}`, plural };
  }
  if (q.kind === 'find') return { goal: `Find where ${q.targetKind} was last`, plural: q.targetKind };
  if (q.kind === 'escort') return { goal: `See ${q.targetKind} safe to their stop`, plural: q.targetKind };
  return { goal: `Find ${q.what ?? 'the place'}`, plural: q.what ?? 'the place' };
}

/** Is the job done, as far as this traveller can show? (A fetch needs the goods in their own bag.) */
function questReady(ctx: SimContext, q: Quest, pl: Entity | undefined): boolean {
  if (q.state !== 'active') return false;
  if (q.kind === 'fetch') return !!pl?.player && kindCount(ctx.content, bagOf(pl), q.targetKind) >= q.needed;
  return q.progress >= q.needed;
}

export function questOptions(ctx: SimContext, npc: Entity, pl?: Entity): DialogueOption[] {
  const out: DialogueOption[] = [];
  for (const q of questsOf(ctx, npc)) {
    const arg = String(q.id);
    if (q.state === 'offered') out.push({ label: questWords(ctx, npc, q)?.offer ?? 'Any work for me?', action: 'quest', arg });
    if (questReady(ctx, q, pl)) out.push({ label: fillText(questWords(ctx, npc, q)?.turnIn ?? 'It is done.', { by: q.targetKind }), action: 'turnIn', arg });
  }
  return out;
}

const chosen = (ctx: SimContext, npc: Entity, arg: string | undefined): Quest | undefined => {
  const all = questsOf(ctx, npc);
  return arg === undefined ? all[all.length - 1] : all.find((q) => String(q.id) === arg);
};

/** Takes a quest on: what the giver says, and the journal line. */
export function takeQuest(ctx: SimContext, npc: Entity, arg: string | undefined): string | undefined {
  const { state } = ctx;
  const q = chosen(ctx, npc, arg);
  if (!q || q.state !== 'offered') return undefined;
  q.state = 'active';
  q.since = state.tick;
  const { goal, plural } = questGoal(ctx, q);
  const where = q.at ? `${distanceWords(ctx, Math.hypot(q.at.x - npc.pos.x, q.at.y - npc.pos.y))} to the ${direction(npc.pos, q.at)}${q.realm && ctx.content.realms[q.realm]?.ground !== 'surface' ? ', under the ground' : ''}` : '';
  state.journal.push({ tick: state.tick, day: state.weather.day, text: `Quest accepted: ${q.title}. ${goal}${where ? `, ${where}` : ''}.` });
  ctx.emit({ type: 'journal', text: `Quest accepted: ${q.title}.` });
  return fillText(questWords(ctx, npc, q)?.ask ?? `${goal} and I will pay {reward} silver.`, { count: q.needed, reward: q.reward, plural, what: q.what ?? '', by: q.targetKind, where });
}

/** Hands a quest in: the reward, their thanks and the journal line (fetched goods go to the place's store). */
export function turnInQuest(ctx: SimContext, npc: Entity, pl: Entity, arg: string | undefined): string | undefined {
  const { state } = ctx;
  const q = chosen(ctx, npc, arg);
  if (!q || !questReady(ctx, q, pl)) return undefined;
  if (q.kind === 'fetch') {
    const given = takeKind(ctx.content, bagOf(pl), q.targetKind, q.needed);
    if (q.event && npc.npc && given.length) state.queues.places.push({ place: npc.npc.locationId, what: 'stocked', goods: given });
  }
  q.progress = q.needed;
  q.state = 'done';
  // Friends who stand by when it is handed in share the silver evenly; whoever speaks takes what does not split.
  const coin = ctx.content.rules.currency;
  const reach = ctx.content.rules.coop.share;
  const by = [...state.entities.values()].filter((o) => o.player && !o.dead && o !== pl && Math.hypot(o.pos.x - npc.pos.x, o.pos.y - npc.pos.y) <= reach);
  const each = Math.floor(q.reward / (by.length + 1));
  for (const o of by) if (each > 0) addItem(bagOf(o), coin, each);
  addItem(bagOf(pl), coin, q.reward - each * by.length);
  const fv = state.factions[npc.faction];
  if (fv) fv[pl.faction] = Math.min(1, (fv[pl.faction] ?? 0) + 0.3);
  state.journal.push({ tick: state.tick, day: state.weather.day, text: `Quest complete: ${q.title}. Earned ${q.reward} silver.` });
  ctx.emit({ type: 'journal', text: `Quest complete: ${q.title}.` });
  if (pl.actor) pl.actor.sheet.skills.charisma.xp += 10;
  if (npc.npc) state.queues.places.push({ place: npc.npc.locationId, what: 'helped', by: pl.player?.name ?? 'A traveller' });
  return fillText(questWords(ctx, npc, q)?.thanks ?? 'You have our thanks.', { by: q.targetKind });
}
