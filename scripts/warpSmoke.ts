// AIR WARPS: blasts throw a ring of bent air that spreads and dies, small blows none; big fires shimmer, only the nearest few (the post pass draws them)
import { packKey } from '../src/types';
import { AIR_WARPS } from '../src/content/airWarps';
import { AirWarps, WARP_STRIDE } from '../src/render/vfx/airWarps';
import { check, failures, world } from './smokeKit';

const { sim, me } = world();
const w = new AirWarps();
const x = me.pos.x, y = me.pos.y;
w.onEvent({ type: 'spellBurst', spell: 'x', x: x + 4, y, z: me.z + 1 }, sim.state, 10);
w.onEvent({ type: 'hit', target: me.id, source: me.id, damage: 3, blocked: false, parried: false, x, y, z: me.z + 1, power: 0.2 }, sim.state, 10);
w.collect(sim.state, sim.tiles, x, y, 10.1);
const age0 = w.data[6] ?? 0, bend0 = w.data[5] ?? 0;
check('a spell blast throws one ring of bent air; a light blow throws none', w.count === 1 && (w.data[4] ?? 1) === 0 && Math.abs((w.data[0] ?? 0) - x - 4) < 1e-6, `${w.count} warps`);
w.collect(sim.state, sim.tiles, x, y, 10.3);
check('  ... which spreads and fades as it goes', w.count === 1 && (w.data[6] ?? 0) > age0 && (w.data[5] ?? 0) < bend0, `age ${(w.data[6] ?? 0).toFixed(2)}, bend ${(w.data[5] ?? 0).toFixed(2)}`);
w.collect(sim.state, sim.tiles, x, y, 11);
check('  ... and is gone once its time is up', w.count === 0, `${w.count}`);
for (let i = 0; i < 10; i++) sim.state.burning.add(packKey(Math.floor(x) + 2 + i * 2, Math.floor(y)));
w.collect(sim.state, sim.tiles, x, y, 12);
let nearest = true;
for (let i = 0; i < w.count; i++) if ((w.data[i * WARP_STRIDE + 4] ?? 0) !== 1 || (w.data[i * WARP_STRIDE] ?? 0) > x + 2 + AIR_WARPS.heat.most * 2 + 1) nearest = false;
check('a row of burning ground shimmers over its nearest few spots only', w.count === AIR_WARPS.heat.most && nearest, `${w.count} warps`);
if (failures()) throw new Error(`${failures()} warp check(s) failed`);
console.log('all warp checks passed');
