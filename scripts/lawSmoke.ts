// THE LAW: a town's things and folk are its own; what its people see a traveller do, that town judges (and its watch comes), what nobody saw is nothing (a killing is a body found), and other towns hear of it by word.
import { purseOf } from '../src/sim/stores';
import { check, failures, find, run, visit, world } from './siteKit';
import { CONTENT } from '../src/content';
import { hear, deed } from '../src/sim/social/news';
import { payFine, shunned } from '../src/sim/social/law';
import { passWord } from '../src/sim/groupClock';
import type { Group as Band, Entity, SimContext } from '../src/types';
import { addItem, bagOf, countItem } from '../src/types';

const { sim, me } = world(4242);
const ctx = (sim as unknown as { ctx: SimContext }).ctx;
const v = find(sim, 'village');
if (v) visit(sim, me, v);
const l = v ? sim.state.locations.find((x) => x.name === v.name) : undefined;
for (let t = 0; t < 20 * 60 && l && !l.populated; t++) run(sim, 1);
check('a village', !!l?.populated);
const L = CONTENT.rules.law;
sim.state.weather.time = 0.5;
/** The town's own folk (not a passing caravan's, which leave with it). */
const folk = (): Entity[] => [...sim.state.entities.values()].filter((e) => e.npc?.locationId === l?.id && !e.dead && !sim.state.groups?.list.some((g) => g.live?.includes(e.id)));
const book = () => (l ? sim.state.ledger?.books[l.id] : undefined);
const name = me.player?.name ?? '';
const place = (e: Entity, x: number, y: number): void => {
  e.pos = { x, y };
  e.vel = { x: 0, y: 0 };
  e.z = e.prevZ = sim.tiles.ground(x, y);
  if (e.ai) [e.ai.goal, e.ai.path, e.ai.think] = [null, undefined, 400];
};
/** Everyone of the town moved well away from (x, y) but `keep`. */
const clear = (x: number, y: number, keep: Entity[] = []): void => {
  for (const e of folk()) if (!keep.includes(e) && Math.hypot(e.pos.x - x, e.pos.y - y) < L.see * 2) place(e, x + 400 + e.id, y + 400);
};
const takeAt = (x: number, y: number): void => {
  const it = ctx.spawn('looseItem', x + 0.6, y, { item: { id: 'bread', count: 1 }, site: l?.id });
  sim.state.queues.use.push({ player: me.id, tileX: 0, tileY: 0, z: 0, entity: it.id });
  run(sim, 1);
  run(sim, 2);
};

