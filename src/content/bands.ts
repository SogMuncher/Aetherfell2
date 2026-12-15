// Raider bands and caravans roaming the land, and the trips their needs send them on (sim/places/bands.ts)
import type { BandDef, TripDef } from '../types';

/** Each kind: how many roam, where they camp, who they are and what they need. */
export const BANDS: Record<string, BandDef> = {
  raiders: {
    names: ['the Red Knives', 'the Ash Wolves', 'the Hollow Crows', 'the Thornbacks', 'the Grey Hounds', 'the Gallows Men'],
    bands: 3,
    homes: ['village', 'farmstead'],
    camp: [320, 560],
    pitch: [{ thing: 'campfire', at: [0, 0] }, { thing: 'stash', at: [2.5, 1], stash: true }],
    member: 'raider',
    size: [4, 7],
    pace: 1.1,
    needs: { coin: 0.012, food: 0.015 },
    trips: ['plunder', 'forage', 'lurk'],
    renew: 72,
  },
  caravan: {
    names: ['Orrin\'s train', 'the Saltway carts', 'the Brightwater wagons', 'Hale and Daughters', 'the Mill Road carts'],
    bands: 2,
    homes: ['city', 'megacity', 'village'],
    camp: [150, 240],
    pitch: [{ thing: 'campfire', at: [0, 0] }, { thing: 'handcart', at: [-3, 1.5] }],
    member: 'villager',
    size: [2, 4],
    pace: 0.9,
    needs: { trade: 0.03, rest: 0.015 },
    trips: ['haul', 'rest'],
    renew: 36,
  },
};

/** Trips: where needs send a band, how long it stays and what being there does to it and the place. */
export const TRIPS: Record<string, TripDef> = {
  plunder: { to: 'place', sites: ['village', 'farmstead'], wary: 0.85, stay: [1, 3], eases: { coin: 0.7, food: 0.5 }, risk: 0.12, note: 'raided', raid: 'village raid', told: '{name} were seen on the move toward {place}. Keep your doors barred.' },
  forage: { to: 'home', stay: [8, 20], eases: { food: 0.4 }, risk: 0.02, told: '{name} have a camp out to the {dir}. Folk give it a wide berth.' },
  lurk: { to: 'home', stay: [4, 10], eases: { coin: 0.1 }, risk: 0, told: 'There is smoke from a camp to the {dir} most nights. {name}, they say.' },
  haul: { to: 'place', sites: ['city', 'megacity', 'village'], stay: [4, 10], eases: { trade: 0.8 }, risk: 0.06, note: 'caravanTrade', fails: 'caravanLost', word: true, told: '{name} is on the road to {place} with a load of goods.' },
  rest: { to: 'home', stay: [8, 20], eases: { rest: 0.8 }, risk: 0, told: '{name} is resting up to the {dir} before the next run.' },
};
