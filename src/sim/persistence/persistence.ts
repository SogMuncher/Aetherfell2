import { strFromU8, strToU8, unzlibSync, zlib, zlibSync } from 'fflate';
import type { Chunk, Entity, Home, JournalEntry, Ledger, Location, Quest, RealmId, RealmWorld, SimState, Groups, Volume, VolumeBrickData, WeatherState, FactionId } from '../../types';
import { emptyQueues, isLedger, isGroups, packKey } from '../../types';
import { CONTENT } from '../../content';
import { keepFolk } from './keepFolk';

/** Version 3: players know runes and carry a prepared spell. Older saves are refused. */
export const SAVE_VERSION = 3;

export interface SavedChunk {
  cx: number;
  cy: number;
  kind: number[];
  wet: number[];
  fire: number[];
  fuel: number[];
  oil: number[];
  soot: number[];
  frost?: number[];
  blood?: number[];
  bloodIce?: number[];
  bared?: number[];
  snow?: number[];
  door: number[];
}

/** A realm the party is not in, as saved: the same pieces as the active world. */
interface SavedRealm {
  chunks: SavedChunk[];
  volume: VolumeBrickData[];
  entities: Entity[];
  burning: number[];
  damp: number[];
  temp: [number, number][];
  later: [number, number][];
  wear: [number, number][];
  regions: number[];
  locations: Location[];
  leftAt: number;
}

interface SaveFile {
  version: number;
  seed: number;
  tick: number;
  rng: number;
  nextEntityId: number;
  entities: Entity[];
  players: Record<string, number>;
  chunks: SavedChunk[];
  burning: number[];
  damp: number[];
  temp: [number, number][];
  later?: [number, number][];
  /** Damage on doors and the like (added after version 3; older saves simply have none). */
  wear?: [number, number][];
  regions: number[];
  locations: Location[];
  weather: WeatherState;
  factions: Record<FactionId, Record<FactionId, number>>;
  journal: JournalEntry[];
  quests: Quest[];
  nextQuestId: number;
  homes?: Home[];
  /** The land realm's travelling groups (older saves start their own). */
  groups?: Groups;
  ledger?: Ledger;
  herds?: Record<string, [number, number]>;
  laid?: Record<string, 1>;
  /** Characters of travellers who were not present (added after version 3; older saves have none). */
  absent?: Record<string, Entity>;
  /** The 3D layer, a brick at a time (added after version 3; older saves have none). */
  volume?: VolumeBrickData[];
  /** Which realm the party is in (added later; older saves are all surface). */
  realm?: RealmId;
  /** The realms the party has left, as they were. */
  stash?: Record<RealmId, SavedRealm>;
  /** The co-op code this world was last hosted by (added later). */
  partyCode?: string;
}

export function packChunks(chunks: ReadonlyMap<number, Chunk>): SavedChunk[] {
  const out: SavedChunk[] = [];
  for (const c of chunks.values()) {
    if (!c.dirty) continue;
    out.push({
      cx: c.cx,
      cy: c.cy,
      kind: Array.from(c.kind),
      wet: Array.from(c.wet),
      fire: Array.from(c.fire),
      fuel: Array.from(c.fuel),
      oil: Array.from(c.oil),
      soot: Array.from(c.soot),
      frost: Array.from(c.frost),
      blood: Array.from(c.blood),
      bloodIce: Array.from(c.bloodIce),
      snow: Array.from(c.snow),
      bared: Array.from(c.bared),
      door: Array.from(c.door),
    });
  }
  return out;
}

export function unpackChunks(list: SavedChunk[], seed: number, realm: RealmId, regen: Regen): Map<number, Chunk> {
  const chunks = new Map<number, Chunk>();
  for (const sc of list) {
    const c = regen(seed, sc.cx, sc.cy, realm);
    c.kind.set(sc.kind);
    c.wet.set(sc.wet);
    c.fire.set(sc.fire);
    c.fuel.set(sc.fuel);
    c.oil.set(sc.oil);
    c.soot.set(sc.soot);
    if (sc.frost) c.frost.set(sc.frost);
    if (sc.blood) c.blood.set(sc.blood);
    if (sc.bloodIce) c.bloodIce.set(sc.bloodIce);
    if (sc.snow) c.snow.set(sc.snow);
    if (sc.bared) c.bared.set(sc.bared);
    c.door.set(sc.door);
    c.dirty = true;
    c.version = 1;
    chunks.set(packKey(sc.cx, sc.cy), c);
  }
  return chunks;
}

