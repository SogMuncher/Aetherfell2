// The save host's desk for a split party: who runs which realm, their party roads, the shared record, copies, and links it carries
import type { RealmId, SimState } from '../types';
import type { HostDoor, NetSession } from '../net';
import type { Road } from '../net/roads';
import { RealmCopy, openCopy } from '../sim/persistence/realmMirror';
import { SharedDesk, grantIds, recordOf } from '../sim/shared';
import { sendParty } from './carried';
import { type PartyMsg, asBytes, isPartyMessage, realmStation } from './partyMessages';

/** The shared record goes to runners at most this often (ticks) when it changed, and this often anyway (the clock). */
const RECORD_TICKS = 10;
const RECORD_ANYWAY = 100;

/** One realm a friend runs. */
interface Runner {
  realm: RealmId;
  player: string;
  turn: number;
  station: string;
  road: Road | null;
  copy: RealmCopy;
  /** Copy pieces gathering: copy number and the pieces so far. */
  gathering: { n: number; pieces: (Uint8Array | null)[]; got: number } | null;
  /** Journal lines this runner has had from us on its current road. */
  journalSent: number;
  /** Friends whose characters are there. */
  friends: string[];
}

/**
 * Lives beside the save host's own host session. The party's code is the door for everyone: a friend whose character
 * is in a realm another friend runs is sent on there, or carried there through us when they cannot link up. Runners
 * report here on party roads; the master shared record, ids and the clock go back out from here.
 */
export class PartyDesk {
  private readonly runners = new Map<RealmId, Runner>();
  private readonly shared = new SharedDesk();
  /** Friends' roads we carry to runners, by the road's peer. */
  private readonly carried = new Map<string, { road: Road; runner: Runner }>();
  private mark = '';
  private sentAt = -1e9;

  constructor(
    private readonly session: NetSession,
    private readonly state: () => SimState,
  ) {}

  /** What the save host's session needs to know about the party (net.ts HostDoor). */
  door(): HostDoor {
    return {
      door: (friend, cannot) => this.where(friend, cannot),
      party: (road, first) => this.partyRoad(road, first),
      relay: (road, to, hello) => this.carry(road, to, hello),
    };
  }

  /** Who runs a realm now (null: no friend; the save host keeps it). */
  runnerOf(realm: RealmId): { player: string; turn: number; station: string; linked: boolean } | null {
    const r = this.runners.get(realm);
    return r ? { player: r.player, turn: r.turn, station: r.station, linked: r.road !== null } : null;
  }

  /** The save host's copy of a realm a friend runs. */
  copyOf(realm: RealmId): RealmCopy | null {
    return this.runners.get(realm)?.copy ?? null;
  }

  /**
   * From now on `player` runs `realm`, starting from `pack` (realmPack.ts), at a new turn: sent to them on their road as
   * a guest here. Returns the station they will run it at.
   */
  assign(realm: RealmId, player: string, pack: Uint8Array): string | null {
    const code = this.session.status.code;
    if (!code) return null;
    const was = this.runners.get(realm);
    const turn = (was?.turn ?? 0) + 1;
    if (was?.road) {
      sendParty(was.road, { k: 'off', realm, turn: was.turn });
      was.road.close();
    }
    const station = realmStation(code, realm, turn);
    const state = this.state();
    const run: PartyMsg = { k: 'run', realm, turn, station, pack, grant: grantIds(state), record: recordOf(state), weather: state.weather };
    if (!this.session.sendParty(player, run)) return null;
    this.runners.set(realm, { realm, player, turn, station, road: null, copy: new RealmCopy(realm), gathering: null, journalSent: 0, friends: [player] });
    return station;
  }

  /** Where a friend arriving at our door plays (net.ts HostDoor.door). */
  private where(friend: string, cannot: string | undefined): 'in' | { go: string } | { relay: string } {
    for (const r of this.runners.values()) {
      if (!r.friends.includes(friend) || r.player === friend) continue;
      if (cannot === r.station && r.road) return { relay: r.station };
      return { go: r.station };
    }
    return 'in';
  }

  /** A road that opened with party business: a runner's, if it names a realm and turn it runs now. */
  private partyRoad(road: Road, first: unknown): void {
    if (!isPartyMessage(first) || first.k !== 'hello') {
      road.close();
      return;
    }
    const r = this.runners.get(first.realm);
    if (!r || r.turn !== first.turn || r.player !== first.player) {
      sendParty(road, { k: 'off', realm: first.realm, turn: first.turn });
      setTimeout(() => road.close(), 2000);
      return;
    }
    r.road?.close();
    r.road = road;
    r.gathering = null;
    r.journalSent = 0;
    road.on('data', (d) => {
      if (r.road === road) this.hear(r, d);
    });
    const lost = (): void => {
      if (r.road !== road) return;
      r.road = null;
      for (const [id, c] of this.carried) if (c.runner === r) {
        this.carried.delete(id);
        c.road.close();
      }
    };
    road.on('close', lost);
    road.on('error', lost);
    this.sendRecord(r);
  }

