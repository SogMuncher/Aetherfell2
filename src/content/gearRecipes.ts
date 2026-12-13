// Gear recipes made from the gear tables: every form in every material that has a `worked` item, one row each (merged into recipes)
import type { GearTables, RecipeDef } from '../types';
import { gearId } from './gearItems';

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** `make:<form>:<material>`: one worked item per kg of the piece, learned once you have held that item. */
export function gearRecipes(t: GearTables): Record<string, RecipeDef> {
  const out: Record<string, RecipeDef> = {};
  for (const [fid, f] of Object.entries(t.forms)) {
    for (const [mid, m] of Object.entries(t.materials)) {
      if (!m.worked || !f.families.includes(m.family)) continue;
      const count = Math.max(1, Math.round(f.weight * m.weight));
      out[`make:${fid}:${mid}`] = {
        name: capital(`${m.name} ${f.name}`),
        takes: [{ item: m.worked.item, count }],
        makes: { item: gearId({ form: fid, material: mid, quality: 'common' }) },
        at: m.worked.at,
        skill: 'craft',
        level: m.worked.level ?? 1,
        seconds: 6 + 3 * count,
        grade: true,
      };
    }
  }
  return out;
}
