// LINKS: plates, levers and hidden doors work linked doors through the effect queue, on the ground and in the 3D layer; halls below are furnished with them, and the deep is harder and colder or warmer by its own air
import { check, failures, flatten, run, world } from './matterKit';
import { spawner } from './smokeKit';
import { CONTENT, thingDef } from '../src/content';
import { addItem } from '../src/types';
import { tileCode } from '../src/content/tiles';
import { buildStructure } from '../src/sim/structures';
import { makeRng } from '../src/sim/simState';
import { underAt } from '../src/sim/world/underSpot';
import { landChill } from '../src/sim/world/feltCold';
import { biomeOf } from '../src/sim/world/underBiome';
import { PITCH } from '../src/sim/world/underPlan';
import type { Entity, EffectTarget, SimEvent } from '../src/types';

const { sim, me } = world();
const s = sim.state;
const put = spawner(sim).spawn;
const ground = (x: number, y: number): number => sim.tiles.ground(x, y);
const X = 6300;
const Y = 6300;
flatten(sim, X, Y, 18, tileCode('flagstone'));
const face = (x: number, y: number, z: number, yaw: number): SimEvent[] => {
  me.pos.x = me.prev.x = x;
  me.pos.y = me.prev.y = y;
  me.z = z;
  me.vel.x = me.vel.y = 0;
  run(sim, 4, () => ({ yaw }));
  return run(sim, 3, (i) => (i === 0 ? { interact: true, yaw } : { yaw }));
};
const away = (): void => {
  me.pos.x = me.prev.x = X + 12;
  me.pos.y = me.prev.y = Y + 12;
  me.z = ground(X + 12, Y + 12);
  run(sim, 4);
};
const linked = (thing: string, x: number, y: number, to: EffectTarget): Entity => {
  const z = ground(x, y);
  const e = put(thing, x, y, { z, prevZ: z });
  e.link = [to];
  return e;
};

// ---- the ground: an iron grille worked by a plate a few steps off -----------------------------------------
const gx = X;
const gy = Y;
sim.tiles.setKind(gx, gy, tileCode('sealedGate'));
const shut = (): boolean => sim.tiles.door(gx, gy) < 128;
const plate = linked('stonePlate', gx + 0.5, gy - 3.5, { kind: 'tile', x: gx, y: gy });
check('a linked grille starts shut', shut() && sim.tiles.blocked(gx + 0.5, gy + 0.5));
const told = face(gx + 0.5, gy - 0.7, ground(gx, gy - 1), Math.PI / 2);
check('no hand lifts it, and you are told so', shut() && told.some((e) => e.type === 'notice' && e.text === CONTENT.tiles[tileCode('sealedGate')]?.linked?.stuck));
me.pos.x = me.prev.x = plate.pos.x;
me.pos.y = me.prev.y = plate.pos.y;
let ev = run(sim, 6);
check('standing on the plate sinks it and lifts the grille', plate.on === true && !shut() && ev.some((e) => e.type === 'switched') && ev.some((e) => e.type === 'doorToggled'));
away();
check('stepping off lets the plate up and the grille drops', plate.on === false && shut());

// A stone thrown from a few steps off lands on it and holds it down.
me.actor!.inventory.length = 0;
addItem(me.actor!.inventory, 'roughStone', 6);
let thrownOn = false;
for (const power of [0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5]) {
  for (const o of [...s.entities.values()]) if (o.item) s.entities.delete(o.id);
  me.pos.x = me.prev.x = plate.pos.x - 3;
  me.pos.y = me.prev.y = plate.pos.y;
  me.z = ground(me.pos.x, me.pos.y);
  run(sim, 2);
  me.actor!.wantThrow = { item: 'roughStone', yaw: 0, lift: 0.2, power };
  run(sim, 40);
  away();
  if (plate.on) {
    thrownOn = true;
    break;
  }
}
check('a stone thrown onto the plate holds the grille open with nobody on it', thrownOn && !shut());
for (const o of [...s.entities.values()]) if (o.item) s.entities.delete(o.id);
run(sim, 4);
check('taking the stone away drops the grille again', plate.on === false && shut());

