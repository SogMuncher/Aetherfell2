// Recipes for going places: rope to let down a drop, and a whole airship (its horn is the ship's deed), merged into the recipe table
import type { RecipeDef } from '../types';

export const TRAVEL_RECIPES: Record<string, RecipeDef> = {
  rope: { name: 'Rope', takes: [{ tag: 'fibre', count: 8 }], makes: { item: 'rope' }, skill: 'craft', seconds: 6 },
  // Long, real work at a bench from real stuff: a carpenter builds one to order once you bring the timber, cloth and iron.
  airship: {
    name: 'Airship',
    takes: [{ item: 'plank', count: 40 }, { tag: 'cloth', count: 16 }, { item: 'ironBar', count: 6 }, { tag: 'leather', count: 4 }],
    makes: { item: 'skyHorn' },
    at: 'bench',
    skill: 'craft',
    level: 3,
    seconds: 600,
  },
};