export type Regen = (seed: number, cx: number, cy: number, realm: RealmId) => Chunk;

/** Only changed chunks are stored — everything else regrows from the seed. */
export function serialize(state: SimState): Uint8Array {
  return zlibSync(strToU8(saveText(state)), { level: 6 });
}

/** As `serialize`, but squeezed off the main thread (a worker in the browser): most of a save's time is the squeezing,
 * which would otherwise freeze the game for a moment each autosave. The world is read at once; `done` gets null on failure. */
export function serializeSoon(state: SimState, done: (bytes: Uint8Array | null) => void): void {
  const text = strToU8(saveText(state));
  zlib(text, { level: 6 }, (err, out) => done(err ? null : out));
}

/** The save file as text (what `serialize` squeezes). */
function saveText(state: SimState): string {
  const chunks = packChunks(state.chunks);
  const kept = keepFolk(CONTENT, [...state.entities.values(), ...[...state.asleep.values()].flat()], state.locations);
  const stash: Record<RealmId, SavedRealm> = {};
  for (const [id, w] of Object.entries(state.stash)) {
    stash[id] = {
      chunks: packChunks(w.chunks),
      volume: w.volume.allBricks(),
      entities: w.entities.filter((e) => !e.dead),
      burning: w.burning,
      damp: w.damp,
      temp: w.temp,
      later: w.later,
      wear: w.tileWear,
      regions: w.regions,
      locations: w.locations,
      leftAt: w.leftAt,
    };
  }
  const file: SaveFile = {
    version: SAVE_VERSION,
    seed: state.seed,
    tick: state.tick,
    rng: state.rng,
    nextEntityId: state.nextEntityId,
    entities: kept.entities,
    players: state.players,
    chunks,
    burning: [...state.burning],
    damp: [...state.damp],
    temp: [...state.temp],
    later: [...state.later],
    wear: [...state.tileWear],
    regions: [...state.regions],
    locations: kept.locations,
    weather: state.weather,
    factions: state.factions,
    journal: state.journal,
    quests: state.quests,
    homes: state.homes ?? [],
    ...(state.groups ? { groups: state.groups } : {}),
    ...(state.ledger ? { ledger: state.ledger } : {}),
    ...(state.herds ? { herds: state.herds } : {}),
    ...(state.laid ? { laid: state.laid } : {}),
    nextQuestId: state.nextQuestId,
    absent: state.absent,
    volume: state.volume.allBricks(),
    realm: state.realm,
    stash,
    partyCode: state.partyCode,
  };
  return JSON.stringify(file);
}

function isSaveFile(v: unknown): v is SaveFile {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    o.version === SAVE_VERSION &&
    typeof o.seed === 'number' &&
    typeof o.tick === 'number' &&
    Array.isArray(o.entities) &&
    Array.isArray(o.chunks) &&
    typeof o.weather === 'object' &&
    typeof o.players === 'object' &&
    // Read straight into the world, so a save without them would build half a world: refuse it.
    typeof o.rng === 'number' &&
    typeof o.factions === 'object' &&
    o.factions !== null
  );
}

/** Things whose kind has left the game (the old press-E stairs) stay behind with the save. */
const known = (list: Entity[]): Entity[] => list.filter((e) => e.def in CONTENT.things);

/**
 * Rebuilds a state from bytes. `regen` regrows a pristine chunk from the seed so saved
 * values can be laid over it (heights are never stored).
 */
