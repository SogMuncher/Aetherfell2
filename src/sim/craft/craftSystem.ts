// Crafts: stations taken and fed, horn calls answered, and flight worked out from the stations' channels, wind and thin air
import type { CraftDef, Entity, InputSnapshot, ItemId, SimContext, SimSystem, StationAxis, StationDef, ThingId } from '../../types';
import { addItem, bagOf, countItem, removeItem } from '../../types';
import { aName, direction, itemDef, thingDef } from '../../content';
import { aboard, craftMotion } from './craftMotion';
import { buildCraft, warmHulls } from './craftBuild';
import { haulIn, holdChains } from './tether';
import { crewHelm, steer } from './crewHelm';
import { broken, crash, falling, holdsUp, stormOn, wrecked } from './craftWreck';

/**
 * A craft (the airship) flies from whatever its stations say: each station writes one named channel, the craft's
 * definition says what each channel does. A manned lever follows its worker's movement keys and eases back to the
 * middle when they let go; left alone it stays where it was set. Fuel burns only while the craft flies under its own power.
 */
export const craftSystem: SimSystem = (ctx: SimContext) => {
  const { state, content, dt } = ctx;
  warmHulls(ctx);
  for (const u of state.queues.use) {
    const pl = state.entities.get(u.player);
    const p = pl?.player;
    if (!pl || !p) continue;
    if (p.station != null) {
      leaveStation(ctx, pl);
      continue;
    }
    const t = u.entity !== null ? state.entities.get(u.entity) : undefined;
    const st = t ? thingDef(content, t.def).station : undefined;
    if (!t || !st || !t.control) continue;
    if (st.feed) feed(ctx, pl, t, st);
    else if (t.control.by !== null && state.entities.get(t.control.by)?.player?.station === t.id) ctx.emit({ type: 'notice', player: pl.id, text: 'Someone is already there.' });
    else {
      t.control.by = pl.id;
      p.station = t.id;
      ctx.emit({ type: 'station', entity: pl.id, station: t.id, act: 'take' });
    }
  }
  for (const call of state.queues.calls) answer(ctx, call);
  // Every station aboard each craft, found in one walk over everything (not one walk per craft).
  const crafts = ctx.query.lively().filter((e) => e.craft && !e.dead);
  const posts = new Map<number, Entity[]>();
  if (crafts.length > 0) {
    for (const o of state.entities.values()) {
      if (!o.ride || !o.control) continue;
      const l = posts.get(o.ride.craft);
      if (l) l.push(o);
      else posts.set(o.ride.craft, [o]);
    }
  }
  for (const e of crafts) {
    const cd = thingDef(content, e.def).craft;
    if (cd) fly(ctx, e, cd, dt, posts.get(e.id) ?? []);
  }
  holdChains(ctx);
  craftMotion(ctx);
};

function leaveStation(ctx: SimContext, pl: Entity): void {
  const p = pl.player;
  if (!p || p.station == null) return;
  const t = ctx.state.entities.get(p.station);
  if (t?.control && t.control.by === pl.id) t.control.by = null;
  ctx.emit({ type: 'station', entity: pl.id, station: p.station, act: 'leave' });
  p.station = null;
}

function feed(ctx: SimContext, pl: Entity, t: Entity, st: StationDef): void {
  const f = st.feed;
  if (!f || !t.control) return;
  const name = itemDef(ctx.content, f.item)?.name.toLowerCase() ?? f.item;
  if (countItem(bagOf(pl), f.item) === 0) ctx.emit({ type: 'notice', player: pl.id, text: `It needs ${aName(name)}, and you have none.` });
  else if (t.control.v > f.max - f.amount / 2) ctx.emit({ type: 'notice', player: pl.id, text: `The ${thingDef(ctx.content, t.def).name} is full.` });
  else {
    removeItem(bagOf(pl), f.item, 1);
    t.control.v = Math.min(f.max, t.control.v + f.amount);
    ctx.emit({ type: 'station', entity: pl.id, station: t.id, act: 'feed' });
    ctx.emit({ type: 'notice', player: pl.id, text: `The ${name} melts into the ${thingDef(ctx.content, t.def).name}.` });
  }
}

/**
 * A horn calls the one craft whose deed it bears; a horn new from its builder has none yet, so its ship sets out from the
 * builder's yard (`called.from` m off, out of sight) and the horn takes its mark. A ship that is gone stays gone: its horn is silent.
 * A call with no horn (cheats, checks) takes the nearest of the kind.
 */
