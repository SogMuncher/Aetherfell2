# One authority per realm (src/sim/shared.ts, src/sim/persistence/realmPack.ts, realmMirror.ts, src/net/realm*)

**Purpose:** a party split between realms (some on the surface, some below) keeps playing everywhere. Each realm with a
player in it is run by one player in it (its **runner**), with the same host code a single host uses today; the **save
host** keeps the save, the shared record, the clock and the map of who runs what.
**Never:** run one realm on two machines (every realm message carries its **turn** number; the save host alone moves it);
let a realm's own rules know where they run (a realm is a world; who runs it is net's business).

## Who owns what
- Save host: the save; the shared record (`SharedRecord`: journal, quests, faction feelings, homes); the clock and
  weather; id blocks (`grantIds`); the realm map (runner + turn per realm). It also runs the realm it stands in.
- Runner: one realm's whole world (ground, cells, things, places, its players), stepping it as a host and feeding its
  players by the per-friend delta updates. It sends the save host the shared record's changes as numbered news
  (`SharedOutbox` → `SharedDesk`: merged once, in order; feelings and kills add up, a found place counts once, what is
  carried stays local, `QUEST_PROGRESS`) and a running copy of the realm now and then.
- New things and quests get ids from the runner's grant, so two realms never make the same id.

## Packing a realm, and the save host's copy
- `packRealm` / `stateFromPack` (`persistence/realmPack.ts`): one realm exactly as it stands, for the next runner at a
  handover. Unlike a save it keeps every thing (no townsfolk let go), the sleeping places as they sleep, which ground is
  loaded and in what order; other realms are not in it. Unpacking regrows untouched ground from the seed (`regen`; a
  runner that already holds the ground can pass one that copies its own).
- `RealmCopyWriter` → `RealmCopy` (`persistence/realmMirror.ts`): the runner sends the save host what changed since the
  last copy: things whose text changed (an awake thing's `age` is sent as at tick 0, so resting things do not count as
  changed), ground and bricks whose change counters moved (bricks the step already wrote for friends are reused,
  `heard`), and the small lists whole when they changed. Copies build on each other in order; a copy out of step is
  answered by asking for a whole one (`restart`). `RealmCopy.pack` gives the very package the runner would have made at
  that tick, with the shared record as the save host holds it: for a new runner when one is lost, and for the save.
- Costs (slow machine, megacity walked through, 4,500-4,900 things): `take` 8-20 ms on the runner's main thread;
  squeezing off it (`squeezeCopy`); 130-230 KB a copy while new city keeps coming into view; the save host reads one
  in 6-12 ms after unsqueezing off its main thread (`openCopy`). A village realm: 3 ms and 15 KB.

## Status
- Step 1 (this file, `sim/shared.ts`, `authoritySmoke`): the shared record joins up exactly over a lossy, repeating line;
  ids never collide. Nothing in play uses it yet.
- Step 2 (`realmPackSmoke`): a packed realm comes back exactly and runs on; the save host's copy matches the realm at
  every copy, mends itself after a lost one, and a realm restarted from it runs. Nothing in play uses it yet.
- Step 3a (`sessionSmoke`): hosts and guests use links through one small interface (`net/roads.ts`), so whole sessions run in
  memory in the checks through the game's own co-op code (`mainCoop.ts`). Play is unchanged.
- Next: the realm map, turns and friend-to-friend links; split travel; handovers and failures; time and bandwidth
  limits checked in `authoritySmoke`.
