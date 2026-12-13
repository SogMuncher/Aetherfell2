// A friend running one realm for a split party: hosts the players there and keeps the party's save host told (shared news, copies)
import type { Command, JournalEntry, RealmId, SimEvent } from '../types';
import { NetSession, type CoopTimes } from '../net';
import { PREFIX } from '../net/peerSetup';
import type { Meeting, Road } from '../net/roads';
import { Simulation } from '../sim';
import { RealmCopyWriter, squeezeCopy } from '../sim/persistence/realmMirror';
import { readRealmPack, stateFromPack } from '../sim/persistence/realmPack';
import { type IdGrant, SharedOutbox, grantLeft, useGrant } from '../sim/shared';
import { CarriedRoad, sendParty } from './carried';
import { type PartyMsg, asBytes, isPartyMessage } from './partyMessages';

/** A copy of the realm goes to the save host this often (ticks) at most, when the last one has gone. */
export const COPY_TICKS = 20;
/**
 * Copies use at most about this much of the line on average (bytes a second): after a big one (a city coming into
 * view) the next waits longer. The copy is only for a lost runner and the save, so it may lag a few seconds.
 */
export const COPY_RATE = 12 * 1024;
/** But never longer than this between copies (ticks): a lost runner costs the party at most a few seconds of its realm. */
export const COPY_MOST = 60;
/** Copies go in pieces of at most this (bytes), one a tick, so play on the same road never waits long behind one. */
export const PIECE = 16 * 1024;
/** Ask for the next id block when this share of ours is left. */
const LOW = 0.25;

export interface RunSetup {
  meeting: Meeting;
  code: string;
  coop: CoopTimes;
  /** Our own lasting co-op id and player id in the realm. */
  myId: string;
  playerId: string;
  /** A friend here asked for a cheat (our settings decide). */
  cheat(c: Extract<Command, { type: 'cheat' }>): void;
}

/** The 'run' message as the save host sent it. */
export type RunOrder = Extract<PartyMsg, { k: 'run' }>;

/**
 * One turn of running one realm. Steps nothing itself: the game steps `sim` and broadcasts by `session` as any host
 * does, then calls `after` with what the step made. From the save host it takes the shared record, the clock's weather
 * and id blocks; to it, it sends this realm's shared news, who is here, and a running copy (realmMirror) in pieces.
 */
export class RealmRun {
  readonly realm: RealmId;
  readonly turn: number;
  readonly sim: Simulation;
  readonly session: NetSession;
  /** The save host said a newer turn runs this realm (step 5 takes it from here). */
  off = false;
  private party: Road | null = null;
  private readonly outbox: SharedOutbox;
  private readonly writer: RealmCopyWriter;
  private grant: IdGrant;
  private asked = false;
  private copyN = 0;
  private pieces: Uint8Array[] = [];
  private piece = 0;
  private squeezing = false;
  /** Moves on whenever copies start again from nothing: a copy squeezed before that is let go. */
  private round = 0;
  private copyAt = 0;
  /** Ticks from one copy to the next (longer after a big one). */
  private copyGap = COPY_TICKS;
  private here = '';
  private readonly carried = new Map<string, CarriedRoad>();
  /** The save host's journal as last sent (records carry only its new lines). */
  private hostJournal: JournalEntry[];

  constructor(order: RunOrder, private readonly setup: RunSetup) {
    const pack = readRealmPack(asBytes(order.pack));
    if (!pack) throw new Error('the realm package would not open');
    this.realm = order.realm;
    this.turn = order.turn;
    this.sim = new Simulation(stateFromPack(pack, (seed, cx, cy, realm) => Simulation.regenChunk(seed, cx, cy, realm), () => Simulation.newVolume()));
    this.grant = order.grant;
    useGrant(this.sim.state, order.grant);
    this.sim.state.weather = order.weather;
    this.outbox = new SharedOutbox(this.sim.state);
    this.hostJournal = order.record.journal;
    this.writer = new RealmCopyWriter(order.realm);
    this.session = new NetSession(setup.meeting);
    this.session.coop = setup.coop;
    this.session.myId = setup.myId;
    const s = this.sim;
    this.session.startHost((c) => s.enqueue(c), () => s.save(), setup.cheat, { code: setup.code, station: order.station });
    this.link();
  }

