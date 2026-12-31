# Performance recorder (`src/profiler/`)
F8, or Settings > Game > Record performance. Off at every start; off, it costs two empty calls a frame. Stopping saves `aetherfell-performance-<time>.txt`
(under ~8 KB) to the player's downloads. It measures only while the game runs and its tab is seen.
- `probes.ts`: the list of measured methods, by name. They are wrapped on the live objects while recording and put back after, so no game code knows of it.
  Measure another part: add its path. A renamed one shows under `NOT MEASURED` in the report.
- `meter.ts`: stopwatch. A part's time leaves out the parts inside it. The graphics card answers a few frames late; every 16th frame is timed pass by pass.
- `tally.ts`: sums, spreads, places, rows of the timeline, causes of hitches, worst moments (at least 3 s apart). Never raw frames.
- `report.ts`: the text. `profiler.ts`: the switch, what is going on (place, events, windows), the file.

Reading a report: `play.ahead`, `sim.weather`, `sim.world` and thinking run mostly in spare time between frames, so they matter only in the hitches.
Thinking has no name of its own: it is in `play.ahead` or, when no time was left, `sim.step`. "Outside the game" = nothing of ours ran: memory clean-up, driver, another
program. `[... @12345]` in a worst moment is the browser's word for the script that ran, by its letter in that build's code. A browser's clock ticks in 0.1 ms: trust means, not
single small values. Seed and `@x,y` take you there: `SEED=<n> npm run look x.png cheat:toCoords=<x>,<y> shot`.

Take it out: delete `src/profiler/`, `scripts/profilerSmoke.ts` and this file, the `benchmark` setting, and `profiler` in `main.ts`.
