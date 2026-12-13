// What a split party's games tell each other: the save host and each realm's runner (who runs what, the shared record, copies, carried links)
import type { RealmId, WeatherState } from '../types';
import { PREFIX } from '../net/peerSetup';
import type { IdGrant, SharedNews, SharedRecord } from '../sim/shared';

/**
 * Party business, always inside a `{ t: 'party', msg }` on a road (net/net.ts hands such roads to the party layer).
 * `realm` + `turn` name one runner's time running one realm: the save host alone moves a realm's turn on, and anything
 * that carries an old turn is from a runner that no longer runs it.
 */
export type PartyMsg =
  /** Runner → save host, the first message on its party road. */
  | { k: 'hello'; realm: RealmId; turn: number; player: string }
  /** Runner → save host: its shared news not yet answered, oldest first. */
  | { k: 'news'; realm: RealmId; turn: number; news: SharedNews[] }
  /** Runner → save host: piece `i` of `of` of its squeezed copy number `n` (realmMirror). */
  | { k: 'copy'; realm: RealmId; turn: number; n: number; i: number; of: number; bytes: Uint8Array }
  /** Runner → save host: the lasting ids of the friends whose characters are in its realm (playing or away). */
  | { k: 'here'; realm: RealmId; turn: number; friends: string[] }
  /** Runner → save host: its id grant is running low. */
  | { k: 'low'; realm: RealmId; turn: number }
  /**
   * Save host → runner: the master shared record with the newest of its news merged (`seen`), and the clock's weather.
   * The journal only from line `journalFrom` on (the runner has the lines before from earlier records).
   */
  | { k: 'record'; record: SharedRecord; journalFrom: number; seen: number; weather: WeatherState }
  /** Save host → runner: the next ids to give out. */
  | { k: 'grant'; grant: IdGrant }
  /** Save host → runner: a copy went missing, start the next one from nothing. */
  | { k: 'again' }
  /** Save host → a runner whose turn has passed: it no longer runs that realm. */
  | { k: 'off'; realm: RealmId; turn: number }
  /** Save host → a friend (on its road as a guest): run this realm from now on, at `station`. */
  | { k: 'run'; realm: RealmId; turn: number; station: string; pack: Uint8Array; grant: IdGrant; record: SharedRecord; weather: WeatherState }
  /** Both ways on a party road: a friend's link the save host carries (`id` names it; `open` = their hello, `gone` = closed). */
  | { k: 'via'; id: string; data?: unknown; open?: boolean; gone?: boolean };

/** A realm runner's id on the meeting server for one turn. */
export function realmStation(code: string, realm: RealmId, turn: number): string {
  return `${PREFIX}${code}-${realm}-${turn}`;
}

const int = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const str = (v: unknown, max = 64): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const bytes = (v: unknown): boolean => v instanceof Uint8Array || v instanceof ArrayBuffer;
const record = (v: unknown): boolean => obj(v) && Array.isArray(v.journal) && Array.isArray(v.quests) && obj(v.factions) && Array.isArray(v.homes);
const grant = (v: unknown): boolean => obj(v) && Array.isArray(v.things) && Array.isArray(v.quests) && [...v.things, ...v.quests].length === 4 && [...v.things, ...v.quests].every(int);
const news = (v: unknown): boolean => obj(v) && int(v.n) && Array.isArray(v.journal);

/** Whether a message from another game of the party has the shape its kind needs (anything else is let go). */
export function isPartyMessage(v: unknown): v is PartyMsg {
  if (!obj(v)) return false;
  const realmed = str(v.realm) && int(v.turn);
  switch (v.k) {
    case 'hello':
      return realmed && str(v.player);
    case 'news':
      return realmed && Array.isArray(v.news) && v.news.length <= 1000 && v.news.every(news);
    case 'copy':
      return realmed && int(v.n) && int(v.i) && int(v.of) && v.i < v.of && v.of <= 4096 && bytes(v.bytes);
    case 'here':
      return realmed && Array.isArray(v.friends) && v.friends.length <= 64 && v.friends.every((f) => str(f));
    case 'low':
      return realmed;
    case 'record':
      return record(v.record) && int(v.journalFrom) && int(v.seen) && obj(v.weather);
    case 'grant':
      return grant(v.grant);
    case 'again':
      return true;
    case 'off':
      return realmed;
    case 'run':
      return realmed && str(v.station, 128) && bytes(v.pack) && grant(v.grant) && record(v.record) && obj(v.weather);
    case 'via':
      return str(v.id, 128);
    default:
      return false;
  }
}

/** Bytes as they arrived (a road may hand an ArrayBuffer). */
export function asBytes(v: Uint8Array | ArrayBuffer): Uint8Array {
  return v instanceof Uint8Array ? v : new Uint8Array(v);
}
