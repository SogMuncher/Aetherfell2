// Writes the profiler's report: a few KB of plain text, the most telling first, short to send and to read
import type { Moment, Spread, Stretch, Tally } from './tally';

export interface LongScript {
  t: number;
  ms: number;
  /** What the browser says ran: how it was called, and the function. */
  what: string;
}

export interface About {
  build: string;
  seconds: number;
  /** One line each: the machine, the choices, the world. */
  lines: readonly string[];
  /** ms a frame the profiler itself takes. */
  own: number;
  scripts: readonly LongScript[];
  events: readonly [string, number][];
  missing: readonly string[];
}

const PARTS = 18;
const PASSES = 14;
const PLACES = 10;

const n1 = (v: number): string => (v >= 100 ? v.toFixed(0) : v.toFixed(1));
const n2 = (v: number): string => (v >= 10 ? n1(v) : v.toFixed(2));
const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fps = (ms: number): string => (ms > 0 ? (1000 / ms).toFixed(0) : '-');
const mean = (sum: number, n: number): string => (n ? n1(sum / n) : '-');

/** What holds the frame rate down, on the usual frame. */
function verdict(t: Tally): string {
  const [ms, cpu, page] = [t.frame.at(0.5), t.cpu.mean, t.page.mean];
  const gpu = t.gpu.n ? t.gpu.mean : 0;
  const most = Math.max(cpu + page, gpu);
  if (most < ms * 0.7) return 'the screen or browser sets the pace (room to spare)';
  if (gpu > cpu + page) return 'graphics card';
  return cpu > page ? 'processor, game code' : 'the browser painting the page, or waiting for the graphics card there';
}

/** The parts that cost more here than they do on the whole. */
function dearer(s: Stretch, t: Tally, names: readonly string[]): string {
  const out: [string, number][] = [];
  names.forEach((name, i) => out.push([name, (s.self[i] ?? 0) / Math.max(1, s.frame.n) - (t.parts[i]?.mean ?? 0)]));
  return out.filter(([, v]) => v > 0.15).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} +${n1(v)}`).join(', ');
}

function ranked(names: readonly string[], of: readonly Spread[], most: number): { name: string; s: Spread }[] {
  return names.flatMap((name, i) => {
    const s = of[i];
    return s && s.sum > 0 ? [{ name, s }] : [];
  }).sort((a, b) => b.s.sum - a.s.sum).slice(0, most);
}

function moment(m: Moment, scripts: readonly LongScript[]): string[] {
  const during = scripts.filter((s) => s.t < m.t0 + m.ms && s.t + s.ms > m.t0).sort((a, b) => b.ms - a.ms).slice(0, 2);
  const more = [
    ...m.parts.map(([k, v]) => `${k} +${n1(v)}`),
    ...(m.unknown > 5 ? [`unaccounted ${n1(m.unknown)}`] : []),
    ...during.map((s) => `[${s.what} ${n1(s.ms)}]`),
  ].join(', ');
  return [`${clock(m.at)} ${n1(m.ms)}ms gpu ${m.gpu < 0 ? '?' : n1(m.gpu)} paint ${n1(m.page)} steps ${m.steps} | ${m.place} ${m.note}`, `  ${more || 'nothing measured stood out'}`];
}

export function writeReport(t: Tally, names: readonly string[], a: About): string {
  const F = t.frame;
  const out: string[] = [
    `AETHERFELL PERFORMANCE REPORT 1 | build ${a.build} | ${clock(a.seconds)} min, ${F.n} frames`,
    'All times in ms a frame. Each part is counted without the parts inside it; names are the code\'s own (docs/PROFILER.md).',
    ...a.lines,
    '',
    '# FRAMES',
    `mean ${fps(F.mean)} fps | usual ${n1(F.at(0.5))} | 95% within ${n1(F.at(0.95))} | 99% within ${n1(F.at(0.99))} | worst ${n1(F.max)}`,
    `slowest 1%: ${fps(F.slowest(0.01))} fps | slowest 0.1%: ${fps(F.slowest(0.001))} fps | over 33ms: ${t.over.ms33}, over 50: ${t.over.ms50}, over 100: ${t.over.ms100} | ran 2+ world steps: ${t.caughtUp}`,
    `game code ${n1(t.cpu.mean)} (99%: ${n1(t.cpu.at(0.99))}) | page layout/paint ${n1(t.page.mean)} (99%: ${n1(t.page.at(0.99))}) | graphics card ${t.gpu.n ? `${n1(t.gpu.mean)} (99%: ${n1(t.gpu.at(0.99))})` : 'not measurable in this browser'} | profiler itself ~${n2(a.own)}`,
    `held back by: ${verdict(t)}`,
    '',
    `# HITCHES: ${t.slow} (what took longer than usual: times, ms lost in all, worst frame)`,
    ...[...t.causes].sort((x, y) => y[1].over - x[1].over).slice(0, 8).map(([k, c]) => `${k}: ${c.n}x, ${n1(c.over)} lost, worst ${n1(c.worst)}`),
    '',
    '# WORST MOMENTS (+ms over its usual)',
    ...t.worst.flatMap((m) => moment(m, a.scripts)),
    '',
    '# GAME CODE by part: mean / 99% / worst',
    ...ranked(names, t.parts, PARTS).map(({ name, s }) => `${name} ${n2(s.mean)} / ${n1(s.at(0.99))} / ${n1(s.max)}`),
    '',
    ...(t.gpu.n ? [
      '# GRAPHICS CARD by pass: mean / worst (one frame in 16)',
      ...ranked(names, t.passes, PASSES).map(({ name, s }) => `${name.replace(/^gpu\./, '')} ${n2(s.mean)} / ${n1(s.max)}`),
      '',
    ] : []),
    '# PLACES: seconds | mean fps, 99% within | code, gpu | what costs more there',
    ...[...t.places].sort((x, y) => y[1].frame.sum - x[1].frame.sum).slice(0, PLACES).map(([k, s]) =>
      `${k}: ${(s.frame.sum / 1000).toFixed(0)}s | ${fps(s.frame.mean)}, ${n1(s.frame.at(0.99))} | ${n1(s.cpu / Math.max(1, s.frame.n))}, ${mean(s.gpu, s.gpuN)} | ${dearer(s, t, names)}`),
    '',
    '# TIMELINE: time | fps, worst | code, gpu | place @x,y hour, things/lively, jobs waiting, lines drawn',
    ...t.rows.map((r) => {
      const c = r.scene;
      return `${clock(r.from)} | ${fps(r.frame.mean)}, ${n1(r.frame.max)} | ${n1(r.cpu / Math.max(1, r.frame.n))}, ${mean(r.gpu, r.gpuN)} | ${c.place} @${c.x.toFixed(0)},${c.y.toFixed(0)} ${c.hour.toFixed(0)}h${c.rain > 0.05 ? ' rain' : ''}, ${c.things}/${c.lively}, ${c.jobs}, ${c.lines}`;
    }),
    '',
    `# EVENTS a minute: ${a.events.map(([k, n]) => `${k} ${((n * 60) / Math.max(1, a.seconds)).toFixed(0)}`).join(', ') || 'none'}`,
  ];
  if (a.missing.length) out.push(`# NOT MEASURED (renamed since? fix src/profiler/probes.ts): ${a.missing.join(', ')}`);
  return `${out.join('\n')}\n`;
}
