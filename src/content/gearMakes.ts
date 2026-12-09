// How a piece of gear was made (blade length, guard shape, helm cut): worked out from the make number in its id
import type { GearStatKey, GearTables, Vec3 } from '../types';

/** What a make adds up to: stat multipliers, picture pieces, features, stretched pieces and words for the name. */
export interface Made {
  stats: Partial<Record<GearStatKey, number>>;
  parts: string[];
  features: string[];
  grow: Record<string, Vec3>;
  words: string[];
}

/** 0..1 from the make number and the dial's place: the same make always comes out the same. */
function roll(make: number, dial: number, k: number): number {
  let h = Math.imul(make, 374761393) ^ Math.imul(dial + 1, 668265263) ^ Math.imul(k + 7, 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The make of form `form` numbered `make` (0 = plain: every dial at its middle or first option). */
export function makeOf(t: GearTables, form: string, make: number): Made {
  const out: Made = { stats: {}, parts: [...(t.forms[form]?.parts ?? [])], features: [], grow: { ...t.forms[form]?.grow }, words: [] };
  if (!make) return out;
  const mul = (stats: Partial<Record<GearStatKey, number>> | undefined, v: (k: number) => number): void => {
    for (const [s, k] of Object.entries(stats ?? {}) as [GearStatKey, number][]) out.stats[s] = (out.stats[s] ?? 1) * v(k);
  };
  Object.entries(t.makes).forEach(([, m], i) => {
    if (!m.forms.includes(form)) return;
    if (m.scale) {
      // Two rolls summed: most pieces are near the middle, the very long or short are rare.
      const v = roll(make, i, 0) + roll(make, i, 1) - 1;
      mul(m.scale.stats, (k) => 1 + v * k);
      for (const [p, g] of Object.entries(m.scale.grow ?? {})) {
        const o = out.grow[p] ?? [1, 1, 1];
        out.grow[p] = [o[0] * (1 + v * g[0]), o[1] * (1 + v * g[1]), o[2] * (1 + v * g[2])];
      }
      if (m.scale.words && Math.abs(v) > 0.55) out.words.push(m.scale.words[v < 0 ? 0 : 1]);
    }
    if (m.pick) {
      const opts = Object.entries(m.pick.options);
      let at = roll(make, i, 2) * opts.reduce((a, [, o]) => a + (o.rarity ?? 1), 0);
      const hit = opts.find(([, o]) => (at -= o.rarity ?? 1) <= 0) ?? opts[opts.length - 1];
      if (!hit) return;
      const [key, o] = hit;
      const piece = m.pick.piece;
      if (o.swap && piece) out.parts = out.parts.map((p) => (p === piece ? `${p}.${key}` : p));
      out.features.push(...(o.features ?? []));
      mul(o.stats, (k) => k);
      if (o.word) out.words.push(o.word);
    }
  });
  out.words = out.words.slice(0, 2);
  return out;
}
