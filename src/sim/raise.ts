// Raises a building in front of someone with its door toward them, clears the plants in its way and sets its furniture (cheats and kits)
import type { Entity, SimContext, StructureDef, StructureReport } from '../types';

/** Raised `distance` m ahead of `e`; furniture spawned is handed to `placed` (a kit claims a home by its bed). */
export function raiseFacing(ctx: SimContext, def: StructureDef, e: Entity, distance: number, placed?: (o: Entity) => void): StructureReport {
  const { tiles, content } = ctx;
  const lookX = Math.cos(e.angle);
  const lookY = Math.sin(e.angle);
  const rot = facingRot(e);
  const ax = Math.floor(e.pos.x + lookX * distance);
  const ay = Math.floor(e.pos.y + lookY * distance);
  const r = ctx.build(def, { x: ax, y: ay, rot, anchor: 'door', ground: (x, y) => tiles.ground(x, y) });
  for (let x = r.x0 - 1; x <= r.x1 + 1; x++) {
    for (let y = r.y0 - 1; y <= r.y1 + 1; y++) if (tiles.blocked(x + 0.5, y + 0.5) || tiles.info(x, y).shape === 'billboard') tiles.setKind(x, y, content.tileIds.grass ?? 0);
  }
  for (const f of r.furnishings) {
    const o = ctx.spawn(f.thing, f.x, f.y, { z: f.z, prevZ: f.z, angle: f.angle });
    placed?.(o);
  }
  return r;
}

/** Quarter turns that face a structure's front (local -y) toward `e`. */
export function facingRot(e: Entity): number {
  const lookX = Math.cos(e.angle);
  const lookY = Math.sin(e.angle);
  const fronts: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  let rot = 0;
  let best = -Infinity;
  fronts.forEach(([fx, fy], r) => {
    const score = -(fx * lookX + fy * lookY);
    if (score > best) {
      best = score;
      rot = r;
    }
  });
  return rot;
}