if (l && v) {
  const vill = folk().filter((e) => e.npc?.role !== 'guard');
  const w = vill[0];
  const guard = folk().find((e) => e.npc?.role === 'guard');
  check('the village has folk and a guard', !!w && !!guard);
  if (w && guard) {
    const spot = { x: v.cx + 0.5, y: v.cy + 0.5 };
    place(me, spot.x, spot.y);
    clear(spot.x, spot.y);
    place(guard, spot.x + 600, spot.y);
    // Nobody about: taking it is nothing.
    takeAt(spot.x, spot.y);
    check('took a town thing unseen: no theft', !book()?.wanted?.[name] && !book()?.log.some((e) => e.what === 'thieved'), JSON.stringify(book()?.wanted ?? {}));
    // Seen by one of its folk a step away.
    place(w, spot.x + 3, spot.y + 1);
    const st0 = book()?.standing ?? 0;
    takeAt(spot.x, spot.y);
    const owed = book()?.wanted?.[name] ?? 0;
    check('seen taking it: the town notes a theft and what is owed', owed >= L.least && !!book()?.log.some((e) => e.what === 'thieved' && e.by === name), `owed ${owed}`);
    check('only this town thinks less of you', (book()?.standing ?? 0) < st0 && (sim.state.factions['village']?.['party'] ?? 0) > 0);
    check('the witness remembers it (news)', !!w.ai && (w.ai.news ?? []).some((n) => n.did === 'pilfered' && n.doer === me.id));
    // The watch comes.
    place(guard, spot.x + 20, spot.y);
    run(sim, L.every + 1);
    check('a guard near comes to stop you', guard.ai?.arrest?.who === me.id, JSON.stringify(guard.ai?.arrest ?? null));
    for (let t = 0; t < 20 * 15 && !guard.ai?.arrest?.said; t++) run(sim, 1);
    check('they come up and tell you what you owe', !!guard.ai?.arrest?.said && Math.hypot(guard.pos.x - me.pos.x, guard.pos.y - me.pos.y) < 4);
    // Paid.
    const purse0 = countItem(bagOf(me), CONTENT.rules.currency);
    addItem(bagOf(me), CONTENT.rules.currency, owed + 5);
    const coin0 = purseOf(sim.state, CONTENT, l?.id ?? -1);
    const said = payFine(ctx, guard, me);
    run(sim, 2);
    check('paying squares it: nothing owed, the guard stands down, silver into the purse', said === CONTENT.talk.law.paid && !book()?.wanted && !guard.ai?.arrest && purseOf(sim.state, CONTENT, l?.id ?? -1) === coin0 + owed && countItem(bagOf(me), CONTENT.rules.currency) === purse0 + 5);
    // Not paid: time up, they fight.
    takeAt(spot.x, spot.y);
    run(sim, L.every + 1);
    if (guard.ai?.arrest) guard.ai.arrest.until = sim.state.tick + 1;
    for (let t = 0; t < 40 && guard.ai?.arrest; t++) run(sim, 1);
    check('not paid in time, the guard turns on you', !guard.ai?.arrest && (guard.ai?.feels?.[me.id] ?? 0) < -0.5, `${guard.ai?.feels?.[me.id]}`);
    if (guard.ai?.feels) delete guard.ai.feels[me.id];
    // Out of sight of the killings, but near enough to stay awake with the place (rules.sites.keep) for the last check.
    place(guard, spot.x + 230, spot.y);

    // Killings: unseen, a body found; seen, murder.
    const kill = (e: Entity): void => {
      sim.state.queues.effects.push({ target: { kind: 'entity', id: e.id }, effects: [{ type: 'damage', amount: 5000, kind: 'cut' }], source: me.id, from: null });
      run(sim, 3);
    };
    const party0 = sim.state.factions['village']?.['party'] ?? 0;
    const now = folk().filter((e) => e.npc?.role !== 'guard' && e !== w);
    const [a, b, c] = now;
    if (a && b) {
      const far = { x: spot.x + 120, y: spot.y };
      place(me, far.x, far.y);
      clear(far.x, far.y, now.slice(0, 3));
      // Out of sight (law.see) but near enough to stay awake (sites.keep).
      for (const e of now.slice(0, 3)) place(e, far.x + 120, far.y);
      place(a, far.x + 1.5, far.y);
      const owed0 = book()?.wanted?.[name] ?? 0;
      const st1 = book()?.standing ?? 0;
      kill(a);
      check('a killing nobody saw: a body found, nobody named', !!a.dead && !!book()?.log.some((e) => e.what === 'slain') && (book()?.wanted?.[name] ?? 0) === owed0 && (book()?.standing ?? 0) === st1, `${a.dead} ${JSON.stringify(book()?.log.map((e) => e.what))}`);
      check('and the world at large does not turn on you', (sim.state.factions['village']?.['party'] ?? 0) === party0);
      place(b, far.x + 1.5, far.y);
      if (c) {
        place(c, far.x + 6, far.y + 2);
        // Looking this way: one turned away sees nothing (sim/sight.ts).
        c.angle = Math.atan2(-2, -6);
        if (c.ai) [c.ai.yaw, c.ai.mode, c.ai.think] = [c.angle, 'idle', 1e9];
      }
      kill(b);
      check('a killing seen: murder, the blood price owed', !!book()?.log.some((e) => e.what === 'murdered' && e.by === name) && (book()?.wanted?.[name] ?? 0) >= owed0 + (L.crimes['killed']?.fine ?? 1));
      check('the town will not talk to you now', !!c && shunned(ctx, c, me) !== null);
    }

    // Word: another town hears of it once (news told, a caravan's word).
    const hearer = folk().find((e) => e.npc?.role !== 'guard' && e !== w);
    if (hearer && l) {
      const before = book()?.log.filter((e) => e.what === 'heardKilled').length ?? 0;
      const owes = book()?.wanted?.[name] ?? 0;
      const n = { ...deed(ctx, 'killed', me, w), place: 'Elsewhere' };
      hear(ctx, hearer, n);
      hear(ctx, hearer, n);
      run(sim, 2);
      const after = book()?.log.filter((e) => e.what === 'heardKilled').length ?? 0;
      check('a place told of a killing elsewhere thinks less of you, once', after === before + 1);
      check('word of it puts a price on your head there, for its watch to collect', (book()?.wanted?.[name] ?? 0) === owes + (CONTENT.places['heardKilled']?.bounty ?? 0) && (CONTENT.places['heardKilled']?.bounty ?? 0) > 0, `${owes} -> ${book()?.wanted?.[name]} (once)`);
      const g2 = folk().find((e) => e.npc?.role === 'guard');
      check('a guard you owe still hears you out (to take the silver)', !!g2 && shunned(ctx, g2, me) === null);
      const band: Band = { id: 99, kind: 'caravan', name: 'Test train', home: { x: 0, y: 0 }, needs: {}, journey: 'haul', stage: 'there', from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, start: 0, end: 0, size: 3 };
      passWord(ctx, band, l.id);
      check('a caravan takes on a town\'s fresh bad news', (band.word ?? []).some((x) => x.what === 'killed' && x.by === name), JSON.stringify(band.word ?? []));
      band.word = [{ what: 'pilfered', by: name, of: 777 }];
      passWord(ctx, band, l.id);
      band.word = [{ what: 'pilfered', by: name, of: 777 }];
      passWord(ctx, band, l.id);
      run(sim, 2);
      check('and tells it at the next, once', (book()?.log.filter((e) => e.what === 'heardThieved' && e.of === 777).length ?? 0) === 1);
    }
  }
}
if (failures()) {
  console.log(`${failures()} law check(s) failed`);
  throw new Error('law smoke failed');
}
console.log('law smoke ok');
