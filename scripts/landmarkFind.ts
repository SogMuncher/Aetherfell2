// Diagnostic only (never merged): prints the nearest city to a point for a seed, and its tallest landmark pieces.
import { createState } from '../src/sim/simState';
import { Simulation } from '../src/sim';
import { siteInRegion } from '../src/sim/world/sites';
import { CONTENT } from '../src/content';
import { farForm } from '../src/sim/buildRolls';

const [seed, px, py] = process.argv.slice(2).map(Number);
const sim = new Simulation(createState(seed!));
const R = 64;
let best: ReturnType<typeof siteInRegion> = null;
let bd = Infinity;
const rx0 = Math.round((px ?? 0) / 512), ry0 = Math.round((py ?? 0) / 512);
for (let ry = ry0 - 12; ry <= ry0 + 12; ry++) for (let rx = rx0 - 12; rx <= rx0 + 12; rx++) {
  const s = siteInRegion(sim.state.seed, rx, ry, (x, y) => sim.terrain.rawGround(x, y, 3));
  if (s?.kind !== 'city') continue;
  const d = Math.hypot(s.cx - (px ?? 0), s.cy - (py ?? 0));
  if (d < bd) { bd = d; best = s; }
}
if (!best) { console.log(JSON.stringify(null)); process.exit(0); }
const tall = best.plan.map((q) => ({ id: q.id, x: q.x + q.fx / 2, y: q.y + q.fy / 2, peak: CONTENT.structures[q.id] ? farForm(CONTENT.structures[q.id]!, q).peak : 0 })).sort((a, b) => b.peak - a.peak).slice(0, 6);
console.log('FIND ' + JSON.stringify({ name: best.name, cx: best.cx, cy: best.cy, radius: best.radius, tall }));
void R;
