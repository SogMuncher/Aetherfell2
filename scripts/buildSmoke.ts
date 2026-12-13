// Building by hand: a wall cell laid where you look, nothing laid in thin air, a two-cell door, paving, a kit house, homes claimed by a bed (ground and 3D floor)
import { CUBE, STONE, check, failures, run, world } from './matterKit';
import { bagOf, boundTo } from '../src/types';
import { tileCode } from '../src/content/tiles';

for (const raised of [false, true]) {
  const where = raised ? ' on a 3D floor' : '';
  const { sim, me } = world();
  const s = sim.state;
  if (raised) {
    const z0 = Math.floor(me.z) + 2;
    for (let j = -30; j <= 30; j++) for (let i = -30; i <= 30; i++) s.volume.set(Math.floor(me.pos.x) + i, Math.floor(me.pos.y) + j, z0, CUBE, STONE);
    me.z = me.prevZ = z0 + 1;
  }
  let yaw = 0;
  const bag = bagOf(me);
  const known = me.actor ? (me.actor.sheet.known ??= []) : [];
  known.push('timberWall', 'door', 'paving', 'bed', 'hovelKit', 'workbench');
  if (me.actor) me.actor.sheet.skills.labour.level = 5;
  const craft = (id: string, ticks: number, pitch = 0): void => {
    run(sim, 1, () => ({ craft: id, pitch, yaw }));
    run(sim, ticks, () => ({ pitch, yaw }));
  };
  const solid = (x: number, y: number, z: number): boolean => (sim as unknown as { ctx: { matter: { solid: (x: number, y: number, z: number) => boolean } } }).ctx.matter.solid(x, y, z);
  const solidAhead = (dz: number): boolean => [1, 2, 3].some((d) => solid(Math.floor(me.pos.x) + d, Math.floor(me.pos.y), Math.floor(me.z) + dz));

  bag.splice(0, bag.length, { id: 'plank', count: 200 }, { id: 'roughStone', count: 40 }, { id: 'log', count: 20 }, { id: 'fibre', count: 60 }, { id: 'cloth', count: 4 }, { id: 'gear:axe:iron:common', count: 1 });
  craft('timberWall', 60);
  check(`a timber wall cell is laid in front of you${where}`, solidAhead(0) && (bag.find((x) => x.id === 'plank')?.count ?? 0) === 198);
  craft('timberWall', 60);
  check(`the next one goes on top of it${where}`, solidAhead(1));

  yaw = Math.PI;
  craft('door', 120);
  const x = Math.floor(me.pos.x) - 2;
  const kind = (cx: number, cy: number, cz: number): number => (sim as unknown as { ctx: { matter: { kind: (x: number, y: number, z: number) => number } } }).ctx.matter.kind(cx, cy, cz);
  const doorCells = [x - 2, x - 1, x, x + 1].reduce((n, cx) => n + [0, 1].filter((k) => kind(cx, Math.floor(me.pos.y), Math.floor(me.z) + k) === tileCode('door')).length, 0);
  check(`a door stands two cells tall${where}`, doorCells === 2, `${doorCells}`);

  if (!raised) {
    yaw = Math.PI / 2;
    craft('paving', 80);
    const k = sim.tiles.kind(Math.floor(me.pos.x), Math.floor(me.pos.y + 1.2));
    check('paving lays flagstones on the ground', k === tileCode('flagstone'), `${k} ${tileCode('flagstone')}`);
  }

  yaw = -Math.PI / 2;
  const box = (): number => {
    let n = 0;
    for (let j = -18; j <= -1; j++) for (let i = -9; i <= 9; i++) for (let k = 0; k < 4; k++) if (solid(Math.floor(me.pos.x) + i, Math.floor(me.pos.y) + j, Math.floor(me.z) + k)) n++;
    return n;
  };
  const kitBefore = box();
  craft('hovelKit', 500);
  check(`a kit raises a whole hovel${where}`, box() > kitBefore + 40, `${box() - kitBefore}`);
  check(`its bed makes it your home${where}`, (s.homes ?? []).length === 1 && !(s.homes?.[0]?.guarded ?? true), JSON.stringify(s.homes));
  yaw = Math.PI / 2;
  me.pos.x += 20;
  me.prev.x = me.pos.x;
  craft('workbench', 300);
  craft('bed', 300);
  check(`a bed set down far off claims a second home${where}`, (s.homes ?? []).length === 2, `${(s.homes ?? []).length}`);
  const bed = [...s.entities.values()].filter((o) => o.def === 'bed' && !o.dead).sort((p, q) => Math.hypot(p.pos.x - me.pos.x, p.pos.y - me.pos.y) - Math.hypot(q.pos.x - me.pos.x, q.pos.y - me.pos.y))[0];
  bag.push({ id: 'returnScroll', count: 1 });
  if (bed) s.queues.use.push({ player: me.id, tileX: 0, tileY: 0, z: 0, entity: bed.id });
  run(sim, 2, () => ({ yaw }));
  check(`resting in your own bed binds your return scroll to home${where}`, !!boundTo(bag.find((x) => x.id.startsWith('returnScroll'))?.id ?? ''), bag.map((x) => x.id).join(','));
}

if (failures()) throw new Error(`${failures()} build check(s) failed`);
