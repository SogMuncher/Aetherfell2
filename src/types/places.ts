// Town records: what each lived-in place of the land remembers (coin, safety, the party's name there, what happened lately, its store)
import type { Vec2 } from './math';
import type { ItemId, RealmId } from './defs/ids';
import type { ItemStack } from './items';

/** Something that happened at or to a place, as its folk remember it (`by`: who did it or whom it befell). */
export interface PlaceEvent {
  what: string;
  day: number;
  by?: string;
}

/**
 * A place's record, kept by the host for places of the land realm only (state.ledger) and never sent to friends:
 * events change it (sim/places), and prices, talk, newcomers and quests read it.
 */
export interface PlaceBook {
  /** Silver in the place's purse. */
  coin: number;
  /** 0 (afraid) .. 1 (at ease): raids and deaths lower it, quiet days bring it back. */
  safety: number;
  /** -1 .. 1: what this place thinks of the party (their deeds here and nearby). */
  standing: number;
  /** Seats emptied by deaths, waiting for newcomers. */
  empty: number[];
  /** What happened lately, newest last (`rules.places.log` at most). */
  log: PlaceEvent[];
  /** Tick of the last upkeep. */
  kept: number;
  /** The place's common store (food, wares, materials), kept up while its folk are about (sim/places/placeGoods.ts). */
  goods?: ItemStack[];
  /** Tick the store was last kept up (yields in, food eaten, racks filled); missing: not started yet. */
  fed?: number;
}

/** Every place's record, by location id. */
export interface Ledger {
  books: Record<number, PlaceBook>;
}

/** A note to a place's record: sim systems queue these (state.queues.places) and the place system applies them. */
export interface PlaceNote {
  place: number;
  /** A row of content/places.ts. */
  what: string;
  by?: string;
  /** A death: the seat it emptied. */
  seat?: number;
  /** Where it happened, and in which realm (a lost person's last known spot). */
  at?: Vec2;
  realm?: RealmId;
  /** Goods brought home to the place's store (a hunt, a trapline, a mine). */
  goods?: ItemStack[];
}

/** What one kind of event does to a place's record (content/places.ts). */
export interface PlaceEventDef {
  safety?: number;
  coin?: number;
  standing?: number;
  /** Share of the purse and the store taken (raids). */
  take?: number;
  /** Share of what the place lacks brought in to its store (traders). */
  bring?: number;
  /** Folk remember it and tell of it: {by} who, {place} the place, {when} how long ago. Left out: not kept in the log. */
  told?: string;
}

/** How the records are kept (rules.places). */
export interface PlaceRules {
  /** Ticks between upkeep of every record. */
  every: number;
  /** Events a place remembers. */
  log: number;
  /** Days an event is still talked about. */
  fresh: number;
  /** Safety regained per game day, and standing drifting back toward 0 per game day. */
  calm: number;
  forget: number;
  /** A new record's purse, in silver per seat of the place (a guess at its folk). */
  purse: number;
  /** Newcomers: a place at least this safe takes in one newcomer to an empty seat with this chance a day. */
  settle: { safety: number; perDay: number };
  /** Metres round a place within which a deed done there counts for it (beyond its radius). */
  reach: number;
  goods: GoodsRules;
}

/** How a place's store is kept and how it moves prices (rules.places.goods). */
export interface GoodsRules {
  /** Food each of its folk eat from the store a day, and the days of it the place likes to keep (its larder). */
  eat: number;
  larder: number;
  /** What a new store's larder starts with, and the share of the folk's wants it starts with besides. */
  food: ItemId;
  start: number;
  /** A store keeps at most `cap` times what is wanted of a thing, or `loose` of a thing nobody wants. */
  cap: number;
  loose: number;
  /** Most days caught up at once when folk come back into sight. */
  most: number;
  /** How much hungrier each of its folk get when the larder runs dry (they go hunting). */
  pang: number;
  /** Prices: ((wanted + 1) / (had + 1)) ^ bite, held within `price`. */
  bite: number;
  price: [number, number];
}

/** A loaded record that looks right enough to use (a bad one is dropped and rebuilt as things happen). */
export function isLedger(v: unknown): v is Ledger {
  if (typeof v !== 'object' || v === null) return false;
  const { books } = v as { books?: unknown };
  if (typeof books !== 'object' || books === null) return false;
  const all = Object.values(books as Record<string, unknown>);
  return all.length <= 100_000 && all.every((b) => typeof b === 'object' && b !== null && typeof (b as PlaceBook).safety === 'number' && Array.isArray((b as PlaceBook).log) && Array.isArray((b as PlaceBook).empty));
}
