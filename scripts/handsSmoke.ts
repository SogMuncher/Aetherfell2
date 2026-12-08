// Headless checks: creatures carry a bag (players' own kind), spill all of it when they die, and their brains
// grab loose items and throw them with the player's pick-up and throw, on the ground and on a 3D floor.
import { CONTENT, thingDef } from '../src/content';
import type { BehaviourKind, BrainDef, Entity } from '../src/types';
import { shapeId } from '../src/content/shapes';
import { tileCode } from '../src/content/tiles';
import { shapeByte } from '../src/types';
import { check, failures, hit, spawner, world } from './smokeKit';

/** People's likes vary person to person: this one likes doing `kind` above everything but staying alive. */
const likesMost = (e: Entity, kind: BehaviourKind): void => {
  if (e.ai?.likes) e.ai.likes[kind] = 6.8;
};
const brain = (id: string): BrainDef => {
  const b = CONTENT.brains[thingDef(CONTENT, id).brain ?? ''];
  if (!b) throw new Error(`no brain for ${id}`);
  return b;
};
const looseItems = (all: Iterable<Entity>, id: string): Entity[] => [...all].filter((e) => !e.dead && e.item?.id === id);

// Creatures are found carrying things in a bag, filled from their `carries` table.
{
  const { sim, me } = world();
  let filled = 0;
  for (let i = 0; i < 20; i++) if ((spawner(sim).spawn('raider', me.pos.x + 20 + i, me.pos.y + 20, { z: me.z, prevZ: me.z }).actor?.inventory.length ?? 0) > 0) filled++;
  check('raiders are found with things in their bag', filled > 12, `${filled}/20`);
  check('the traveller keeps the start kit in the same kind of bag', JSON.stringify(me.actor?.inventory) === JSON.stringify(CONTENT.rules.start.inventory));
}

for (const raised of [false, true]) {
  const where = raised ? ' on a 3D floor' : '';
  const { sim, me } = world();
  const z0 = Math.floor(me.z) + 2;
  if (raised) {
    for (let j = -16; j <= 16; j++) for (let i = -16; i <= 16; i++) sim.state.volume.set(Math.floor(me.pos.x) + i, Math.floor(me.pos.y) + j, z0, shapeByte(shapeId('cube'), 0), tileCode('stoneWall'));
    me.z = me.prevZ = z0 + 1;
  }
  const at = { z: me.z, prevZ: me.z };

  // Death: the whole bag spills out, every time.
  const dead = spawner(sim).spawn('raider', me.pos.x + 10, me.pos.y + 10, { ...at, worn: {} });
  if (dead.actor) dead.actor.inventory = [{ id: 'bread', count: 3 }, { id: 'antidote', count: 1 }];
  dead.hp = 1;
  hit(sim, dead, 50);
  sim.step();
  const bread = looseItems(sim.state.entities.values(), 'bread').reduce((n, e) => n + (e.item?.count ?? 0), 0);
  check(`a fallen creature always drops its whole bag${where}`, bread === 3 && looseItems(sim.state.entities.values(), 'antidote').length === 1, `bread ${bread}`);

  // Grab: a raider with nothing to fight walks to a loose item and puts it in its bag.
  const g = spawner(sim).spawn('raider', me.pos.x - 8, me.pos.y + 8, { ...at, worn: {}, faction: me.faction });
  if (g.actor) g.actor.inventory = [];
  likesMost(g, 'grab');
  spawner(sim).spawn('looseItem', g.pos.x + 3, g.pos.y, { ...at, item: { id: 'firePot', count: 1 } });
  for (let i = 0; i < 160 && !g.actor?.inventory.length; i++) sim.step();
  check(`a creature's brain grabs a loose item into its bag${where}`, !!g.actor?.inventory.some((s) => s.id === 'firePot') && (!raised || g.z > z0), `bag ${JSON.stringify(g.actor?.inventory)} z ${g.z.toFixed(1)}`);

  // Throw: a raider with a fire pot in its bag throws it at the traveller from a distance.
  const t = spawner(sim).spawn('raider', me.pos.x + 7, me.pos.y, { ...at, worn: {} });
  if (t.actor) t.actor.inventory = [{ id: 'firePot', count: 1 }];
  likesMost(t, 'throw');
  let thrown = false;
  for (let i = 0; i < 200 && !thrown; i++) {
    // Held at throwing range, so a brain that chose to close in first gets more chances (the throw is a dice roll).
    t.pos.x = t.prev.x = me.pos.x + 7;
    t.pos.y = t.prev.y = me.pos.y;
    sim.step();
    me.hp = Math.max(me.hp, 50);
    thrown = !t.actor?.inventory.length;
  }
  check(`a creature's brain throws from its bag at an enemy${where}`, thrown, JSON.stringify(t.actor?.inventory));
  // Gone, so the lifter below has nobody to fight or to beat it to the barrel.
  sim.state.entities.delete(t.id);
  sim.state.entities.delete(g.id);

  // Lift: a raider with nothing to fight takes a barrel up in both hands (the player's own lift).
  const l = spawner(sim).spawn('raider', me.pos.x - 8, me.pos.y - 8, { ...at, worn: {}, faction: me.faction });
  likesMost(l, 'lift');
  // A follower would walk off after the traveller between its tries at the barrel.
  if (l.ai?.likes) l.ai.likes.follow = 0;
  const crate = spawner(sim).spawn('barrel', l.pos.x + 3, l.pos.y, at);
  for (let i = 0; i < 400 && l.actor?.holding !== crate.id; i++) sim.step();
  check(`a creature's brain lifts a barrel in both hands${where}`, l.actor?.holding === crate.id && crate.heldBy === l.id, `holding ${l.actor?.holding}`);

  // Heave: a raider carrying a crate throws it at the traveller.
  const h = spawner(sim).spawn('raider', me.pos.x + 5, me.pos.y - 3, { ...at, worn: {} });
  if (h.actor) h.actor.inventory = [];
  likesMost(h, 'heave');
  const pot = spawner(sim).spawn('crate', h.pos.x, h.pos.y, at);
  if (h.actor) h.actor.holding = pot.id;
  pot.heldBy = h.id;
  for (let i = 0; i < 200 && h.actor?.holding === pot.id; i++) {
    h.pos.x = h.prev.x = me.pos.x + 5;
    sim.step();
    me.hp = Math.max(me.hp, 50);
  }
  check(`a creature's brain heaves what it carries at an enemy${where}`, h.actor?.holding === null && pot.thrownBy === h.id, `holding ${h.actor?.holding}`);

  // Smash: a raider breaks a crate open for its loot.
  const sm = spawner(sim).spawn('raider', me.pos.x + 8, me.pos.y + 8, { ...at, worn: {}, faction: me.faction });
  likesMost(sm, 'smash');
  const box = spawner(sim).spawn('crate', sm.pos.x + 2.5, sm.pos.y, at);
  for (let i = 0; i < 600 && !box.dead; i++) sim.step();
  check(`a creature's brain smashes a crate open${where}`, box.dead, `hp ${box.hp}`);
}

check('lift, heave and smash are brain behaviours any creature can list', ['lift', 'heave', 'smash'].every((k) => brain('raider').behaviours.some((b) => b.do === k)));
check('grab and throw are brain behaviours any creature can list', brain('raider').behaviours.some((b) => b.do === 'grab') && brain('raider').behaviours.some((b) => b.do === 'throw'));

if (failures()) throw new Error(`${failures()} hands check(s) failed`);
console.log('all hands checks passed');
