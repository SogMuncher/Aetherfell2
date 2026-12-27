// Prints where a CPU profile's time went.
import { readFileSync } from 'node:fs';
const p = JSON.parse(readFileSync(process.argv[2]));
const by = new Map(p.nodes.map((n) => [n.id, n])); for (const n of p.nodes) for (const c of n.children ?? []) by.get(c).up = n;
const self = {}, inc = {}; let total = 0;
p.samples.forEach((s, i) => { const d = p.timeDeltas[i] / 1000; let n = by.get(s); const f = n.callFrame.functionName || 'anon' + n.callFrame.lineNumber; if (f === '(idle)' || f === '(program)') return; total += d; self[f] = (self[f] ?? 0) + d; const seen = new Set(); for (; n; n = n.up) { const g = n.callFrame.functionName || 'anon' + n.callFrame.lineNumber; if (!seen.has(g)) seen.add(g), (inc[g] = (inc[g] ?? 0) + d); } });
for (const [t, o] of [['SELF', self], ['INC', inc]]) console.log(t, Math.round(total), 'ms;', Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 60).map(([k, v]) => `${k} ${(100 * v / total).toFixed(1)}`).join(', '));
