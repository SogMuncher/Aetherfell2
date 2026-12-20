// A burning torch in the hand: its blows light thatch and dry brush, water over it or a soaking puts it out, fire lights it again.
import { check, failures, run, world } from './smokeKit';
import { CONTENT, dirAngle, heldLight, itemDef, rainAt, thingDef, weaponStats } from '../src/content';
import { shapeId } from '../src/content/shapes';
import { tileCode } from '../src/content/tiles';
import { strikeSurface } from '../src/sim/melee/meleeSurface';
import { GROUND_Z, shapeByte } from '../src/types';
import type { Entity, SimContext, SwingDir, SwingState } from '../src/types';
import type { Simulation } from '../src/sim';

const ctxOf = (sim: Simulation): SimContext => (sim as unknown as { ctx: SimContext }).ctx;
const swing = (dir: SwingDir): SwingState => ({ dir, angle: dirAngle(dir), t: 0, strikeAt: 1, recover: 2, struck: false, power: 0 });
/** One torch blow `dir` straight ahead (east), as melee lands it when nothing living is in the way. */
function blow(sim: Simulation, me: Entity, dir: SwingDir): void {
  me.angle = 0;
  const w = weaponStats(CONTENT, thingDef(CONTENT, me.def), me.actor?.weapon ?? null);
  if (w) strikeSurface(ctxOf(sim), me, swing(dir), w, w.reach, 1);
}
const place = (sim: Simulation, me: Entity, x: number, y: number): void => {
  me.pos.x = me.prev.x = x + 0.5;
  me.pos.y = me.prev.y = y + 0.5;
  me.z = me.prevZ = sim.tiles.ground(x + 0.5, y + 0.5);
  me.vel.x = me.vel.y = me.vz = 0;
  run(sim, 3);
};

const { sim, me } = world();
const a = me.actor;
const m = ctxOf(sim).matter;
const sky = (rain: number): void => {
  sim.state.weather.hold = rain;
  sim.state.weather.nextShift = 99999;
};
sky(0);
if (a) {
  const x = 18000;
  const y = 18000;
  // Ground: a chop's tip comes down into the dry brush in front and it catches.
  for (let i = 1; i <= 3; i++) sim.tiles.setKind(x + i, y, tileCode('brush') as 0);
  place(sim, me, x, y);
  a.weapon = 'torch';
  blow(sim, me, 'overhead');
  run(sim, 30);
  const lit = [1, 2, 3].some((i) => m.get('fire', x + i, y, GROUND_Z) > 0);
  check('a torch chopped down into dry brush sets it alight (ground)', lit);

  // A 3D cell: a wall of thatch at chest height in front catches from a thrust.
  const z = Math.floor(sim.tiles.ground(x, y + 6));
  place(sim, me, x, y + 6);
  for (let k = 0; k <= 2; k++) sim.state.volume.set(x + 1, y + 6, z + k, shapeByte(shapeId('cube'), 0), tileCode('thatch'));
  a.weapon = 'torch';
  blow(sim, me, 'thrust');
  run(sim, 30);
  const burns = [0, 1, 2].some((k) => m.get('fire', x + 1, y + 6, z + k) > 0);
  check('a torch thrust into a thatch wall sets it alight (3D cell)', burns);

  // A plain stick (no fire) does nothing of the kind.
  for (let i = 1; i <= 3; i++) sim.tiles.setKind(x + i, y + 12, tileCode('brush') as 0);
  place(sim, me, x, y + 12);
  a.weapon = 'spentTorch';
  blow(sim, me, 'overhead');
  run(sim, 30);
  check('a doused torch lights nothing', [1, 2, 3].every((i) => m.get('fire', x + i, y + 12, GROUND_Z) === 0));

  // Water over the hand puts it out; its light goes with it.
  a.weapon = 'torch';
  let deep: { x: number; y: number } | null = null;
  for (let k = 0; k < 40000 && !deep; k++) {
    const px = x + (k % 200) * 13 - 1300;
    const py = y + Math.floor(k / 200) * 13 - 1300;
    if (sim.tiles.waterLevel(px, py) - sim.tiles.ground(px, py) > 2.5 && !sim.tiles.blocked(px, py)) deep = { x: px, y: py };
  }
  check('deep water is near (else this proves nothing)', !!deep);
  if (deep) {
    me.pos.x = me.prev.x = deep.x;
    me.pos.y = me.prev.y = deep.y;
    me.z = me.prevZ = sim.tiles.waterLevel(deep.x, deep.y) - 1.2;
    run(sim, 20);
    check('a torch under water goes out', a.weapon !== null && itemDef(CONTENT, a.weapon)?.light === undefined, `holding ${a.weapon}`);
  }
  // Out under a downpour it splutters out within a minute.
  sky(0.95);
  let wet: { x: number; y: number } | null = null;
  for (let k = 0; k < 4000 && !wet; k++) {
    const px = x + (k % 60) * 97 - 2900;
    const py = y + Math.floor(k / 60) * 97 - 2900;
    if (rainAt(CONTENT.sky, sim.state.weather, px, py, sim.tiles.ground(px, py)) > 0.7) wet = { x: Math.floor(px), y: Math.floor(py) };
  }
  check('a downpour falls somewhere near (else this proves nothing)', !!wet);
  if (wet) {
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) sim.tiles.setKind(wet.x + i, wet.y + j, tileCode('flagstone') as 0);
    place(sim, me, wet.x, wet.y);
    a.weapon = 'torch';
    let out = -1;
    for (let t = 0; t < 60 && out < 0; t++) {
      run(sim, 20);
      if (!heldLight(CONTENT, me)) out = t;
    }
    check('a downpour puts a held torch out within a minute', out >= 0, `holding ${a.weapon} after ${out} s`);
  }
  sky(0);
  // Back on dry ground: a splash of water thrown at you douses it, a flame on you lights it again.
  place(sim, me, x, y + 18);
  a.weapon = 'torch';
  sim.state.queues.effects.push({ target: { kind: 'entity', id: me.id }, effects: [{ type: 'soak', amount: 20 }], source: me.id, from: null });
  run(sim, 2);
  check('a soaking aimed at you puts your torch out', !heldLight(CONTENT, me), `holding ${a.weapon}`);
  sim.state.queues.effects.push({ target: { kind: 'entity', id: me.id }, effects: [{ type: 'heat', amount: 1 }], source: null, from: null });
  run(sim, 2);
  check('fire touching you lights the doused torch again', !!heldLight(CONTENT, me)?.flame, `holding ${a.weapon}`);
  check('lighting it again keeps its wear', a.weapon !== null && itemDef(CONTENT, a.weapon)?.durability === 90);
}
if (failures()) throw new Error(`${failures()} torch fire check(s) failed`);
console.log('all torch fire checks passed');
