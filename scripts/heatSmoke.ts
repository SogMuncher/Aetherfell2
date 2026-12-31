// KEEPING OUT OF FIRE: people and beasts walk round a campfire and burning ground whatever they are about, step out of one lit under them, dare one only where a passage leaves no other way, and light their own beside their feet (ground and 3D floor)
import { CUBE, STONE, check, failures, flatten, run, world } from './matterKit';
import { spawner } from './smokeKit';
import { tileCode } from '../src/content/tiles';
import { newGroup } from '../src/sim/groupClock';
import { groundWay } from '../src/sim/places/groundWay';
import { GROUND_Z, type Entity, type SimContext } from '../src/types';

for (const raised of [false, true]) {
  const where = raised ? ' on a 3D floor' : '';
  const { sim, me } = world();
  const { ctx } = sim as unknown as { ctx: SimContext };
  const s = sim.state;
  const X = Math.floor(me.pos.x);
  const Y = Math.floor(me.pos.y);
  flatten(sim, X, Y, 30, tileCode('dirt'));
  s.weather.time = 0.5;
  const z0 = Math.floor(me.z) + 7;
  if (raised) {
    for (let j = -22; j <= 22; j++) for (let i = -22; i <= 22; i++) s.volume.set(X + i, Y + j, z0, CUBE, STONE);
    me.z = me.prevZ = z0 + 1;
  }
  run(sim, 10);
  me.pos.x = X - 12;
  me.pos.y = Y - 12;
  const at = { z: me.z, prevZ: me.z };
  const { spawn } = spawner(sim);
  const clear = (): void => {
    for (const e of [...s.entities.values()]) if (!e.player) s.entities.delete(e.id);
  };
  const Z = raised ? z0 : GROUND_Z;
  /** Walks one of a kind straight at a spot beyond (its mind made up), and says whether it got there and whether it caught fire. */
  const cross = (kind: string, mode: 'goto' | 'wander' | 'run', off: number): { there: boolean; lit: boolean; near: number } => {
    const e = spawn(kind, X - 5, Y + 0.5 + off, at);
    let [lit, near] = [false, 99];
    for (let t = 0; t < 400 && e.pos.x < X + 5; t++) {
      if (e.ai) Object.assign(e.ai, { think: 50, mode, goal: { x: X + 7, y: Y + 0.5 } });
      run(sim, 1);
      lit ||= !!e.status.burning;
      near = Math.min(near, Math.hypot(e.pos.x - X - 0.5, e.pos.y - Y - 0.5));
    }
    s.entities.delete(e.id);
    return { there: e.pos.x >= X + 5, lit, near };
  };

  clear();
  spawn('campfire', X + 0.5, Y + 0.5, { ...at, stored: [{ id: 'log', count: 6 }] });
  const bad: string[] = [];
  for (const kind of ['delver', 'packShellback', 'villager', 'wolf', 'horse']) {
    for (const mode of ['goto', 'run'] as const) {
      const c = cross(kind, mode, 0.1);
      if (c.lit || !c.there) bad.push(`${kind} ${mode}${c.lit ? ' burnt' : ''}${c.there ? '' : ' never there'} ${c.near.toFixed(2)} m`);
    }
  }
  check(`people and beasts walking straight at a campfire go round it${where}`, bad.length === 0, bad.join(', '));

  // Walled in to a passage the width of the fire.
  const wall = (on: boolean): void => {
    for (let i = -4; i <= 4; i++) for (const j of [-1, 1]) for (let k = 0; k < 3; k++) s.volume.set(X + i, Y + j, Math.floor(at.z + 0.01) + k, on ? CUBE : 0, STONE);
  };
  wall(true);
  const tight = cross('delver', 'goto', 0);
  wall(false);
  check(`in a passage it fills, they dare it rather than stand before it for good${where}`, tight.near < 0.6, `nearest ${tight.near.toFixed(2)} m`);

  // Lit under somebody standing about.
  clear();
  const idler = spawn('packShellback', X + 0.7, Y + 0.5, at);
  spawn('campfire', X + 0.5, Y + 0.5, { ...at, stored: [{ id: 'log', count: 6 }] });
  if (idler.ai) Object.assign(idler.ai, { think: 200, mode: 'graze', goal: null });
  run(sim, 30);
  const out = Math.hypot(idler.pos.x - X - 0.5, idler.pos.y - Y - 0.5);
  check(`one with a fire lit under it is out of it at once${where}`, out > 0.85 && !idler.dead, `${out.toFixed(2)} m after 1.5 s`);

  // A line of burning ground with a gap at one end.
  clear();
  const burn = (): void => {
    for (let j = -3; j <= 1; j++) ctx.matter.set('fire', X, Y + j, Z, 200);
  };
  const e = spawn('delver', X - 4, Y + 0.5, at);
  let trod = false;
  let past = false;
  for (let t = 0; t < 300 && !past; t++) {
    burn();
    if (e.ai) Object.assign(e.ai, { think: 50, mode: 'goto', goal: { x: X + 6, y: Y + 0.5 } });
    run(sim, 1);
    trod ||= Math.floor(e.pos.x) === X && e.pos.y > Y - 3 && e.pos.y < Y + 2;
    past = e.pos.x > X + 4;
  }
  check(`burning ground is gone round too${where}`, past && !trod, `${past ? 'past' : 'not past'}${trod ? ', through the flames' : ''}`);

  if (!raised) {
    // A band making camp where they stand.
    clear();
    const g = { ...newGroup(ctx, 900, 'lampCrew', { x: X + 0.5, y: Y + 0.5 }), stage: 'out' as const, size: 3 };
    const folk: Entity[] = [spawn('delver', X + 0.6, Y + 0.5, at), spawn('delver', X - 0.8, Y + 0.5, at)];
    for (const o of folk) if (o.ai) o.ai.band = g.id;
    Object.assign(g, { journey: 'upStair', live: folk.map((o) => o.id), to: { x: X + 0.5, y: Y + 0.5 }, via: undefined });
    run(sim, 1);
    groundWay.keep(ctx, g, [me]);
    const fire = [...s.entities.values()].find((o) => o.def === 'campfire');
    const gap = Math.min(...folk.map((o) => Math.hypot(o.pos.x - (fire?.pos.x ?? 0), o.pos.y - (fire?.pos.y ?? 0))));
    check('a band making camp lights its fire beside their feet, not under them', !!fire && gap > 1, fire ? `${gap.toFixed(2)} m from the nearest` : `no fire, ${g.stage}`);
  }
}
if (failures()) throw new Error(`${failures()} heat check(s) failed`);
