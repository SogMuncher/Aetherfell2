// Lying down to sleep or wait out the hours: each hour gives a bed's own rest (or sleeping rough), a foe or a blow wakes you, and a party all lying down runs the world fast
import { countryOf } from './world/countries';
import type { AiMode, Entity, SimContext, SimState } from '../types';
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
  p.rest = { bed, since: state.tick, part: dayPart(ctx.content.rules.day, state.weather), hp: e.hp, hour: state.tick + hourTicks(ctx) };
  e.vel.x = 0;
  e.vel.y = 0;
  delete a.crouch;
  const def = bed !== null ? state.entities.get(bed) : undefined;
  ctx.emit({ type: 'notice', player: e.id, text: def ? (thingDef(ctx.content, def.def).sleep?.text ?? 'You lie down.') : 'You lie down on the ground to rest.' });
  return true;
}

function getUp(ctx: SimContext, e: Entity, text: string): void {
  const r = e.player?.rest;
  if (!r) return;
  const hours = Math.floor((ctx.state.tick - r.since) / hourTicks(ctx));
  delete e.player!.rest;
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
  if (state.tick >= r.hour) {
    r.hour += hourTicks(ctx);
    const bed = r.bed !== null ? state.entities.get(r.bed) : undefined;
    const sleep = bed && !bed.dead ? thingDef(content, bed.def).sleep : undefined;
    // On the bare ground of a far country, that country does what it does to sleepers: under a roof it cannot.
    const open = !sleep && content.realms[state.realm]?.ground === 'surface' && !ctx.tiles.sheltered(e.pos.x, e.pos.y);
    state.queues.effects.push({ target: { kind: 'entity', id: e.id }, effects: sleep?.hourly ?? [...R.rough, ...(open ? (content.countries[countryOf(state.seed, e.pos.x, e.pos.y) ?? '']?.rough ?? []) : [])], source: bed?.id ?? null, from: bed ? { x: bed.pos.x, y: bed.pos.y } : null });
  }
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
