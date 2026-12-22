/**
 * A guest's view of the host's world. Other things are drawn a little behind the host, between its last updates
 * (net/timeline.ts), so they move evenly however unevenly updates arrive. Our own traveller is foreseen: each input moves us at once with the host's
 * own rules (Simulation.predict), swings included, and each host update is taken as the truth of a few inputs ago,
 * with the inputs it has not seen yet played again on top. Kept free of the browser so the
 * co-op checks can run it (scripts/coopSmoke.ts).
 */
import type { Entity, EntitySnapshot, InputSnapshot, SimEvent, SimState } from '../types';
import { TICK_DT } from '../types';
import { CONTENT } from '../content';
import { craftOf, foreseen } from '../sim/foresight';
import { Timeline } from './timeline';

/** What the guest view needs from the replica simulation. */
export interface Replica {
  state: SimState;
  predict(playerId: string, input: InputSnapshot): SimEvent[];
}

/** Inputs kept for replaying at most (three seconds). */
const KEEP = 60;
/** A difference smaller than this (metres) is eased away; bigger ones (a respawn, a big shove) are taken at once. */
const EASE_WITHIN = 4;
/** How much of the difference is kept after each update (the rest is corrected). */
const EASE_KEEP = 0.6;

/** Inputs past the host's answer a felt blow waits for the host's copy (its events can come after the update). */
const FELT_KEEP = 20;

/** What tells a foreseen blow and the host's copy of it apart: a body struck (and how it took it) or a wall's kind. */
function feltKey(ev: SimEvent): string {
  if (ev.type === 'hit') return `hit:${ev.target}:${ev.blocked}:${ev.parried}`;
  if (ev.type === 'strike') return `strike:${ev.tile}`;
  return ev.type;
}

/** Where a foreseen thing was drawn before an update. */
interface Shown {
  x: number;
  y: number;
  z: number;
  angle: number;
  prev: { x: number; y: number };
  prevZ: number;
  prevYaw: number | undefined;
}

export class GuestView {
  /** Our inputs the host has not answered yet, oldest first. */
  unanswered: InputSnapshot[] = [];
  private others = new Timeline();
  private me: number | undefined;
  /** The craft we are on (it and all aboard it are foreseen with us). */
  private craft: number | undefined;
  /** Blows of ours already felt by foresight (on a body or a wall), by input, until the host's copy is dropped. */
  private felt: { key: string; seq: number }[] = [];

  reset(): void {
    this.felt = [];
    this.unanswered = [];
    this.others.reset();
    this.me = undefined;
    this.craft = undefined;
  }

  /** One of our ticks: move ourselves now and remember the input until the host answers it. Returns what we did that we hear at once. */
  tick(sim: Replica, playerId: string, input: InputSnapshot): SimEvent[] {
    if (sim.state.players[playerId] === undefined) return [];
    const heard = sim.predict(playerId, input);
    for (const ev of heard) if (!('entity' in ev)) this.felt.push({ key: feltKey(ev), seq: input.seq });
    this.unanswered.push(input);
    if (this.unanswered.length > KEEP) this.unanswered.shift();
    return heard;
  }

  /** Whether our foresight moves this (so it is drawn by our own clock, not the host's updates). */
  ours(e: Entity): boolean {
    return e.id === this.me || foreseen(e, this.craft) || (this.me !== undefined && (e.heldBy === this.me || e.rider === this.me));
  }

  /** Before drawing: everything else where the host had it a moment ago, between its updates. */
  present(state: SimState, now: number): void {
    this.others.present(state, now, CONTENT.rules.coop.behind, (e) => this.ours(e));
  }