function answer(ctx: SimContext, call: { thing: ThingId; x: number; y: number; by: number; horn?: ItemId }): void {
  const { state } = ctx;
  if (state.realm && ctx.content.realms[state.realm]?.sky === false) {
    ctx.emit({ type: 'notice', player: call.by, text: 'The call dies against the stone overhead.' });
    return;
  }
  const deed = call.horn === undefined ? undefined : /#([^@]*)/.exec(call.horn)?.[1];
  let best: Entity | null = null;
  let bd = Infinity;
  for (const e of state.entities.values()) {
    if (e.dead || e.def !== call.thing || !e.craft || (call.horn !== undefined && e.craft.deed !== deed)) continue;
    const d = Math.hypot(e.pos.x - call.x, e.pos.y - call.y);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  if (!best && deed !== undefined) {
    ctx.emit({ type: 'notice', player: call.by, text: 'You blow and blow, but no ship answers. The one this horn called is gone.' });
    return;
  }
  if (!best) {
    const caller = state.entities.get(call.by);
    const a = (caller?.angle ?? 0) + Math.PI;
    const cd = thingDef(ctx.content, call.thing).craft;
    const far = call.horn === undefined ? 140 : (cd?.called.from ?? 140);
    const x = call.x + Math.cos(a) * far;
    const y = call.y + Math.sin(a) * far;
    const z = Math.max(ctx.tiles.ground(x, y), ctx.tiles.ground(call.x, call.y)) + (cd?.called.cruise ?? 30);
    best = buildCraft(ctx, call.thing, x, y, z, a + Math.PI);
    // The new horn takes its ship's mark: from now on it calls this ship and no other.
    if (best?.craft && call.horn !== undefined && caller && removeItem(bagOf(caller), call.horn, 1)) {
      best.craft.deed = `ship${best.id}.${state.tick}`;
      const mark = `#${best.craft.deed}`;
      addItem(bagOf(caller), call.horn.replace(/(@\d+)?$/, (w) => mark + w), 1);
    }
  }
  const hull = best ? thingDef(ctx.content, best.def).craft : undefined;
  if (best && hull && wrecked(ctx, best, hull)) {
    const way = direction(call, best.pos);
    ctx.emit({ type: 'notice', player: call.by, text: `Far off to the ${way}, a horn answers, but your ${thingDef(ctx.content, best.def).name} lies broken and does not rise. Cloth and planks would mend it where it lies.` });
    return;
  }
  if (best?.craft) {
    best.craft.goal = { x: call.x, y: call.y };
    // Called away, it weighs anchor.
    haulIn(ctx, best);
    ctx.emit({ type: 'answer', entity: best.id, x: best.pos.x, y: best.pos.y });
    ctx.emit({ type: 'notice', player: call.by, text: `Far off, the ${thingDef(ctx.content, best.def).name} turns toward the call.` });
  }
}

/** Speed, climb and turn for one tick, from the stations (or the call it is answering), the wind and the thin air. */
function fly(ctx: SimContext, e: Entity, cd: CraftDef, dt: number, posts: readonly Entity[]): void {
  const { state, content } = ctx;
  const c = e.craft;
  if (!c) return;
  const channel = new Map<string, number>();
  const tanks: Entity[] = [];
  // The highest ground anywhere under it, while anyone is near enough for it to be loaded.
  // A crew setting down on ground that is loaded reads it too (else it hovers, held where it was, just past a traveller's reach).
  const near = (!!c.course?.land && ctx.tiles.loaded(e.pos.x, e.pos.y)) || Object.values(state.players).some((id) => {
    const p = state.entities.get(id);
    return !!p && Math.hypot(p.pos.x - e.pos.x, p.pos.y - e.pos.y) < content.rules.awake;
  });
  const ground = near ? groundNow(ctx, e, cd) : -Infinity;
  const rest = ground + cd.clearance;
  // Levers first (a helm reaches the levers it works; a crew's helmsman flies their course), then every channel is read.
  for (const o of posts) {
    const st = thingDef(content, o.def).station;
    if (st?.axis && o.control) work(ctx, state.entities.get(o.control.by ?? -1), o, st, dt, c, posts);
  }
  crewHelm(ctx, e, cd, c, posts, ground, rest);
  for (const o of posts) {
    const st = thingDef(content, o.def).station;
    if (!st || !o.control) continue;
    if (st.channel === cd.fuel) tanks.push(o);
    channel.set(st.channel, (channel.get(st.channel) ?? 0) + o.control.v);
  }
  const get = (name: string): number => Math.max(-1, Math.min(1, channel.get(name) ?? 0));
  const fuel = tanks.reduce((s, t) => s + (t.control?.v ?? 0), 0);
  // A broken frame answers nothing: it comes down as an unpowered one does.
  const powered = fuel > 0 && !broken(ctx, e, cd);
  let thrust = get(cd.thrust.channel);
  let turn = get(cd.turn.channel);
  let climb = get(cd.climb.channel);
  if (cd.weigh && get(cd.weigh) > 0.95) haulIn(ctx, e);

  if (c.goal && powered) {
    const s = steer(e, cd, c, c.goal.x, c.goal.y, ground, rest, true);
    ({ turn, thrust, climb } = s);
    if (s.arrived && e.z - rest < 0.3) c.goal = null;
  }
  if (!powered) {
    thrust = 0;
    turn = 0;
    climb = 0;
  }
  if (!holdsUp(ctx, e, cd)) climb = Math.min(climb, 0);
  const moored = e.z <= rest + 0.05;
  // Come down a wreck, its levers go slack: mended, it lies there until someone works them.
  if (moored && (!holdsUp(ctx, e, cd) || broken(ctx, e, cd))) for (const o of posts) {
    const ch = o.control ? thingDef(content, o.def).station?.channel : undefined;
    if (o.control && ch && [cd.thrust.channel, cd.turn.channel, cd.climb.channel].includes(ch)) o.control.v = 0;
  }
  const thin = Math.max(0, Math.min(1, (e.z - cd.air.base) / cd.air.span));
  const speed = cd.thrust.speed * (1 + thin * cd.air.speed);
  // Answering a call it flies straight in, the wind ignored, until it touches down. Low over the ground (landing, landed) the wind leaves it be.
  const low = Math.max(0, Math.min(1, (e.z - rest - cd.still) / cd.still));
  const storm = moored ? 0 : stormOn(ctx, e) * low;
  const drift = moored || c.goal ? 0 : cd.wind * (1 - thin * cd.air.calm) * low * (1 + (cd.storm?.push ?? 0) * storm);
  const w = state.weather.wind;
  // Resting on the ground it drags to a stop.
  const k = Math.min(1, (moored ? 4 : 1) * cd.thrust.accel * dt);
  c.vel.x += (Math.cos(e.angle) * thrust * speed + w.x * drift - c.vel.x) * k;
  c.vel.y += (Math.sin(e.angle) * thrust * speed + w.y * drift - c.vel.y) * k;
  c.spin = turn * cd.turn.rate;
  const was = c.vz;
  const fall = falling(ctx, e, cd);
  const vz = powered ? climb * cd.climb.rate : -cd.sink;
  c.vz = (fall > 0 ? Math.min(vz, -fall) : vz) - (cd.storm?.down ?? 0) * storm;
  // Never into the ground, never above the top of the air: rising ground it cannot climb over in time stops it like a wall.
  if (near && Number.isFinite(ground) && e.z - ground < HIGH) {
    const ahead = groundUnder(ctx, cd, e.pos.x + c.vel.x * dt, e.pos.y + c.vel.y * dt, e.angle + c.spin * dt) + cd.clearance;
    if (ahead > Math.max(rest, e.z) + cd.climb.rate * dt) {
      const v = Math.hypot(c.vel.x, c.vel.y);
      const fore = cd.size[0] - cd.pivot[0];
      // A ship answering a call feels its way in; anything else flown into a hillside strikes it.
      if (v > 0 && !c.goal) crash(ctx, e, cd, v, e.pos.x + (c.vel.x / v) * fore, e.pos.y + (c.vel.y / v) * fore, e.z + 1);
      c.vel.x = 0;
      c.vel.y = 0;
      c.spin = 0;
    }
  }
  if (e.z + c.vz * dt < rest) {
    crash(ctx, e, cd, -was, e.pos.x, e.pos.y, e.z + 0.5);
    c.vz = (rest - e.z) / dt;
  }
  if (e.z + c.vz * dt > cd.air.top) c.vz = (cd.air.top - e.z) / dt;

  // Fuel burns while it flies under its own power.
  if (powered && (Math.abs(thrust) > 0.02 || Math.abs(turn) > 0.02 || Math.abs(climb) > 0.02)) {
    let left = dt;
    for (const t of tanks) {
      if (!t.control || left <= 0) continue;
      const take = Math.min(t.control.v, left);
      t.control.v -= take;
      left -= take;
    }
  }
}

/** Metres over the ground beyond which a craft is high: its ground is looked for only every `SPARE` ticks, and nothing ahead can stop it within a tick. */
const HIGH = 8;
const SPARE = 5;
const under = new WeakMap<Entity, { g: number; x: number; y: number; a: number }>();

/** The highest ground under the craft now: every tick while low and moving, now and then while high over the land or still. */
function groundNow(ctx: SimContext, e: Entity, cd: CraftDef): number {
  const had = under.get(e);
  const still = had && Math.abs(had.x - e.pos.x) + Math.abs(had.y - e.pos.y) < 0.02 && Math.abs(had.a - e.angle) < 0.002;
  if (had && (still || e.z - had.g > HIGH) && (ctx.state.tick + e.id) % SPARE) return had.g;
  const g = groundUnder(ctx, cd, e.pos.x, e.pos.y, e.angle);
  under.set(e, { g, x: e.pos.x, y: e.pos.y, a: e.angle });
  return g;
}

/** The highest ground or building under the craft's whole box (every metre across it), were it at (x, y) turned to `yaw`. */
export function groundUnder(ctx: SimContext, cd: CraftDef, x: number, y: number, yaw: number): number {
  const at = { pos: { x, y }, angle: yaw };
  const [x0, y0] = cd.low ?? [0, 0];
  const nx = Math.ceil(cd.size[0] - x0);
  const ny = Math.ceil(cd.size[1] - y0);
  let g = -Infinity;
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= ny; j++) {
      const p = aboard(at, cd, x0 + ((cd.size[0] - x0) * i) / nx, y0 + ((cd.size[1] - y0) * j) / ny);
      // Buildings count as ground: it rests on their roofs and, unable to climb over one in time, stops against it.
      g = Math.max(g, ctx.tiles.ground(p.x, p.y), ctx.state.volume.worldTop(p.x, p.y));
    }
  }
  return g;
}

