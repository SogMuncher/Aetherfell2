// Lying down to sleep or wait out the hours, travellers and folk alike: each hour gives a bed's own rest (or sleeping rough), a foe or a blow wakes you, and a party all lying down runs the world fast
import { countryOf } from './world/countries';
import type { AiMode, Entity, Lying, SimContext, SimState, Vec2 } from '../types';
import { dayPart, thingDef } from '../content';
import { heartsAt } from './hearts';

/** Modes of a brain that is coming for its target (the same a foe in sight shows). */
const AFTER: ReadonlySet<AiMode> = new Set<AiMode>(['chase', 'attack', 'cast', 'spar', 'run']);

function hourTicks(ctx: SimContext): number {
  return Math.round((ctx.content.rules.day.minutes * 60) / ctx.dt / 24);
}

/** Who near enough is coming for this body (none: null). */
function foeNear(ctx: SimContext, e: Entity): Entity | null {
  for (const o of ctx.query.near(e.pos.x, e.pos.y, ctx.content.rules.rest.near)) {
    if (o !== e && !o.dead && o.ai && o.ai.target === e.id && AFTER.has(o.ai.mode)) return o;
  }
  return null;
}

/** Lying down, whoever it is: where they stood is kept, to get up there again. */
export function layDown(ctx: SimContext, e: Entity, bed: number | null): Lying {
  e.vel.x = 0;
  e.vel.y = 0;
  const b = bed !== null ? ctx.state.entities.get(bed) : undefined;
  if (b && e.ai) e.angle = b.angle;
  return { bed, since: ctx.state.tick, hour: ctx.state.tick + hourTicks(ctx), ...(b ? { off: { x: e.pos.x, y: e.pos.y }, ...(sleepersIn(ctx, b).some((o) => !lyingOf(o)?.over) ? { over: true as const } : {}) } : {}) };
}

/** What anybody lies in or on now, player or not. */
export const lyingOf = (e: Entity): Pick<Lying, 'bed' | 'off' | 'over'> | undefined => e.player?.rest ?? e.ai?.asleep;

/** Who lies in this bed now. */
export function sleepersIn(ctx: SimContext, bed: Entity): Entity[] {
  return ctx.query.near(bed.pos.x, bed.pos.y, 1.5).filter((o) => !o.dead && lyingOf(o)?.bed === bed.id);
}

/** Each hour of lying there lands what it gives: the bed's own rest, or sleeping rough. */
export function restHour(ctx: SimContext, e: Entity, l: Pick<Lying, 'bed' | 'hour'>): void {
  if (ctx.state.tick < l.hour) return;
  l.hour += hourTicks(ctx);
  const bed = l.bed !== null ? ctx.state.entities.get(l.bed) : undefined;
  const sleep = bed && !bed.dead ? thingDef(ctx.content, bed.def).sleep : undefined;
  // On the bare ground of a far country, that country does what it does to sleepers: under a roof it cannot.
  const { state, content } = ctx;
  const open = !sleep && content.realms[state.realm]?.ground === 'surface' && !ctx.tiles.sheltered(e.pos.x, e.pos.y);
  const rough = open ? (content.countries[countryOf(state.seed, e.pos.x, e.pos.y) ?? '']?.rough ?? []) : [];
  state.queues.effects.push({ target: { kind: 'entity', id: e.id }, effects: sleep?.hourly ?? [...content.rules.rest.rough, ...rough], source: bed?.id ?? null, from: bed ? { x: bed.pos.x, y: bed.pos.y } : null });
}

/** Out of bed: back on their feet where they stood before. */
function stepOff(ctx: SimContext, e: Entity, l: Pick<Lying, 'bed' | 'off'>): void {
  if (l.bed === null || !l.off) return;
  e.pos.x = l.off.x;
  e.pos.y = l.off.y;
  e.z = ctx.state.volume.standAt(e.pos.x, e.pos.y, ctx.tiles.ground(e.pos.x, e.pos.y), thingDef(ctx.content, e.def).body.height);
}

/** Someone who is not a traveller gets up. */
export function riseUp(ctx: SimContext, e: Entity): void {
  const l = e.ai?.asleep;
  if (!e.ai || !l) return;
  delete e.ai.asleep;
  stepOff(ctx, e, l);
  if (e.actor && !e.actor.weapon && e.actor.sheathed) {
    e.actor.weapon = e.actor.sheathed;
    e.actor.sheathed = null;
    ctx.emit({ type: 'equip', entity: e.id, item: e.actor.weapon });
  }
  e.ai.think = 0;
}

