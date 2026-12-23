// What raiders do on a raid besides fighting: make for their mark (a store or a home), break in, carry off its goods, and set things alight.
import type { BehaviourDef, Creature, Entity, SimContext, Vec2 } from '../../types';
import { GROUND_Z, TICK_RATE, addItem, removeItem } from '../../types';
import { isNight, thingDef } from '../../content';
import { type Senses, go, goVia } from './senses';
import { openStore } from './storeHands';

type Def<K extends BehaviourDef['do']> = Extract<BehaviourDef, { do: K }>;
type Spot = { x: number; y: number; z: number };

/** How hot the flame held to a thing is (content effects `heat`): enough to catch dry thatch and timber. */
const FLAME = 320;

/** Does this cell (or ground spot) burn, and is it not alight already? Ground only counts things standing on it (a haystack, a woodpile, a bush), never grass. */
function burns(ctx: SimContext, f: Spot): boolean {
  const inf = ctx.matter.info(f.x, f.y, f.z);
  if (!inf || inf.flammability < 0.3 || ctx.matter.get('fire', f.x, f.y, f.z) > 0) return false;
  if (f.z === GROUND_Z && inf.shape !== 'billboard') return false;
  return ctx.matter.get('fuel', f.x, f.y, f.z) > 0;
}

/** Something that burns within `within` metres: a few random looks at the walls and roofs about it, then the ground. */
function fuelNear(ctx: SimContext, me: Entity, within: number): Spot | null {
  for (let i = 0; i < 12; i++) {
    const x = Math.floor(me.pos.x + ctx.rng.range(-within, within));
    const y = Math.floor(me.pos.y + ctx.rng.range(-within, within));
    const g = Math.floor(ctx.tiles.ground(x, y));
    for (const z of [g, g + 1, g + 2, g + 3, GROUND_Z]) if (burns(ctx, { x, y, z })) return { x, y, z };
  }
  return null;
}

/** On a raid: goes to something that burns and holds a flame to it. */
export function kindle(s: Senses, b: Def<'kindle'>): boolean {
  const { me, ctx } = s;
  const raid = me.ai.raid;
  // An ambush on a traveller is about the traveller: only a raid on a place puts it to the torch.
  if (!raid || ctx.state.tick >= raid.until || raid.prey !== undefined) return false;
  if (raid.fire && !burns(ctx, raid.fire)) delete raid.fire;
  if (!raid.fire) {
    if (!ctx.rng.chance(b.chance)) return false;
    const f = fuelNear(ctx, me, b.within);
    if (!f) return false;
    raid.fire = f;
  }
  const f = raid.fire;
  if (Math.hypot(f.x + 0.5 - me.pos.x, f.y + 0.5 - me.pos.y) > 1.8) return goVia(s, 'goto', { x: f.x + 0.5, y: f.y + 0.5 });
  const z = f.z === GROUND_Z ? me.z + 0.5 : f.z + 0.5;
  ctx.state.queues.effects.push({ target: { kind: 'area', x: f.x + 0.5, y: f.y + 0.5, z, radius: 0.8 }, effects: [{ type: 'heat', amount: FLAME }], source: me.id, from: null });
  delete raid.fire;
  return go(s, 'idle', null);
}

/** On a raid: makes for its mark at a steady pace (the traveller it waylays, else its home: the place it falls on), and once its time is up, off home. On a band's trip: to where it goes. */
export function march(s: Senses, b: Def<'march'>): boolean {
  const { me, ctx } = s;
  const raid = me.ai.raid;
  const trek = me.ai.trek;
  // Come to trade, they walk right up to the one they deal with.
  const near = me.ai.deal ? ctx.content.rules.groups.deal.near * 0.8 : b.near;
  if (!raid) return !!trek && Math.hypot(trek.x - me.pos.x, trek.y - me.pos.y) >= near && goVia(s, 'goto', { x: trek.x, y: trek.y });
  const done = ctx.state.tick >= raid.until;
  const prey = !done && raid.prey !== undefined ? ctx.state.entities.get(raid.prey) : undefined;
  const to = done ? raid.off : prey && !prey.dead ? prey.pos : me.ai.home;
  // Near its mark in a place but with a wall between (a store behind a house wall), it goes on round and in.
  const inSight = done || !!prey || ctx.matter.clearLine(me.pos.x, me.pos.y, me.z + 1.5, to.x, to.y, me.z + 1);
  if (Math.hypot(to.x - me.pos.x, to.y - me.pos.y) < b.near && inSight) return false;
  return goVia(s, 'goto', { x: to.x, y: to.y });
}

/** Where a raid or a band's trip takes it now. */
export function boundFor(ctx: SimContext, me: Creature): Vec2 | undefined {
  const raid = me.ai.raid;
  if (!raid) return me.ai.trek;
  if (ctx.state.tick >= raid.until) return raid.off;
  return (raid.prey !== undefined ? ctx.state.entities.get(raid.prey)?.pos : undefined) ?? me.ai.home;
}

/** On a raid on a place, its time not up and the band not yet laden. */
const raiding = (s: Senses): boolean => {
  const r = s.me.ai.raid;
  return !!r && r.prey === undefined && s.ctx.state.tick < r.until;
};

