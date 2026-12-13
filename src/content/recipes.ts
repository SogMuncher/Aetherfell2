// What can be made from what: one row per recipe (inputs in the bag, a tool, a skill, real seconds), read by sim/rpg/crafting.ts
import type { RecipeDef } from '../types';

/** Learned once you have picked up every input (or taught, later). Inputs may name a tag: any hide, any meat. */
export const RECIPES: Record<string, RecipeDef> = {
  planks: { name: 'Planks', takes: [{ item: 'log', count: 1 }], makes: { item: 'plank', count: 3 }, tool: 'chop', skill: 'labour', seconds: 4 },
  torch: { name: 'Torch', takes: [{ item: 'plank', count: 1 }, { tag: 'fibre', count: 2 }], makes: { item: 'torch' }, skill: 'craft', seconds: 3 },
  bandage: { name: 'Bandage', takes: [{ tag: 'fibre', count: 4 }], makes: { item: 'bandage' }, skill: 'craft', seconds: 3 },
  knife: { name: 'Flint knife', takes: [{ item: 'flint', count: 2 }, { item: 'plank', count: 1 }], makes: { item: 'knife' }, skill: 'craft', seconds: 5 },
  sickle: { name: 'Sickle', takes: [{ item: 'flint', count: 2 }, { item: 'plank', count: 1 }, { tag: 'fibre', count: 2 }], makes: { item: 'sickle' }, skill: 'craft', seconds: 6 },
  pick: { name: 'Pick', takes: [{ item: 'log', count: 1 }, { item: 'flint', count: 3 }, { tag: 'hide', count: 1 }], makes: { item: 'pick' }, skill: 'craft', seconds: 8 },
  shovel: { name: 'Shovel', takes: [{ item: 'plank', count: 3 }, { tag: 'hide', count: 1 }], makes: { item: 'shovel' }, skill: 'craft', seconds: 7 },
  campfire: { name: 'Campfire', takes: [{ item: 'log', count: 2 }, { tag: 'stone', count: 3 }], makes: { thing: 'campfire' }, skill: 'labour', seconds: 6 },
  roast: { name: 'Roast meat', takes: [{ tag: 'meat', count: 1 }], makes: { item: 'roastMeat' }, heat: true, skill: 'craft', seconds: 5 },
  crate: { name: 'Storage crate', takes: [{ item: 'plank', count: 6 }], makes: { thing: 'storeCrate' }, tool: 'chop', skill: 'craft', seconds: 10 },
  handcart: { name: 'Handcart', takes: [{ item: 'plank', count: 8 }, { item: 'log', count: 2 }, { tag: 'hide', count: 1 }], makes: { thing: 'handcart' }, tool: 'chop', skill: 'craft', seconds: 18 },
};
