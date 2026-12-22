// The sea as it stands this frame: its swell for the water shaders and for whatever is drawn afloat, and the hulls near the eye that keep it out
import type { CraftDef, Entity, ReadonlyTiles, SimState, SwellWave } from '../../types';
import { TICK_RATE, swellAt, swellHeight, swellShare, swellWaves } from '../../types';
import { CONTENT, rainAt, thingDef } from '../../content';
import { GPU_SWELL, type HullShape, type Swell } from '../gpu/gpuSwell';
import { poseBetween } from '../lighting';

const NEAR = 90;

/** Half the width inside her at `ribs` places from stern to bow, read from the hull's own cells just over its floorboards. */
export function ribsOf(cd: CraftDef): { x0: number; length: number; yc: number; ribs: number[] } | null {
  const f = cd.float;
  if (!f) return null;
  const yc = (f.keel[1] + f.keel[3]) / 2;
  const wide = (x: number): number => {
    let w = 0;
    for (const b of cd.hull) {
      if (!b.shape || x < b.from[0] || x >= b.to[0] || f.line - 0.3 < b.from[2] || f.line - 0.3 >= b.to[2]) continue;
      w = Math.max(w, Math.min(b.to[1] - yc, yc - b.from[1], f.keel[3] - yc), b.to[1] <= yc ? yc - b.from[1] : b.from[1] >= yc ? b.to[1] - yc : 0);
    }
    return w;
  };
  let [x0, x1] = [f.keel[0], f.keel[2]];
  while (x0 < x1 && wide(x0 + 0.1) < 0.4) x0 += 0.25;
  while (x1 > x0 && wide(x1 - 0.1) < 0.4) x1 -= 0.25;
  const length = x1 - x0;
  if (length < 1) return null;
  const n = GPU_SWELL.ribs - 1;
  // (A little inside her planks, so no seam opens along them.)
  const ribs = Array.from({ length: n + 1 }, (_, k) => Math.max(0, wide(Math.min(x1 - 0.1, Math.max(x0 + 0.1, x0 + (length * k) / n))) - 0.12));
  return { x0, length, yc, ribs };
}

export class SeaSurface {
  private waves: SwellWave[] = [];
  private readonly shapes = new Map<string, ReturnType<typeof ribsOf>>();

  constructor(private readonly out: Swell) {}

  /** Works out this frame's waves (`alpha`: how far it is from the last tick to the next) and the nearest hulls. */
  step(state: SimState, x: number, y: number, alpha: number, alphaOf: (e: Entity) => number): void {
    const R = CONTENT.rules.sea.swell;
    const w = state.weather;
    const rain = rainAt(CONTENT.sky, w, x, y, 0);
    this.waves = swellWaves(R, w.wind, rain, (state.tick - 1 + alpha) / TICK_RATE);
    const near: { d: number; h: HullShape }[] = [];
    for (const e of state.entities.values()) {
      if (!e.craft || e.dead) continue;
      const d = Math.hypot(e.pos.x - x, e.pos.y - y);
      const cd = d < NEAR ? thingDef(CONTENT, e.def).craft : undefined;
      if (!cd?.float) continue;
      let s = this.shapes.get(e.def);
      if (s === undefined) this.shapes.set(e.def, (s = ribsOf(cd)));
      if (!s) continue;
      const at = poseBetween(e, alphaOf(e));
      const flood = e.craft.flood ?? 0;
      near.push({ d, h: { x: at.x, y: at.y, yaw: at.yaw, pivot: [cd.pivot[0], cd.pivot[1]], ...s, wet: at.z + cd.float.line + flood * (cd.float.rim + 0.1 - cd.float.line) } });
    }
    near.sort((a, b) => a.d - b.d);
    this.out.set(this.waves, swellHeight(R, w.wind, rain), near.map((n) => n.h));
  }

  /** How far the water stands over its still level at a spot (0 off the open sea). */
  lift(tiles: ReadonlyTiles, x: number, y: number): number {
    const share = swellShare(tiles, CONTENT.rules.sea.swell, x, y);
    return share > 0 ? share * swellAt(this.waves, x, y) : 0;
  }
}
