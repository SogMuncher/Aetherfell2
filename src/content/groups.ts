// Travelling groups as data: sky companies (traders, adventurers, raiders aloft) and ground bands (raiders, caravans), each by its way, needs and journeys
import type { GroupDef } from '../types';

/**
 * Each kind: its way (rules.groups.ways), how many roam, where they keep their home, who they are and what they need.
 * Needs grow by the hour; the group takes the journey of its list that eases them most (content/journeys.ts).
 */
export const GROUPS: Record<string, GroupDef> = {
  traders: {
    way: 'sky', member: 'skyhand', count: 4, homes: ['city', 'megacity', 'village'], out: [40, 40], renew: 6,
    ship: { thing: 'skyCog', posts: ['helm', 'navigator', 'engine', 'cook', 'hand', 'hand'], rest: 'hammock', clouds: 0.25 },
    needs: { coin: 0.09, stores: 0.05, rest: 0.035 }, journeys: ['trade', 'resupply', 'home'],
    names: ['Gilded Gull', 'Patient Mare', 'Saltwind', 'Copper Kettle', 'Long Ledger', 'Morning Bale', 'Second Chance', 'Weigher\'s Luck'],
  },
  adventurers: {
    way: 'sky', member: 'adventurer', count: 2, homes: ['village', 'hamlet', 'city'], out: [40, 40], renew: 6,
    ship: { thing: 'skySkiff', posts: ['helm', 'lookout', 'navigator', 'hand'], rest: 'hammock', clouds: 0.35 },
    needs: { glory: 0.1, coin: 0.04, rest: 0.05 }, journeys: ['delve', 'trade', 'home'],
    names: ['Lantern Company', 'the Far Seekers', 'Brass Oath', 'the Wayward Five', 'Ember Band', 'the Last Map'],
  },
  skyRaiders: {
    way: 'sky', member: 'raider', count: 2, homes: ['ruin', 'camp', 'fen', 'watchtower'], out: [40, 40], renew: 6,
    ship: { thing: 'skySloop', posts: ['helm', 'lookout', 'engine', 'hand', 'hand', 'hand'], rest: 'hammock', clouds: 0.5 },
    needs: { plunder: 0.11, stores: 0.06, rest: 0.03 }, journeys: ['prowl', 'skyRaid', 'home'],
    names: ['Red Kestrel', 'the Gallows Wind', 'Black Tithe', 'Crow\'s Due', 'Hollow Moon', 'the Knife Cloud'],
  },
  raiders: {
    way: 'ground', member: 'raider', count: 3, size: [4, 7], pace: 1.1, homes: ['village', 'farmstead'], out: [270, 500], renew: 72,
    pitch: [{ thing: 'campfire', at: [0, 0] }, { thing: 'stash', at: [2.5, 1], stash: true }],
    needs: { coin: 0.012, food: 0.015 }, journeys: ['plunder', 'forage', 'lurk'],
    names: ['the Red Knives', 'the Ash Wolves', 'the Hollow Crows', 'the Thornbacks', 'the Grey Hounds', 'the Gallows Men'],
  },
  caravan: {
    way: 'ground', member: 'villager', count: 2, size: [2, 4], pace: 0.9, homes: ['city', 'megacity', 'village'], out: [100, 180], renew: 36,
    pitch: [{ thing: 'campfire', at: [0, 0] }, { thing: 'handcart', at: [-3, 1.5] }],
    needs: { trade: 0.03, rest: 0.015 }, journeys: ['haul', 'rest'],
    names: ['Orrin\'s train', 'the Saltway carts', 'the Brightwater wagons', 'Hale and Daughters', 'the Mill Road carts'],
  },
};
