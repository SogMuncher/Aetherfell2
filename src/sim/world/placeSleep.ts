// Things far from everyone sleep: what belongs to a place (and anyone on an errand) leaves the live world, filed by area, and comes back caught up
/**
 * What belongs to a place (`Entity.site`) and stands further than `rules.sites.keep` from every player is moved, as it
 * is, into `state.asleep`, filed by the square of `rules.life.area` it stands in; within `rules.sites.fill` of a player
 * it is back, so waking only looks at the squares round the party. People on an errand go in the `OUT` list instead:
 * their spot moves with the clock (errandWay.ts), so each is looked at alone (there are only `rules.life.out`).
 * Waking catches a person up on the time asleep: needs grow, wounds mend, feelings fade, and a townsperson is found
 * where their routine has them now. `asleep` is only an index: saves and realm changes put the sleepers back first.
 */
import type { Entity, SimContext, Vec2 } from '../../types';
import { growNeeds, hauntNow, thingDef, ticksPerHour } from '../../content';
import { errandAt, retime } from './errandWay';

/** How often (ticks) sleepers are looked at. */
const EVERY = 20;
/** The `asleep` key of those out on an errand. */
export const OUT = -1;

export function areaKey(x: number, y: number, side: number): number {
  return (Math.floor(x / side) + 32768) * 65536 + (Math.floor(y / side) + 32768);
}

/** Into the sleepers' index: by area, or with those out on an errand. */
export function fileAway(state: SimContext['state'], e: Entity, side: number): void {
  const key = e.errand && e.errand.stage !== 'lost' ? OUT : areaKey(e.pos.x, e.pos.y, side);
  let list = state.asleep.get(key);
  if (!list) state.asleep.set(key, (list = []));
  list.push(e);
}

/** The time asleep, caught up: needs grow, wounds mend, feelings fade (the faintest are forgotten). */
export function catchUp(ctx: SimContext, e: Entity): void {
  const L = ctx.content.rules.life;
  const hours = (ctx.state.tick - (e.sleptAt ?? ctx.state.tick)) / ticksPerHour(ctx.content);
  e.sleptAt = ctx.state.tick;
  if (hours <= 0 || e.dead) return;
  const needs = e.actor?.sheet.needs;
  if (needs) growNeeds(ctx.content, needs, hours);
  if (e.actor && e.hp > 0) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * L.heal * hours);
  const feels = e.ai?.feels;
  if (feels) {
    const k = L.fade ** hours;
    for (const [id, v] of Object.entries(feels)) {
      if (Math.abs(v * k) < L.faint) delete feels[Number(id)];
      else feels[Number(id)] = v * k;
    }
  }
}

/** Back into the live world at `at` (else where its routine has it now); false while the ground there is not in yet. */
function wake(ctx: SimContext, e: Entity, at?: Vec2): boolean {
  const { state, tiles } = ctx;
  const spot = at ?? (e.npc && !e.errand ? e.npc.haunts[hauntNow(ctx.content, state.weather, e)] : undefined);
  if (spot) {
    if (!tiles.loaded(spot.x, spot.y)) return false;
    const z = state.volume.standAt(spot.x, spot.y, tiles.ground(spot.x, spot.y), thingDef(ctx.content, e.def).body.height);
    e.pos = { x: spot.x, y: spot.y };
    e.prev = { x: spot.x, y: spot.y };
    e.z = e.prevZ = z;
    e.vel = { x: 0, y: 0 };
    if (e.ai) {
      e.ai.goal = null;
      e.ai.think = 0;
      delete e.ai.path;
      delete e.ai.aim;
    }
  }
  catchUp(ctx, e);
  delete e.sleptAt;
  state.entities.set(e.id, e);
  // Someone who never came back is found where they fell, and falls there now (their bag spills as any death's does).
  if (e.errand?.stage === 'lost') {
    delete e.errand;
    state.queues.effects.push({ target: { kind: 'entity', id: e.id }, effects: [{ type: 'damage', amount: e.maxHp * 20, kind: 'cut' }], source: null, from: null });
  }
  return true;
}

/** Below ground on their errand: out of this world until they come back up, however near the party is. */
export function isBelow(ctx: SimContext, e: Entity): boolean {
  return e.errand?.stage === 'there' && ctx.content.errands[e.errand.kind]?.to === 'below';
}

export function sleepFarPlaces(ctx: SimContext, players: readonly Entity[]): void {
  const { state } = ctx;
  if (state.tick % EVERY !== 0 || !players.length) return;
  const { keep, fill } = ctx.content.rules.sites;
  const side = ctx.content.rules.life.area;
  const near = (x: number, y: number, r: number): boolean => players.some((p) => (p.pos.x - x) ** 2 + (p.pos.y - y) ** 2 < r * r);
  // Back: the squares round each player, then those out on errands whose way has brought them near.
  const span = Math.ceil(fill / side);
  const looked = new Set<number>();
  for (const p of players) {
    for (let j = -span; j <= span; j++) {
      for (let i = -span; i <= span; i++) {
        const key = areaKey(p.pos.x + i * side, p.pos.y + j * side, side);
        const list = looked.has(key) ? undefined : state.asleep.get(key);
        looked.add(key);
        if (!list) continue;
        const stay = list.filter((e) => !near(e.pos.x, e.pos.y, fill) || !wake(ctx, e));
        if (stay.length) state.asleep.set(key, stay);
        else state.asleep.delete(key);
      }
    }
  }
  const out = state.asleep.get(OUT);
  if (out) {
    const stay = out.filter((e) => {
      const w = errandAt(e, state.tick);
      if (!w || isBelow(ctx, e) || !near(w.at.x, w.at.y, fill)) return true;
      if (e.errand) e.errand.next = w.next;
      return !wake(ctx, e, w.at);
    });
    if (stay.length) state.asleep.set(OUT, stay);
    else state.asleep.delete(OUT);
  }
  // Away: what belongs to a place, or is on an errand, with nobody near (or gone below ground); then whatever those hold.
  const slept = new Set<number>();
  for (const e of state.entities.values()) {
    if ((e.site === undefined && !e.errand) || e.player || e.dead || e.heldBy !== null) continue;
    if (near(e.pos.x, e.pos.y, keep) && !isBelow(ctx, e)) continue;
    slept.add(e.id);
  }
  if (!slept.size) return;
  for (const e of state.entities.values()) if (e.heldBy !== null && slept.has(e.heldBy)) slept.add(e.id);
  for (const id of slept) {
    const e = state.entities.get(id) as Entity;
    state.entities.delete(id);
    retime(e, state.tick);
    e.sleptAt ??= state.tick;
    fileAway(state, e, side);
  }
}

/** Every sleeper back among the entities (before a save or leaving the realm, which keep only the entities). */
export function wakeAll(state: { entities: Map<number, Entity>; asleep: Map<number, Entity[]> }): void {
  for (const list of state.asleep.values()) for (const e of list) state.entities.set(e.id, e);
  state.asleep.clear();
}
