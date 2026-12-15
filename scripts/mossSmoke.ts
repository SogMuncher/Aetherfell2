// MOSS: cave tiles carry glowing moss (surface ground none); each footstep or landing sends a ring of light out from the feet, on the ground and on a 3D floor
import { GLOW_MOSS } from '../src/content/glowMoss';
import { tileCode } from '../src/content/tiles';
import { MossRings, MOSS_SHADER, tileMoss } from '../src/render/gpu/gpuMoss';
import { check, failures, world } from './smokeKit';

check('cave floor and cave rock grow glowing moss', tileMoss(tileCode('caveFloor')) > 0.3 && tileMoss(tileCode('caveRock')) > 0.3);
check('grass, sand and plain flagstones grow none', ['grass', 'sand', 'flagstone'].every((t) => tileMoss(tileCode(t)) === 0));
const { sim, me } = world();
const rings = new MossRings();
const at = (i: number): number[] => Array.from(rings.list.subarray(i * 4, i * 4 + 4));
check('no rings before anyone steps', at(0)[3]! < -1e8);
rings.onEvent({ type: 'footstep', entity: me.id, x: me.pos.x + 0.2, y: me.pos.y, surface: 'rock' }, sim.state, 5);
check('a footstep starts a ring at the foot, at the height the walker stands', at(0)[0] === Math.fround(me.pos.x + 0.2) && at(0)[2] === Math.fround(me.z) && at(0)[3] === 5);
me.z += 4; // as if on a 3D floor above
rings.onEvent({ type: 'footstep', entity: me.id, x: me.pos.x, y: me.pos.y, surface: 'planks' }, sim.state, 6);
check('on a 3D floor the ring starts up there, not on the ground below', at(1)[2] === Math.fround(me.z));
rings.onEvent({ type: 'land', entity: me.id, speed: 6 }, sim.state, 7);
check(`a landing sends ${GLOW_MOSS.land} rings at once`, at(2)[3] === 7 && Math.abs(at(3)[3]! - 7) < 0.1);
for (let i = 0; i < GLOW_MOSS.rings + 3; i++) rings.add(0, 0, 0, 10 + i);
const times = Array.from({ length: GLOW_MOSS.rings }, (_, i) => at(i)[3]!);
check(`only the newest ${GLOW_MOSS.rings} rings are kept`, Math.min(...times) >= 10 + 3);
rings.onEvent({ type: 'hit', target: me.id, damage: 1 } as never, sim.state, 30);
check('other events start no ring', Math.max(...Array.from({ length: GLOW_MOSS.rings }, (_, i) => at(i)[3]!)) < 30);
check('the moss shader reads each tile\'s moss and the rings', MOSS_SHADER.includes('surfMossOf(mat)') && MOSS_SHADER.includes('uMossRing'));
failures();
