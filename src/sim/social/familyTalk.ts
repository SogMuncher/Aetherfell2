// Families in talk: what kind of close two people are (it colours their lines), what a good talk does for two single ones, and what someone says of their own
import type { Entity, SimContext } from '../../types';
import { fillText, isYoung } from '../../content';
import { BORN, bondOf, givenName, kinOf, related, seatName } from '../kin';
import { homeBook, homeOf } from '../homes';
import { court } from '../families';
import { dice } from './barks';
import { embrace } from '../acting';

/** Two single grown people who talked: a spark may take, and one that has grows (or cools, if it went sour). */
export function talkedWell(ctx: SimContext, e: Entity, o: Entity, well: boolean): void {
  const { state, content } = ctx;
  const [a, z] = [e.npc?.seat, o.npc?.seat];
  if (a === undefined || z === undefined || e.npc?.realm !== o.npc?.realm || e.npc?.locationId !== o.npc?.locationId || isYoung(e) || isYoung(o) || e.site === undefined || o.site === undefined) return;
  const b = homeBook(state, content, e);
  if (!b) return;
  // A couple who part on good terms hold each other a moment.
  if (well && bondOf(b, a, z)?.wed) embrace(ctx, e, o, 3);
  if (related(b, a, z)) return;
  const F = content.rules.family;
  const [mine, theirs] = [b.kin?.[a]?.fond, b.kin?.[z]?.fond];
  if (mine && theirs && mine.seat === z && theirs.seat === a) {
    if (!mine.wed) court(ctx, b, e, o, well ? F.talk : -F.sour);
  } else if (!mine && !theirs && well && dice(state.tick, e.id, 71) < F.take) court(ctx, b, e, o, F.spark);
}

/** Their family, in their own words: the other half, the little ones, their parents. */
export function familyWords(ctx: SimContext, e: Entity): string {
  const { state, content } = ctx;
  const T = content.talk.family;
  const seat = e.npc?.seat;
  const k = kinOf(state, content, e);
  const loc = homeOf(state, content, e);
  const b = homeBook(state, content, e);
  if (!k || seat === undefined || !loc || !b) return '';
  const name = (s: number): string => seatName(content, loc, b, s);
  const list = (l: readonly number[]): string => {
    const n = l.map((s) => givenName(name(s)));
    return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : (n[0] ?? '');
  };
  const out: string[] = [];
  if (k.was) out.push(fillText(T.was, { role: k.was }));
  if (k.fond) out.push(fillText(k.fond.wed ? T.wed : k.fond.n >= content.rules.family.court ? T.court : T.sweet, { who: k.fond.wed ? givenName(name(k.fond.seat)) : name(k.fond.seat) }));
  if (k.due !== undefined || (k.fond && b.kin?.[k.fond.seat]?.due !== undefined)) out.push(T.due);
  const mine = Object.entries(b.kin ?? {}).filter(([, c]) => c.of?.includes(seat));
  const small = mine.filter(([, c]) => c.born !== undefined).map(([s]) => Number(s));
  const big = mine.filter(([, c]) => c.born === undefined).map(([s]) => Number(s));
  if (small.length) out.push(fillText(small.length > 1 ? T.children : T.child, { list: list(small) }));
  if (big.length) out.push(fillText(T.raised, { list: list(big) }));
  if (k.of) {
    const left = [...new Set(k.of)].filter((s) => (s < BORN ? !b.empty.includes(s) : !!b.kin?.[s]));
    out.push(left.length ? fillText(T.of, { list: list(left) }) : T.orphan);
  }
  return out.join(' ');
}

/** How `who` stands to `e`, for the lines kept for it: `.wed`, `.love`, `.sweet`, `.parent`, `.child`. */
export function nearness(ctx: SimContext, e: Entity, who: Entity): string | undefined {
  const [a, z] = [e.npc?.seat, who.npc?.seat];
  if (a === undefined || z === undefined || e.npc?.locationId !== who.npc?.locationId || e.npc?.realm !== who.npc?.realm) return undefined;
  const b = homeBook(ctx.state, ctx.content, e);
  const f = bondOf(b, a, z);
  if (f) return f.wed ? 'wed' : f.n >= ctx.content.rules.family.court ? 'love' : 'sweet';
  if (b?.kin?.[a]?.of?.includes(z)) return 'parent';
  return b?.kin?.[z]?.of?.includes(a) ? 'child' : undefined;
}
