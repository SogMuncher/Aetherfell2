# One authority per realm (src/sim/shared.ts, src/sim/realmPack.ts, src/net/realm*)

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
  carried stays local, `QUEST_PROGRESS`) and the realm itself as a package now and then.
- New things and quests get ids from the runner's grant, so two realms never make the same id.

## Status
- Step 1 (this file, `sim/shared.ts`, `authoritySmoke`): the shared record joins up exactly over a lossy, repeating line;
  ids never collide. Nothing in play uses it yet.
- Next: pack/load one realm exactly; the realm map, turns and friend-to-friend links; split travel; handovers and
  failures; time and bandwidth limits checked in `authoritySmoke`.
