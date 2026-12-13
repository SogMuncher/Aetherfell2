// Raw stuff gathered from the world (logs, stone, ore, clay, hide, fibre), the tools that gather it, and plain made goods (merged into ITEMS)
import type { ItemDef, ItemId } from '../types';

const raw = (name: string, weight: number, value: number, tint: number, o: Partial<ItemDef> = {}): ItemDef => ({ name, category: 'material', weight, value, tint, ...o });
const ore = (name: string, value: number, tint: number, glow?: number): ItemDef => raw(name, 3, value, 0x5a524a, { tags: glow ? ['ore', 'shard'] : ['ore'], material: 'stone', look: { form: 'lump', fill: tint, ...(glow ? { glow } : {}) } });
const bar = (name: string, value: number, tint: number): ItemDef => raw(name, 2, value, tint, { tags: ['metal'], material: 'metal', look: { form: 'ingot', fill: tint } });
const tool = (name: string, tool: string, weight: number, value: number, parts: string[], shell: number): ItemDef => ({ name, category: 'tool', weight, value, tint: shell, material: 'metal', tool, look: { parts, shell } });

/** Lumps carry the weight of what they are: hauling ore out of the deep is the work. */
export const GATHERED: Record<ItemId, ItemDef> = {
  log: raw('Log', 4, 3, 0x7a5634, { tags: ['wood'], material: 'wood', look: { form: 'lump', size: 1.3 } }),
  plank: raw('Plank', 1.5, 2, 0xa07a50, { tags: ['wood'], material: 'wood', look: { form: 'bundle', fill: 0xa07a50 } }),
  roughStone: raw('Rough stone', 2, 1, 0x8c8a84, { tags: ['stone'], material: 'stone', look: { form: 'stone' } }),
  flint: raw('Flint', 0.3, 2, 0x4a4a52, { tags: ['stone'], material: 'stone', look: { form: 'shard' } }),
  copperOre: ore('Copper ore', 6, 0x3a9a7a),
  tinOre: ore('Tin ore', 7, 0xb8b8b0),
  ironOre: ore('Iron ore', 9, 0x8a4a32),
  silverOre: ore('Silver ore', 22, 0xd8dce4),
  aetherCrystal: ore('Aether crystal', 48, 0x60e0d0, 0x80fff0),
  sand: raw('Sand', 2, 1, 0xc8b078, { material: 'sand', look: { form: 'lump' } }),
  clay: raw('Clay', 2, 2, 0xa05c38, { material: 'clay', look: { form: 'lump' } }),
  peat: raw('Peat', 1.5, 1, 0x40301e, { material: 'peat', look: { form: 'lump' } }),
  rawhide: raw('Rawhide', 1.2, 5, 0x9a7458, { tags: ['hide'], material: 'fur' }),
  fibre: raw('Plant fibre', 0.1, 1, 0x7a8a48, { tags: ['fibre'], material: 'grass', look: { form: 'bundle', fill: 0x7a8a48 } }),
  ironBar: bar('Iron bar', 18, 0x8a9098),
  bronzeBar: bar('Bronze bar', 20, 0xb88a4a),
  silverBar: bar('Silver bar', 50, 0xd8dce4),
  brick: raw('Brick', 2, 3, 0xa04a32, { tags: ['brick'], material: 'clay', look: { form: 'ingot', fill: 0xa04a32 } }),
  leather: raw('Leather', 0.8, 9, 0x7a5232, { tags: ['leather'], material: 'fur', look: { form: 'bundle', fill: 0x7a5232 } }),
  cloth: raw('Cloth', 0.4, 6, 0xc8b890, { tags: ['cloth'], material: 'cloth', look: { form: 'bundle', fill: 0xc8b890 } }),
  pick: tool('Pick', 'quarry', 3, 14, ['haft', 'pickHead'], 0x7a7a80),
  shovel: tool('Shovel', 'dig', 2.5, 10, ['haft', 'spade'], 0x8a8a8c),
  sickle: tool('Sickle', 'cut', 0.6, 8, ['grip', 'sickleBlade'], 0x9a9aa0),
  knife: tool('Flint knife', 'cut', 0.4, 6, ['grip', 'blade.dagger'], 0x4a4a52),
  bandage: { name: 'Bandage', category: 'potion', weight: 0.1, value: 4, tint: 0xd8d0b8, look: { form: 'bundle', fill: 0xd8d0b8 }, material: 'cloth', use: [{ type: 'heal', amount: 12 }] },
  roastMeat: { name: 'Roast meat', category: 'food', weight: 0.8, value: 9, tint: 0x6a3a1e, use: [{ type: 'heal', amount: 26 }, { type: 'restore', stat: 'stamina', amount: 40 }, { type: 'sate', need: 'hunger', amount: 0.8 }] },
};
