// Co-op transport over PeerJS: the host's gates and friends, two roads per friend (a guest's link: guest.ts)
import type { CheatValue, Command, HostMessage, InputSnapshot, Making, NetStatus, SimEvent, SimState } from '../types';
import { SharedLogTracker, cleanCheatValue, cleanFriendId, cleanInput, isGuestMessage, packFast, unpackFast } from './messages';
import { FriendFeed, ThingBook } from './feed';
import { BUILD, buildProblem } from './build';
import { PREFIX, makeCode, netProblem } from './peerSetup';
import { type Meeting, type Road, type Station, peerMeeting } from './roads';
import type { Vec2 } from '../types';
import { GuestLink, PING_MS, type CoopTimes, type GuestHandlers } from './guest';

export type { CoopTimes, GuestHandlers } from './guest';

const SNAP_EVERY = 2;

interface Guest {
  /** Both roads to this friend (roads.ts): the sure one for joining, presses, events, the shared record; the fast one for movement and updates. */
  road: Road;
  playerId: string;
  heard: number;
  /** What this friend has been sent and has said it has (each update carries only what changed since). */
  feed: FriendFeed;
}

/**
 * Peer-to-peer co-op. The host runs the one true simulation; guests send their input each tick and
 * receive a compressed copy of the world on joining, then a stream of entity snapshots and events.
 * Each friend has two roads on one link: a sure one and a fast one (see Guest). Solo play never touches the network.
 */
export class NetSession {
  status: NetStatus = { role: 'solo', code: null, peers: 0, message: '' };
  private peer: Station | null = null;
  /** Host: friends by connection id. */
  private guests = new Map<string, Guest>();
  private tickCount = 0;
  private shared = new SharedLogTracker();
  /** Host: everything any friend may be sent, recorded once per update for all of them. */
  private book = new ThingBook();
  /** Host: tile changes gathered between snapshots; only the latest state of each tile is sent. */
  private tiles = new Map<string, SimEvent>();
  private enqueueLeave: (playerId: string) => void = () => {};
  coop: CoopTimes = { timeout: 20, loadGrace: 60, joinWait: 30, retries: 8 };
  /** Guest: the link to our host. */
  private readonly guest: GuestLink;

  /** `meeting`: how stations and roads are made (PeerJS in the game, in memory in the checks). */
  constructor(private readonly meeting: Meeting = peerMeeting) {
    this.guest = new GuestLink(this, meeting);
  }

  /**
   * Become a host. Joining friends turn into commands for the sim via `enqueue`. A friend's cheat
   * request goes to `cheat`, which decides (host settings) whether to enqueue it.
   */
  startHost(enqueue: (c: Command) => void, makeSave: () => Uint8Array, cheat: (c: Extract<Command, { type: 'cheat' }>) => void = () => {}): void {
    const code = makeCode();
    this.status = { role: 'host', code, peers: 0, message: 'opening the gates…' };
    const peer = this.meeting(PREFIX + code);
    this.peer = peer;
    this.enqueueLeave = (id) => enqueue({ type: 'leave', playerId: id });
    peer.on('open', () => {
      this.status.message = 'share the code with friends';
    });
    peer.on('error', (type) => {
      this.status.message = netProblem(type);
    });
    // Losing the meeting server (a network blip, or a background tab missing heartbeats) keeps friends already
    // here, but new ones could no longer find us: keep reconnecting.
    peer.on('disconnected', () => {
      this.status.message = 'lost the meeting server, reconnecting…';
      setTimeout(() => {
        if (this.peer === peer && !peer.destroyed && peer.disconnected) peer.reconnect();
      }, 3000);
    });
    peer.on('connection', (conn) => {
      const hear = (data: unknown): void => {
        const raw = data instanceof Uint8Array || data instanceof ArrayBuffer ? unpackFast(data) : data;
        if (!isGuestMessage(raw)) return;
        const g = this.guests.get(conn.peer);
        if (g) g.heard = performance.now();
        if (g && raw.t !== 'hello' && raw.t !== 'cheat' && raw.ack !== undefined) g.feed.ack(raw.ack);
        if (raw.t === 'ping') return;
        if (raw.t === 'hello') {
          if (g) return;
          // Another build would drift out of step: say so at the door (then let go once the word has gone out).
          if (buildProblem(BUILD, raw.build)) {
            const no: HostMessage = { t: 'refuse', build: BUILD };
            conn.send(no);
            setTimeout(() => conn.close(), 2000);
            return;
          }
          // A friend's lasting id, unless someone connected already uses it (then this connection's own id).
          const wanted = cleanFriendId(raw.id);
          // The same friend rejoining before its old link was let go: that old link has stopped pinging, so drop it
          // now rather than giving the friend a second character. (Two live tabs of one browser both ping, so stay apart.)
          for (const [k, o] of this.guests) if (o.playerId === wanted && performance.now() - o.heard > PING_MS * 2) this.drop(k, o);
          const taken = [...this.guests.values()].some((o) => o.playerId === wanted);
          const playerId = wanted && !taken ? wanted : conn.peer;
          this.guests.set(conn.peer, { road: conn, playerId, heard: performance.now() + this.coop.loadGrace * 1000, feed: new FriendFeed() });
          this.status.peers = this.guests.size;
          enqueue({ type: 'join', playerId, name: raw.name.slice(0, 16) || 'Friend', making: raw.making });
          // Save is taken after the join command is queued; the guest's player appears in the next snapshot.
          const msg: HostMessage = { t: 'welcome', playerId, save: makeSave(), build: BUILD };
          conn.send(msg);
          return;
        }
        if (!g) return;
        if (raw.t === 'cheat') cheat({ type: 'cheat', playerId: g.playerId, cheat: raw.cheat, value: cleanCheatValue(raw.value) ?? null });
        // Inputs the friend sent before (again, in case the fast road lost them): the queue plays each number once.
        else for (const i of [...(raw.earlier ?? []), raw.input]) enqueue({ type: 'input', playerId: g.playerId, input: cleanInput(i) });
      };
      conn.on('data', hear);
      const gone = (): void => {
        const g = this.guests.get(conn.peer);
        if (!g || g.road !== conn) return;
        this.drop(conn.peer, g);
      };
      conn.on('close', gone);
      conn.on('error', gone);
    });
  }

