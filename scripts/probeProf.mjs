// Prints where a CPU profile's time went.
import { readFileSync } from 'node:fs';
const p = JSON.parse(readFileSync(process.argv[2]));
const by = new Map(p.nodes.map((n) => [n.id, n])); for (const n of p.nodes) for (const c of n.children ?? []) by.get(c).up = n;
const self = {}, inc = {}; let total = 0;
p.samples.forEach((s, i) => { const d = p.timeDeltas[i] / 1000; let n = by.get(s); const f = n.callFrame.functionName || 'anon' + n.callFrame.lineNumber; if (f === '(idle)' || f === '(program)') return; total += d; self[f] = (self[f] ?? 0) + d; const seen = new Set(); for (; n; n = n.up) { const g = n.callFrame.functionName || 'anon' + n.callFrame.lineNumber; if (!seen.has(g)) seen.add(g), (inc[g] = (inc[g] ?? 0) + d); } });
for (const [t, o] of [['SELF', self], ['INC', inc]]) console.log(t, Math.round(total), 'ms;', Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 60).map(([k, v]) => `${k} ${(100 * v / total).toFixed(1)}`).join(', '));

// The slow frames alone: what each spent its time on.
const name = (n) => n.callFrame.functionName || 'anon' + n.callFrame.lineNumber;
const frames = []; let cur = null;
p.samples.forEach((s, i) => { const d = p.timeDeltas[i] / 1000; const path = []; for (let n = by.get(s); n; n = n.up) path.push(name(n)); const inFrame = path.includes('frame') && path.at(-1) === '(root)'; if (!inFrame && !path[0].startsWith('(')) { cur = null; return; } if (!inFrame) { if (path[0] === '(idle)') cur = null; else if (cur) cur.ms += d, (cur.by[path[0]] = (cur.by[path[0]] ?? 0) + d); return; } if (!cur) frames.push((cur = { ms: 0, by: {} })); cur.ms += d; for (const g of new Set(path)) cur.by[g] = (cur.by[g] ?? 0) + d; });
const slow = frames.filter((f) => f.ms > 20).sort((x, y) => y.ms - x.ms), sum = {}; let t = 0;
const dull = new Set(['(root)', 'frame', 'render', 'renderGpu']);
for (const f of slow) { t += f.ms; for (const [k, v] of Object.entries(f.by)) if (!dull.has(k) && !/^anon/.test(k)) sum[k] = (sum[k] ?? 0) + v; }
const top = (o, n, min) => Object.entries(o).filter(([k]) => !dull.has(k) && !/^anon/.test(k)).sort((x, y) => y[1] - x[1]).slice(0, n).filter((e) => e[1] >= min).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ');
console.log(`SLOW ${slow.length} of ${frames.length} frames over 20 ms, ${t.toFixed(0)} ms in all: ${top(sum, 50, 1)}`);
for (const f of slow.slice(0, 14)) console.log(`  ONE ${f.ms.toFixed(0)}: ${top(f.by, 16, 2)}`);

// The hottest lines of the built game, and the hottest functions told apart by where they stand.
import { existsSync, readdirSync } from 'node:fs';
const dir = process.argv[3];
if (dir && existsSync(dir)) {
  const files = {}; const load = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? load(`${d}/${f.name}`) : /\.(js|html)$/.test(f.name) && (files[f.name] = readFileSync(`${d}/${f.name}`, 'utf8').split('\n')); }; load(dir);
  const of = (u) => files[u.split('/').pop().split('?')[0]] ?? files['play.html'] ?? files['index.html'];
  const lines = {}, fns = {}; let hits = 0;
  for (const n of p.nodes) { if (!n.callFrame.url) continue; const l = of(n.callFrame.url); const k = `${name(n)}@${n.callFrame.lineNumber + 1}`; fns[k] = (fns[k] ?? 0) + (n.hitCount ?? 0); hits += n.hitCount ?? 0; for (const t of n.positionTicks ?? []) { const key = `${t.line} ${name(n)}: ${(l?.[t.line - 1] ?? '').trim().slice(0, 110)}`; lines[key] = (lines[key] ?? 0) + t.ticks; } }
  const pick = (o, n) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => [k, (100 * v / hits).toFixed(2)]);
  console.log('FNS', pick(fns, 45).map(([k, v]) => `${k} ${v}`).join(', '));
  for (const [k, v] of pick(lines, 45)) console.log('LINE', v, k);
}
{
  const root = { k: new Map(), v: 0 };
  p.samples.forEach((s, i) => { const path = []; for (let n = by.get(s); n; n = n.up) path.push(name(n)); if (path[0] === '(idle)' || path[0] === '(program)') return; let t = root; t.v += p.timeDeltas[i]; for (const g of path.reverse()) { let c = t.k.get(g); if (!c) t.k.set(g, (c = { k: new Map(), v: 0 })); c.v += p.timeDeltas[i]; t = c; } });
  const show = (t, d) => { for (const [g, c] of [...t.k].sort((x, y) => y[1].v - x[1].v)) if (c.v / root.v > 0.006 && d < 16) console.log('TREE ' + '.'.repeat(d) + g + ' ' + (100 * c.v / root.v).toFixed(1)), show(c, d + 1); };
  show(root, 0);
}
