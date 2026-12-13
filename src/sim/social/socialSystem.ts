import type { DialogueOption, DialogueView, Entity, Quest, RoleDef, SimContext, SimSystem } from '../../types';
import { bagOf, addItem, countItem, removeItem } from '../../types';
import { submenu } from './topics';
import { moodWord, regard, reply } from './answers';
import { partyChoice, partyOptions } from './party';
import { askFor, barter, tradeView } from './trade';
import { KEEPERS, dayPart, feelingOf, fillText, isNight, itemDef, keptDoorNear, mended, pluralName, rainAt, thingDef } from '../../content';

/**
 * Conversation: greetings that depend on the hour and on what the party has done, rumours that
 * point at real undiscovered places, quests, and simple trade. What each villager says, sells and
 * asks of you comes from their role in content/roles.ts; what they say about a place from its site.
 */

function roleOf(ctx: SimContext, npc: Entity): RoleDef | undefined {
  return npc.npc ? ctx.content.roles[npc.npc.role] : undefined;
}
export const socialSystem: SimSystem = (ctx: SimContext) => {
  const { state } = ctx;

  for (const u of state.queues.use) {
    if (u.entity === null) continue;
    const npc = state.entities.get(u.entity);
    const pl = state.entities.get(u.player);
    if (!npc?.npc || npc.dead || !pl?.player) continue;
    const mood = folkMood(ctx, npc, pl);
    if (mood < -0.5) {
      ctx.emit({ type: 'say', speaker: npc.id, text: 'Keep away from me, murderer!' });
      continue;
    }
    pl.player.dialogue = openDialogue(ctx, npc, pl);
    if (npc.ai) {
      npc.ai.chat = undefined;
      npc.ai.mode = 'idle';
      npc.ai.think = 80;
    }
    npc.angle = Math.atan2(pl.pos.y - npc.pos.y, pl.pos.x - npc.pos.x);
  }

  for (const id of Object.values(state.players)) {
    const pl = state.entities.get(id);
    const p = pl?.player;
    if (!pl || !p?.dialogue) continue;
    const npc = state.entities.get(p.dialogue.speaker);
    if (!npc || npc.dead || Math.hypot(npc.pos.x - pl.pos.x, npc.pos.y - pl.pos.y) > 4.5) {
      p.dialogue = null;
      continue;
    }
    if (npc.ai) npc.ai.think = Math.max(npc.ai.think, 10);
    const deal = p.input.barter;
    if (deal && p.dialogue.trade) {
      const said = barter(ctx, npc, pl, deal.give, deal.take);
      if (said) ctx.emit({ type: 'say', speaker: npc.id, text: said });
      const d = p.dialogue;
      p.dialogue = { ...view(ctx, npc, pl, said || d.text, d.options), log: said ? [...d.log, `${d.speakerName}: ${said}`].slice(-LOG) : d.log, trade: tradeView(ctx, npc, pl) };
    }
    const c = p.input.choice;
    if (c === null) continue;
    const opt = p.dialogue.options[c];
    if (!opt) continue;
    const said = p.dialogue.log;
    const next = choose(ctx, npc, pl, opt);
    if (next) next.log = [...said, `You: ${opt.label}`, ...(next.text && next.text !== ctx.content.talk.prompt ? [`${next.speakerName}: ${next.text}`] : [])].slice(-LOG);
    p.dialogue = next;
  }
};

/** Lines of the conversation kept for the window. */
const LOG = 6;

const GREETINGS = {
  night: 'You are up late, stranger.',
  morning: 'Morning to you.',
  afternoon: 'Good day.',
  evening: 'Evening, traveller.',
} as const;

/** A door this keeper keeps (tile `watch`) barred shut for the night, by them or at one of their routine spots. */
function barredNear(ctx: SimContext, npc: Entity): readonly [number, number, number] | null {
  const n = npc.npc;
  if (!n || !KEEPERS.has(n.role) || !isNight(ctx.content.rules.day, ctx.state.weather.time)) return null;
  for (const s of [npc.pos, ...Object.values(n.haunts)]) {
    const z = s === npc.pos ? Math.floor(npc.z) : Math.floor(ctx.tiles.ground(s.x, s.y));
    const d = keptDoorNear(ctx.matter, s.x, s.y, z, 6, n.role, false);
    if (d) return d;
  }
  return null;
}

/** How this person feels about the traveller: their own feeling (from what they saw or heard), else their side's. */
function folkMood(ctx: SimContext, npc: Entity, pl: Entity): number {
  return feelingOf(ctx.state.factions, npc, pl);
}

function greeting(ctx: SimContext, npc: Entity, pl: Entity): string {
  const t = ctx.state.weather.time;
  const n = npc.npc;
  const rain = rainAt(ctx.content.sky, ctx.state.weather, npc.pos.x, npc.pos.y, npc.z) > 0.3;
  const hour = GREETINGS[dayPart(ctx.content.rules.day, t)];
  const flavour = rain ? ' Foul weather for the road.' : '';
  const mood = folkMood(ctx, npc, pl) > 0.3 ? ' Folk speak well of your party.' : '';
  const role = n ? (ctx.content.roles[n.role]?.greeting ?? '') : '';
  const r = regard(ctx, npc, pl);
  const tone = ctx.content.talk.tone;
  const curt = r < ctx.content.talk.charm.cold ? (tone.cold[npc.id % tone.cold.length] ?? '').trim() : '';
  return curt ? `${curt} ${hour}` : `${hour}${flavour}${role}${mood}`;
}

