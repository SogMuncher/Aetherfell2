// Moving the party between realms: travel through a way down or up, and a party wipe carrying them to the surface.
import { CONTENT, isFollower } from '../content';
import type { Entity, PassageRef, SimContext } from '../types';
import { interactionSystem } from './interaction';
import { openFloorNear, swapRealm } from './world/realms';
import { meetTwin } from './world/passageTwin';
import type { SpatialHash } from './physics';
import type { WorldTiles } from './world';

/** A party wipe where the realm says so (the underworld) sends the survivors to the surface instead of waking them one by one. */
export function checkWipe(ctx: SimContext): void {
  const { state } = ctx;
  const to = CONTENT.realms[state.realm]?.wipe;
  if (to === undefined) return;
  const party = Object.values(state.players).map((id) => state.entities.get(id)).filter((e): e is Entity => !!e && !!e.player);
  if (party.length === 0 || !party.every((e) => (e.player?.downed ?? 0) > 0)) return;
  let x = 0;
  let y = 0;
  for (const e of party) {
    x += e.pos.x / party.length;
    y += e.pos.y / party.length;
  }
  state.queues.travel.push({ to, x, y, by: party[0]?.id ?? 0, wiped: true });
  for (const e of party) {
    if (!e.player) continue;
    const bag = e.actor?.inventory.splice(0) ?? [];
    if (bag.length) ctx.spawn(ctx.content.rules.items.fallenBag, e.pos.x, e.pos.y, { z: e.z, prevZ: e.z, stored: bag });
    e.player.downed = 0;
    // Back on their feet whole: lost limbs grow back.
    delete e.severed;
    delete e.limbHarm;
    e.hp = Math.round(e.maxHp * 0.5);
    e.status = {};
    ctx.emit({ type: 'notice', player: e.id, text: 'Darkness takes you… and you wake on the surface. Your bag lies below, where you fell.' });
  }
  state.journal.push({ tick: state.tick, day: state.weather.day, text: 'The party was lost in the underworld and carried back to the surface.' });
}

/** Takes the whole party into another realm: the world around them is swapped, they are set down together at the same spot. */
export function travel(ctx: SimContext, tiles: WorldTiles, query: SpatialHash): void {
  const { state } = ctx;
  catchingUp(ctx);
  const t = state.queues.travel[0];
  state.queues.travel = [];
  const here = t?.to === state.realm;
  if (!t || (here && !t.magic) || !CONTENT.realms[t.to]) return;
  state.queues.use = [];
  const elapsed = here ? 0 : swapRealm(state, t.to);
  if (!here) tiles.resetCache();
  if (t.passage && !here && walkOn(ctx, tiles, t.passage)) {
    catchUp(ctx, query, elapsed);
    ctx.emit({ type: 'realmChanged', realm: t.to, x: t.x, y: t.y });
    return;
  }
  const def = CONTENT.realms[t.to];
  const spot = t.z !== undefined;
  const vol = state.volume;
  const base = spot ? { x: t.x, y: t.y } : openFloorNear(tiles, t.x, t.y, 40, vol);
  // On any low floor there (a slab, a deck), never inside it.
  const stand = (x: number, y: number): number => vol.standAt(x, y, tiles.ground(x, y), 1.8);
  const z0 = t.z ?? stand(base.x, base.y);
  // The way back stands where they arrive.
  const marker = t.wiped || t.magic ? undefined : def?.arrival?.thing;
  if (marker !== undefined) {
    let have = false;
    for (const e of state.entities.values()) if (e.def === marker && Math.hypot(e.pos.x - base.x, e.pos.y - base.y) < 3) have = true;
    if (!have) ctx.spawn(marker, base.x, base.y, { z: z0, prevZ: z0 });
  }
  // The travellers and whoever they hired: everyone `swapRealm` brought along is set down around the spot.
  const party: Entity[] = Object.values(state.players).map((id) => state.entities.get(id)).filter((e): e is Entity => !!e);
  for (const e of state.entities.values()) if (isFollower(CONTENT, e)) party.push(e);
  party.forEach((e, k) => {
    const a = (k / Math.max(1, party.length)) * Math.PI * 2 + 0.6;
    // Set down on a spot (an inn's floor), they stand close: anywhere else may be inside a wall.
    const r = spot ? (k === 0 ? 0 : 0.5) : k === 0 ? 1.4 : 1.8;
    const at = spot ? { x: base.x + Math.cos(a) * r, y: base.y + Math.sin(a) * r } : openFloorNear(tiles, base.x + Math.cos(a) * r, base.y + Math.sin(a) * r, 6, vol);
    const z = spot ? z0 + 0.05 : stand(at.x, at.y);
    e.pos.x = at.x;
    e.pos.y = at.y;
    e.prev.x = at.x;
    e.prev.y = at.y;
    e.z = z;
    e.prevZ = z;
    e.vel.x = 0;
    e.vel.y = 0;
    e.vz = 0;
    if (e.player) e.player.gliding = false;
    if (e.ai) {
      e.ai.path = undefined;
      e.ai.aim = undefined;
    }
  });
  catchUp(ctx, query, elapsed);
  if (!here) ctx.emit({ type: 'realmChanged', realm: t.to, x: base.x, y: base.y });
}

