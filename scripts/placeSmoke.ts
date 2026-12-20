// TOWN RECORDS: a raid, a killing, a defence and a lost errand change a place's record; quiet days mend it; it is saved and never sent to friends.
import { purseOf } from '../src/sim/stores';
import { check, failures, find, run, visit, world } from './siteKit';
import { CONTENT } from '../src/content';
import { raid } from '../src/sim/world';
import { realmPackOf } from '../src/sim/persistence/realmPack';
import { SharedLogTracker } from '../src/net/messages';
import { ticksPerHour } from '../src/content';
import type { Entity, SimContext } from '../src/types';
import { placeMood, placeNews } from '../src/sim/social/placeTalk';

const { sim, me } = world(4242);
const ctx = (sim as unknown as { ctx: SimContext }).ctx;
const v = find(sim, 'village');
check('a village', !!v);
if (v) {
  visit(sim, me, v);
  const loc = () => sim.state.locations.find((l) => l.name === v.name);
  for (let t = 0; t < 20 * 60 && !loc()?.populated; t++) run(sim, 1);
  const l = loc();
  check('the village fills', !!l?.populated);
  const log = new SharedLogTracker();
  log.next(sim.state);
  check('nothing remembered before anything happens', !sim.state.ledger?.books[l?.id ?? -1]?.log.length);
  // An upkeep: its store fills for the first time (food, wares, silver).
  sim.state.tick += CONTENT.rules.places.every - (sim.state.tick % CONTENT.rules.places.every) - 1;
  run(sim, 2);
  const def = CONTENT.raids.find((r) => r.name === 'village raid');
  if (def && l) raid(ctx, def, l);
  run(sim, 2);
  const b = () => sim.state.ledger?.books[l?.id ?? -1];
  const purse = (): number => purseOf(sim.state, CONTENT, l?.id ?? -1);
  const coin0 = Math.round(purse() / (1 - (CONTENT.places['raided']?.take ?? 0)));
  check('a raid lowers the place\'s safety and purse and is remembered', (b()?.safety ?? 1) < 0.6 && purse() < coin0 && !!b()?.log.some((e) => e.what === 'raided'), `safety ${b()?.safety.toFixed(2)}, purse ${purse()}`);
  // The traveller cuts down a raider by the village, then a villager.
  const raider = [...sim.state.entities.values()].find((e) => e.ai?.raid && !e.dead);
  const folk = [...sim.state.entities.values()].find((e): e is Entity => !!e.npc && e.npc.locationId === l?.id && !e.dead && e.npc.seat !== undefined);
  const kill = (e: Entity): void => {
    e.hp = 0;
    e.dead = true;
    sim.state.queues.kills.push({ killer: me.id, def: e.def, victim: e.id });
  };
  if (raider) {
    raider.pos = { x: v.cx, y: v.cy };
    kill(raider);
  }
  run(sim, 2);
  const s1 = b()?.standing ?? 0;
  check('downing a raider there raises the party\'s standing', s1 > 0 && !!b()?.log.some((e) => e.what === 'defended' && e.by === me.player?.name), `standing ${s1.toFixed(2)}`);
  const seat = folk?.npc?.seat;
  // In daylight, beside another of its folk, so the killing is seen (sim/social/law.ts).
  const by = [...sim.state.entities.values()].find((e) => !!e.npc && e.npc.locationId === l?.id && !e.dead && e !== folk && !!e.actor);
  sim.state.weather.time = 0.5;
  if (folk && by) [folk.pos, folk.z] = [{ x: by.pos.x + 2, y: by.pos.y }, by.z];
  if (folk) kill(folk);
  run(sim, 3);
  check('killing one of its folk in sight sinks it and empties a seat', (b()?.standing ?? 0) < s1 - 0.4 && seat !== undefined && !!b()?.empty.includes(seat), `standing ${b()?.standing.toFixed(2)}, empty ${b()?.empty.join(',')}`);
  // A lost errand is noted with where it happened.
  sim.state.queues.places.push({ place: l?.id ?? -1, what: 'lost', by: 'Tam', at: { x: 1, y: 2 }, realm: 'underworld' });
  run(sim, 1);
  check('a lost errand is remembered by name', !!b()?.log.some((e) => e.what === 'lost' && e.by === 'Tam'));
  check('the log stays short', (b()?.log.length ?? 99) <= CONTENT.rules.places.log);
  // Quiet days: safety comes back.
  const low = b()?.safety ?? 1;
  sim.state.tick += Math.round(ticksPerHour(CONTENT) * 24 * 2);
  sim.state.tick -= sim.state.tick % CONTENT.rules.places.every;
  sim.state.tick -= 1;
  run(sim, 1);
  check('quiet days mend its safety', (b()?.safety ?? 0) > low + 0.3, `${low.toFixed(2)} -> ${b()?.safety.toFixed(2)}`);
  // A newcomer takes the dead villager's seat, with a name of their own.
  const oldName = folk?.npc?.name;
  check('a safe place takes in a newcomer to the empty seat', seat !== undefined && !!l?.kin?.[seat] && !b()?.empty.includes(seat), `kin ${JSON.stringify(l?.kin)}`);
  run(sim, 20 * 5);
  const comer = [...sim.state.entities.values()].find((e) => e.npc?.locationId === l?.id && e.npc?.seat === seat && !e.dead);
  check('they move in as the party is near, named anew', !!comer && comer.npc?.name !== oldName, `${oldName} -> ${comer?.npc?.name}`);
  // Folk speak of what happened and of how the place feels.
  const talker = [...sim.state.entities.values()].find((e) => e.npc?.locationId === l?.id && !e.dead);
  const said = talker ? placeNews(ctx, talker, 0) : null;
  check('folk tell of the place\'s latest events', !!said && /moved|killed|lost|raiders/i.test(said), said ?? '');
  const bb = b();
  if (bb) bb.standing = -0.9;
  check('and say what the place thinks of the party', !!talker && placeMood(ctx, talker).length > 0, talker ? placeMood(ctx, talker) : '');
  // Kept with the land realm; nothing of it goes to friends.
  const pack = JSON.parse(JSON.stringify(realmPackOf(sim.state))) as { ledger?: { books: Record<string, unknown> } };
  check('the record is saved with the land', !!pack.ledger?.books[String(l?.id)]);
  const sent = JSON.stringify(log.next(sim.state) ?? {});
  check('friends are sent nothing of the record', !sent.includes('"safety"') && !sent.includes('"ledger"'));
}
if (failures() > 0) throw new Error(`${failures()} town record check(s) failed`);