// A body of any kind: a raider on a heavy slab opens it, a cave rat on it does not.
const slab = linked('weighSlab', gx + 4.5, gy - 3.5, { kind: 'tile', x: gx, y: gy });
const rat = put('caveRat', slab.pos.x, slab.pos.y, { z: slab.z, prevZ: slab.z });
rat.ai = undefined as unknown as Entity['ai'];
run(sim, 4);
check('a cave rat is too light to press a weighing slab', !slab.on && shut());
s.entities.delete(rat.id);
const foe = put('raider', slab.pos.x, slab.pos.y, { z: slab.z, prevZ: slab.z });
foe.ai = undefined as unknown as Entity['ai'];
run(sim, 4);
check('a raider standing on it is heavy enough: the grille lifts', slab.on === true && !shut());
s.entities.delete(foe.id);
run(sim, 4);

// A lever: a hand throws it, and so does a spell's force or a blow; each throw flips the grille.
const lever = linked('lever', gx - 3.5, gy - 2.5, { kind: 'tile', x: gx, y: gy });
face(lever.pos.x - 1.2, lever.pos.y, ground(gx - 5, gy - 3), 0);
check('throwing the lever by hand lifts the grille', lever.on === true && !shut());
away();
s.queues.effects.push({ target: { kind: 'area', x: lever.pos.x, y: lever.pos.y, z: lever.z, radius: 2 }, effects: [{ type: 'push', force: 6 }], source: null, from: { x: lever.pos.x - 3, y: lever.pos.y } });
run(sim, 12);
check("a gust spell's force throws it back: the grille drops", lever.on === false && shut());
s.queues.effects.push({ target: { kind: 'entity', id: lever.id }, effects: [{ type: 'damage', amount: 5, kind: 'blunt' }], source: me.id, from: { x: lever.pos.x - 1, y: lever.pos.y }, swing: 'right' });
run(sim, 4);
check('a blow throws it too', lever.on === true && !shut());

// ---- a hidden door: looks and is named like the wall, knocks hollow, and its loose stone opens it ----------
const hx = X - 8;
const hy = Y;
sim.tiles.setKind(hx, hy, tileCode('hiddenRock'));
const hid = CONTENT.tiles[tileCode('hiddenRock')];
const rock = CONTENT.tiles[tileCode('caveRock')];
check('a hidden door bears the name and face of the rock round it', hid?.name === rock?.name && hid?.wall === rock?.wall && hid?.height === rock?.height);
check('but it is timber behind: a blow on it sounds of wood, not stone', CONTENT.materials[hid?.material ?? '']?.sound !== CONTENT.materials[rock?.material ?? '']?.sound);
const felt = face(hx + 0.5, hy - 0.7, ground(hx, hy - 1), Math.PI / 2);
check('a hand on it feels only wall: it stays shut and nothing is said', sim.tiles.door(hx, hy) < 128 && !felt.some((e) => e.type === 'notice'));
const stone = linked('looseStone', hx - 2.5, hy - 1.5, { kind: 'tile', x: hx, y: hy });
face(stone.pos.x - 1, stone.pos.y, ground(hx - 4, hy - 2), 0);
check('pressing the loose stone swings it open', sim.tiles.door(hx, hy) > 128 && !sim.tiles.blocked(hx + 0.5, hy + 0.5));

