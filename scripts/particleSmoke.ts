// PARTICLES: every effect's particles move in the one particle system by their kind's data (weight, wind, bounce, landing), on ground and on a 3D cell
import { CONTENT } from '../src/content';
import { tileCode } from '../src/content/tiles';
import { shapeId } from '../src/content/shapes';
import { shapeByte } from '../src/types';
import { Particles } from '../src/render/vfx/particles';
import { PARTICLE_RULES } from '../src/content/particles';
import { check, failures, world } from './smokeKit';

for (const onCell of [false, true]) {
  const { sim, me } = world();
  const at = onCell ? ' (3D cell)' : '';
  const x = Math.floor(me.pos.x) + 0.5, y = Math.floor(me.pos.y) + 0.5;
  let fz = sim.tiles.ground(x, y);
  if (onCell) {
    const z0 = Math.floor(fz) + 3;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) sim.state.volume.set(Math.floor(x) + i, Math.floor(y) + j, z0, shapeByte(shapeId('cube'), 0), tileCode('stoneWall'));
    fz = z0 + 1;
  }
  const p = new Particles();
  const m = p.motes;
  const step = (s: number, wind = { x: 0, y: 0 }): void => { for (let t = 0; t < s * 60; t++) p.update(1 / 60, wind, sim.tiles, sim.state.volume); };
  const one = (kind: 'spark' | 'smoke' | 'dust', vz: number): void => p.spawn({ kind, x, y, z: fz + 1, vx: 0, vy: 0, vz, life: 3, size: 0.6, r: 200, g: 100, b: 50, glow: kind === 'spark' });
  one('spark', 3);
  let top = 0, low = Infinity;
  for (let t = 0; t < 30; t++) { step(1 / 60); top = Math.max(top, m.data[2] ?? 0); low = Math.min(low, m.data[2] ?? Infinity); }
  check(`a spark flies up, falls by its weight and stops on the floor${at}`, top > fz + 1.3 && low >= fz - 1e-3, `top ${(top - fz).toFixed(2)}, low ${(low - fz).toFixed(2)}`);
  step(1);
  check(`  ... and dies soon after it lands (its kind's landLife)${at}`, m.count === 0, `${m.count} left`);
  one('smoke', 0);
  step(1, { x: 3, y: 0 });
  check(`smoke rises and the wind carries it${at}`, (m.data[2] ?? 0) > fz + 1 && (m.data[0] ?? 0) > x + 1, `dz ${((m.data[2] ?? 0) - fz - 1).toFixed(2)}, dx ${((m.data[0] ?? 0) - x).toFixed(2)}`);
  const size = m.data[3] ?? 0;
  check(`every particle is whole pixels, no bigger than its kind allows${at}`, Math.abs(size - CONTENT.particles.smoke.pixels * PARTICLE_RULES.pixel) < 1e-6, `${size}`);
}
if (failures()) throw new Error(`${failures()} particle check(s) failed`);
console.log('all particle checks passed');
