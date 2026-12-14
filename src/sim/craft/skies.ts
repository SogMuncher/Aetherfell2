// The sky companies of the land: started once places are known, their needs growing, their voyages going on by the clock far off and for real near a player
import type { Entity, Fleet, SimContext, Skies, Vec2 } from '../../types';
import { ticksPerHour } from '../../content';
import { keepLive, materialize } from './skyLive';
import { arrive, choose, dice, finish, newFleet, setOff, unitAt } from './skyVoyage';

/**
 * Each company is one record (types/fleet.ts). Far from every player it flies a straight leg by the clock: nothing is
 * stepped, nothing built, one roll at each arrival. A player in the land realm coming within `skies.show` of it has its
 * ship and crew built there (sim/craft/skyLive.ts), flown by its helmsman along the same voyage; nobody within
 * `skies.fold`, they are folded back into the record. Out of the land realm, companies far off go on as ever and one
 * that was about waits with its realm.
 */
export function skySystem(ctx: SimContext): void {
  const { state, content } = ctx;
  const R = content.rules.skies;
  const land = content.realms[state.realm]?.ground === 'surface';
  if (land) call(ctx);
  if (state.tick % R.every !== 0) return;
  const skies = (state.skies ??= start(ctx));
  if (!skies) return;
  const players = Object.values(state.players)
    .map((id) => state.entities.get(id))
    .filter((e): e is Entity => !!e && !e.dead);
  const grow = R.every / ticksPerHour(content);
  let live = skies.fleets.filter((f) => f.live !== undefined).length;
  const come: [Fleet, number][] = [];
  for (let i = 0; i < skies.fleets.length; i++) {
    const f = skies.fleets[i] as Fleet;
    if (f.lost) {
      if (state.tick >= f.end) skies.fleets[i] = newFleet(ctx, skies.next++, f.crew, f.home, skies.fleets);
      continue;
    }
    const rates = content.crews[f.crew]?.needs ?? {};
    for (const [k, r] of Object.entries(rates)) f.needs[k] = Math.min(1, (f.needs[k] ?? 0) + r * grow);
    if (f.live !== undefined) {
      // Its ship is about (in this realm, or waiting in the land realm while the party is elsewhere).
      if (land && !keepLive(ctx, f, players)) live--;
      continue;
    }
    if (f.stage === 'out' && state.tick >= f.end) arrive(ctx, f, true);
    else if (f.stage === 'there' && state.tick >= f.end) finish(ctx, f, { ...f.to });
    if (f.lost || !land) continue;
    const at = unitAt(f, state.tick);
    const d = Math.min(...players.map((p) => Math.hypot(p.pos.x - at.x, p.pos.y - at.y)));
    if (d < R.show) come.push([f, d]);
  }
  // The nearest first, while there is room.
  for (const [f] of come.sort((a, b) => a[1] - b[1])) if (live < R.most && materialize(ctx, f)) live++;
}

/** The companies of every crew, once the first places are known: each makes its home by a place of its kinds. */
function start(ctx: SimContext): Skies | undefined {
  const { state, content } = ctx;
  if (content.realms[state.realm]?.ground !== 'surface' || !state.locations.length) return undefined;
  const skies: Skies = { fleets: [], next: 0 };
  for (const [crew, def] of Object.entries(content.crews)) {
    for (let n = 0; n < def.fleets; n++) {
      const id = skies.next++;
      const r = dice(state, { id }, 1);
      const own = state.locations.filter((l) => def.homes.includes(l.kind));
      const l = r.pick(own.length ? own : state.locations);
      // Moored out past its edge.
      const a = r.range(0, Math.PI * 2);
      const home: Vec2 = { x: l.pos.x + Math.cos(a) * (l.radius + 40), y: l.pos.y + Math.sin(a) * (l.radius + 40) };
      skies.fleets.push(newFleet(ctx, id, crew, home, skies.fleets));
    }
  }
  return skies;
}

/** The cheat: a company of the crew asked for sets off from a spot `skies.call` m to the side of whoever called, built at once. */
function call(ctx: SimContext): void {
  const { state, content } = ctx;
  const ask = state.cheats?.callFleet;
  if (!ask) return;
  delete state.cheats?.callFleet;
  const by = state.entities.get(ask.by);
  const skies = (state.skies ??= start(ctx));
  if (!by || !skies || !content.crews[ask.crew]) return;
  let f = skies.fleets.find((o) => o.crew === ask.crew && !o.lost && o.live === undefined);
  if (!f) skies.fleets.push((f = newFleet(ctx, skies.next++, ask.crew, { x: by.pos.x, y: by.pos.y }, skies.fleets)));
  const side = by.angle + Math.PI / 2;
  const at = { x: by.pos.x + Math.cos(side) * content.rules.skies.call, y: by.pos.y + Math.sin(side) * content.rules.skies.call };
  setOff(ctx, f, choose(ctx, f, at), at);
  materialize(ctx, f);
}