export function deserialize(bytes: Uint8Array, regen: Regen, makeVolume: () => Volume): SimState | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(strFromU8(unzlibSync(bytes)));
  } catch {
    return null;
  }
  if (!isSaveFile(parsed)) return null;
  const f = parsed;
  const realm = typeof f.realm === 'string' ? f.realm : 'overworld';
  const chunks = unpackChunks(f.chunks, f.seed, realm, regen);
  const stash: Record<RealmId, RealmWorld> = {};
  for (const [id, w] of Object.entries(f.stash ?? {})) {
    stash[id] = {
      chunks: unpackChunks(w.chunks, f.seed, id, regen),
      volume: loadVolume(makeVolume(), w.volume),
      entities: known(w.entities),
      burning: w.burning,
      damp: w.damp,
      temp: w.temp,
      later: w.later,
      tileWear: w.wear,
      regions: w.regions,
      locations: w.locations,
      leftAt: w.leftAt,
    };
  }
  return {
    version: f.version,
    seed: f.seed,
    tick: f.tick,
    rng: f.rng,
    nextEntityId: f.nextEntityId,
    entities: new Map(known(f.entities).map((e) => [e.id, e])),
    asleep: new Map(),
    players: f.players,
    chunks,
    realm,
    stash,
    volume: loadVolume(makeVolume(), f.volume),
    tileChanges: new Set(),
    burning: new Set(f.burning),
    damp: new Set(f.damp),
    temp: new Map(Array.isArray(f.temp) ? f.temp : []),
    later: new Map(Array.isArray(f.later) ? f.later : []),
    tileWear: new Map(Array.isArray(f.wear) ? f.wear : []),
    regions: new Set(f.regions),
    locations: f.locations,
    weather: f.weather,
    factions: f.factions,
    journal: f.journal,
    quests: f.quests,
    homes: Array.isArray(f.homes) ? f.homes : [],
    ...(isGroups(f.groups) ? { groups: f.groups } : {}),
    ...(isLedger(f.ledger) ? { ledger: f.ledger } : {}),
    ...(typeof f.herds === 'object' && f.herds !== null ? { herds: f.herds } : {}),
    ...(typeof f.laid === 'object' && f.laid !== null ? { laid: f.laid } : {}),
    nextQuestId: f.nextQuestId,
    absent: typeof f.absent === 'object' && f.absent !== null ? f.absent : {},
    partyCode: typeof f.partyCode === 'string' && /^[A-Z0-9]{6}$/.test(f.partyCode) ? f.partyCode : undefined,
    queues: emptyQueues(),
  };
}

export function loadVolume(v: Volume, bricks: VolumeBrickData[] | undefined): Volume {
  if (Array.isArray(bricks)) for (const b of bricks) v.importBrick(b);
  v.takeDirty();
  return v;
}

/** The browser key of save slot `n` (slot 1 keeps the old key); its backup is the same key with `.backup`. */
export function saveKey(n: number): string {
  return n <= 1 ? 'aetherfell2.save' : `aetherfell2.save.${n}`;
}

export function saveToBrowser(state: SimState, key = saveKey(1)): boolean {
  try {
    return storeSave(serialize(state), key);
  } catch {
    return false;
  }
}

/** Puts a serialized world in a save slot, the save it replaces kept as that slot's backup; false when it cannot (storage full or blocked). */
export function storeSave(bytes: Uint8Array, key = saveKey(1)): boolean {
  try {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const old = localStorage.getItem(key);
    try {
      if (old) localStorage.setItem(`${key}.backup`, old);
    } catch {
      // No room for the backup as well: the new save still goes in.
    }
    const b64 = btoa(bin);
    try {
      localStorage.setItem(key, b64);
    } catch {
      // The older backup is what takes the room: the newest world matters more.
      localStorage.removeItem(`${key}.backup`);
      localStorage.setItem(key, b64);
    }
    return true;
  } catch {
    return false;
  }
}

/** A load gives the world (and `note` when it came from the backup), or the plain sentence to show instead. */
export type LoadResult = { state: SimState; failure: null; note?: string } | { state: null; failure: string };

function readSave(b64: string, regen: Regen, makeVolume: () => Volume): SimState | null {
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return deserialize(bytes, regen, makeVolume);
  } catch {
    return null;
  }
}

export function loadFromBrowser(regen: Regen, makeVolume: () => Volume, key = saveKey(1)): LoadResult {
  try {
    const b64 = localStorage.getItem(key);
    const backup = localStorage.getItem(`${key}.backup`);
    if (!b64 && !backup) return { state: null, failure: 'There is no save to continue from.' };
    const state = b64 ? readSave(b64, regen, makeVolume) : null;
    if (state) return { state, failure: null };
    const older = backup ? readSave(backup, regen, makeVolume) : null;
    if (older) return { state: older, failure: null, note: 'The last save was damaged, so the one before it was opened.' };
  } catch {
    // Storage blocked: as damaged.
  }
  return { state: null, failure: 'That save is damaged or from an older version, so it cannot be opened.' };
}
