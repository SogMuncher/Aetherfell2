// One game's side of co-op as the front end uses it: which world we play in, whose player we are, one tick as host or guest
import { applySharedLog } from './net/messages';
import { GuestView } from './net/prediction';
import type { NetSession } from './net';
import { PartyDesk } from './party/partyDesk';
import { isPartyMessage } from './party/partyMessages';
import { RealmRun, type RunOrder } from './party/realmRun';
import { GuestGround, Simulation } from './sim';
import type { Command, InputSnapshot, Making, SimEvent } from './types';

/** What the front end does with what co-op gives it (the checks pass their own). */
export interface CoopHooks {
  /** Another world took this one's place (the host's world arrived): draw that one now. */
  replaced(sim: Simulation): void;
  /** Things happened that this game should show and sound. */
  react(events: SimEvent[]): void;
  /** Host: a friend asked for a cheat (the host's settings decide). */
  guestCheat(c: Extract<Command, { type: 'cheat' }>): void;
  /** Guest: the host's world has arrived and we are in it. */
  joined(): void;
}

/** A guest forgets far-away land this often (ms). */
const TRIM_MS = 5000;

/**
 * The co-op half of main.ts, kept apart so the checks can run whole sessions (a host and friends over roads made in
 * memory) through exactly the code the game runs. Solo and host: the real sim. Guest: a copy of the host's, moved by
 * its updates, with our own movement foreseen on top.
 */
export class CoopPlay {
  localPlayerId = 'local';
  /** Guest: our own foreseen movement over the host's updates. */
  private readonly view = new GuestView();
  /** Guest: ground made ready ahead of us. */
  private readonly ground = new GuestGround();
  /** Guest: when we last forgot far-away land (ms). */
  private trimmedAt = 0;
  /** Save host of a party that may split (src/party): who runs which realm. */
  desk: PartyDesk | null = null;
  /** We run one realm for the party (its save host has the rest). */
  run: RealmRun | null = null;

  constructor(
    public sim: Simulation,
    public net: NetSession,
    private readonly hooks: CoopHooks,
  ) {}

  get guest(): boolean {
    return this.net.status.role === 'guest';
  }

  /** This game holds the whole world and may save it (solo, or the party's save host; not a guest or a realm's runner). */
  get keepsSave(): boolean {
    return !this.guest && this.run === null;
  }

  replace(next: Simulation): void {
    this.sim = next;
    this.hooks.replaced(next);
  }

  /** Play here (solo) or open the gates to friends (host), as `localPlayerId` 'local'. */
  play(name: string, making: Making | undefined, host: boolean): void {
    this.localPlayerId = 'local';
    this.sim.enqueue({ type: 'join', playerId: 'local', name, making });
    if (!host) return;
    this.desk = new PartyDesk(this.net, () => this.sim.state);
    this.net.startHost((c) => this.sim.enqueue(c), () => this.sim.save(), (c) => this.hooks.guestCheat(c), this.desk.door());
  }

  /** Join a friend's world by its code. Nothing changes here until their world arrives. */
  join(code: string, name: string, making?: Making): void {
    // Everything below is for this session only: once we run a realm ourselves, the old link's words are no longer ours.
    const net = this.net;
    const mine = (): boolean => this.net === net;
    net.join(code, name, {
      welcome: (playerId, save) => {
        if (!mine()) return;
        const s = Simulation.fromSave(save);
        if (!s) return;
        this.localPlayerId = playerId;
        this.view.reset();
        this.replace(s);
        this.hooks.joined();
      },
      shared: (log) => {
        if (mine()) applySharedLog(this.sim.state, log);
      },
      snapshot: (snap) => {
        if (mine()) this.view.adopt(this.sim, this.localPlayerId, snap, performance.now());
      },
      party: (msg) => {
        if (mine() && isPartyMessage(msg) && msg.k === 'run') this.runRealm(msg, code);
      },
      events: (events) => {
        if (!mine()) return;
        for (const e of events) {
          if (e.type === 'realmChanged') this.sim.followRealm(e.realm);
          else if (e.type === 'tileChanged') this.sim.tiles.setCell(e.x, e.y, e.cell);
          else if (e.type === 'volumeChanged') this.sim.state.volume.importBrick(e.brick);
        }
        this.hooks.react(this.view.events(events, performance.now()));
      },
    }, making);
  }

  /** The party's save host asked us to run a realm: from now on we host it, and the old link to the save host is let go. */
  private runRealm(order: RunOrder, code: string): void {
    let run: RealmRun;
    try {
      run = new RealmRun(order, { meeting: this.net.meeting, code, coop: this.net.coop, myId: this.net.myId, playerId: this.localPlayerId, cheat: (c) => this.hooks.guestCheat(c) });
    } catch (err) {
      console.warn('could not take on a realm for the party', err);
      return;
    }
    this.net.leave();
    this.net = run.session;
    this.run = run;
    this.view.reset();
    this.replace(run.sim);
  }

  /** One 50 ms tick with this game's keys. Solo/host: run the world and send what happened. Guest: send the keys and move ourselves at once. */
  tick(input: InputSnapshot): void {
    if (this.guest) {
      this.net.sendInput(input);
      this.hooks.react(this.view.tick(this.sim, this.localPlayerId, input));
      this.ground.ready(this.sim, this.localPlayerId);
      return;
    }
    this.sim.enqueue({ type: 'input', playerId: this.localPlayerId, input });
    const events = this.sim.step();
    this.net.broadcast(this.sim.state, events);
    this.desk?.tick();
    this.run?.after(events);
    this.hooks.react(events);
  }

  /** Once a drawn frame (`now`, ms), while playing. Guest: forget far land now and then, place others between updates. */
  frame(now: number): void {
    if (!this.guest) return;
    if (now - this.trimmedAt > TRIM_MS) {
      this.trimmedAt = now;
      const id = this.sim.state.players[this.localPlayerId];
      const self = id !== undefined ? this.sim.state.entities.get(id) : undefined;
      if (self) this.sim.trimAround(self.pos.x, self.pos.y);
    }
    this.view.present(this.sim.state, now);
    this.hooks.react(this.view.due(now));
  }
}