/** Come for a wonder's heart: whoever reaches it first takes it up, and then the whole band is off with it. */
function makeOff(s: Senses, id: number): boolean {
  const { me, ctx } = s;
  const raid = me.ai.raid;
  const it = ctx.state.entities.get(id);
  if (!raid || !it || it.dead) return false;
  if (me.actor.holding === id) return goVia(s, 'goto', raid.off);
  const by = it.heldBy === null ? undefined : ctx.state.entities.get(it.heldBy);
  if (by?.ai?.raid?.heart === id) {
    raid.until = Math.min(raid.until, ctx.state.tick);
    return false;
  }
  if (by || ctx.state.tick >= raid.until) return false;
  const d = Math.hypot(it.pos.x - me.pos.x, it.pos.y - me.pos.y);
  if (d > thingDef(ctx.content, it.def).body.radius + 1.6) return goVia(s, 'goto', { x: it.pos.x, y: it.pos.y });
  me.angle = Math.atan2(it.pos.y - me.pos.y, it.pos.x - me.pos.x);
  me.actor.wantLift = id;
  // Off with it: their time here is up.
  raid.until = ctx.state.tick;
  return go(s, 'idle', null);
}

/** On a raid: to a store or chest with goods in it (not one aboard a ship), and off with them a stack at a time (whoever sees it, the law hears of). */
export function rob(s: Senses, b: Def<'rob'>): boolean {
  const { me, ctx } = s;
  const raid = me.ai.raid;
  if (raid?.heart !== undefined && makeOff(s, raid.heart)) return true;
  if (!raid || !raiding(s) || (raid.robbed ?? 0) >= b.carry) return false;
  const box = s.props.find((o) => o.d <= b.within && !o.e.ride && !o.e.dead && !!o.e.stored?.some((x) => x.count > 0));
  if (!box?.e.stored) return false;
  if (me.ai.doing !== 'rob' && !ctx.rng.chance(b.chance)) return false;
  if (box.d > thingDef(ctx.content, box.e.def).body.radius + 1.1) return goVia(s, 'goto', { x: box.e.pos.x, y: box.e.pos.y });
  me.angle = Math.atan2(box.e.pos.y - me.pos.y, box.e.pos.x - me.pos.x);
  if (!ctx.rng.chance(b.chance)) return go(s, 'idle', null);
  const most = box.e.stored.reduce((m, x) => (x.count > m.count ? x : m));
  const n = most.count;
  if (!removeItem(box.e.stored, most.id, n)) return false;
  openStore(s, box.e);
  addItem(me.actor.inventory, most.id, n);
  raid.robbed = (raid.robbed ?? 0) + 1;
  if (box.e.site !== undefined) ctx.emit({ type: 'took', entity: me.id, place: box.e.site, item: most.id, count: n, x: box.e.pos.x, y: box.e.pos.y, z: box.e.z });
  return go(s, 'idle', null);
}

/** On a raid: a locked or barred door between it and its mark is struck until it gives (open doors and plain shut ones it just walks through). */
export function breach(s: Senses, b: Def<'breach'>): boolean {
  const { me, ctx } = s;
  if (!raiding(s)) return false;
  const to = me.ai.home;
  const far = Math.hypot(to.x - me.pos.x, to.y - me.pos.y);
  if (far < 1.5) return false;
  const door = barred(ctx, me, b.within, to, far);
  if (!door) return false;
  const dx = me.pos.x - door.x;
  const dy = me.pos.y - door.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d > 1.6) return goVia(s, 'goto', { x: door.x + (dx / d) * 1.1, y: door.y + (dy / d) * 1.1 });
  me.angle = Math.atan2(door.y - me.pos.y, door.x - me.pos.x);
  const raid = me.ai.raid;
  // Kicked and shouldered in (a blade or spear makes little of planks), a blow every so often.
  if (raid && ctx.state.tick >= (raid.kick ?? 0)) {
    raid.kick = ctx.state.tick + Math.round(b.every * TICK_RATE);
    ctx.state.queues.effects.push({ target: { kind: 'area', x: door.x, y: door.y, z: door.z, radius: 0.6 }, effects: [{ type: 'damage', amount: b.kick, kind: 'blunt' }], source: me.id, from: { x: me.pos.x, y: me.pos.y } });
    ctx.emit({ type: 'impact', entity: me.id, x: door.x, y: door.y, z: door.z, strength: 0.8 });
  }
  return go(s, 'idle', null);
}

/** The nearest shut door within `r` that walkers may not pass (locked, or kept and barred for the night) and that lies toward `to`. */
function barred(ctx: SimContext, me: Entity, r: number, to: Vec2, far: number): Spot | null {
  const night = isNight(ctx.content.rules.day, ctx.state.weather);
  let best: Spot | null = null;
  let bd = Infinity;
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const x = Math.floor(me.pos.x) + i;
      const y = Math.floor(me.pos.y) + j;
      for (const z of [GROUND_Z, Math.floor(me.z + 0.3), Math.floor(me.z + 1.3)]) {
        if (ctx.matter.doorOpen(x, y, z) !== false) continue;
        const inf = ctx.matter.info(x, y, z);
        if (!inf || (inf.lock === undefined && !(inf.watch !== undefined && night))) continue;
        const c = { x: x + 0.5, y: y + 0.5, z: z === GROUND_Z ? me.z + 1 : z + 0.5 };
        if (Math.hypot(to.x - c.x, to.y - c.y) >= far - 0.5) continue;
        const d = Math.hypot(c.x - me.pos.x, c.y - me.pos.y);
        if (d < bd) [best, bd] = [c, d];
      }
    }
  }
  return best;
}
