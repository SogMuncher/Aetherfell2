// Checks the performance recorder on made-up frames: parts timed without what is inside them, hitches blamed on the right part, the report small however long the session, and the game put back as it was
import { Simulation, createState } from '../src/sim';
import { Meter } from '../src/profiler/meter';
import { Probes, type Watched } from '../src/profiler/probes';
import { writeReport } from '../src/profiler/report';
import { type Scene, Spread, Tally } from '../src/profiler/tally';

function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
}

{
  let t = 0;
  const m = new Meter(() => t);
  const [a, b] = [m.section('outer'), m.section('inner')];
  m.next(0);
  m.begin(a);
  t = 3;
  m.begin(b);
  t = 8;
  m.end();
  t = 10;
  m.end();
  const f = m.next(16);
  check('a part is timed without the part inside it', f?.self[a] === 5 && f.self[b] === 5 && f.ms === 16, `${f?.self.join()}`);
}

{
  // A graphics card that answers two frames late and, like a real one, runs one stopwatch at a time.
  let [t, open, broke, answered] = [0, null as { from: number; ms: number } | null, false, 0];
  const asked: { from: number; ms: number }[] = [];
  const card = {
    QUERY_RESULT_AVAILABLE: 1, QUERY_RESULT: 2,
    getExtension: () => ({ TIME_ELAPSED_EXT: 3, GPU_DISJOINT_EXT: 4 }),
    createQuery: () => ({ from: 0, ms: 0 }),
    deleteQuery: () => {},
    beginQuery: (_: number, q: { from: number; ms: number }) => {
      if (open) broke = true;
      open = q;
      q.from = t;
      asked.push(q);
    },
    endQuery: () => {
      if (!open) broke = true;
      else open.ms = t - open.from;
      open = null;
    },
    getQueryParameter: (q: { ms: number }, what: number) => (what === 1 ? asked.indexOf(q as never) < answered : q.ms * 1e6),
    getParameter: () => false,
  };
  const m = new Meter(() => t);
  const [all, land, grass] = [m.section('gpu.draw'), m.section('gpu.land'), m.section('gpu.grass')];
  m.useCard(card as unknown as WebGL2RenderingContext);
  let [whole, split, frames, right] = [0, 0, 0, true];
  const counts: number[] = [];
  for (let i = 0; i < 100; i++) {
    t = i * 20;
    m.next(t);
    counts.push(asked.length);
    answered = counts[Math.max(0, i - 2)] ?? 0;
    m.settle((f) => {
      frames++;
      if (f.gpu !== 10) right = false;
      if (!f.split) return void whole++;
      split++;
      if (f.passes[all] !== 3 || f.passes[land] !== 5 || f.passes[grass] !== 2) right = false;
    });
    m.beginDraw(all);
    t += 1;
    m.beginDraw(land);
    t += 3;
    m.beginDraw(grass);
    t += 2;
    m.endDraw();
    t += 2;
    m.endDraw();
    t += 2;
    m.endDraw();
  }
  check('the graphics card is timed whole and pass by pass, one stopwatch at a time', right && !broke && split > 3 && whole > 80 && frames > 95, `${whole} whole, ${split} split`);
}

{
  const s = new Spread();
  for (let i = 0; i < 990; i++) s.add(10);
  for (let i = 0; i < 10; i++) s.add(200);
  const [mid, low] = [s.at(0.5), s.slowest(0.01)];
  check('long frames are not averaged away', Math.abs(mid - 10) < 0.6 && Math.abs(low - 200) < 12, `usual ${mid.toFixed(1)}, slowest 1% ${low.toFixed(0)}`);
}

/** `minutes` of play at 60 a second: a stall of one part now and then, one of the graphics card, one nobody here caused. */
function session(minutes: number): string {
  let t = 0;
  const m = new Meter(() => t);
  const names = Array.from({ length: 90 }, (_, i) => m.section(`part.number${i}`));
  const tally = new Tally(m.names);
  for (let i = 0; i < minutes * 3600; i++) {
    const ms = i % 600 === 599 ? 80 : i % 1500 === 1499 ? 60 : i % 2500 === 2499 ? 70 : 16.7;
    const f = { t0: t, ms, self: new Float64Array(names.length).fill(0.05), gpu: ms === 60 ? 55 : 6, split: i % 16 === 0, passes: new Float64Array(names.length).fill(0.1), page: 0.5, steps: 1 };
    if (ms === 80) f.self[7] = 65;
    const scene: Scene = { place: `place ${Math.floor(i / 900) % 40}`, x: i, y: -i, hour: 12, rain: 0, things: 900, lively: 80, jobs: 3, lines: 200 };
    tally.add(f, t / 1000, scene, '@100,100 4m/s things 900 hitx3 footstepx4');
    t += ms;
  }
  return writeReport(tally, m.names, { build: 'x', seconds: t / 1000, lines: [], own: 0.01, scripts: [], events: [], missing: [] });
}
const [short, long] = [session(2), session(60)];
const causes = short.slice(short.indexOf('# HITCHES'), short.indexOf('# WORST'));
check('a stall is blamed on the part that stalled', /part\.number7: 1\dx/.test(causes), causes.split('\n')[1]);
check('a stall of the graphics card is told from one outside the game', /GPU: \dx/.test(causes) && /outside the game[^:]*: \dx/.test(causes));
check('the report stays small however long the session', long.length < 9000 && long.length < short.length * 1.6, `${short.length} and ${long.length} letters`);

{
  const sim = new Simulation(createState(7));
  sim.enqueue({ type: 'join', playerId: 'local', name: 'A' });
  sim.step();
  const was = [...Object.values(sim['systems']), ...sim['early']['early'], sim.step];
  const m = new Meter();
  const probes = new Probes(m, {});
  // Only the world is real here; the rest is what the browser brings.
  const none = {};
  probes.attach({ play: none, input: none, autosave: none, audio: none, ui: none, jobs: none, sim, view: none } as unknown as Watched);
  m.next(performance.now());
  for (let i = 0; i < 20; i++) sim.step();
  const f = m.next(performance.now());
  const timed = m.names.filter((_, i) => (f?.self[i] ?? 0) > 0);
  check('the systems of a real world step are timed by name', ['sim.step', 'sim.physics', 'sim.world', 'sim.weather', 'sim.query.rebuild'].every((n) => timed.includes(n)), `${timed.length} parts`);
  probes.detach();
  const is = [...Object.values(sim['systems']), ...sim['early']['early'], sim.step];
  check('stopped, the game runs as it was', was.every((x, i) => x === is[i]) && !Object.hasOwn(sim, 'step'));
}
