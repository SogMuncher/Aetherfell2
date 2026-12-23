import type { LootDef, LootId } from '../types';

/** Drop tables: each entry rolls on its own. */
export const LOOT: Record<LootId, LootDef> = {
  // What broken stuff yields (materials' and tiles' `yield`), rolled where it gave way.
  'yield.timber': { entries: [{ item: 'log', min: 2, max: 3, chance: 1 }] },
  'yield.wood': { entries: [{ item: 'plank', min: 1, max: 2, chance: 1 }] },
  'yield.stone': { entries: [{ item: 'roughStone', min: 1, max: 2, chance: 1 }, { item: 'flint', min: 1, max: 1, chance: 0.25 }] },
  // Ore by depth: copper and tin near a way out, iron and silver lower down, silver and aether deepest.
  'yield.ore': { entries: [{ item: 'copperOre', min: 1, max: 2, chance: 0.8 }, { item: 'tinOre', min: 1, max: 1, chance: 0.45 }, { item: 'ironOre', min: 1, max: 1, chance: 0.25 }] },
  'yield.oreRich': { entries: [{ item: 'ironOre', min: 1, max: 2, chance: 0.8 }, { item: 'copperOre', min: 1, max: 1, chance: 0.3 }, { item: 'silverOre', min: 1, max: 1, chance: 0.2 }, { item: 'aetherCrystal', min: 1, max: 1, chance: 0.04 }] },
  'yield.redOre': { entries: [{ item: 'redOre', min: 1, max: 2, chance: 1 }] },
  'yield.oreDeep': { entries: [{ item: 'ironOre', min: 1, max: 2, chance: 0.6 }, { item: 'silverOre', min: 1, max: 2, chance: 0.5 }, { item: 'aetherCrystal', min: 1, max: 1, chance: 0.25 }] },
  'yield.sand': { entries: [{ item: 'sand', min: 1, max: 1, chance: 1 }] },
  'yield.earth': { entries: [{ item: 'clay', min: 1, max: 1, chance: 0.45 }, { item: 'roughStone', min: 1, max: 1, chance: 0.3 }, { item: 'flint', min: 1, max: 1, chance: 0.15 }, { item: 'fibre', min: 1, max: 2, chance: 0.3 }] },
  'yield.gravel': { entries: [{ item: 'roughStone', min: 1, max: 2, chance: 0.7 }, { item: 'flint', min: 1, max: 1, chance: 0.3 }, { item: 'sand', min: 1, max: 1, chance: 0.4 }] },
  'yield.clay': { entries: [{ item: 'clay', min: 1, max: 1, chance: 1 }] },
  'yield.caps': { entries: [{ item: 'caveCaps', min: 1, max: 3, chance: 1 }] },
  'yield.grain': { entries: [{ item: 'grain', min: 1, max: 2, chance: 1 }] },
  'yield.peat': { entries: [{ item: 'peat', min: 1, max: 1, chance: 1 }] },
  'yield.hide': { entries: [{ item: 'rawhide', min: 1, max: 1, chance: 1 }] },
  'yield.fibre': { entries: [{ item: 'fibre', min: 2, max: 3, chance: 1 }] },
  mine: { entries: [{ item: 'copperOre', min: 1, max: 3, chance: 0.7 }, { item: 'ironOre', min: 1, max: 3, chance: 0.5, deep: 0.3 }, { item: 'silverOre', min: 1, max: 2, chance: 0.3, deep: 0.6 }, { item: 'aetherCrystal', min: 1, max: 1, chance: 0.2, deep: 0.8 }] },
  traderCart: { entries: [{ item: 'plank', min: 4, max: 10, chance: 0.6 }, { item: 'ironBar', min: 1, max: 3, chance: 0.4 }, { item: 'cloth', min: 1, max: 4, chance: 0.5 }, { item: 'leather', min: 1, max: 3, chance: 0.4 }, { item: 'bread', min: 2, max: 6, chance: 0.6 }, { item: 'coin', min: 10, max: 40, chance: 0.5 }, { item: 'spicedCider', min: 1, max: 3, chance: 0.4 }, { item: 'bronzeBar', min: 1, max: 2, chance: 0.25 }, { item: 'bandage', min: 1, max: 3, chance: 0.3 }, { item: 'antidote', min: 1, max: 1, chance: 0.2 }] },
  wolf: { entries: [{ item: 'wolfPelt', min: 1, max: 1, chance: 1 }] },
  // What the blind hunters carried off from those who came down before: their coin, now and then a lost piece of gear.
  paleHunter: { entries: [{ item: 'coin', min: 2, max: 14, chance: 0.5 }, { item: '', gear: { qualities: ['fine', 'masterwork'] }, min: 1, max: 1, chance: 0.12, deep: 0.7 }] },
  deer: { entries: [{ item: 'venison', min: 2, max: 2, chance: 1 }] },
  finch: { entries: [{ item: 'feather', min: 1, max: 1, chance: 0.4 }] },
  crow: { entries: [{ item: 'feather', min: 1, max: 2, chance: 1 }] },
  fox: { entries: [{ item: 'foxPelt', min: 1, max: 1, chance: 1 }] },
  hare: { entries: [{ item: 'hareMeat', min: 1, max: 1, chance: 1 }] },
  caveRat: { entries: [{ item: 'ratMeat', min: 1, max: 1, chance: 0.8 }] },
  bear: { entries: [{ item: 'bearMeat', min: 2, max: 3, chance: 1 }, { item: 'bearPelt', min: 1, max: 1, chance: 1 }] },
  ibex: { entries: [{ item: 'goatMeat', min: 1, max: 2, chance: 1 }, { item: 'rawhide', min: 1, max: 1, chance: 0.6 }] },
  horse: { entries: [{ item: 'horseMeat', min: 2, max: 3, chance: 1 }, { item: 'rawhide', min: 1, max: 2, chance: 1 }] },
  gull: { entries: [{ item: 'feather', min: 1, max: 2, chance: 1 }] },
  boar: { entries: [{ item: 'boarMeat', min: 2, max: 2, chance: 1 }, { item: 'boarTusk', min: 1, max: 2, chance: 0.6 }] },
  // A bow's arrows: a sheaf of one make, now and then a few of another.
  quiver: { entries: [{ item: '', gear: { form: 'arrow', materials: ['oak', 'bronze', 'iron'], qualities: ['crude', 'common'], enchant: 0 }, min: 8, max: 18, chance: 1 }, { item: '', gear: { form: 'arrow', qualities: ['common', 'fine'] }, min: 3, max: 8, chance: 0.35 }] },
  villager: { entries: [{ item: 'torch', min: 1, max: 1, chance: 0.2 }, { item: 'coin', min: 5, max: 14, chance: 1 }, { item: 'bread', min: 1, max: 2, chance: 0.5 }] },
  // What a bold one brings back from a trip down a way into the underworld (rolled at the depth they reached).
  delve: { entries: [{ item: 'coin', min: 8, max: 40, chance: 0.9 }, { item: 'manaTonic', min: 1, max: 1, chance: 0.3 }, { item: 'darkPearl', min: 1, max: 1, chance: 0.4, deep: 0.6 }] },
  // Hedge-mages carry a little magic with them: a tonic, now and then a rune stone.
  hexer: { entries: [{ item: 'coin', min: 4, max: 16, chance: 0.9 }, { item: 'manaTonic', min: 1, max: 1, chance: 0.4 }, { item: 'rune:frost', min: 1, max: 1, chance: 0.12 }, { item: 'rune:air', min: 1, max: 1, chance: 0.12 }, { item: 'ruinKey', min: 1, max: 1, chance: 0.5, deep: 0.5 }, { item: 'rune:lightning', min: 1, max: 1, chance: 0.2, deep: 0.6 }] },
  // What raiders carry in their bag (all of it drops when they die), including things to throw.
  raiderBag: {
    entries: [
      { item: 'coin', min: 3, max: 12, chance: 0.9 },
      { item: 'healingDraught', min: 1, max: 1, chance: 0.2 },
      { item: 'firePot', min: 1, max: 2, chance: 0.35 },
      { item: 'oilFlask', min: 1, max: 1, chance: 0.25 },
      { item: 'torch', min: 1, max: 2, chance: 0.5 },
      // Those who hold the deep halls keep the keys to them.
      { item: 'ruinKey', min: 1, max: 1, chance: 0.4, deep: 0.4 },
    ],
  },
  raider: {
    entries: [
      { item: '', gear: { region: 'hand', qualities: ['crude'] }, min: 1, max: 1, chance: 0.3 },
      { item: '', gear: { region: 'hand', qualities: ['common', 'fine'] }, min: 1, max: 1, chance: 0.08 },
      // What they wear drops with them (gear rules); this is a spare piece they carried.
      { item: '', gear: { qualities: ['crude', 'common'] }, min: 1, max: 1, chance: 0.12 },
    ],
  },
  crate: {
    entries: [
      { item: 'burlapGlider', min: 1, max: 1, chance: 0.04 },
      { item: 'torch', min: 1, max: 2, chance: 0.2 },
      { item: 'bread', min: 1, max: 3, chance: 0.25 },
      { item: 'oilFlask', min: 1, max: 2, chance: 0.2 },
      { item: 'coin', min: 1, max: 6, chance: 0.25 },
      { item: 'spicedCider', min: 1, max: 2, chance: 0.12 },
      { item: 'cloth', min: 1, max: 2, chance: 0.15 },
      { item: 'fibre', min: 1, max: 3, chance: 0.15 },
      { item: 'plank', min: 1, max: 3, chance: 0.1 },
      { item: 'bandage', min: 1, max: 2, chance: 0.1 },
      { item: 'flint', min: 1, max: 1, chance: 0.1 },
    ],
  },
  pantry: {
    entries: [
      { item: 'torch', min: 1, max: 1, chance: 0.2 },
      { item: 'bread', min: 1, max: 3, chance: 0.7 },
      { item: 'coin', min: 1, max: 8, chance: 0.5 },
      { item: 'oilFlask', min: 1, max: 1, chance: 0.2 },
      { item: 'healingDraught', min: 1, max: 1, chance: 0.12 },
      { item: 'spicedCider', min: 1, max: 2, chance: 0.25 },
      { item: 'roastVenison', min: 1, max: 2, chance: 0.15 },
      { item: 'hareMeat', min: 1, max: 1, chance: 0.1 },
      { item: 'bandage', min: 1, max: 2, chance: 0.08 },
      { item: 'antidote', min: 1, max: 1, chance: 0.05 },
    ],
  },
  chest: {
    entries: [
      { item: 'torch', min: 1, max: 2, chance: 0.35 },
      { item: 'coin', min: 3, max: 12, chance: 1 },
      { item: 'healingDraught', min: 1, max: 2, chance: 0.7 },
      { item: 'manaTonic', min: 1, max: 1, chance: 0.4 },
      { item: 'oilFlask', min: 1, max: 2, chance: 0.5 },
      { item: 'bread', min: 2, max: 2, chance: 0.3 },
      { item: 'antidote', min: 1, max: 1, chance: 0.2 },
      { item: 'regrowthDraught', min: 1, max: 1, chance: 0.06 },
      { item: 'frostFlask', min: 1, max: 1, chance: 0.2 },
      { item: '', gear: { form: 'axe', materials: ['bronze', 'iron'] }, min: 1, max: 1, chance: 0.15 },
      { item: '', gear: { form: 'dagger', materials: ['bronze', 'iron', 'steel'] }, min: 1, max: 1, chance: 0.15 },
      { item: '', gear: { form: 'bow' }, min: 1, max: 1, chance: 0.1 },
      { item: '', gear: { form: 'arrow' }, min: 6, max: 16, chance: 0.25 },
      { item: '', gear: { materials: ['linen', 'wool', 'leather'] }, min: 1, max: 1, chance: 0.25 },
    ],
  },
  /** A raider band's plunder (the strongbox at its camp). */
  stash: {
    entries: [
      { item: 'coin', min: 8, max: 30, chance: 1 },
      { item: 'bread', min: 2, max: 5, chance: 0.7 },
      { item: 'spicedCider', min: 1, max: 3, chance: 0.4 },
      { item: 'healingDraught', min: 1, max: 2, chance: 0.4 },
      { item: '', gear: { qualities: ['common', 'fine'] }, min: 1, max: 1, chance: 0.35 },
    ],
  },
  ruinChest: {
    entries: [
      { item: 'coin', min: 10, max: 40, chance: 1 },
      { item: 'silkGlider', min: 1, max: 1, chance: 0.08 },
      { item: 'wyvernGlider', min: 1, max: 1, chance: 0.03 },
      { item: 'healingDraught', min: 1, max: 3, chance: 0.8 },
      { item: 'manaTonic', min: 1, max: 2, chance: 0.6 },
      { item: 'regrowthDraught', min: 1, max: 1, chance: 0.25 },
      { item: 'runeShard', min: 1, max: 1, chance: 0.7 },
      { item: 'darkPearl', min: 1, max: 2, chance: 0.5, deep: 0.5 },
      { item: 'rune:twin', min: 1, max: 1, chance: 0.15, deep: 0.6 },
      { item: '', gear: { qualities: ['masterwork'], enchant: 0.6 }, min: 1, max: 1, chance: 0.5, deep: 0.75 },
      { item: '', gear: { region: 'hand', qualities: ['common', 'fine', 'masterwork'], enchant: 0.35 }, min: 1, max: 1, chance: 0.7 },
      { item: '', gear: { region: 'hand' }, min: 1, max: 1, chance: 0.3 },
      { item: '', gear: { materials: ['leather', 'bronze', 'iron', 'steel'], qualities: ['common', 'fine', 'masterwork'] }, min: 1, max: 1, chance: 0.5 },
      { item: '', gear: { materials: ['bronze', 'iron', 'steel'] }, min: 1, max: 1, chance: 0.3 },
      { item: 'frostFlask', min: 1, max: 2, chance: 0.4 },
      { item: 'firePot', min: 1, max: 2, chance: 0.4 },
      { item: 'nightshade', min: 1, max: 1, chance: 0.3 },
      // Ruins are where forgotten runes are found.
      { item: 'rune:life', min: 1, max: 1, chance: 0.25 },
      { item: 'rune:lightning', min: 1, max: 1, chance: 0.2 },
      { item: 'rune:nova', min: 1, max: 1, chance: 0.2 },
      { item: 'rune:glyph', min: 1, max: 1, chance: 0.2 },
      { item: 'rune:grand', min: 1, max: 1, chance: 0.15 },
      { item: 'rune:wide', min: 1, max: 1, chance: 0.15 },
      { item: 'rune:earth', min: 1, max: 1, chance: 0.15 },
      { item: 'rune:brand', min: 1, max: 1, chance: 0.15 },
      { item: 'rune:sprite', min: 1, max: 1, chance: 0.1 },
      { item: 'rune:linger', min: 1, max: 1, chance: 0.12 },
    ],
  },
  /** Left at the foot of standing stones. */
  stoneCache: {
    entries: [
      { item: 'runeShard', min: 1, max: 1, chance: 0.6 },
      { item: 'rune:beam', min: 1, max: 1, chance: 0.3 },
      { item: 'rune:wave', min: 1, max: 1, chance: 0.3 },
      { item: 'rune:swift', min: 1, max: 1, chance: 0.25 },
      { item: 'rune:life', min: 1, max: 1, chance: 0.2 },
      { item: 'rune:lightning', min: 1, max: 1, chance: 0.15 },
      { item: 'rune:twin', min: 1, max: 1, chance: 0.15 },
      { item: 'rune:seek', min: 1, max: 1, chance: 0.15 },
    ],
  },
  // What can be had from a wall bracket once it is struck down.
  wallTorch: { entries: [{ item: 'torch', min: 1, max: 1, chance: 0.85 }] },
  urn: {
    entries: [
      { item: 'coin', min: 1, max: 8, chance: 0.6 },
      { item: 'oilFlask', min: 1, max: 1, chance: 0.2 },
      { item: 'antidote', min: 1, max: 1, chance: 0.1 },
      { item: 'rune:beam', min: 1, max: 1, chance: 0.05 },
      { item: 'rune:wave', min: 1, max: 1, chance: 0.05 },
      { item: 'runeShard', min: 1, max: 1, chance: 0.05 },
      { item: 'healingDraught', min: 1, max: 1, chance: 0.06 },
      { item: 'frostFlask', min: 1, max: 1, chance: 0.04 },
      { item: 'darkPearl', min: 1, max: 1, chance: 0.08, deep: 0.6 },
    ],
  },
  keyUrn: {
    entries: [
      { item: 'ruinKey', min: 1, max: 1, chance: 1 },
      { item: 'coin', min: 1, max: 5, chance: 0.5 },
    ],
  },
  bogToad: { entries: [{ item: 'antidote', min: 1, max: 1, chance: 0.35 }, { item: 'coin', min: 0, max: 3, chance: 0.4 }] },
  // Underworld furnishings (content/thingsUnder.ts).
  tomb: {
    entries: [
      { item: 'coin', min: 4, max: 24, chance: 1 },
      { item: 'ruinKey', min: 1, max: 1, chance: 0.2 },
      { item: 'runeShard', min: 1, max: 2, chance: 0.3 },
      { item: 'rune:grand', min: 1, max: 1, chance: 0.05 },
      { item: '', gear: { qualities: ['common', 'fine'] }, min: 1, max: 1, chance: 0.3 },
      // The deeper the tomb, the older and finer what was laid in it.
      { item: 'darkPearl', min: 1, max: 1, chance: 0.35, deep: 0.5 },
      { item: '', gear: { qualities: ['fine', 'masterwork'] }, min: 1, max: 1, chance: 0.35, deep: 0.7 },
    ],
  },
  bones: { entries: [{ item: 'coin', min: 1, max: 4, chance: 0.4 }, { item: 'ruinKey', min: 1, max: 1, chance: 0.08 }, { item: 'torch', min: 1, max: 1, chance: 0.1 }, { item: 'healingDraught', min: 1, max: 1, chance: 0.05 }, { item: 'flint', min: 1, max: 1, chance: 0.08 }, { item: '', gear: { region: 'hand', qualities: ['crude'] }, min: 1, max: 1, chance: 0.12 }] },
  rack: { entries: [{ item: '', gear: { region: 'hand', qualities: ['common', 'fine'] }, min: 1, max: 2, chance: 1 }, { item: '', gear: { region: 'hand', qualities: ['masterwork'] }, min: 1, max: 1, chance: 0.4, deep: 0.7 }] },
  lectern: {
    entries: [
      { item: 'rune:frost', min: 1, max: 1, chance: 0.2 },
      { item: 'notes:anvil', min: 1, max: 1, chance: 0.12 },
      { item: 'notes:silverBar', min: 1, max: 1, chance: 0.12 },
      { item: 'notes:enchant', min: 1, max: 1, chance: 0.1 },
      { item: 'notes:cottageKit', min: 1, max: 1, chance: 0.08 },
      { item: 'notes:make:cuirass:iron', min: 1, max: 1, chance: 0.08 },
      { item: 'rune:glyph', min: 1, max: 1, chance: 0.2 },
      { item: 'rune:life', min: 1, max: 1, chance: 0.2 },
      { item: 'rune:wide', min: 1, max: 1, chance: 0.15 },
      { item: 'rune:earth', min: 1, max: 1, chance: 0.15 },
      { item: 'rune:seek', min: 1, max: 1, chance: 0.12 },
      // The rarest runes are only read far from any way out.
      { item: 'rune:linger', min: 1, max: 1, chance: 0.2, deep: 0.5 },
      { item: 'rune:twin', min: 1, max: 1, chance: 0.15, deep: 0.65 },
      { item: 'rune:grand', min: 1, max: 1, chance: 0.15, deep: 0.8 },
      { item: 'manaTonic', min: 1, max: 1, chance: 0.3 },
    ],
  },
};