  private drop(key: string, g: Guest): void {
    this.guests.delete(key);
    this.status.peers = this.guests.size;
    g.road.close();
    this.enqueueLeave(g.playerId);
  }

  /** Host: let go of friends we have not heard from in a while (their connection died without a word). */
  private dropSilent(): void {
    const now = performance.now();
    for (const [key, g] of this.guests) if (now - g.heard > this.coop.timeout * 1000) this.drop(key, g);
  }

  /** Host: after each tick, send what happened. */
  broadcast(state: SimState, events: SimEvent[]): void {
    if (this.status.role !== 'host' || this.guests.size === 0) {
      this.tiles.clear();
      return;
    }
    this.tickCount++;
    if (this.tickCount % 20 === 0) this.dropSilent();
    // Tile changes (a big fire makes hundreds) wait for the next snapshot and are sent once per tile.
    const now: SimEvent[] = [];
    for (const e of events) {
      if (e.type === 'tileChanged') this.tiles.set(`${e.x},${e.y}`, e);
      else if (e.type === 'volumeChanged') this.tiles.set(`b${e.brick.bx},${e.brick.by},${e.brick.bz}`, e);
      else now.push(e);
    }
    const snapTick = this.tickCount % SNAP_EVERY === 0;
    if (snapTick && this.tiles.size) {
      now.push(...this.tiles.values());
      this.tiles.clear();
    }
    if (now.length) {
      // Packed once for everyone (a big fire's tile changes shrink several times over).
      const msg = packFast({ t: 'events', events: now });
      for (const g of this.guests.values()) if (g.road.open) g.road.send(msg);
    }
    if (!snapTick) return;
    const centers: Vec2[] = [];
    for (const g of this.guests.values()) {
      const id = state.players[g.playerId];
      const e = id !== undefined ? state.entities.get(id) : undefined;
      if (e) centers.push(e.pos);
    }
    this.book.refresh(state, centers);
    // A friend whose line is still busy with the last one skips this one: the next carries its changes too.
    for (const g of this.guests.values()) {
      const room = { fast: g.road.fastReady, sure: g.road.hasRoom() };
      const up = g.feed.next(this.book, state, g.playerId, room);
      if (!up) continue;
      if (!up.sure && g.road.sendFast(up.bytes)) continue;
      if (!g.road.open) continue;
      g.road.send(up.bytes);
      g.feed.wentSure(up.tick);
    }
    const log = this.shared.next(state);
    if (log) {
      const m = packFast({ t: 'shared', log });
      for (const g of this.guests.values()) if (g.road.open) g.road.send(m);
    }
  }

  /** Stop playing together: a guest lets go of its host, a host closes its gates and lets every friend go. */
  leave(): void {
    this.guest.end();
    for (const g of this.guests.values()) g.road.close();
    this.guests.clear();
    this.peer?.destroy();
    this.peer = null;
    this.status = { role: 'solo', code: null, peers: 0, message: '' };
  }

  /** Become a guest of a friend's world. The menu stays up until their world arrives; `status` says how it goes. */
  join(code: string, name: string, h: GuestHandlers, making?: Making): void {
    this.guest.join(code, name, h, making);
  }

  get localPeerId(): string | null {
    return this.peer?.id ?? this.guest.peerId;
  }

  /** Guest: ask the host to run a debug cheat for us. */
  sendCheat(cheat: string, value: CheatValue): boolean {
    return this.guest.sendCheat(cheat, value);
  }

  /** Guest: send this tick's keys to the host. */
  sendInput(input: InputSnapshot): void {
    this.guest.sendInput(input);
  }
}
