// Gear recipes made from the gear tables (every form in every material with a `worked` item), and notes on any recipe as items `notes:<recipe>`
import type { GearTables, ItemDef, ItemId, RecipeDef } from '../types';
import { gearId } from './gearItems';

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** `make:<form>:<material>`: one worked item per kg of the piece, learned once you have held that item. */
export function gearRecipes(t: GearTables): Record<string, RecipeDef> {
  const out: Record<string, RecipeDef> = {};
  for (const [fid, f] of Object.entries(t.forms)) {
    for (const [mid, m] of Object.entries(t.materials)) {
      if (!m.worked || !f.families.includes(m.family)) continue;
      const b = f.batch;
      const count = Math.max(1, Math.round(f.weight * m.weight * (b?.count ?? 1)));
      out[`make:${fid}:${mid}`] = {
        name: capital(`${m.name} ${f.name}`),
        takes: [{ item: m.worked.item, count }, ...(m.worked.needs ?? []), ...(b?.needs ?? [])],
        makes: { item: gearId({ form: fid, material: mid, quality: 'common' }), ...(b ? { count: b.count } : {}) },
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

/** `notes:<recipe>` for every recipe: found in archives and ruins, they teach it when picked up; dearer for harder work. */
export function recipeNotes(recipes: Readonly<Record<string, RecipeDef>>): Record<ItemId, ItemDef> {
  const out: Record<ItemId, ItemDef> = {};
  for (const [id, r] of Object.entries(recipes)) {
    // Each sheet its own shade of parchment, so no two notes look alike.
    let h = 7;
    for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0;
    const tint = ((196 + (h & 47)) << 16) | ((168 + ((h >> 6) & 47)) << 8) | (112 + ((h >> 12) & 63));
    out[`notes:${id}`] = { name: `Notes on ${r.name.toLowerCase()}`, category: 'material', weight: 0.1, value: 10 + 15 * (r.level ?? 1), tint, recipe: id, look: { form: 'scroll', fill: tint } };
  }
  return out;
}
