// What raiders do on a raid besides fighting and robbing: make for their mark, and find something that burns and set it alight.
import type { BehaviourDef, Entity, SimContext } from '../../types';
import { GROUND_Z } from '../../types';
import { type Senses, go, goVia } from './senses';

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
  if (Math.hypot(to.x - me.pos.x, to.y - me.pos.y) < b.near) return false;
  return goVia(s, 'goto', { x: to.x, y: to.y });
}
