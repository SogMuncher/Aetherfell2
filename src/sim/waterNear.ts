// Water to drink or dip into: a stream or pool, a cell of it, or a tile it is drawn from (a well)
import { type Entity, type SimContext } from '../types';

/** Whether water lies within `reach` metres of where `e` stands, on its own level. */
export function waterNear(ctx: SimContext, e: Entity, reach: number): boolean {
  const { tiles, matter } = ctx;
  const z = Math.floor(e.z);
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    const [x, y] = [e.pos.x + dx, e.pos.y + dy];
    const g = tiles.ground(x, y);
    if (Math.abs(g - e.z) < 2 && (tiles.info(x, y).spring || (tiles.waterLevel(x, y) > g + 0.1 && !tiles.info(x, y).level))) return true;
    if (tiles.info(x, y).liquid && Math.abs(tiles.waterLevel(x, y) - e.z) < 2) return true;
    for (let k = z - 1; k <= z + 1; k++) if (matter.info(Math.floor(x), Math.floor(y), k)?.liquid) return true;
  }
  return false;
}
