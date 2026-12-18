// TOWN STORES: a place's store starts with its larder, work fills it, folk eat from it and racks refill from it; raids take, hunts and traders bring; crafters draw on it; prices follow scarcity.
import { check, failures, find, run, visit, world } from './siteKit';
import { CONTENT, thingDef, ticksPerHour } from '../src/content';
import { crafterWork } from '../src/sim/rpg/crafting';
import { dearAt, foodIn } from '../src/sim/stores';
import { countItem, type Entity, type SimContext } from '../src/types';

const G = CONTENT.rules.places.goods;
const { sim, me } = world(4242);
const ctx = (sim as unknown as { ctx: SimContext }).ctx;
const v = find(sim, 'city');
check('a city', !!v);
/** Jumps `days` on and runs the next upkeep of the records. */
const later = (days: number): void => {
  sim.state.tick += Math.round(ticksPerHour(CONTENT) * 24 * days);
  sim.state.tick += CONTENT.rules.places.every - (sim.state.tick % CONTENT.rules.places.every) - 1;
  run(sim, 2);
};
if (v) {
  visit(sim, me, v);
  const loc = () => sim.state.locations.find((l) => l.name === v.name);
  for (let t = 0; t < 20 * 60 && !loc()?.populated; t++) run(sim, 1);
  const l = loc();
  check('the city fills', !!l?.populated);
  later(0);
  const b = () => sim.state.ledger?.books[l?.id ?? -1];
  const goods = () => b()?.goods ?? [];
  const folk = [...sim.state.entities.values()].filter((e): e is Entity => !!e.npc && e.npc.locationId === l?.id && !e.dead);
  check('its store starts with a larder', foodIn(CONTENT, goods()) >= Math.ceil(folk.length * G.eat * G.larder), `${foodIn(CONTENT, goods())} food for ${folk.length} folk`);
  // A rack sold bare fills again from the store after a day.
  const inn = folk.find((e) => (CONTENT.roles[e.npc?.role ?? '']?.stock ?? []).some((s) => s.id === 'bread'));
  if (inn?.npc) inn.npc.stock = inn.npc.stock.filter((s) => s.id !== 'bread');
  const bread0 = countItem(goods(), 'bread');
  later(1);
  check('a bare rack is filled again from the store', !!inn && countItem(inn.npc?.stock ?? [], 'bread') > 0, `rack bread ${countItem(inn?.npc?.stock ?? [], 'bread')}`);
  check('farmers\' bread comes into the store and folk eat from it', countItem(goods(), 'bread') !== bread0, `${bread0} -> ${countItem(goods(), 'bread')}`);
  // Hunters bring their game home.
  sim.state.queues.places.push({ place: l?.id ?? -1, what: 'stocked', by: 'Tam', goods: [{ id: 'venison', count: 3 }] });
  run(sim, 1);
  check('a hunt brings its game into the store', countItem(goods(), 'venison') >= 3);
  check('hunting and mining errands bring home what they went for', !!CONTENT.errands['hunt']?.store?.includes('food') && !!CONTENT.errands['mine']?.store?.includes('material'));
  // A raid carries off a share of it.
  const before = goods().reduce((n, s) => n + s.count, 0);
  sim.state.queues.places.push({ place: l?.id ?? -1, what: 'raided' });
  run(sim, 1);
  const after = goods().reduce((n, s) => n + s.count, 0);
  check('a raid takes a share of the store', after < before, `${before} -> ${after}`);
  // An empty larder: food gets dear, folk go hungry and say so.
  const trader = folk.find((e) => e.npc?.role === 'trader') ?? folk[0];
  const cheap = trader ? dearAt(sim.state, CONTENT, trader, 'bread') : 0;
  const bb = b();
  if (bb) bb.goods = (bb.goods ?? []).filter((s) => CONTENT.items[s.id]?.category !== 'food');
  run(sim, 1);
  const dear = trader ? dearAt(sim.state, CONTENT, trader, 'bread') : 0;
  check('bread grows dear when the larder is bare', dear > cheap && dear <= G.price[1], `${cheap.toFixed(2)} -> ${dear.toFixed(2)}`);
  const hunger0 = trader?.actor?.sheet.needs?.hunger ?? 0;
  // No sky trader or caravan comes in to fill it over those days (the jump would bring every one in at once).
  for (const g of sim.state.groups?.list ?? []) Object.assign(g, { lost: true, end: Number.MAX_SAFE_INTEGER });
  later(3);
  check('a dry larder is remembered and folk grow hungry', !!b()?.log.some((e) => e.what === 'hungry') && (trader?.actor?.sheet.needs?.hunger ?? 0) > hunger0);
  // Traders off a sky ship trade in the goods they carry (nothing out of thin air: a note with none brings none).
  const lack = foodIn(CONTENT, goods());
  sim.state.queues.places.push({ place: l?.id ?? -1, what: 'skyTrade', by: 'Kestrel' });
  run(sim, 1);
  check('traders with no goods bring nothing', foodIn(CONTENT, goods()) === lack, `${lack} -> ${foodIn(CONTENT, goods())}`);
  sim.state.queues.places.push({ place: l?.id ?? -1, what: 'skyTrade', by: 'Kestrel', goods: [{ id: 'bread', count: 6 }] });
  run(sim, 1);
  check('traders bring the food they carry to a bare larder', foodIn(CONTENT, goods()) > lack, `${lack} -> ${foodIn(CONTENT, goods())}`);
  // A crafter out of bars works from the store.
  const smith = folk.find((e) => e.npc?.role === 'smith');
  if (smith?.npc && smith.actor && bb) {
    smith.npc.stock = smith.npc.stock.filter((s) => s.id !== 'ironBar' && !s.id.startsWith('gear:sword'));
    smith.actor.working = undefined;
    bb.goods = (bb.goods ?? []).filter((s) => s.id !== 'ironBar');
    bb.goods.push({ id: 'ironBar', count: 9 });
    const at = CONTENT.recipes['make:helm:iron']?.at;
    const anvil = [...sim.state.entities.values()].find((o) => o.site === l?.id && thingDef(CONTENT, o.def).workplace === at);
    if (anvil) {
      smith.pos = { x: anvil.pos.x + 0.6, y: anvil.pos.y };
      smith.z = anvil.z;
      run(sim, 1);
      smith.actor.working = undefined;
    }
    const bars = countItem(bb.goods, 'ironBar');
    crafterWork(ctx, smith);
    const job = smith.actor.working as { recipe: string } | undefined;
    check('a smith out of bars forges from the store', !!job && countItem(bb.goods, 'ironBar') < bars, `working ${job?.recipe}, store bars ${countItem(bb.goods, 'ironBar')}, by ${at} ${!!anvil}`);
  } else check('a smith in the city', false);
  // Kept small: a store holds a few kinds of thing, not the world.
  check('the store stays small', JSON.stringify(goods()).length < 1200, `${JSON.stringify(goods()).length} bytes`);
}
if (failures() > 0) throw new Error(`${failures()} town store check(s) failed`);