// ---- the 3D layer: a house door made a linked grille, worked by a plate on the ground -------------------
const def = CONTENT.structures['cottage'];
if (!def) throw new Error('no cottage');
const r = buildStructure(def, s.volume, { x: X + 4, y: Y + 4, rot: 0, ground: (x, y) => sim.tiles.ground(x, y) }, makeRng({ rng: 3 }));
const dx = r.door.outX;
const dy = r.door.outY + 1;
const dz = r.floor;
for (const z of [dz, dz + 1]) s.volume.set(dx, dy, z, s.volume.shapeAt(dx, dy, z), tileCode('sealedGate'));
const cellShut = (): boolean => s.volume.solidBetween(dx + 0.5, dy + 0.5, dz + 0.1, dz + 1.9);
const cellPlate = linked('stonePlate', dx + 0.5, dy - 3.5, { kind: 'cell', x: dx, y: dy, z: dz });
check('a grille in a wall of cells starts shut', cellShut());
me.pos.x = me.prev.x = cellPlate.pos.x;
me.pos.y = me.prev.y = cellPlate.pos.y;
run(sim, 6);
check('the plate lifts the whole leaf in the 3D layer', !cellShut());
away();
check('and lets it down again when stepped off', cellShut());

// ---- below: halls are furnished with linked doors, and the deep is harder ---------------------------------
{
  const seed = 4242;
  const { sim: u, me: p } = world(seed);
  u.state.queues.travel.push({ to: 'underworld', x: 400, y: 400, by: p.id });
  run(u, 2);
  const spots = [[400, 400], [-700, 300], [900, -800], [-500, -900], [1200, 1100], [0, 1300], [-1300, -200], [700, 1500], [-900, 1200], [1500, -300]];
  for (const [x, y] of spots) {
    p.pos.x = p.prev.x = (x ?? 0) + 0.5;
    p.pos.y = p.prev.y = (y ?? 0) + 0.5;
    run(u, 3);
  }
  const all = [...u.state.entities.values()];
  const workers = all.filter((e) => thingDef(CONTENT, e.def).linked && e.link?.length);
  const works = workers.filter((e) => e.link?.every((t) => t.kind === 'tile' && CONTENT.tiles[underAt(seed, t.x, t.y).tile ?? -1]?.linked));
  check('halls below have levers, plates and loose stones, each linked to a door that only it works', workers.length >= 3 && works.length === workers.length, `${works.length}/${workers.length}: ${[...new Set(workers.map((e) => e.def))].join(', ')}`);
  const foes = (lo: number, hi: number): number => {
    const halls = all.filter((e) => e.deep !== undefined && e.deep >= lo && e.deep < hi && !e.actor);
    const hostile = all.filter((e) => e.actor && e.deep !== undefined && e.deep >= lo && e.deep < hi && (CONTENT.factions[e.faction]?.feels.party ?? 0) < -0.5);
    return hostile.length / Math.max(1, halls.length);
  };
  const shallow = foes(0, 0.35);
  const deep = foes(0.6, 1.01);
  check('deeper halls hold more foes for what lies in them', deep > shallow, `${shallow.toFixed(3)} near a way out, ${deep.toFixed(3)} deep`);
  check('wolves no longer den in the cellars under villages: rats do', !CONTENT.realms['underworld']?.scatter?.some((r) => r.thing === 'wolf'));
  // The air: each region its own, colder in the tombs and drowned grottoes than in the old halls, warmer deeper.
  const chill = (biome: string): number[] => {
    const out: number[] = [];
    for (let j = -60; j < 60; j += 2) for (let i = -60; i < 60; i += 2) if (biomeOf(seed, i, j).id === biome) out.push(landChill(u.state, i * PITCH + 8, j * PITCH + 8, 2, false, 0));
    return out;
  };
  const avg = (a: number[]): number => a.reduce((t, v) => t + v, 0) / Math.max(1, a.length);
  const crypt = chill('crypts');
  const halls = chill('halls');
  check('below, the air is the rock\'s own: tombs are cold enough to see your breath, the old halls are not', avg(crypt) > 0.05 && avg(halls) < avg(crypt), `crypts ${avg(crypt).toFixed(3)}, halls ${avg(halls).toFixed(3)}`);
}

console.log(failures() === 0 ? 'link checks passed' : `${failures()} link checks FAILED`);
if (failures() > 0) throw new Error('link checks failed');
