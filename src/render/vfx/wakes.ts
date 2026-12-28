// Bodies near the eye each frame, at their drawn (in-between ticks) place with a smoothed velocity: the water's wakes and the surface fog.
import type { Entity, ReadonlyTiles, SimEvent, SimState } from '../../types';
import { CONTENT, thingDef } from '../../content';
import type { Ripples } from '../gpu/gpuWater';
import { GPU_WAKE } from '../gpu/gpuWaterWake';
import { HullWakes } from './hullWakes';
import type { SeaSurface } from './seaSurface';
import { emitSplash } from './splashEmitter';
import type { MoteSink } from './thingEmitters';
import { thingsNear } from '../../nearby';

const drop: Extract<SimEvent, { type: 'splash' }> = { type: 'splash', x: 0, y: 0, z: 0, force: 0, r: 0, vx: 0, vy: 0, vz: 0 };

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
  private readonly hulls = new HullWakes();
  private readonly seen = new Map<number, { x: number; y: number; vx: number; vy: number; tx: number; ty: number }>();
  private readonly near: { e: Entity; d: number; x: number; y: number; z: number }[] = [];
  /** The nearest bodies this frame (smoothed velocity), for anything else that reacts to motion. */
  readonly bodies: NearBody[] = [];

  collect(state: SimState, tiles: ReadonlyTiles, cx: number, cy: number, alphaOf: (e: Entity) => number, dt: number, time: number, out: Ripples, spray: Pick<MoteSink, 'one'>, sea: SeaSurface): void {
    out.clearWakes();
    this.near.length = 0;
    for (const e of thingsNear(state, cx, cy, REACH)) {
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
        s = { x: n.x, y: n.y, vx: 0, vy: 0, tx: n.x, ty: n.y };
        this.seen.set(n.e.id, s);
      }
      const k = dt > 0 ? 1 - Math.exp(-dt * 6) : 0;
      if (dt > 0) {
        s.vx += ((n.x - s.x) / dt - s.vx) * k;
        s.vy += ((n.y - s.y) / dt - s.vy) * k;
      }
      const px = s.x;
      const py = s.y;
      s.x = n.x;
      s.y = n.y;
      keep.add(n.e.id);
      const b = thingDef(CONTENT, n.e.def).body;
      this.bodies.push({ id: n.e.id, x: n.x, y: n.y, z: n.z, vx: s.vx, vy: s.vy, radius: b.radius });
      const still = tiles.waterLevel(n.x, n.y);
      const lvl = still === 0 ? sea.lift(tiles, n.x, n.y) : still;
      const float = thingDef(CONTENT, n.e.def).craft;
      if (float) {
        if (float.float && tiles.ground(n.x, n.y) < still) this.hulls.step(n.e, n.x, n.y, s.vx, s.vy, lvl, dt, time, out, spray);
        continue;
      }
      const inf = tiles.info(n.x, n.y);
      const deep = tiles.ground(n.x, n.y) >= lvl || !inf.liquid ? 0 : Math.min(1, (lvl - n.z) / Math.max(0.1, b.height * 0.5));
      // Only what breaks the surface stirs it: not a body above it (a deck) nor one swimming deep below.
      if (deep <= 0 || n.z + b.height < lvl - 0.3) {
        s.tx = n.x;
        s.ty = n.y;
        continue;
      }
      out.wade(n.x, n.y, s.vx, s.vy, b.radius, deep);
      // Lay the trail along the path drawn since last frame, each point stamped with the moment the body passed it.
      const step = GPU_WAKE.spacing;
      const fx = n.x - px;
      const fy = n.y - py;
      const len2 = fx * fx + fy * fy;
      for (let k = 0; k < 16; k++) {
        const ex = n.x - s.tx;
        const ey = n.y - s.ty;
        const gap = Math.hypot(ex, ey);
        if (gap < step) break;
        s.tx += (ex / gap) * step;
        s.ty += (ey / gap) * step;
        const along = len2 > 1e-6 ? Math.min(1, Math.max(0, ((s.tx - px) * fx + (s.ty - py) * fy) / len2)) : 1;
        out.trail(s.tx, s.ty, b.radius * deep, time - dt * (1 - along));
        // The drops a wade throws, a few at every trail point (the sim's own wading splash only sounds).
        Object.assign(drop, { x: s.tx, y: s.ty, z: lvl, force: 0.1 * deep, r: b.radius * deep * 0.4, vx: s.vx, vy: s.vy });
        emitSplash(spray, drop);
      }
      if (Math.hypot(n.x - s.tx, n.y - s.ty) > step * 2) {
        s.tx = n.x;
        s.ty = n.y;
      }
    }
    this.hulls.forget(keep);
    for (const id of this.seen.keys()) if (!keep.has(id)) this.seen.delete(id);
  }
}
