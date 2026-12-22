// Who is in the party: players joining, rejoining, leaving, set aside on load, their inputs, and where newcomers appear
import { type Command, type SimContext, type SimEvent, type SimState, emptyInput } from '../types';
import type { Terrain, WorldTiles } from './world';
import { CONTENT } from '../content';
import type { InputQueues } from './inputQueue';
import { newPlayer } from './simState';
import { startKit } from './templates';

/** What the roster touches: handed over by the Simulation each time (events is the tick's list). */
export interface Roster {
  state: SimState;
  ctx: SimContext;
  tiles: WorldTiles;
  terrain: Terrain;
  inputs: InputQueues;
  events: SimEvent[];
}

const NTH = ['second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'];

/** `name`, told apart from every other traveller known here ("Wanderer the second"): places know travellers by name. */
function ownName(state: SimState, name: string): string {
  const taken = new Set<string>();
  for (const id of Object.values(state.players)) taken.add(state.entities.get(id)?.player?.name ?? '');
  for (const e of Object.values(state.absent)) taken.add(e.player?.name ?? '');
  let out = name;
  for (let n = 0; taken.has(out); n++) out = `${name} the ${NTH[n] ?? `${n + 2}th`}`;
  return out;
}

/** A traveller back under another name: what each place holds for or against them goes with them. */
function rename(state: SimState, p: { name: string }, wish: string): void {
  const old = p.name;
  if (!wish || wish === old || NTH.some((n) => old === `${wish} the ${n}`)) return;
  const now = (p.name = ownName(state, wish));
  const moved = <T>(held: Record<string, T> | undefined): void => {
    const v = held?.[old];
    if (!held || v === undefined) return;
    held[now] = v;
    delete held[old];
  };
  for (const b of Object.values(state.ledger?.books ?? {})) {
    moved(b.standing);
    moved(b.wanted);
    moved(b.seen);
    moved(b.cover);
    if (b.pointed) b.pointed = b.pointed.map((n) => (n === old ? now : n));
    for (const l of b.log) for (const k of ['by', 'whom'] as const) if (l[k] === old) l[k] = now;
  }
  // And whoever has a score with them, wherever they are.
  const folk = [...state.entities.values(), ...[...state.asleep.values()].flat(), ...Object.values(state.stash).flatMap((w) => w?.entities ?? [])];
  for (const g of state.groups?.list ?? []) {
    if (g.person) folk.push(g.person);
    for (const w of g.word ?? []) if (w.by === old) w.by = now;
  }
  for (const e of folk) {
    for (const s of e.scores ?? []) if (s.with === old) s.with = now;
    moved(e.ai?.saw);
  }
}

export function joinPlayer(r: Roster, c: Extract<Command, { type: 'join' }>): void {
  const { state } = r;
  const existing = state.players[c.playerId];
  if (existing !== undefined && state.entities.has(existing)) return;
  const back = state.absent[c.playerId];
  if (back?.player) {
    // A traveller we know: they come back exactly as they left, at the same spot.
    delete state.absent[c.playerId];
    rename(state, back.player, c.name);
    // Set aside in another realm than this one (the party went on without them): they join beside the party.
    const left = back.player.leftIn;
    delete back.player.leftIn;
    if (left !== undefined && left !== state.realm) {
      const at = findSpawn(r);
      back.pos = { x: at.x, y: at.y };
      back.z = r.tiles.ground(at.x, at.y);
      back.vel = { x: 0, y: 0 };
      back.vz = 0;
    }
    back.prev = { x: back.pos.x, y: back.pos.y };
    back.prevZ = back.z;
    state.entities.set(back.id, back);
    state.players[c.playerId] = back.id;
    r.events.push({ type: 'playerJoined', playerId: c.playerId, name: back.player.name });
    if (state.tick > 1) state.journal.push({ tick: state.tick, day: state.weather.day, text: `${back.player.name} rejoined the party.` });
    return;
  }
  const name = ownName(state, c.name);
  const spawn = findSpawn(r);
  const z = r.tiles.ground(spawn.x, spawn.y);
  const e = r.ctx.spawn('player', spawn.x, spawn.y, { z, prevZ: z, player: newPlayer(c.playerId, name, spawn) });
  startKit(CONTENT, e, c.making);
  state.players[c.playerId] = e.id;
  r.events.push({ type: 'playerJoined', playerId: c.playerId, name });
  if (state.tick > 1) state.journal.push({ tick: state.tick, day: state.weather.day, text: `${name} joined the party.` });
}