/** What a quest asks, in a few words for the journal ("Kill 3 wolves", "Bring 2 wolf pelts"). */
function questGoal(ctx: SimContext, q: Quest): { goal: string; plural: string } {
  if (q.kind === 'cull') {
    const plural = pluralName(thingDef(ctx.content, q.targetKind));
    return { goal: `Kill ${q.needed} ${plural}`, plural };
  }
  if (q.kind === 'fetch') {
    const name = (itemDef(ctx.content, q.targetKind)?.name ?? q.targetKind).toLowerCase();
    const plural = q.needed > 1 && !name.endsWith('s') ? `${name}s` : name;
    return { goal: `Bring ${q.needed} ${plural}`, plural };
  }
  return { goal: `Find ${q.what ?? 'the place'}`, plural: q.what ?? 'the place' };
}

/** Is the job done, as far as this traveller can show? (A fetch needs the goods in their own bag.) */
function questReady(q: Quest, pl: Entity | undefined): boolean {
  if (q.state !== 'active') return false;
  if (q.kind === 'fetch') return !!pl?.player && countItem(bagOf(pl), q.targetKind) >= q.needed;
  return q.progress >= q.needed;
}

function optionsFor(ctx: SimContext, npc: Entity, pl?: Entity): DialogueOption[] {
  const ask = ctx.content.talk.ask;
  const opts: DialogueOption[] = [{ label: ask.where, action: 'where' }, { label: ask.about, action: 'about' }];
  const q = npc.npc?.questId != null ? ctx.state.quests.find((x) => x.id === npc.npc?.questId) : undefined;
  const role = roleOf(ctx, npc);
  if (q?.state === 'offered') opts.push({ label: role?.quest?.offer ?? 'Any work for me?', action: 'quest' });
  if (q && questReady(q, pl)) opts.push({ label: role?.quest?.turnIn ?? 'It is done.', action: 'turnIn' });
  opts.push({ label: ask.trade, action: 'trade' });
  const t = role?.trade;
  if (t?.mend && pl) opts.push({ label: fillText(t.mend.label, { price: askFor(ctx, npc, pl, t.mend.price) }), action: 'mend' });
  const lesson = t?.teach && pl ? t.teach.recipes.find((r) => !pl.actor?.sheet.known?.includes(r)) : undefined;
  if (t?.teach && pl && lesson) opts.push({ label: fillText(t.teach.label, { what: ctx.content.recipes[lesson]?.name.toLowerCase() ?? lesson, price: askFor(ctx, npc, pl, t.teach.price) }), action: 'teach', arg: lesson });
  if (t?.tend && pl) opts.push({ label: fillText(t.tend.label, { price: askFor(ctx, npc, pl, t.tend.price) }), action: 'tend' });
  if (barredNear(ctx, npc)) opts.push({ label: ask.watch, action: 'letThrough' });
  opts.push(...partyOptions(ctx, npc, pl ? folkMood(ctx, npc, pl) : 0));
  opts.push({ label: ask.farewell, action: 'farewell' });
  return opts;
}

function openDialogue(ctx: SimContext, npc: Entity, pl: Entity): DialogueView {
  const text = greeting(ctx, npc, pl);
  return { ...view(ctx, npc, pl, text, optionsFor(ctx, npc, pl)), log: [`${npc.npc?.name ?? 'Villager'}: ${text}`] };
}

/** The window's view: who, their trade and how they take you now, what they said and what you can say. */
function view(ctx: SimContext, npc: Entity, pl: Entity, text: string, options: DialogueOption[]): DialogueView {
  const role = npc.npc?.role ?? thingDef(ctx.content, npc.def).name;
  return { speaker: npc.id, speakerName: npc.npc?.name ?? 'Villager', role, mood: moodWord(ctx, regard(ctx, npc, pl)), text, options, log: [] };
}