/** Catch-up passes run each tick: all at once they stalled the arrival by a frame or more (70 ms back from a short delve). */
const CATCH_PER_TICK = 10;

/** Time went on where they were not: fire kept burning and rain kept drying, within limits (run over the next ticks). */
function catchUp(ctx: SimContext, query: SpatialHash, elapsed: number): void {
  if (elapsed > 0) ctx.state.catchUp = Math.min(elapsed, 200);
  else delete ctx.state.catchUp;
  query.rebuild(ctx.state.entities.values());
}

function catchingUp(ctx: SimContext): void {
  const { state } = ctx;
  const left = state.catchUp ?? 0;
  if (left <= 0) return;
  // Uses queued this tick are the players' own, not the catch-up's: kept aside so they are not done twice.
  const use = state.queues.use;
  state.queues.use = [];
  for (let i = 0; i < Math.min(left, CATCH_PER_TICK); i++) interactionSystem(ctx);
  state.queues.use = use;
  if (left > CATCH_PER_TICK) state.catchUp = left - CATCH_PER_TICK;
  else delete state.catchUp;
}

/**
 * Through a passage: its twin here is the same hallway at the same spot, so whoever is in the hallway walks on unchanged,
 * only lifted to the twin's level (the step, speed and last tick's motion go on, so the view never stalls); anyone else of
 * the party is set down a step past its way, on the side they arrive on (the twin's way faces back, so they cross nothing).
 */
function walkOn(ctx: SimContext, tiles: WorldTiles, from: PassageRef): boolean {
  const { state } = ctx;
  const twin = meetTwin(ctx, tiles, from);
  const P = CONTENT.structures[from.id]?.passage;
  if (!twin || !P) return false;
  const lift = twin.z - from.z;
  const fx = from.rot & 1 ? from.d : from.w;
  const fy = from.rot & 1 ? from.w : from.d;
  let way: Entity | undefined;
  for (const e of state.entities.values()) if (e.passage === twin) way = e;
  const party: Entity[] = Object.values(state.players).map((id) => state.entities.get(id)).filter((e): e is Entity => !!e);
  for (const e of state.entities.values()) if (isFollower(CONTENT, e)) party.push(e);
  party.forEach((e, k) => {
    const inside = e.pos.x >= from.x && e.pos.x < from.x + fx && e.pos.y >= from.y && e.pos.y < from.y + fy && e.z <= from.z + 0.6 && e.z >= from.z - P.down[0] - P.down[1] - 1;
    if (!inside && way) {
      const ax = Math.cos(way.angle);
      const ay = Math.sin(way.angle);
      const across = (k % 3) * 0.4 - 0.4;
      e.pos.x = e.prev.x = way.pos.x - ax * 1 - ay * across;
      e.pos.y = e.prev.y = way.pos.y - ay * 1 + ax * across;
      e.z = e.prevZ = way.z + 0.05;
      e.vel.x = e.vel.y = e.vz = 0;
    } else {
      e.z += lift;
      e.prevZ += lift;
    }
    if (e.ai) {
      e.ai.path = undefined;
      e.ai.aim = undefined;
    }
  });
  return true;
}
