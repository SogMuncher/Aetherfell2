// Ghosts of what is being built, in faint motes: a kit's building outline (turning as the raiser turns, content/kitPlan.ts) and the cell or paving laid by hand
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
    const made = w ? CONTENT.recipes[w.recipe]?.makes : undefined;
    const def = CONTENT.structures[made?.structure ?? ''];
    if (!e || !w || !made || Math.hypot(e.pos.x - camX, e.pos.y - camY) > GHOST.range) continue;
    if (w.at) {
      cellGhost(out, look, w.at, made.ground ? 0 : (made.tall ?? 1), made.ground ? 0.06 : 0);
      continue;
    }
    if (!def) continue;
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

/** A box's edges in motes a quarter metre apart: the cell to be laid (`tall` cells high), or a flat square on the ground for paving. */
function cellGhost(out: MoteSink, look: ReturnType<typeof fx>, c: { x: number; y: number; z: number }, tall: number, lift: number): void {
  const step = 0.25;
  const z0 = c.z + lift;
  const zs = tall > 0 ? [z0, z0 + tall] : [z0];
  for (const z of zs) {
    for (let t = 0; t < 1; t += step) {
      out.one(look, c.x + t, c.y, z, 0, 0, 0);
      out.one(look, c.x + 1, c.y + t, z, 0, 0, 0);
      out.one(look, c.x + 1 - t, c.y + 1, z, 0, 0, 0);
      out.one(look, c.x, c.y + 1 - t, z, 0, 0, 0);
    }
  }
  for (let h = step; h < tall; h += step) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) out.one(look, c.x + x, c.y + y, z0 + h, 0, 0, 0);
}
