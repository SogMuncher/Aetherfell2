// FIELDS: villages and farms lay rows of wheat that farmers work by day; fire (a raider's torch, a spreading blaze) burns them to stubble, the store's bread falls till folk sow them again with grain, and anyone can reap ripe wheat for grain to bake.
import { check, failures, find, run, visit, world } from './siteKit';
import { spawner } from './smokeKit';
import { CONTENT } from '../src/content';
import { TILES, tileCode } from '../src/content/tiles';
import { sowing } from '../src/sim/places/placeGoods';
import { bookFor } from '../src/sim/places/placeSystem';
import { hauntSpot } from '../src/sim/world/haunts';
import { lookAtGroups } from '../src/sim/groupSystem';
import { GROUP_WAYS } from '../src/sim/simLoop';
import type { Entity, SimContext } from '../src/types';
import { GROUND_Z, addItem, countItem } from '../src/types';

const { sim, me } = world(4242);
const ctx = (sim as unknown as { ctx: SimContext }).ctx;
const v = find(sim, 'farmstead') ?? find(sim, 'village');
if (v) visit(sim, me, v);
const l = v ? sim.state.locations.find((x) => x.name === v.name) : undefined;
for (let t = 0; t < 20 * 60 && l && !l.populated; t++) run(sim, 1);
check('a farm', !!l?.populated && !!v);
// Travelling groups kept far off, so none walks into the fields.
lookAtGroups(ctx, GROUP_WAYS);
for (const g of sim.state.groups?.list ?? []) if (l) g.home = g.from = g.to = { x: l.pos.x + 9000, y: l.pos.y };
const WHEAT = tileCode('wheat');
const fields = v?.fields ?? [];
const at = (x: number, y: number): number => ctx.matter.kind(x, y, GROUND_Z);
const crops: { x: number; y: number }[] = [];
for (const f of fields) for (let y = f.y0; y <= f.y1; y++) for (let x = f.x0; x <= f.x1; x++) if (at(x, y) === WHEAT) crops.push({ x, y });
check('the farm has fields of standing wheat in rows', fields.length >= 2 && crops.length > fields.length * 20, `${fields.length} fields, ${crops.length} wheat`);
const inField = (p: { x: number; y: number }): boolean => fields.some((f) => p.x >= f.x0 - 0.5 && p.x <= f.x1 + 1.5 && p.y >= f.y0 - 0.5 && p.y <= f.y1 + 1.5);
const folk = (): Entity[] => [...sim.state.entities.values()].filter((e) => e.npc?.locationId === l?.id && !e.dead && !!e.ai);
const farmer = folk().find((e) => e.npc?.role === 'farmer');
if (v && farmer?.npc) {
  const spot = hauntSpot(ctx, v, 'field', farmer.npc.home);
  check('a farmer\'s field work is out among the crops', !!spot && inField(spot));
  // A morning: the farmer goes out into the fields.
  sim.state.weather.time = 0.3;
  let out = false;
  for (let i = 0; i < 20 * 120 && !out; i++) {
    sim.state.weather.time = 0.3;
    run(sim, 1);
    out = inField(farmer.pos);
  }
  check('in the morning the farmer is out in the fields', out, `${farmer.pos.x.toFixed(0)},${farmer.pos.y.toFixed(0)}`);
}

