// TRAVELLERS YOU MEET: a troupe's show draws the town to the square (the music turns to it, the crowd is its take), pilgrims run the risk of what keeps a ruin, and patrols keep raids off the places they ward and hunt bands near home.
import { check, failures, find, run, visit, world } from './siteKit';
import { CONTENT } from '../src/content';
import { lookAtGroups } from '../src/sim/groupSystem';
import { GROUP_WAYS } from '../src/sim/simLoop';
import { arrive, finish } from '../src/sim/groupClock';
import { choose } from '../src/sim/groupChoice';
import { foesAt, warded } from '../src/sim/groupMarks';
import { bookFor } from '../src/sim/places/placeSystem';
import { creaturesProbe } from '../src/audio/music/signalProbes';
import { clearSpot } from '../src/sim/craft/skyLive';
import { thingDef } from '../src/content';
import type { CraftDef, Entity, Group, SimContext } from '../src/types';

const { sim, me } = world(4242);
const ctx = (sim as unknown as { ctx: SimContext }).ctx;
const v = find(sim, 'village');
if (v) visit(sim, me, v);
const l = v ? sim.state.locations.find((x) => x.name === v.name) : undefined;
for (let t = 0; t < 20 * 60 && l && !l.populated; t++) run(sim, 1);
check('a village', !!l?.populated);
lookAtGroups(ctx, GROUP_WAYS);
const list = sim.state.groups?.list ?? [];
const look = (): void => run(sim, CONTENT.rules.groups.every + 1);
const things = (b: Group): Entity[] => (b.live ?? []).map((id) => sim.state.entities.get(id)).filter((e): e is Entity => !!e && !e.dead);
const troupe = list.find((b) => b.kind === 'troupe');
const patrol = list.find((b) => b.kind === 'patrol');
const pilgrims = list.find((b) => b.kind === 'pilgrims');
const raiders = list.find((b) => b.kind === 'raiders');
if (l) for (const b of list) b.home = b.from = b.to = { x: l.pos.x + 9000, y: l.pos.y };
const book = l ? bookFor(ctx, (sim.state.ledger ??= { books: {} }), l) : undefined;

if (troupe && l && v && book) {
  // Midday, a calm town: the troupe stands in the square to play.
  sim.state.weather.time = 0.5;
  book.safety = 1;
  const sq = { x: v.cx + 0.5, y: v.cy + 2.5 };
  Object.assign(troupe, { from: sq, to: sq, stage: 'there', journey: 'perform', target: l.id, start: sim.state.tick, end: sim.state.tick + 20 * 600 });
  troupe.needs['coin'] = 1;
  me.pos = { x: sq.x + 12, y: sq.y };
  me.z = me.prevZ = sim.tiles.ground(me.pos.x, me.pos.y);
  for (let i = 0; i < 4; i++) look();
  const players = things(troupe);
  check('the players play (perform)', players.length > 0 && players.every((e) => e.ai?.tend?.job === 'perform'));
  for (let i = 0; i < 30; i++) look();
  const mid = { x: players.reduce((n, e) => n + e.pos.x, 0) / players.length, y: players.reduce((n, e) => n + e.pos.y, 0) / players.length };
  const crowd = [...sim.state.entities.values()].filter((e) => e.ai?.tend?.job === 'watch');
  const ring = crowd.filter((e) => Math.hypot(e.pos.x - mid.x, e.pos.y - mid.y) < CONTENT.rules.groups.show.ring[1] + 2);
  check('townsfolk come and stand round to watch', ring.length >= 2, `${ring.length} of ${crowd.length} watching`);
  const o = { revelry: 0, danger: 0, threat: 0, company: 0, settlement: 0 } as Parameters<typeof creaturesProbe>[1];
  creaturesProbe({ state: sim.state, me } as Parameters<typeof creaturesProbe>[0], o);
  check('the music hears the show', o.revelry > 0.5, `${o.revelry}`);
  troupe.end = sim.state.tick;
  look();
  run(sim, 2);
  const note = book.log.find((e) => e.what === 'show');
  check('the show goes on the town record (folk talk of it)', !!note);
  check('a good crowd eases their want of coin', (troupe.needs['coin'] ?? 1) < 0.9, `${troupe.needs['coin']}`);
  for (const e of sim.state.entities.values()) if (e.ai?.tend?.job === 'watch') delete e.ai.tend;
  // An afraid town (raided lately) stays indoors.
  book.safety = 0.1;
  Object.assign(troupe, { stage: 'there', journey: 'perform', target: l.id, start: sim.state.tick, end: sim.state.tick + 20 * 600, crowd: 0 });
  for (let i = 0; i < 6; i++) look();
  check('afraid folk do not come out to watch', ![...sim.state.entities.values()].some((e) => e.ai?.tend?.job === 'watch'));
  book.safety = 1;
  troupe.home = troupe.from = troupe.to = { x: l.pos.x + 9000, y: l.pos.y };
  me.pos = { x: l.pos.x, y: l.pos.y - 900 };
  look();
}

