// Guilds and the wonders' hearts in talk: bringing one to a guild that wants it, and what its rivals would give to see it gone.
import type { DialogueOption, Entity, GuildHearts, Heart, SimContext } from '../../types';
import { addItem, bagOf } from '../../types';
import { fillText, thingDef } from '../../content';
import { addPoints, guildOfRole, minds, rivalsOver } from '../guilds';

/** How near (m) whoever is asked a heart must stand to be handed over. */
const HAND = 14;

type Said = 'offer' | 'ask' | 'done';

/** What this person's guild and this traveller have to say to each other about a heart. */
function matters(ctx: SimContext, npc: Entity, pl: Entity): { said: Said; h: Heart; gid: string; H: GuildHearts }[] {
  const { state, content } = ctx;
  const gid = guildOfRole(ctx, npc.npc?.role);
  const H = gid ? content.guilds[gid]?.hearts : undefined;
  const place = npc.npc?.locationId;
  if (!gid || !H || place === undefined || npc.npc?.realm || !state.locations[place]?.populated) return [];
  const out: { said: Said; h: Heart; gid: string; H: GuildHearts }[] = [];
  for (const h of state.hearts ?? []) {
    const loathed = minds(content, gid, h.thing, true);
    if (h.lifted?.place === place && h.lifted.by === pl.player?.name && h.lifted.guild !== gid && loathed) out.push({ said: 'done', h, gid, H });
    if (h.lost || h.realm) continue;
    if (h.keeper?.place === place && h.keeper.guild !== gid && loathed) out.push({ said: 'ask', h, gid, H });
    else if (!h.keeper && h.away && h.id !== undefined && minds(content, gid, h.thing) && Math.hypot(h.x - npc.pos.x, h.y - npc.pos.y) < HAND) out.push({ said: 'offer', h, gid, H });
  }
  return out;
}

const wordsOf = (ctx: SimContext, h: Heart, H: GuildHearts): Record<string, string | number> => {
  const by = ctx.content.guilds[(h.keeper ?? h.lifted)?.guild ?? ''];
  return { heart: thingDef(ctx.content, h.thing).name, guild: by?.name ?? '', pay: H.pay };
};

export function heartOptions(ctx: SimContext, npc: Entity, pl: Entity): DialogueOption[] {
  return matters(ctx, npc, pl).map((m) => ({ label: fillText(m.H.words[m.said], wordsOf(ctx, m.h, m.H)), action: 'heart', arg: `${m.said}:${m.h.id ?? m.h.thing}` }));
}

/** Points won with a guild; a stranger who does it such a turn is one of theirs from then on. */
function rise(ctx: SimContext, pl: Entity, gid: string, points: number): void {
  const p = pl.player;
  const g = ctx.content.guilds[gid];
  if (!p || !g) return;
  if (p.guilds?.[gid] === undefined) {
    (p.guilds ??= {})[gid] = 0;
    const text = `${p.name} was taken into ${g.name}.`;
    ctx.state.journal.push({ tick: ctx.state.tick, day: ctx.state.weather.day, text });
    ctx.emit({ type: 'journal', text });
  }
  addPoints(ctx, pl, gid, points);
}

export function heartChoice(ctx: SimContext, npc: Entity, pl: Entity, arg: string | undefined): string {
  const { state, content } = ctx;
  const m = matters(ctx, npc, pl).find((o) => arg === `${o.said}:${o.h.id ?? o.h.thing}`);
  const p = pl.player;
  if (!m || !p || !npc.npc) return '';
  const { h, H, gid } = m;
  const words = wordsOf(ctx, h, H);
  const coin = content.rules.currency;
  if (m.said === 'ask') return fillText(H.words.would, words);
  if (m.said === 'done') {
    delete h.lifted;
    addItem(bagOf(pl), coin, H.pay);
    rise(ctx, pl, gid, H.points);
    return fillText(H.words.paid, words);
  }
  if (h.id === undefined || state.entities.get(h.id)?.heldBy != null) return fillText(H.words.down, words);
  h.keeper = { guild: gid, place: npc.npc.locationId, by: p.name };
  delete h.lifted;
  addItem(bagOf(pl), coin, H.pay);
  rise(ctx, pl, gid, H.points);
  for (const r of rivalsOver(content, h)) addPoints(ctx, pl, r, -H.points / 2);
  state.queues.places.push({ place: npc.npc.locationId, what: H.note, by: p.name });
  return fillText(H.words.thanks, words);
}