/** Woken with a start: up at once, awake a good while, and off to see about it if a noise did it. */
export function rouse(ctx: SimContext, e: Entity, noise?: Vec2): void {
  if (!e.ai?.asleep) return;
  riseUp(ctx, e);
  e.ai.roused = ctx.state.tick + Math.round(ctx.content.rules.rest.roused / ctx.dt);
  if (noise) e.ai.heard = { x: noise.x, y: noise.y, at: ctx.state.tick };
  ctx.emit({ type: 'woken', entity: e.id, x: e.pos.x, y: e.pos.y });
}

/** Lies down here (`bed` null: on the ground). Refused with a foe about, in water, in the air or busy. True if they lay down. */
export function lieDown(ctx: SimContext, e: Entity, bed: number | null): boolean {
  const p = e.player;
  const a = e.actor;
  if (!p || !a || p.rest || p.downed > 0) return false;
  const say = (text: string): false => {
    ctx.emit({ type: 'notice', player: e.id, text });
    return false;
  };
  if (!a.onGround || p.gliding || p.climbing || (p.station ?? null) !== null || (a.holding ?? null) !== null) return say('You cannot rest here.');
  const foe = foeNear(ctx, e);
  if (foe) return say(`You cannot rest with ${thingDef(ctx.content, foe.def).name} about.`);
  const { state } = ctx;
  let lit = '';
  heartsAt(state, ctx.content, e.pos.x, e.pos.y, (d, hold) => (lit = d.wakeful && hold > 0.5 ? d.wakeful : lit));
  if (lit) return say(lit);
  const def = bed !== null ? state.entities.get(bed) : undefined;
  if (def && sleepersIn(ctx, def).length) return say('Someone is asleep in it.');
  p.rest = { ...layDown(ctx, e, bed), part: dayPart(ctx.content.rules.day, state.weather), hp: e.hp };
  delete a.crouch;
  ctx.emit({ type: 'notice', player: e.id, text: def ? (thingDef(ctx.content, def.def).sleep?.text ?? 'You lie down.') : 'You lie down on the ground to rest.' });
  return true;
}

function getUp(ctx: SimContext, e: Entity, text: string): void {
  const r = e.player?.rest;
  if (!r) return;
  const hours = Math.floor((ctx.state.tick - r.since) / hourTicks(ctx));
  delete e.player!.rest;
  stepOff(ctx, e, r);
  ctx.emit({ type: 'notice', player: e.id, text: hours > 0 ? `${text} (${hours} hour${hours === 1 ? '' : 's'} passed)` : text });
}

/** A resting traveller's tick: hours pass, and they rise when woken, rested at a new part of the day, or by their own keys. True while still lying down. */
export function stillResting(ctx: SimContext, e: Entity): boolean {
  const p = e.player!;
  const r = p.rest!;
  const { state, content } = ctx;
  const R = content.rules.rest;
  const i = p.input;
  e.vel.x = 0;
  e.vel.y = 0;
  if (state.tick > r.since && (i.rest || i.jump || i.attack || i.interact || i.cast || Math.abs(i.forward) + Math.abs(i.strafe) > 0.1)) {
    getUp(ctx, e, 'You get up.');
    return false;
  }
  if (e.hp < r.hp) {
    getUp(ctx, e, 'Pain jolts you awake!');
    return false;
  }
  // Hunger or cold wearing them down: they wake once it gets dangerous.
  const low = e.maxHp * R.ail;
  if (e.hp < low && (r.top ?? e.hp) >= low) {
    getUp(ctx, e, 'You wake weak and shaking: this cannot go on.');
    return false;
  }
  r.top = r.hp = e.hp;
  const foe = foeNear(ctx, e);
  if (foe) {
    getUp(ctx, e, `You wake with a start: ${thingDef(content, foe.def).name} is upon you!`);
    return false;
  }
  restHour(ctx, e, r);
  const part = dayPart(content.rules.day, state.weather);
  if (part !== r.part) {
    if ((e.actor?.sheet.needs?.rest ?? 0) <= R.rested) {
      getUp(ctx, e, part === 'morning' ? 'You wake with the morning, rested.' : `You get up as the ${part} comes.`);
      return false;
    }
    r.part = part;
  }
  if (state.tick - r.since >= R.most * hourTicks(ctx)) {
    getUp(ctx, e, 'You cannot sleep any longer.');
    return false;
  }
  return true;
}

/** Every traveller in this world is lying down: the world may run fast. */
export function allResting(state: SimState): boolean {
  const ids = Object.values(state.players);
  return ids.length > 0 && ids.every((id) => !!state.entities.get(id)?.player?.rest);
}
