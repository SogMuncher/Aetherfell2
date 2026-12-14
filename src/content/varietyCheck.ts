// Checks the data that variety is picked from: name styles and sites' name patterns, quest and small-talk weights and limits.
import type { Content } from '../types';

export function varietyProblems(c: Content): string[] {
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
  const weight = (w: number | undefined, where: string): void => {
    if (w !== undefined && !(w > 0)) out.push(`${where}: weight must be above 0`);
  };
  for (const [id, r] of Object.entries(c.roles)) {
    (r.quests ?? []).forEach((q, i) => {
      weight(q.weight, `role '${id}' quest ${i}`);
      for (const k of q.sites ?? []) if (!(k in c.sites)) out.push(`role '${id}' quest ${i}: unknown site '${k}'`);
    });
  }
  for (const [id, s] of Object.entries(c.talk.small)) {
    weight(s.weight, `small talk '${id}'`);
    for (const r of s.roles ?? []) if (!(r in c.roles)) out.push(`small talk '${id}': unknown role '${r}'`);
  }
  return out;
}