  /**
   * The host's events: our own foreseen kinds were already heard (dropped here); others' wait to be drawn
   * (`due`); what concerns us comes at once.
   */
  events(events: readonly SimEvent[], now: number): SimEvent[] {
    const kinds = CONTENT.rules.coop.foresee;
    const at: SimEvent[] = [];
    for (const ev of events) {
      const who = 'entity' in ev ? ev.entity : undefined;
      if (who === this.me && kinds.includes(ev.type)) continue;
      if (who === undefined && 'source' in ev && ev.source === this.me && kinds.includes(ev.type)) {
        // The host's copy of a blow we already felt is dropped; one foresight missed (a dodge, a guard) still shows.
        const key = feltKey(ev);
        const i = this.felt.findIndex((f) => f.key === key);
        if (i >= 0) {
          this.felt.splice(i, 1);
          continue;
        }
      }
      if (who !== undefined && who !== this.me) this.others.later(ev, now, CONTENT.rules.coop.behind);
      else at.push(ev);
    }
    return at;
  }

  /** Others' events whose moment has come. */
  due(now: number): SimEvent[] {
    return this.others.due(now);
  }

  /**
   * A host update, arrived at `now` (ms; tests may leave it to the update's own tick). Returns false when it was
   * older than what we have (the fast road may reorder or lose them).
   */
  adopt(sim: Replica, playerId: string, snap: EntitySnapshot, now = snap.tick * TICK_DT * 1000): boolean {
    if (snap.tick <= sim.state.tick) return false;
    const old = sim.state.entities;
    const myId = snap.players[playerId];
    this.me = myId;
    const mine = myId !== undefined ? snap.entities.find((e) => e.id === myId) : undefined;
    this.craft = craftOf(mine);
    this.others.heard(snap.tick, snap.entities, now);
    // Everything our foresight moves (we, what we hold, crafts and all aboard them), as drawn now.
    const shown = new Map<number, Shown>();
    for (const e of old.values()) {
      if (e.id !== myId && !foreseen(e, this.craft) && !(myId !== undefined && (e.heldBy === myId || e.rider === myId))) continue;
      shown.set(e.id, { x: e.pos.x, y: e.pos.y, z: e.z, angle: e.angle, prev: { ...e.prev }, prevZ: e.prevZ, prevYaw: e.craft?.prevYaw });
    }
    const next = new Map<number, (typeof snap.entities)[number]>();
    for (const e of snap.entities) {
      e.prev = { x: e.pos.x, y: e.pos.y };
      e.prevZ = e.z;
      next.set(e.id, e);
    }
    sim.state.entities = next;
    sim.state.weather = snap.weather;
    sim.state.players = snap.players;
    sim.state.tick = snap.tick;

    const me = myId !== undefined ? next.get(myId) : undefined;
    if (!me?.player) return true;
    const answered = me.player.input.seq;
    this.unanswered = this.unanswered.filter((s) => s.seq > answered);
    this.felt = this.felt.filter((f) => f.seq > answered - FELT_KEEP);
    for (const s of this.unanswered) sim.predict(playerId, s);
    // The host's truth plus our unanswered inputs is where things are now; small differences from what was drawn
    // are eased away over a few updates, each thing by its own difference (a deck and its riders move as one).
    for (const [id, was] of shown) {
      const e = next.get(id);
      if (!e) continue;
      const ex = was.x - e.pos.x;
      const ey = was.y - e.pos.y;
      const ez = was.z - e.z;
      if (Math.hypot(ex, ey) >= EASE_WITHIN || Math.abs(ez) >= EASE_WITHIN) continue;
      e.pos.x += ex * EASE_KEEP;
      e.pos.y += ey * EASE_KEEP;
      e.z += ez * EASE_KEEP;
      e.prev = was.prev;
      e.prevZ = was.prevZ;
      if (e.craft) {
        let ea = was.angle - e.angle;
        ea = Math.atan2(Math.sin(ea), Math.cos(ea));
        e.angle += ea * EASE_KEEP;
        if (was.prevYaw !== undefined) e.craft.prevYaw = was.prevYaw;
      }
    }
    return true;
  }
}
