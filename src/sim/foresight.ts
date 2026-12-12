// A guest's foresight: one tick of its own traveller (and the crafts it may stand on) by the host's rules, touching nothing else
import { CONTENT } from '../content';
import { type Entity, type InputSnapshot, type SimContext, type SimEvent, type SimState, emptyQueues } from '../types';
import { SpatialHash, physicsSystem } from './physics';
import { makeEntity } from './templates';
import { makeRng } from './simState';
import { playerSystem } from './player';
import { craftMotion } from './craft';
import { meleeSystem } from './melee';

/**
 * Besides a guest's own traveller and what it holds, these move in its foresight: crafts, what is fixed aboard them,
 * and whoever and whatever stands on one, so a deck and everything on it keep together and keep up with the guest.
 */
export function foreseen(o: Entity): boolean {
  return !!o.craft || !!o.ride || o.aboard !== undefined;
}

/** Returns what our own traveller did this tick that `rules.coop.foresee` lets a guest hear at once (a swing, a step…). */
export function foresee(base: SimContext, state: SimState, playerId: string, input: InputSnapshot): SimEvent[] {
  const real = state;
  const id = real.players[playerId];
  const e = id !== undefined ? real.entities.get(id) : undefined;
  const heard: SimEvent[] = [];
  if (!e?.player) return heard;
  const kinds = base.content.rules.coop.foresee;
  const own = new Map<number, Entity>([[e.id, e]]);
  const held = e.actor?.holding != null ? real.entities.get(e.actor.holding) : undefined;
  if (held) own.set(held.id, held);
  for (const o of real.entities.values()) if (foreseen(o)) own.set(o.id, o);
  const mini: SimState = { ...real, entities: own, players: { [playerId]: e.id }, queues: emptyQueues(), tileChanges: new Set() };
  const query = new SpatialHash();
  const ctx: SimContext = {
    ...base,
    state: mini,
    query,
    rng: makeRng({ ...mini, rng: real.tick }),
    emit: (ev) => {
      if ('entity' in ev && ev.entity === e.id && kinds.includes(ev.type)) heard.push(ev);
    },
    heard: [],
    spawn: (thing, x, y, init) => makeEntity(CONTENT, -1, thing, x, y, init),
    dropItems: () => {},
    breakItem: () => {},
  };
  for (const o of own.values()) {
    o.prev.x = o.pos.x;
    o.prev.y = o.pos.y;
    o.prevZ = o.z;
  }
  // Moving and swinging are foreseen (a blow's harm is only queued here and thrown away). Presses (use, grab, talk…) wait for the host's answer.
  e.player.input = { ...input, interact: false, grab: false, cast: false, prepare: null, useItem: null, dropItem: null, throwItem: null, pickUp: null, wear: null, choice: null, stow: null };
  query.rebuild(own.values());
  playerSystem(ctx);
  meleeSystem(ctx);
  physicsSystem(ctx);
  craftMotion(ctx);
  return heard;
}
