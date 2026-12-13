// Workplaces, crafters and enchanting: recipes at a bench/forge/anvil, smelting, gear made and mended, teaching for coin or by being watched, runes bound at an altar (ground and 3D floor)
import { CUBE, STONE, check, failures, run, world } from './matterKit';
import { spawner } from './smokeKit';
import { CONTENT, withWear } from '../src/content';
import type { Entity, RoleId } from '../src/types';
import { addItem, bagOf, countItem } from '../src/types';

const AXE = 'gear:axe:iron:common';

for (const raised of [false, true]) {
  const where = raised ? ' on a 3D floor' : '';
  const { sim, me } = world();
  const s = sim.state;
  const { spawn } = spawner(sim);
  if (raised) {
    const z0 = Math.floor(me.z) + 2;
    for (let j = -20; j <= 20; j++) for (let i = -20; i <= 20; i++) s.volume.set(Math.floor(me.pos.x) + i, Math.floor(me.pos.y) + j, z0, CUBE, STONE);
    me.z = me.prevZ = z0 + 1;
  }
  const at = { z: me.z, prevZ: me.z };
  const bag = bagOf(me);
  const known = (me.actor?.sheet.known ?? []) as string[];
  if (me.actor) me.actor.sheet.known = known;
  const craft = (id: string, ticks: number): void => {
    run(sim, 1, () => ({ craft: id }));
    run(sim, ticks);
  };

  bag.splice(0, bag.length, { id: 'plank', count: 12 }, { id: 'log', count: 2 }, { id: 'gear:axe:iron:common', count: 1 });
  known.push('crate', 'workbench', 'ironBar');
  craft('crate', 4);
  check(`a crate needs a workbench${where}`, !me.actor?.working);
  craft('workbench', 300);
  const bench = [...s.entities.values()].find((e) => e.def === 'workbench' && !e.dead);
  check(`a workbench is made and set down${where}`, !!bench);
  craft('crate', 260);
  check(`at the workbench the crate is made${where}`, [...s.entities.values()].some((e) => e.def === 'storeCrate' && !e.dead));

  addItem(bag, 'ironOre', 2);
  addItem(bag, 'peat', 1);
  craft('ironBar', 4);
  check(`smelting needs a forge${where}`, !me.actor?.working);
  spawn('forge', me.pos.x - 1.6, me.pos.y, at);
  craft('ironBar', 200);
  check(`at a forge ore smelts into a bar${where}`, countItem(bag, 'ironBar') === 1, JSON.stringify(bag));

  // Gear from bars at an anvil, graded by skill; a worn blade mended with a bar of its metal.
  spawn('anvil', me.pos.x, me.pos.y + 1.6, at);
  if (me.actor) me.actor.sheet.skills.craft.level = 9;
  addItem(bag, 'ironBar', 3);
  run(sim, 12);
  check(`holding iron bars teaches iron gear${where}`, known.includes('make:dagger:iron') && known.includes('mend'), known.filter((k) => k.startsWith('make:')).length + '');
  craft('make:dagger:iron', 400);
  const dagger = bag.find((x) => x.id.startsWith('gear:dagger:iron:'));
  check(`at the anvil iron bars become a dagger, finer for a skilled hand${where}`, !!dagger && !dagger.id.includes(':common') && !dagger.id.includes(':crude'), JSON.stringify(bag));
  if (me.actor) me.actor.weapon = withWear(CONTENT, AXE, 3);
  const bars = countItem(bag, 'ironBar');
  craft('mend', 300);
  check(`mending at the anvil takes a bar and makes the axe whole${where}`, me.actor?.weapon === AXE && countItem(bag, 'ironBar') === bars - 1, `${me.actor?.weapon} ${bars}`);

  addItem(bag, 'notes:silverBar', 1);
  run(sim, 12);
  check(`picking up notes teaches their recipe${where}`, known.includes('silverBar'));

  // A smith teaches for coin; a carpenter at the workbench teaches by being watched.
  const person = (role: RoleId, dx: number, dy: number): Entity => spawn('villager', me.pos.x + dx, me.pos.y + dy, { ...at, npc: { name: role, role, home: { x: me.pos.x, y: me.pos.y }, haunts: {}, locationId: 999, questId: null, stock: [] } });
  const smith = person('smith', 1.2, 1.2);
  addItem(bag, CONTENT.rules.currency, 200);
  s.queues.use.push({ player: me.id, tileX: 0, tileY: 0, z: 0, entity: smith.id });
  run(sim, 1);
  const i = me.player?.dialogue?.options.findIndex((o) => o.action === 'teach') ?? -1;
  run(sim, 1, () => ({ choice: i }));
  check(`the smith teaches a recipe for coin${where}`, i >= 0 && known.includes('forge') && countItem(bag, CONTENT.rules.currency) < 200, `${i} ${known.join(',')}`);
  if (me.player) me.player.dialogue = null;
  smith.dead = true;
  const carpenter = person('carpenter', 0.5, -1.6);
  if (bench) carpenter.pos = { x: bench.pos.x + 0.8, y: bench.pos.y };
  run(sim, Math.ceil(CONTENT.rules.crafting.watch * 20) + 40);
  check(`watching a carpenter at the bench teaches you${where}`, known.includes('handcart'), known.join(','));

  // Enchanting at an altar: the rune picks the enchantment, every shard adds strength; a misfire bursts the rune.
  spawn('altar', me.pos.x - 1.2, me.pos.y - 1.4, at);
  if (me.actor) {
    me.actor.sheet.skills.evocation.level = 9;
    me.actor.weapon = 'gear:sword:iron:common';
  }
  addItem(bag, 'rune:fire', 1);
  addItem(bag, 'aetherCrystal', 2);
  run(sim, 12);
  craft('enchant', 400);
  check(`at an altar a fire rune and two shards bind embers twice over${where}`, me.actor?.weapon === 'gear:sword:iron:common:embers*2' && countItem(bag, 'aetherCrystal') === 0 && countItem(bag, 'rune:fire') === 0, `${me.actor?.weapon}`);
  const m = CONTENT.rules.crafting.misfire;
  const was = { ...m };
  Object.assign(m, { base: 1, perLevel: 0 });
  addItem(bag, 'rune:fire', 1);
  addItem(bag, 'aetherCrystal', 1);
  const hp = me.hp;
  craft('enchant', 400);
  Object.assign(m, was);
  check(`a misfire spends the rune and bursts fire on you${where}`, me.actor?.weapon === 'gear:sword:iron:common:embers*2' && countItem(bag, 'rune:fire') === 0 && (me.hp < hp || (me.status.burning ?? 0) > 0), `${me.hp}/${hp} ${me.actor?.weapon}`);
}

if (failures()) throw new Error(`${failures()} station check(s) failed`);