function choose(ctx: SimContext, npc: Entity, pl: Entity, opt: DialogueOption): DialogueView | null {
  const { state } = ctx;
  const p = pl.player;
  if (!p || !pl.actor) return null;
  const skills = pl.actor.sheet.skills;
  const coin = ctx.content.rules.currency;
  let text = '';
  switch (opt.action) {
    case 'farewell':
      ctx.emit({ type: 'say', speaker: npc.id, text: 'Safe travels.' });
      return null;
    case 'where':
    case 'about':
    case 'places':
    case 'people':
    case 'opinions':
      return view(ctx, npc, pl, ctx.content.talk.prompt, submenu(ctx, npc, opt.action));
    case 'hire':
    case 'dismiss':
    case 'gear': {
      const said = partyChoice(ctx, npc, pl, opt.action);
      if (said === null) return null;
      text = said;
      break;
    }
    case 'letThrough': {
      // They draw up the gate and leave it up a while (their `tendDoors` waits) so the party can pass.
      const d = barredNear(ctx, npc);
      if (!d || !npc.npc) return null;
      if (regard(ctx, npc, pl) < ctx.content.talk.refuseBelow) {
        text = ctx.content.talk.refuse[ctx.rng.int(ctx.content.talk.refuse.length)] ?? '';
        break;
      }
      ctx.matter.setDoor(d[0], d[1], d[2], true);
      ctx.emit({ type: 'doorToggled', x: d[0], y: d[1], open: true });
      npc.npc.letThrough = state.tick + ctx.content.talk.watch.seconds * 20;
      text = ctx.content.talk.watch.yes;
      break;
    }
    case 'back':
      return view(ctx, npc, pl, ctx.content.talk.prompt, optionsFor(ctx, npc, pl));
    case 'place':
    case 'person':
    case 'opinion':
    case 'self':
    case 'need':
    case 'me':
    case 'chat':
    case 'rumour': {
      text = reply(ctx, npc, pl, opt, ctx.rng.int(1000) / 1000).text;
      ctx.emit({ type: 'say', speaker: npc.id, text });
      const back = opt.action === 'place' ? 'places' : opt.action === 'person' ? 'people' : opt.action === 'opinion' ? 'opinions' : 'about';
      return view(ctx, npc, pl, text, submenu(ctx, npc, back));
    }
    case 'quest': {
      const q = state.quests.find((x) => x.id === npc.npc?.questId);
      if (q && q.state === 'offered') {
        q.state = 'active';
        q.since = state.tick;
        const { goal, plural } = questGoal(ctx, q);
        text = fillText(roleOf(ctx, npc)?.quest?.ask ?? `${goal} and I will pay {reward} silver.`, { count: q.needed, reward: q.reward, plural, what: q.what ?? '' });
        state.journal.push({ tick: state.tick, day: state.weather.day, text: `Quest accepted: ${q.title}. ${goal}.` });
        ctx.emit({ type: 'journal', text: `Quest accepted: ${q.title}.` });
      }
      break;
    }
    case 'turnIn': {
      const q = state.quests.find((x) => x.id === npc.npc?.questId);
      if (q && questReady(q, pl)) {
        if (q.kind === 'fetch' && !removeItem(bagOf(pl), q.targetKind, q.needed)) break;
        q.progress = q.needed;
        q.state = 'done';
        addItem(bagOf(pl), coin, q.reward);
        const fv = state.factions[npc.faction];
        if (fv) fv[pl.faction] = Math.min(1, (fv[pl.faction] ?? 0) + 0.3);
        text = roleOf(ctx, npc)?.quest?.thanks ?? 'You have our thanks.';
        state.journal.push({ tick: state.tick, day: state.weather.day, text: `Quest complete: ${q.title}. Earned ${q.reward} silver.` });
        ctx.emit({ type: 'journal', text: `Quest complete: ${q.title}.` });
        skills.charisma.xp += 10;
      }
      break;
    }
    case 'trade':
      return { ...view(ctx, npc, pl, ctx.content.talk.prompt, optionsFor(ctx, npc, pl)), trade: tradeView(ctx, npc, pl) };
    case 'mend': {
      const mend = roleOf(ctx, npc)?.trade?.mend;
      const a = pl.actor;
      const held = a.weapon ? itemDef(ctx.content, a.weapon) : undefined;
      if (!mend || !a.weapon || !held || (held.wear ?? 0) >= (held.durability ?? 0)) break;
      if (removeItem(bagOf(pl), coin, askFor(ctx, npc, pl, mend.price))) {
        a.weapon = mended(a.weapon);
        text = mend.done;
      } else text = mend.broke;
      break;
    }
    case 'teach': {
      const teach = roleOf(ctx, npc)?.trade?.teach;
      const known = (pl.actor.sheet.known ??= []);
      if (!teach || !opt.arg || known.includes(opt.arg)) break;
      if (removeItem(bagOf(pl), coin, askFor(ctx, npc, pl, teach.price))) {
        known.push(opt.arg);
        text = teach.done;
      } else text = teach.broke;
      break;
    }
    case 'tend': {
      const tend = roleOf(ctx, npc)?.trade?.tend;
      if (!tend) break;
      const hurt = pl.hp < pl.maxHp || Object.keys(pl.severed ?? {}).length > 0 || Object.keys(pl.limbHarm ?? {}).length > 0;
      if (!hurt) text = tend.whole;
      else if (removeItem(bagOf(pl), coin, askFor(ctx, npc, pl, tend.price))) {
        state.queues.effects.push({ target: { kind: 'entity', id: pl.id }, effects: tend.use, source: npc.id, from: null });
        text = tend.done;
      } else text = tend.broke;
      break;
    }
  }
  ctx.emit({ type: 'say', speaker: npc.id, text });
  return view(ctx, npc, pl, text, optionsFor(ctx, npc, pl));
}
