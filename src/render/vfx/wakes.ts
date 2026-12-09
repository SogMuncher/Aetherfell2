// Bodies near the eye each frame, at their drawn (in-between ticks) place with a smoothed velocity: the water's wakes and the surface fog.
import type { Entity, ReadonlyTiles, SimState } from '../../types';
import { CONTENT, thingDef } from '../../content';
import type { Ripples } from '../gpu/gpuWater';

const REACH = 60;
const MOST = 48;

export interface NearBody {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  radius: number;
}

export class Wakes {
  private readonly seen = new Map<number, { x: number; y: number; vx: number; vy: number }>();
  private readonly near: { e: Entity; d: number; x: number; y: number; z: number }[] = [];
  /** The nearest bodies this frame (smoothed velocity), for anything else that reacts to motion. */
  readonly bodies: NearBody[] = [];

  collect(state: SimState, tiles: ReadonlyTiles, cx: number, cy: number, alphaOf: (e: Entity) => number, dt: number, out: Ripples): void {
    out.clearWakes();
    this.near.length = 0;
    for (const e of state.entities.values()) {
      if (e.dead) continue;
      const a = alphaOf(e);
      const x = e.prev.x + (e.pos.x - e.prev.x) * a;
      const y = e.prev.y + (e.pos.y - e.prev.y) * a;
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d > REACH * REACH) continue;
      this.near.push({ e, d, x, y, z: e.prevZ + (e.z - e.prevZ) * a });
    }
    this.near.sort((p, q) => p.d - q.d);
    const keep = new Set<number>();
    this.bodies.length = 0;
    for (const n of this.near) {
      if (this.bodies.length >= MOST) break;
      let s = this.seen.get(n.e.id);
      if (!s) {
        s = { x: n.x, y: n.y, vx: 0, vy: 0 };
        this.seen.set(n.e.id, s);
      }
      const k = dt > 0 ? 1 - Math.exp(-dt * 6) : 0;
      if (dt > 0) {
        s.vx += ((n.x - s.x) / dt - s.vx) * k;
        s.vy += ((n.y - s.y) / dt - s.vy) * k;
      }
      s.x = n.x;
      s.y = n.y;
      keep.add(n.e.id);
      const b = thingDef(CONTENT, n.e.def).body;
      this.bodies.push({ id: n.e.id, x: n.x, y: n.y, z: n.z, vx: s.vx, vy: s.vy, radius: b.radius });
      const lvl = tiles.waterLevel(n.x, n.y);
      const inf = tiles.info(n.x, n.y);
      if (tiles.ground(n.x, n.y) >= lvl || !inf.liquid) continue;
      // Only what breaks the surface stirs it: not a body above it (a deck) nor one swimming deep below.
      const deep = Math.min(1, (lvl - n.z) / Math.max(0.1, b.height * 0.5));
      if (deep <= 0 || n.z + b.height < lvl - 0.3) continue;
      out.wade(n.x, n.y, s.vx, s.vy, b.radius, deep);
    }
    for (const id of this.seen.keys()) if (!keep.has(id)) this.seen.delete(id);
  }
}
