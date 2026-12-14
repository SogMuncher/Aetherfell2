// Probe helper (never merged): for a seed, where the probe's scenes are: the nearest megacity and city, and the
// densest forest within 3 km.
import { find } from './siteKit';
import { Simulation, createState } from '../src/sim';
declare const process: { argv: string[] };
const seed = Number(process.argv[2]);
const sim = new Simulation(createState(seed));
const mega = find(sim, 'megacity');
const city = find(sim, 'city');
let best = { x: 0, y: 0, d: -1 };
for (let y = -3000; y <= 3000; y += 64) for (let x = -3000; x <= 3000; x += 64) {
  const g = sim.terrain.rawGround(x, y);
  if (g < 3) continue;
  const b = sim.terrain.biomeAt(x, y, g);
  const d = sim.terrain.treeDensity(x, y, b);
  if (d > best.d) best = { x, y, d };
}
console.log(JSON.stringify({ seed, mega: mega && { x: mega.cx, y: mega.cy, name: mega.name, r: mega.radius }, city: city && { x: city.cx, y: city.cy, name: city.name }, forest: best }));
