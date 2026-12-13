// The ghost of a kit's building while it is being raised: its outline of faint motes where it will stand, turning as the raiser turns (content/kitPlan.ts)
import type { SimState } from '../../types';
import { CONTENT, kitSite } from '../../content';
import { fx } from './particleKinds';
import type { MoteSink } from './thingEmitters';

/** Metres: gap between motes, height of the corner posts, how far off it is drawn; seconds between lays (each lay lives `kitGhost`'s life). */
const GHOST = { gap: 0.5, post: 2.6, range: 60, every: 0.25 } as const;

let wait = 0;

export function emitKitGhosts(out: MoteSink, state: SimState, camX: number, camY: number, dt: number): void {
  wait -= dt;
  if (wait > 0) return;
  wait = GHOST.every;
  const look = fx('kitGhost');
  for (const id of Object.values(state.players)) {
    const e = state.entities.get(id);
    const w = e?.actor?.working;
    const def = w ? CONTENT.structures[CONTENT.recipes[w.recipe]?.makes.structure ?? ''] : undefined;
    if (!e || !def || Math.hypot(e.pos.x - camX, e.pos.y - camY) > GHOST.range) continue;
    const b = kitSite(def, e, CONTENT.rules.crafting.kitDistance);
    const x0 = b.x0;
    const y0 = b.y0;
    const x1 = b.x1 + 1;
    const y1 = b.y1 + 1;
    const z = e.z + 0.05;
    const edge = (ax: number, ay: number, bx: number, by: number): void => {
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / GHOST.gap));
      for (let i = 0; i <= n; i++) out.one(look, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, z, 0, 0, 0);
    };
    edge(x0, y0, x1, y0);
    edge(x1, y0, x1, y1);
    edge(x1, y1, x0, y1);
    edge(x0, y1, x0, y0);
    for (const [cx, cy] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) for (let h = GHOST.gap; h <= GHOST.post; h += GHOST.gap) out.one(look, cx, cy, z + h, 0, 0, 0);
    out.one(look, b.x + 0.5, b.y + 0.5, z + 0.3, 0, 0, 0);
  }
}
