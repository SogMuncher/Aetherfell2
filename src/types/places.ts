// Town records: what each lived-in place of the land remembers (coin, safety, the party's name there, what happened lately, its store)
import type { Vec2 } from './math';
import type { ItemId, RealmId } from './defs/ids';
import type { ItemStack } from './items';
import type { Bands } from './bands';

/** Something that happened at or to a place, as its folk remember it (`by`: who did it or whom it befell). */
export interface PlaceEvent {
  what: string;
  day: number;
  by?: string;
  /** Raids: who came and how many. Lost: where they were last, and in which realm. */
  foe?: string;
  n?: number;
  at?: Vec2;
  realm?: RealmId;
  /** A quest was made of it (content/eventQuests.ts). */
  asked?: true;
  /** The band (id) it was. */
  band?: number;
  /** The deed heard of (news: the one it was done to), so a place hears of it once. */
  of?: number;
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
  /** The quest its folk have open for travellers (content/eventQuests.ts), one at a time, and the tick it was put. */
  quest?: { id: number; at: number };
  /** Silver owed to its watch, by traveller name, for what they were seen to do here (content/places.ts `wanted`). */
  wanted?: Record<string, number>;
  /** What fire took of its buildings, to mend from its store (sim/places/aftermath.ts): [x, y, z, shape, tile] for each spot, flat. */
  burnt?: number[];
  /** Tick the next burnt spot may be mended. */
  mendAt?: number;
  /** Its dead still to bury, where they fell; `by` is whoever went to see to them. */
  dead?: { name: string; x: number; y: number; z: number; by?: number }[];
  /** Graves laid by the place so far (the next one goes in the row after them). */
  graves?: number;
}

/** Every place's record, by location id. */
export interface Ledger {
  books: Record<number, PlaceBook>;
  /** Raider bands and caravans on the land (sim/places/bands.ts). */
  bands?: Bands;
}

/** A note to a place's record: sim systems queue these (state.queues.places) and the place system applies them. */
export interface PlaceNote {
  place: number;
  /** A row of content/places.ts. */
  what: string;
  by?: string;
  /** A death: the seat it emptied. */
  seat?: number;
  /** The band (id) it came from: a raid by one of them eases its needs and sends it home. */
  band?: number;
  /** Where it happened, and in which realm (a lost person's last known spot). */
  at?: Vec2;
  realm?: RealmId;
  /** Goods brought home to the place's store (a hunt, a trapline, a mine). */
  goods?: ItemStack[];
  /** Raids: who came (a thing id) and how many. */
  foe?: string;
  n?: number;
  /** The law: the fine it adds to what `by` owes here, or silver paid into the purse (a fine paid off). */
  fine?: number;
  pay?: number;
  /** The deed heard of (news), so a place hears of it once. */
  of?: number;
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
  /** The doer owes the watch the note's fine (true), or is quits with it (false). */
  wanted?: boolean;
  /** Its note lays one of the place's dead (by name, `by`) to rest. */
  buries?: true;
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
  /** Event quests: offered for an event at most this many days old; a quest nobody took is dropped this many days after; how near (m) counts as finding a spot. */
  quests: { fresh: number; stale: number; reach: number };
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

/**
 * The law in the land's places (rules.law): what a place's folk see, they judge, and only that place.
 * - `see` metres a townsperson notices a deed in (`dark` times that by night), with a clear line to it;
 * - a theft owes `fine` times what was taken (at least `least` silver), a killing `blood`;
 * - the watch of a place come to whoever owes it within `call` metres, and give them `wait` seconds to pay;
 * - a place whose standing of you is `shun` or worse will not talk to you;
 * - other places hear of a deed by news (a person told it, a caravan bringing it: `carry` deeds at most) and think
 *   less of you by `heard` (theft and killing rows of content/places.ts);
 * - looked at every `every` ticks.
 */
export interface LawRules {
  see: number;
  dark: number;
  fine: number;
  least: number;
  blood: number;
  call: number;
  wait: number;
  shun: number;
  carry: number;
  every: number;
  /** A deed (news) and the row of content/places.ts a place that hears of it gets; a place's row and the deed it is (what a caravan carries off). */
  heard: Record<string, string>;
  deeds: Record<string, string>;
  /** Roles that keep the law (the watch). */
  watch: readonly string[];
}

/**
 * After a raid or a fight (rules.after, sim/places/aftermath.ts, sim/ai/tending.ts): folk within `answer` metres go to put
 * out fires in their place (`douse`: stand within `near`, wet the burning spots within `reach` cells, up to `crew` of
 * them a fire), to see what a death or a crash was (`look`: stand `ticks` there) and to bury their dead (`dig` ticks at
 * a grave by the place: tile `grave` on a tile of `on`, `out` metres past its edge, `row` graves a row `gap` metres
 * apart, `most` dead kept waiting). What fire took of its buildings is mended from its store, `per` spots a game hour by someone working
 * `work` ticks at each, each spot costing one of `cost` (by material; a material not listed is not mended), `most`
 * spots remembered. A look at each place's trouble every `every` ticks: nothing per tick.
 */
export interface AfterRules {
  every: number;
  answer: number;
  douse: { near: number; reach: number; crew: number; soak: number };
  look: { near: number; ticks: number };
  bury: { dig: number; grave: string; out: number; row: number; gap: number; most: number; on: readonly string[] };
  mend: { per: number; work: number; most: number; cost: Record<string, string> };
}

/**
 * A quest a place's folk put to travellers after something befell them, as data (content/eventQuests.ts): made by the
 * town records for its newest fresh event of a kind in `on`, given by the first of its folk whose job is in `givers`.
 * - cull: rout the raiders (their kind and up to `most` of how many came);
 * - fetch: bring `count` of `item` (an item, or a kind of item such as food), which goes into the place's store;
 * - find: reach the spot where a lost one of theirs was last (`at`, their realm).
 * Words take {by} (whom it befell or who did it), {place}, {count}, {plural}, {reward}, {where} (find: how far and which way).
 */
export interface EventQuestDef extends EventQuestWords {
  on: readonly string[];
  kind: 'cull' | 'fetch' | 'find' | 'escort';
  givers: readonly string[];
  item?: string;
  count?: number;
  most?: number;
}

export interface EventQuestWords {
  /** Silver, paid out of the place's purse (less if it holds less). */
  reward: number;
  title: string;
  offer: string;
  ask: string;
  turnIn: string;
  thanks: string;
  /** Find: what the journal says when the spot is reached. */
  found?: string;
}

/** A loaded record that looks right enough to use (a bad one is dropped and rebuilt as things happen). */
export function isLedger(v: unknown): v is Ledger {
  if (typeof v !== 'object' || v === null) return false;
  const { books, bands } = v as { books?: unknown; bands?: { list?: unknown } };
  if (typeof books !== 'object' || books === null) return false;
  if (bands !== undefined && (typeof bands !== 'object' || bands === null || !Array.isArray(bands.list) || bands.list.length > 1000)) return false;
  const all = Object.values(books as Record<string, unknown>);
  return all.length <= 100_000 && all.every((b) => typeof b === 'object' && b !== null && typeof (b as PlaceBook).safety === 'number' && Array.isArray((b as PlaceBook).log) && Array.isArray((b as PlaceBook).empty));
}