if (patrol && raiders && l) {
  // A patrol bound for the village wards it: raiders looking to plunder pass it over, and none falls on it.
  Object.assign(patrol, { from: l.pos, to: { ...l.pos }, stage: 'there', journey: 'patrol', target: l.id, start: sim.state.tick, end: sim.state.tick + 20 * 3600 });
  check('a patrol there wards the village', warded(sim.state, CONTENT, l.pos));
  raiders.needs['coin'] = raiders.needs['food'] = 1;
  // A free band choosing, and no other band already bound here (a place one band is bound for is left to it).
  for (const o of sim.state.groups?.list ?? []) if (o.target === l.id && o.journey === 'plunder') delete o.target;
  const near = { x: l.pos.x + 400, y: l.pos.y };
  let picked = 0;
  for (let i = 0; i < 20; i++) if (choose(ctx, { ...raiders, id: raiders.id + i * 97 }, near).target === l.id) picked++;
  check('raiders pass a warded village over', picked === 0);
  patrol.journey = 'halt';
  let free = 0;
  for (let i = 0; i < 20; i++) if (choose(ctx, { ...raiders, id: raiders.id + i * 97 }, near).target === l.id) free++;
  check('without the patrol it is a mark again', free > 0, `${free}/20`);
  // A band camped near the patrol's home: it goes after it.
  const home = { x: l.pos.x - 500, y: l.pos.y };
  Object.assign(raiders, { home: { x: home.x + 300, y: home.y }, from: { x: home.x + 300, y: home.y }, to: { x: home.x + 300, y: home.y }, stage: 'there', journey: 'lurk', lost: false });
  Object.assign(patrol, { home, from: home, to: home });
  patrol.needs['duty'] = 1;
  const leg = choose(ctx, patrol, home);
  check('a band near home: the patrol hunts it', leg.id === 'hunt' && leg.target === raiders.id, leg.id);
  for (const o of list) if (o.kind === 'raiders') o.to = o.from = o.home = { x: home.x + 5000, y: home.y };
  check('no band near: it walks its rounds instead', choose(ctx, patrol, home).id !== 'hunt');
}

const r = find(sim, 'ruin');
if (pilgrims && r) {
  visit(sim, me, r);
  const rl = sim.state.locations.find((x) => x.name === r.name);
  for (let t = 0; t < 20 * 60 && rl && !rl.populated; t++) run(sim, 1);
  const foes = rl ? foesAt(sim.state, CONTENT, rl) : 0;
  check('a ruin is kept by foes', foes > 0, `${foes}`);
  me.pos = { x: r.cx + 3000, y: r.cy };
  const tries = (n: number): number => {
    let lost = 0;
    for (let i = 0; i < 60 && rl; i++) {
      const g: Group = { ...pilgrims, id: 5000 + i * 31 + n * 7, lost: false, size: 5, journey: 'pilgrimage', target: rl.id, stage: 'out', to: { ...rl.pos }, end: sim.state.tick + i };
      arrive(ctx, g, true, []);
      if (g.lost || (g.size ?? 5) < 5) lost++;
    }
    return lost;
  };
  const kept = tries(1);
  for (const e of sim.state.entities.values()) if (e.site === rl?.id && e.actor && !e.npc) e.dead = true;
  for (const list of sim.state.asleep.values()) for (const e of list) if (e.site === rl?.id && e.actor && !e.npc) e.dead = true;
  const cleared = rl ? foesAt(sim.state, CONTENT, rl) : 1;
  const safe = tries(2);
  check('cleared of its foes the ruin is safe for pilgrims', cleared === 0 && safe === 0 && kept > 0, `kept ${kept}/60, cleared ${safe}/60`);
  const g: Group = { ...pilgrims, lost: false, journey: 'pilgrimage', stage: 'there', target: rl?.id };
  finish(ctx, g, g.to);
  run(sim, 2);
  check('back safe, their home town hears of it', Object.values(sim.state.ledger?.books ?? {}).some((b) => b.log.some((e) => e.what === 'pilgrimsBack' && e.by === pilgrims.name)));
}
const sky = list.find((b) => b.kind === 'skyRaiders');
if (sky && l && v) {
  // Sky raiders set down beside the village: their hands ashore fall on it, not just stand about.
  const open = { x: v.cx + v.radius + 30, y: v.cy };
  const spot = clearSpot(ctx, thingDef(CONTENT, CONTENT.groups.skyRaiders?.ship?.thing ?? '').craft as CraftDef, open, 0);
  me.pos = { x: spot.x, y: spot.y - 40 };
  me.z = me.prevZ = sim.tiles.ground(me.pos.x, me.pos.y);
  Object.assign(sky, { stage: 'there', journey: 'skyRaid', target: l.id, from: { ...spot }, to: { ...spot }, start: sim.state.tick, end: sim.state.tick + 20 * 600 });
  run(sim, 40);
  const ship = sky.live?.[0] !== undefined ? sim.state.entities.get(sky.live[0]) : undefined;
  const crew = [...sim.state.entities.values()].filter((o) => o.crew?.craft === ship?.id && CONTENT.journeys.skyRaid?.ashore?.includes(o.crew?.post ?? ''));
  check('sky raiders set down: their hands ashore go to raid the village', crew.length > 0 && crew.every((o) => !!o.ai?.raid && o.ai.raid.until === sky.end), `${crew.filter((o) => o.ai?.raid).length}/${crew.length}`);
  // Walking on into the village is the raid's own march (raiding.ts); how far they get varies with the ground.
  run(sim, 20 * 25);
  check('and they come down off the ship to do it', crew.some((o) => o.aboard !== ship?.id && !o.dead), `${crew.filter((o) => o.aboard !== ship?.id).length}/${crew.length} off`);
}
if (failures() > 0) throw new Error(`${failures()} traveller check(s) failed`);
