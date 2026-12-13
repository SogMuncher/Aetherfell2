// CO-OP IN A CROWD: a friend standing in a megacity, what each update to them weighs and costs the host to make
import { find, run, visit, world } from './siteKit';
import { packFast, snapshotFor } from '../src/net/messages';

/** Caps on one update to one friend in the busiest place there is (packed bytes; host ms to make it). */
const MAX_BYTES = 320 * 1024;
const MAX_MS = 250;

let failed = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

const { sim, me } = world(1234);
const city = find(sim, 'megacity');
check('a megacity exists to stand in', !!city);
if (city) {
  visit(sim, me, city);
  const loc = () => sim.state.locations.find((l) => l.name === city.name);
  for (let quiet = 0, t = 0; quiet < 5 && t < 20 * 240; t++) {
    run(sim, 1);
    quiet = loc()?.populated && loc()?.patch === undefined ? quiet + 1 : 0;
  }
  sim.enqueue({ type: 'join', playerId: 'friend', name: 'Friend' });
  sim.step();
  const sizes: number[] = [];
  const times: number[] = [];
  let things = 0;
  for (let u = 0; u < 8; u++) {
    run(sim, 2, () => ({ forward: 1 }));
    const t0 = performance.now();
    const snap = snapshotFor(sim.state, 'friend', 220);
    const bytes = packFast({ t: 'snap', snap }).length;
    times.push(performance.now() - t0);
    sizes.push(bytes);
    things = snap.entities.length;
  }
  const kb = (n: number): string => `${(n / 1024).toFixed(0)} KB`;
  const worst = Math.max(...sizes.slice(1));
  times.sort((a, b) => a - b);
  const mid = times[Math.floor(times.length / 2)] ?? 0;
  console.log(`${city.name}: ${things} things near the friend, ${kb(worst)} per update at worst, ${mid.toFixed(1)} ms to make`);
  check('an update to a friend in a megacity stays under its size cap', worst <= MAX_BYTES, `${kb(worst)} (cap ${kb(MAX_BYTES)})`);
  check('making it stays under its time cap', mid <= MAX_MS, `${mid.toFixed(1)} ms (cap ${MAX_MS})`);
}
if (failed) throw new Error(`${failed} crowd check(s) failed`);