/** How hard the keys of one axis are pushed: W/S, A/D, or Space (up) and Shift (down). */
function pushOf(input: InputSnapshot, axis: StationAxis): number {
  if (axis === 'forward') return input.forward;
  if (axis === 'strafe') return input.strafe;
  return input.jumpHeld ? 1 : input.sprint ? -1 : 0;
}

/** A lever's value moved by a push (or eased back toward the middle when let be); any push ends a call. */
function nudge(ctl: { v: number }, push: number, rate: number, decay: number, dt: number, c: { goal: unknown }): void {
  if (Math.abs(push) > 0.1) {
    ctl.v += push * rate * dt;
    c.goal = null;
  } else ctl.v -= Math.sign(ctl.v) * Math.min(Math.abs(ctl.v), decay * dt);
  ctl.v = Math.max(-1, Math.min(1, ctl.v));
}

/**
 * A manned lever follows its worker's keys and eases back to the middle when they let go; taking it over ends a call.
 * A station that `works` others (the helm) moves their levers too, by other keys, unless someone stands at them.
 */
function work(ctx: SimContext, pl: Entity | undefined, o: Entity, st: StationDef, dt: number, c: { goal: unknown }, posts: readonly Entity[]): void {
  const ctl = o.control;
  if (!ctl || !st.axis) return;
  // A crew member keeps it: their helm (crewHelm) sets the levers.
  if (pl?.crew && !pl.player && !pl.dead) return;
  if (!pl || pl.dead || pl.player?.station !== o.id) {
    ctl.by = null;
    return;
  }
  const input = pl.player.input;
  nudge(ctl, pushOf(input, st.axis), st.rate ?? 1, st.decay ?? 1, dt, c);
  for (const w of st.works ?? []) {
    const t = posts.find((q) => q !== o && q.control && thingDef(ctx.content, q.def).station?.channel === w.channel);
    const tc = t?.control;
    if (!tc || (tc.by !== null && tc.by !== pl.id && ctx.state.entities.get(tc.by)?.player?.station === t?.id)) continue;
    nudge(tc, pushOf(input, w.axis), w.rate, w.decay ?? 0, dt, c);
  }
}
