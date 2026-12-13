// One realm as it stands, to hand to the machine that runs it next: everything the save keeps, and what the save lets go
import { strFromU8, strToU8, unzlibSync, zlibSync } from 'fflate';
import type { Chunk, Entity, FactionId, Home, JournalEntry, Location, Quest, RealmId, SimState, Volume, VolumeBrickData, WeatherState, WorldCheats } from '../../types';
import { emptyQueues, unpackKey } from '../../types';
import { type Regen, type SavedChunk, loadVolume, packChunks, unpackChunks } from './persistence';

/**
 * A save is made to be small: townsfolk with nothing lasting are left out, people of far places are woken, untouched
 * ground is regrown later. A realm handed to another machine must run on from the very tick it was frozen, as if it had
 * never moved, so a package keeps all of that too: every thing, the sleeping places as they sleep, which ground is
 * loaded. Other realms are not in it: one realm per package (docs/AUTHORITY.md).
 */
export const PACK_VERSION = 1;

export interface RealmPack {
  pack: number;
  seed: number;
  realm: RealmId;
  tick: number;
  rng: number;
  nextEntityId: number;
  catchUp?: number;
  players: Record<string, number>;
  absent: Record<string, Entity>;
  weather: WeatherState;
  cheats?: WorldCheats;
  factions: Record<FactionId, Record<FactionId, number>>;
  journal: JournalEntry[];
  quests: Quest[];
  nextQuestId: number;
  homes: Home[];
  entities: Entity[];
  asleep: [number, Entity[]][];
  /** Every loaded piece of ground, in the order the world holds them; the untouched ones are regrown from the seed. */
  loaded: number[];
  /** Ground changed since it grew. */
  chunks: SavedChunk[];
  volume: VolumeBrickData[];
  burning: number[];
  damp: number[];
  temp: [number, number][];
  later: [number, number][];
  wear: [number, number][];
  regions: number[];
  locations: Location[];
}

/** The active realm as plain data, sharing nothing with the live state (safe to keep while the realm runs on). */
export function realmPackOf(state: SimState): RealmPack {
  const loaded = [...state.chunks.keys()];
  const pack: RealmPack = {
    pack: PACK_VERSION,
    seed: state.seed,
    realm: state.realm,
    tick: state.tick,
    rng: state.rng,
    nextEntityId: state.nextEntityId,
    players: state.players,
    absent: state.absent,
    weather: state.weather,
    factions: state.factions,
    journal: state.journal,
    quests: state.quests,
    nextQuestId: state.nextQuestId,
    homes: state.homes ?? [],
    entities: [...state.entities.values()],
    asleep: [...state.asleep],
    loaded,
    chunks: packChunks(state.chunks),
    volume: state.volume.allBricks(),
    burning: [...state.burning],
    damp: [...state.damp],
    temp: [...state.temp],
    later: [...state.later],
    wear: [...state.tileWear],
    regions: [...state.regions],
    locations: state.locations,
  };
  if (state.catchUp !== undefined) pack.catchUp = state.catchUp;
  if (state.cheats !== undefined) pack.cheats = state.cheats;
  // One copy through text: nothing in the package is the live world's own object.
  return JSON.parse(JSON.stringify(pack)) as RealmPack;
}

export function packRealm(state: SimState): Uint8Array {
  return zlibSync(strToU8(JSON.stringify(realmPackOf(state))), { level: 6 });
}

export function readRealmPack(bytes: Uint8Array): RealmPack | null {
  let v: unknown;
  try {
    v = JSON.parse(strFromU8(unzlibSync(bytes)));
  } catch {
    return null;
  }
  return isRealmPack(v) ? v : null;
}

function isRealmPack(v: unknown): v is RealmPack {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    o['pack'] === PACK_VERSION &&
    typeof o['seed'] === 'number' &&
    typeof o['realm'] === 'string' &&
    typeof o['tick'] === 'number' &&
    typeof o['rng'] === 'number' &&
    typeof o['players'] === 'object' &&
    o['players'] !== null &&
    typeof o['factions'] === 'object' &&
    o['factions'] !== null &&
    ['entities', 'asleep', 'loaded', 'chunks', 'volume', 'burning', 'damp', 'temp', 'later', 'wear', 'regions', 'locations', 'journal', 'quests', 'homes'].every((k) => Array.isArray(o[k]))
  );
}

/** A world with the packed realm active and no other: what the machine that runs it next starts from. */
export function stateFromPack(p: RealmPack, regen: Regen, makeVolume: () => Volume): SimState {
  const changed = unpackChunks(p.chunks, p.seed, p.realm, regen);
  const chunks = new Map<number, Chunk>();
  for (const k of p.loaded) {
    const { x, y } = unpackKey(k);
    chunks.set(k, changed.get(k) ?? regen(p.seed, x, y, p.realm));
  }
  // Changed ground always comes back, listed or not (an older package, or one cut short).
  for (const [k, c] of changed) if (!chunks.has(k)) chunks.set(k, c);
  const state: SimState = {
    version: 3,
    seed: p.seed,
    tick: p.tick,
    rng: p.rng,
    nextEntityId: p.nextEntityId,
    entities: new Map(p.entities.map((e) => [e.id, e])),
    asleep: new Map(p.asleep),
    players: p.players,
    chunks,
    realm: p.realm,
    stash: {},
    volume: loadVolume(makeVolume(), p.volume),
    tileChanges: new Set(),
    burning: new Set(p.burning),
    damp: new Set(p.damp),
    temp: new Map(p.temp),
    later: new Map(p.later),
    tileWear: new Map(p.wear),
    regions: new Set(p.regions),
    locations: p.locations,
    weather: p.weather,
    factions: p.factions,
    journal: p.journal,
    quests: p.quests,
    nextQuestId: p.nextQuestId,
    absent: p.absent,
    homes: p.homes,
    queues: emptyQueues(),
  };
  if (p.catchUp !== undefined) state.catchUp = p.catchUp;
  if (p.cheats !== undefined) state.cheats = p.cheats;
  return state;
}
