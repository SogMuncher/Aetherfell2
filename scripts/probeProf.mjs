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
