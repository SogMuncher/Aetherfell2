// SPLASHES: falling, wading and swinging into water stir it by the body's or weapon's own data; a 3D floor over it keeps it calm.
import { Simulation, createState } from '../src/sim';
import { tileCode } from '../src/content/tiles';
import { emptyInput, shapeByte } from '../src/types';
import type { Entity, InputSnapshot, SimEvent } from '../src/types';
import { shapeId } from '../src/content/shapes';
import { landOf } from '../src/sim/world/terrain';

let failed = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}
type Splash = Extract<SimEvent, { type: 'splash' }>;

function findRiver(seed: number): { x: number; y: number; level: number } | null {
  const land = landOf(seed);
  for (let y = -2400; y < 2400; y += 7) {
    for (let x = -2400; x < 2400; x += 7) {
      const s = land.waterSpotAt(x, y);
      if (!s || s.edge > -s.span * 0.5 || s.level < 5 || s.span < 6) continue;
      const cx = Math.floor(x) + 0.5;
      const cy = Math.floor(y) + 0.5;
      const c = land.waterSpotAt(cx, cy);
      if (c && c.edge < -2 && land.rawGround(cx, cy, 3) < c.level - 1.5) return { x: cx, y: cy, level: c.level };
    }
  }
  return null;
}

const r = findRiver(1);
if (!r) check('a deep river to splash in', false);
else {
  const sim = new Simulation(createState(1));
  sim.enqueue({ type: 'join', playerId: 'local', name: 'Tester' });
  sim.step();
  const id = sim.state.players['local'];
  const me: Entity | undefined = id !== undefined ? sim.state.entities.get(id) : undefined;
  if (!me) throw new Error('no player');
  for (const e of [...sim.state.entities.values()]) if (!e.player && Math.hypot(e.pos.x - r.x, e.pos.y - r.y) < 80) sim.state.entities.delete(e.id);
  let seq = 0;
  const run = (n: number, f: (i: number) => Partial<InputSnapshot> = () => ({})): Splash[] => {
    const out: Splash[] = [];
    for (let i = 0; i < n; i++) {
      sim.enqueue({ type: 'input', playerId: 'local', input: { ...emptyInput(seq++, me.angle), ...f(i) } });
      for (const ev of sim.step()) if (ev.type === 'splash') out.push(ev);
    }
    return out;
  };
  const drop = (h: number): Splash[] => {
    me.pos.x = me.prev.x = r.x;
    me.pos.y = me.prev.y = r.y;
    me.z = me.prevZ = r.level + h;
    me.vel.x = me.vel.y = me.vz = 0;
    return run(50).filter((s) => s.vz < 0);
  };
  const low = drop(1.2);
  const high = drop(6);
  const big = high[0];
  check('a body falling into the river splashes at its surface, going down', !!big && Math.abs(big.z - r.level) < 0.05 && big.vz < -2, big ? `z ${big.z.toFixed(2)} river ${r.level.toFixed(2)} vz ${big.vz.toFixed(1)}` : 'none');
  check('a harder fall makes a stronger splash (force from mass and speed)', !!big && (low[0]?.force ?? 0) < big.force, `${low[0]?.force.toFixed(2) ?? 'none'} vs ${big?.force.toFixed(2)}`);
  check('the splash is as big as the body', !!big && big.r > 0.1 && big.r < 1);
  const wake = run(40, () => ({ forward: 1 })).filter((s) => s.vz === 0);
  check('swimming along leaves a wake now and then, running the way it moves', wake.length >= 2 && wake.length <= 10 && Math.hypot(wake[0]?.vx ?? 0, wake[0]?.vy ?? 0) > 0.5, `${wake.length} wakes`);
  run(30);
  const swing = (dir: InputSnapshot['swingDir']): Splash | undefined => {
    if (me.player) me.player.stamina = 100;
    return [...run(2, () => ({ attack: true, swingDir: dir })), ...run(30, () => ({ swingDir: dir }))].find((s) => s.vz <= 0 && Math.hypot(s.vx, s.vy) + Math.abs(s.vz) > 3);
  };
  const chop = swing('overhead');
  const sweep = swing('right');
  check('a chop into the water slaps down into it', !!chop && -chop.vz > Math.hypot(chop.vx, chop.vy), chop ? `down ${(-chop.vz).toFixed(1)} across ${Math.hypot(chop.vx, chop.vy).toFixed(1)}` : 'none');
  check('a sweep through the water sprays across it', !!sweep && Math.hypot(sweep.vx, sweep.vy) > -sweep.vz, sweep ? `down ${(-sweep.vz).toFixed(1)} across ${Math.hypot(sweep.vx, sweep.vy).toFixed(1)}` : 'none');
  // A 3D floor (a deck, a raft) over the water: landing on it is landing on a floor, no splash.
  const z0 = Math.floor(r.level) + 1;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) sim.state.volume.set(Math.floor(r.x) + i, Math.floor(r.y) + j, z0, shapeByte(shapeId('cube'), 0), tileCode('stoneWall'));
  const onDeck = drop(z0 + 4 - r.level);
  check('a body landing on a 3D floor over the water makes no splash', onDeck.length === 0 && me.z > r.level, `${onDeck.length} splashes, z ${me.z.toFixed(2)}`);
}
if (failed) throw new Error(`${failed} splash check(s) failed`);
console.log('all splash checks passed');