  private hear(r: Runner, data: unknown): void {
    const raw = data as { t?: unknown; msg?: unknown };
    if (raw?.t !== 'party' || !isPartyMessage(raw.msg)) return;
    const m = raw.msg;
    if (m.k === 'via') {
      const c = this.carried.get(m.id);
      if (!c || c.runner !== r) return;
      if (m.gone) {
        this.carried.delete(m.id);
        c.road.close();
      } else if (m.data !== undefined && c.road.open) c.road.send(m.data);
      return;
    }
    if (!('realm' in m) || m.realm !== r.realm || m.turn !== r.turn) return;
    if (m.k === 'news') {
      if (this.shared.hear(this.state(), r.station, m.news)) this.sentAt = -1e9;
    } else if (m.k === 'here') r.friends = m.friends;
    else if (m.k === 'low' && r.road) sendParty(r.road, { k: 'grant', grant: grantIds(this.state()) });
    else if (m.k === 'copy') this.piece(r, m);
  }

  /** A piece of a runner's copy; the whole copy, once all are in, is opened off the main thread and kept. */
  private piece(r: Runner, m: Extract<PartyMsg, { k: 'copy' }>): void {
    if (!r.gathering || r.gathering.n !== m.n || r.gathering.pieces.length !== m.of) r.gathering = { n: m.n, pieces: new Array<Uint8Array | null>(m.of).fill(null), got: 0 };
    const g = r.gathering;
    if (g.pieces[m.i] === null) g.got++;
    g.pieces[m.i] = asBytes(m.bytes);
    if (g.got < g.pieces.length) return;
    r.gathering = null;
    const all = new Uint8Array(g.pieces.reduce((n, p) => n + (p?.length ?? 0), 0));
    let at = 0;
    for (const p of g.pieces) {
      if (!p) continue;
      all.set(p, at);
      at += p.length;
    }
    const turn = r.turn;
    openCopy(all, (news) => {
      if (this.runners.get(r.realm) !== r || r.turn !== turn) return;
      const heard = news ? r.copy.hear(news) : 'out of step';
      if (heard === 'out of step' && r.road) sendParty(r.road, { k: 'again' });
    });
  }

  /** A friend's road for a runner they cannot reach: we carry it on the runner's party road. */
  private carry(road: Road, to: string, hello: unknown): void {
    const r = [...this.runners.values()].find((x) => x.station === to);
    const party = r?.road;
    if (!r || !party) {
      road.close();
      return;
    }
    const id = road.peer;
    this.carried.get(id)?.road.close();
    this.carried.set(id, { road, runner: r });
    sendParty(party, { k: 'via', id, open: true, data: hello });
    road.on('data', (d) => {
      if (this.carried.get(id)?.road === road && r.road) sendParty(r.road, { k: 'via', id, data: d });
    });
    road.on('close', () => {
      if (this.carried.get(id)?.road !== road) return;
      this.carried.delete(id);
      if (r.road) sendParty(r.road, { k: 'via', id, gone: true });
    });
  }

  /** Once a tick on the save host, after its own step: the shared record and the clock go out when due. */
  tick(): void {
    if (!this.runners.size) return;
    const state = this.state();
    const mark = recordMark(state);
    const due = state.tick - this.sentAt;
    if (due < RECORD_TICKS || (mark === this.mark && due < RECORD_ANYWAY)) return;
    this.mark = mark;
    this.sentAt = state.tick;
    for (const r of this.runners.values()) this.sendRecord(r);
  }

  private sendRecord(r: Runner): void {
    if (!r.road) return;
    const state = this.state();
    const record = recordOf(state);
    const from = Math.min(r.journalSent, record.journal.length);
    record.journal = record.journal.slice(from);
    r.journalSent = from + record.journal.length;
    sendParty(r.road, { k: 'record', record, journalFrom: from, seen: this.shared.seen(r.station), weather: state.weather });
  }
}

/** A cheap mark of the shared record: it differs whenever anything in it changed. */
function recordMark(state: SimState): string {
  return `${state.journal.length}|${JSON.stringify(state.quests)}|${JSON.stringify(state.factions)}|${state.homes?.length ?? 0}`;
}