  /** Our party road to the save host (again after it drops). */
  private link(): void {
    this.session.dial(PREFIX + this.setup.code, (road) => {
      road.on('open', () => {
        this.party = road;
        sendParty(road, { k: 'hello', realm: this.realm, turn: this.turn, player: this.setup.playerId });
        // After a lost road: everything the host may have missed, again.
        if (this.outbox.pending().length) sendParty(road, { k: 'news', realm: this.realm, turn: this.turn, news: [...this.outbox.pending()] });
        this.here = '';
        this.restart();
      });
      road.on('data', (d) => this.hear(d));
      const lost = (): void => {
        if (this.party !== road && this.party !== null) return;
        this.party = null;
        for (const c of this.carried.values()) c.shut();
        this.carried.clear();
        if (!this.off) setTimeout(() => this.link(), 2000);
      };
      road.on('close', lost);
      road.on('error', lost);
    });
  }

  private hear(data: unknown): void {
    const raw = data as { t?: unknown; msg?: unknown };
    if (raw?.t !== 'party' || !isPartyMessage(raw.msg)) return;
    const m = raw.msg;
    const state = this.sim.state;
    if (m.k === 'record') {
      // The host's journal as it stands: the lines we had from it, then the ones it sent now.
      this.hostJournal = [...this.hostJournal.slice(0, m.journalFrom), ...m.record.journal];
      const fresh = this.outbox.rebase(state, { ...m.record, journal: this.hostJournal }, m.seen);
      if (fresh) this.tell({ k: 'news', realm: this.realm, turn: this.turn, news: [fresh] });
      state.weather = m.weather;
    } else if (m.k === 'grant') {
      this.grant = m.grant;
      this.asked = false;
      useGrant(state, m.grant);
    } else if (m.k === 'again') {
      this.restart();
    } else if (m.k === 'off') {
      if (m.realm === this.realm && m.turn === this.turn) this.off = true;
    } else if (m.k === 'via') this.via(m);
  }

  /** A friend's link the save host carries for them. */
  private via(m: Extract<PartyMsg, { k: 'via' }>): void {
    const party = this.party;
    if (!party) return;
    let road = this.carried.get(m.id);
    if (m.open && !road) {
      road = new CarriedRoad(m.id, party);
      this.carried.set(m.id, road);
      const r = road;
      road.on('close', () => {
        if (this.carried.get(m.id) === r) this.carried.delete(m.id);
      });
      this.session.adopt(road);
    }
    if (!road) return;
    if (m.gone) {
      this.carried.delete(m.id);
      road.shut();
    } else if (m.data !== undefined) road.hear(m.data);
  }

  private restart(): void {
    this.round++;
    this.writer.restart();
    this.pieces = [];
    this.piece = 0;
  }

  private tell(m: PartyMsg): void {
    if (this.party) sendParty(this.party, m);
  }

  /** After each step of our realm (with what it made): news, who is here, the copy, ids. */
  after(events: readonly SimEvent[]): void {
    const state = this.sim.state;
    this.writer.heard(state, events);
    if (!this.party?.open) return;
    const fresh = this.outbox.take(state);
    if (fresh) this.tell({ k: 'news', realm: this.realm, turn: this.turn, news: [fresh] });
    const friends = [...new Set([...Object.keys(state.players), ...Object.keys(state.absent)])].sort();
    const here = friends.join(',');
    if (here !== this.here) {
      this.here = here;
      this.tell({ k: 'here', realm: this.realm, turn: this.turn, friends });
    }
    if (!this.asked && grantLeft(state, this.grant) < LOW) {
      this.asked = true;
      this.tell({ k: 'low', realm: this.realm, turn: this.turn });
    }
    this.copy(state.tick);
  }

  /** One piece of the copy a tick; a new copy once the last has gone and `COPY_TICKS` have passed. */
  private copy(tick: number): void {
    const party = this.party;
    if (!party) return;
    if (this.piece < this.pieces.length) {
      if (!party.hasRoom()) return;
      const bytes = this.pieces[this.piece];
      if (bytes) this.tell({ k: 'copy', realm: this.realm, turn: this.turn, n: this.copyN, i: this.piece, of: this.pieces.length, bytes });
      this.piece++;
      return;
    }
    if (this.squeezing || tick - this.copyAt < this.copyGap) return;
    this.copyAt = tick;
    const take = this.writer.take(this.sim.state);
    this.squeezing = true;
    const round = this.round;
    squeezeCopy(take, (bytes) => {
      this.squeezing = false;
      if (round !== this.round) return;
      if (!bytes || this.party !== party) {
        this.restart();
        return;
      }
      this.copyN = take.news.n;
      this.copyGap = Math.min(COPY_MOST, Math.max(COPY_TICKS, Math.ceil((bytes.length / COPY_RATE) * 20)));
      this.pieces = [];
      for (let at = 0; at < bytes.length; at += PIECE) this.pieces.push(bytes.slice(at, at + PIECE));
      this.piece = 0;
    });
  }

  /** Stop running the realm here: let every friend and the save host go. */
  end(): void {
    this.off = true;
    this.party?.close();
    this.party = null;
    this.session.leave();
  }
}
