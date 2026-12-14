// Checks name styles: every {part} a pattern names exists, every list has words, and sites point at real styles.
import type { Content } from '../types';

export function nameProblems(c: Content): string[] {
  const out: string[] = [];
  const fills = (pattern: string): string[] => [...pattern.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '');
  for (const [id, st] of Object.entries(c.nameStyles)) {
    if (!st.patterns.length) out.push(`name style '${id}': no patterns`);
    for (const [part, list] of Object.entries(st.parts)) if (!list.length) out.push(`name style '${id}': part '${part}' has no words`);
    for (const p of st.patterns) for (const f of fills(p)) if (!(f in st.parts)) out.push(`name style '${id}': pattern '${p}' names unknown part '${f}'`);
  }
  const place = c.nameStyles.place;
  if (!place) out.push("name styles: 'place' is missing");
  for (const [id, s] of Object.entries(c.sites)) {
    if (!((s.folk ?? 'folk') in c.nameStyles)) out.push(`site '${id}': folk name style '${s.folk ?? 'folk'}' is missing`);
    if (!s.name.length) out.push(`site '${id}': no name patterns`);
    for (const p of s.name) for (const f of fills(p)) if (f !== 'base' && !(place && f in place.parts)) out.push(`site '${id}': name '${p}' names unknown part '${f}'`);
  }
  return out;
}