const book = l ? bookFor(ctx, (sim.state.ledger ??= { books: {} }), l) : undefined;
const c = crops[Math.floor(crops.length / 2)];
if (l && book && c) {
  sim.state.weather.time = 0.5;
  // Wheat burns out to stubble; the farm keeps the spot to sow again.
  ctx.matter.set('fuel', c.x, c.y, GROUND_Z, 1);
  ctx.matter.set('fire', c.x, c.y, GROUND_Z, 100);
  run(sim, 3);
  const s = book.burnt ?? [];
  check('burnt wheat is stubble, and the farm keeps the row to sow again', at(c.x, c.y) === tileCode('stubble') && s.some((_, i) => i % 5 === 0 && s[i] === c.x && s[i + 1] === c.y && s[i + 4] === tileCode('furrow')) && sowing(CONTENT, book) >= 1, `${TILES[at(c.x, c.y)]?.name}`);
  // The store's bread: a day with the fields standing against a day with them burnt.
  const bread = (): number => countItem(book.goods ?? [], 'bread');
  const day = (): number => {
    const was = bread();
    book.fed = sim.state.tick - Math.round((CONTENT.rules.day.minutes * 60 * 20) * 2);
    run(sim, CONTENT.rules.places.every + 1);
    return bread() - was;
  };
  const kept = book.burnt;
  delete book.burnt;
  const standing = day();
  book.burnt = Array.from({ length: 60 }, (_, i) => [c.x + 900 + i, c.y, GROUND_Z, 0, tileCode('furrow')]).flat();
  const burnt = day();
  book.burnt = kept;
  check('with its fields burnt the farm brings in less bread', burnt < standing - 1, `${standing} vs ${burnt} bread in two days`);
  // Sown again from the store's grain: a farmer comes and sows the row, which will sprout and ripen.
  book.goods ??= [];
  addItem(book.goods, 'grain', 6);
  const grain = countItem(book.goods, 'grain');
  book.mendAt = sim.state.tick;
  let sower = false;
  for (let i = 0; i < 20 * 60 && at(c.x, c.y) !== tileCode('furrow'); i++) {
    run(sim, 1);
    sower ||= folk().some((e) => e.ai?.tend?.job === 'sow');
  }
  check('someone comes and sows the burnt row with grain from the store', sower && at(c.x, c.y) === tileCode('furrow') && countItem(book.goods, 'grain') === grain - 1, `${TILES[at(c.x, c.y)]?.name}, grain ${countItem(book.goods, 'grain')}/${grain}`);
  const F = TILES[tileCode('furrow')];
  const S = TILES[tileCode('sprouts')];
  check('a sown furrow sprouts, and the shoots ripen to wheat', F?.later?.into === tileCode('sprouts') && S?.later?.into === WHEAT);
}

// A raider set on the farm puts its fields to the torch.
const raidAt = crops[crops.length - 1];
if (l && raidAt) {
  const { spawn } = spawner(sim);
  // The farm's folk fled indoors, nobody about to fight: the raider turns to burning.
  for (const e of folk()) sim.state.entities.delete(e.id);
  const raider = spawn('raider', raidAt.x + 0.5, raidAt.y + 1.5, {});
  if (raider.ai) {
    raider.ai.raid = { until: sim.state.tick + 20 * 120, off: { x: raidAt.x, y: raidAt.y + 30 } };
    raider.ai.home = { x: raidAt.x + 0.5, y: raidAt.y + 0.5 };
  }
  me.pos = { x: raidAt.x, y: raidAt.y - 60 };
  let lit = false;
  for (let i = 0; i < 20 * 90 && !lit; i++) {
    run(sim, 1);
    for (const f of fields) for (let y = f.y0; y <= f.y1 && !lit; y++) for (let x = f.x0; x <= f.x1 && !lit; x++) lit = ctx.matter.get('fire', x, y, GROUND_Z) > 0 || at(x, y) === tileCode('stubble') && !(c && x === c.x && y === c.y);
  }
  check('a raider on the farm sets the wheat alight', lit);
}

// Anyone can reap ripe wheat (a sickle best) for grain, and bake grain into bread at a fire.
const W = TILES[WHEAT];
check('reaped, ripe wheat gives grain and leaves a furrow to grow again', W?.yield?.loot === 'yield.grain' && W.breaksInto === tileCode('furrow') && !!CONTENT.loot['yield.grain']?.entries.some((e) => e.item === 'grain'));
check('grain bakes into bread at a fire', !!Object.values(CONTENT.recipes).some((r) => r.makes.item === 'bread' && r.heat && r.takes.some((t) => t.tag === 'grain')));
if (failures() > 0) throw new Error(`${failures()} field check(s) failed`);
