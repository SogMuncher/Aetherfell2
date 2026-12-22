// The water a hull shoulders aside: a bow wave and its V, a churned trail astern, spray off the bow at speed, and a burst of it when she comes down hard on a wave
import type { Entity, SimEvent } from '../../types';
import { CONTENT, thingDef } from '../../content';
import type { Ripples } from '../gpu/gpuWater';
import { emitSplash } from './splashEmitter';
import type { MoteSink } from './thingEmitters';

/** Metres of way between two points of her trail (shares of her half beam), and speeds (m/s): from which she throws spray, and the drop that slams. */
const HULL_WAKE = { step: 0.6, spray: 1.8, every: 0.16, slam: 0.7 };

interface Track {
  sx: number;
  sy: number;
  sprayIn: number;
  fell: number;
}
const drop: Extract<SimEvent, { type: 'splash' }> = { type: 'splash', x: 0, y: 0, z: 0, force: 0, r: 0, vx: 0, vy: 0, vz: 0 };

export class HullWakes {
  private readonly tracks = new Map<number, Track>();

  /** One hull this frame, at its drawn place with its smoothed velocity, in water standing at `lvl`. */
  step(e: Entity, x: number, y: number, vx: number, vy: number, lvl: number, dt: number, time: number, out: Ripples, spray: Pick<MoteSink, 'one'>): void {
    const cd = thingDef(CONTENT, e.def).craft;
    const f = cd?.float;
    if (!cd || !f || !e.craft) return;
    const half = (f.keel[3] - f.keel[1]) / 2;
    const [cos, sin] = [Math.cos(e.angle), Math.sin(e.angle)];
    const v = Math.hypot(vx, vy);
    const way = vx * cos + vy * sin >= 0 ? 1 : -1;
    // Her stem and her stern, whichever way she is going.
    const lead = (way > 0 ? f.keel[2] : f.keel[0]) - cd.pivot[0] - way * half * 0.9;
    const tail = (way > 0 ? f.keel[0] : f.keel[2]) - cd.pivot[0] + way * half * 0.3;
    out.wade(x + cos * lead, y + sin * lead, vx, vy, half * 0.75, 1);
    const [sx, sy] = [x + cos * tail, y + sin * tail];
    let t = this.tracks.get(e.id);
    if (!t || Math.hypot(sx - t.sx, sy - t.sy) > 12) this.tracks.set(e.id, (t = { sx, sy, sprayIn: 0, fell: 0 }));
    const step = Math.max(0.3, half * HULL_WAKE.step);
    for (let k = 0; k < 6; k++) {
      const gap = Math.hypot(sx - t.sx, sy - t.sy);
      if (gap < step) break;
      t.sx += ((sx - t.sx) / gap) * step;
      t.sy += ((sy - t.sy) / gap) * step;
      out.trail(t.sx, t.sy, half * 0.8 * Math.min(1, 0.35 + v / 4), time);
    }
    const [bx, by] = [x + cos * (lead + way * half * 0.7), y + sin * (lead + way * half * 0.7)];
    t.sprayIn -= dt;
    if (v > HULL_WAKE.spray && t.sprayIn <= 0) {
      t.sprayIn = HULL_WAKE.every / Math.min(2.5, v / HULL_WAKE.spray);
      const s = Math.random() < 0.5 ? 1 : -1;
      emitSplash(spray, Object.assign(drop, { x: bx - sin * s * half * 0.4, y: by + cos * s * half * 0.4, z: lvl, force: Math.min(0.3, v * 0.03), r: 0.2, vx: vx * 0.6 - sin * s * v * 0.5, vy: vy * 0.6 + cos * s * v * 0.5, vz: 0 }));
    }
    t.fell = Math.min(t.fell, e.craft.vz);
    if (e.craft.vz >= -0.05) {
      const hard = Math.min(1, -t.fell / 2.5);
      if (-t.fell > HULL_WAKE.slam) {
        emitSplash(spray, Object.assign(drop, { x: bx, y: by, z: lvl, force: hard * 0.7, r: half * 0.6, vx, vy, vz: -3 - hard * 4 }));
        out.add(bx, by, hard * 0.6, half * 0.6, vx, vy, time);
      }
      t.fell = 0;
    }
  }

  forget(near: ReadonlySet<number>): void {
    for (const id of this.tracks.keys()) if (!near.has(id)) this.tracks.delete(id);
  }
}
