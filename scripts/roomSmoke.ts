// Room echo checks: open ground is dry, walls on the ground and a roofed 3D-cell room close in, the deep is shut in
import { Tile } from '../src/types';
import { probe } from '../src/audio/room';
import { CUBE, STONE, check, failures, flatten, gz, world } from './matterKit';

const { sim, me } = world();
const X = 7000;
const Y = 7000;
const at = (x: number, y: number): void => {
  me.pos.x = x + 0.5;
  me.pos.y = y + 0.5;
  me.z = sim.tiles.ground(me.pos.x, me.pos.y);
};

flatten(sim, X, Y, 45, Tile.Flagstone);
at(X, Y);
const open = probe(me, sim.matter, false);
check('open ground has little echo', open.enclosed < 0.3, JSON.stringify(open));
check('the same spot below the world counts as shut in', probe(me, sim.matter, true).enclosed > 0.9);

// A ring of ground walls, no roof: walled in around, open above.
const R = 4;
for (let i = -R; i <= R; i++) for (const [x, y] of [[X + i, Y - R], [X + i, Y + R], [X - R, Y + i], [X + R, Y + i]] as const) sim.tiles.setKind(x, y, Tile.StoneWall);
const yard = probe(me, sim.matter, false);
check('a walled yard on the ground echoes some, a small space', yard.enclosed > 0.4 && yard.enclosed < 0.8 && yard.size < 12, JSON.stringify(yard));

// A roofed stone room of 3D cells elsewhere.
const X2 = X + 20;
const z = gz(sim, X2, Y);
for (let j = -3; j <= 3; j++) {
  for (let i = -3; i <= 3; i++) {
    const edge = Math.abs(i) === 3 || Math.abs(j) === 3;
    for (let k = 0; k < 4; k++) if (edge || k === 3) sim.state.volume.set(X2 + i, Y + j, z + k, CUBE, STONE);
  }
}
at(X2, Y);
const room = probe(me, sim.matter, false);
check('a roofed room of 3D cells is shut in and small', room.enclosed > 0.9 && room.size < 5, JSON.stringify(room));

if (failures()) throw new Error(`${failures()} room check(s) failed`);