export function leavePlayer(r: Roster, c: Extract<Command, { type: 'leave' }>): void {
  const { state } = r;
  const id = state.players[c.playerId];
  if (id !== undefined) {
    const e = state.entities.get(id);
    if (e?.actor?.holding != null) {
      const held = state.entities.get(e.actor.holding);
      if (held) held.heldBy = null;
    }
    if (e) {
      if (e.player) {
        if (e.actor) e.actor.holding = null;
        e.player.dialogue = null;
        e.player.input = emptyInput(0, e.player.input.yaw);
      }
      if (e.player) e.player.leftIn = state.realm;
      state.absent[c.playerId] = e;
    }
    state.entities.delete(id);
    delete state.players[c.playerId];
    r.inputs.forget(c.playerId);
    r.events.push({ type: 'playerLeft', playerId: c.playerId });
  }
}

/** A player's input waits in their queue (see InputQueues.play). */
export function takeInput(r: Roster, c: Extract<Command, { type: 'input' }>): void {
  const id = r.state.players[c.playerId];
  if (id === undefined) return;
  const p = r.state.entities.get(id)?.player;
  if (!p) return;
  r.inputs.add(c.playerId, c.input, p.input);
}

/**
 * The world was loaded: every character in it is set aside until their traveller joins again,
 * so nobody stands in the world unplayed. Call before the local player joins.
 */
export function parkPlayers(r: Roster): void {
  const { state } = r;
  for (const [pid, id] of Object.entries(state.players)) {
    const e = state.entities.get(id);
    if (e?.player) {
      if (e.actor) e.actor.holding = null;
      e.player.dialogue = null;
      e.player.input = emptyInput(0, e.player.input.yaw);
      e.player.leftIn = state.realm;
      state.absent[pid] = e;
    }
    state.entities.delete(id);
  }
  state.players = {};
  r.inputs.clear();
}

/** New players start next to a friend, or on a road near the origin. */
export function findSpawn(ro: Roster): { x: number; y: number } {
  // Beside a friend, on a clear spot (a body standing half in a tree or bush cannot move at all).
  const clear = (x: number, y: number): boolean => {
    for (const [dx, dy] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) {
      if (ro.tiles.blocked(x + dx, y + dy) || ro.tiles.info(x + dx, y + dy).liquid) return false;
    }
    return true;
  };
  for (const id of Object.values(ro.state.players)) {
    const e = ro.state.entities.get(id);
    if (!e) continue;
    const fx = Math.floor(e.pos.x) + 0.5;
    const fy = Math.floor(e.pos.y) + 0.5;
    for (let r = 1; r <= 4; r++) {
      for (let a = 0; a < 8; a++) {
        const x = fx + Math.round(Math.cos((a * Math.PI) / 4) * r);
        const y = fy + Math.round(Math.sin((a * Math.PI) / 4) * r);
        if (clear(x, y)) return { x, y };
      }
    }
    return { x: e.pos.x, y: e.pos.y };
  }
  for (let r = 0; r < 2000; r += 7) {
    for (let a = 0; a < 6.28; a += 0.4) {
      const x = Math.floor(Math.cos(a) * r) + 0.5;
      const y = Math.floor(Math.sin(a) * r) + 0.5;
      const g = ro.terrain.ground(x, y, 4);
      if (g < 3 || g > 60) continue;
      // On open road, out of every place: a ruin's guards or a deserted hamlet's wolves are no welcome.
      if (ro.terrain.sitesNear(x, y).some((site) => Math.hypot(x - site.cx, y - site.cy) < site.radius + 10)) continue;
      if (ro.terrain.roadAt(x, y, g) > 0.3 && !ro.tiles.blocked(x, y)) return { x, y };
    }
  }
  return { x: 0.5, y: 0.5 };
}
