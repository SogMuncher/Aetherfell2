// How far one body's eyes make out another spot now: its kind's sight by the light there and the way it faces; what it sees on them that unsettles it
import type { AlarmCue, Entity, SenseDef, SimContext } from '../types';
import { forWho, itemDef, looksOf, sightLeft, thingDef } from '../content';
import { litSight } from './lightAt';

/** The sense rows of a body's kind (its brain's), if it has a mind at all. */
export function sensesOf(ctx: SimContext, e: Entity): SenseDef | undefined {
  return ctx.content.brains[thingDef(ctx.content, e.def).brain ?? '']?.senses;
}

/** Share of sight towards (x, y): all of it inside the kind's arc, fading over `rules.senses.edge` to `behind`. */
export function facingShare(ctx: SimContext, e: Entity, s: SenseDef, x: number, y: number): number {
  if (s.arc >= Math.PI) return 1;
  let da = Math.atan2(y - e.pos.y, x - e.pos.x) - e.angle;
  da = Math.abs(Math.atan2(Math.sin(da), Math.cos(da)));
  const t = Math.min(1, Math.max(0, (da - s.arc) / ctx.content.rules.senses.edge));
  return 1 + (s.behind - 1) * t;
}

/** Metres `e` makes out something at (x, y) lit `lit` (0..1): its sight, by the light when it is dark, by how it faces. */
export function sightTo(ctx: SimContext, e: Entity, s: SenseDef, x: number, y: number, night: boolean, lit: number): number {
  return s.sight * (night ? litSight(s.dark, lit) : 1) * facingShare(ctx, e, s, x, y) * sightLeft(ctx.content, e.status);
}

/** What on `o` unsettles onlookers (rules.senses.alarm): every cue it shows adds its fear; the worst one says what is said. */
export function alarmOf(ctx: SimContext, o: Entity, me: Entity): AlarmCue | undefined {
  const A = ctx.content.rules.senses.alarm;
  let worst: AlarmCue | undefined;
  let fear = 0;
  const show = (cue: AlarmCue): void => {
    fear += cue.fear;
    if (!worst || cue.fear > worst.fear) worst = cue;
  };
  const w = o.actor?.weapon ? itemDef(ctx.content, o.actor.weapon)?.weapon : undefined;
  if (w && w.damage >= A.drawn.hits) show(A.drawn);
  for (const [k, cue] of Object.entries(A.status)) if ((o.status[k] ?? 0) > 0) show(cue);
  for (const k of looksOf(ctx.content, o)) fear += forWho(ctx.content, ctx.content.seen.rows[k]?.fear, me) ?? 0;
  return (worst || fear > 0) ? { fear, say: worst?.say ?? '' } : undefined;
}
