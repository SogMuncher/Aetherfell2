// Travelling groups as data: sky companies (traders, adventurers, raiders aloft) and ground bands (raiders, caravans, pilgrims, troupes, patrols), each by its way, needs and journeys
import type { GroupDef } from '../types';

/**
 * Each kind: its way (rules.groups.ways), how many roam, where they keep their home, who they are and what they need.
 * Needs grow by the hour; the group takes the journey of its list that eases them most (content/journeys.ts).
 */
export const GROUPS: Record<string, GroupDef> = {
  traders: {
    way: 'sky', member: 'skyhand', count: 4, homes: ['city', 'megacity', 'village'], out: [40, 40], renew: 6,
    ship: { thing: 'skyCog', posts: ['helm', 'navigator', 'engine', 'cook', 'hand', 'hand'], rest: 'hammock', clouds: 0.25 },
    needs: { coin: 0.09, stores: 0.05, rest: 0.035 }, journeys: ['trade', 'resupply', 'home'], fare: 3,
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
    way: 'ground', member: 'raider', light: 'torch', writ: 'orders', mounts: { thing: 'horse', chance: 0.35, pace: 1.8 }, count: 3, size: [4, 7], pace: 1.1, homes: ['village', 'farmstead'], out: [270, 500], renew: 72,
    pitch: [{ thing: 'campfire', at: [0, 0] }, { thing: 'stash', at: [2.5, 1], stash: true }],
    needs: { coin: 0.012, food: 0.015 }, journeys: ['plunder', 'waylay', 'forage', 'lurk'],
    names: ['the Red Knives', 'the Ash Wolves', 'the Hollow Crows', 'the Thornbacks', 'the Grey Hounds', 'the Gallows Men'],
  },
  /** Someone who got away from a traveller: one person, with a camp of their own (sim/rivalKeep.ts makes them; none roam otherwise). */
  loner: {
    way: 'ground', member: 'raider', light: 'torch', writ: 'scrawl', lone: true, count: 0, pace: 1.6, homes: ['village', 'hamlet', 'farmstead', 'city', 'megacity'], out: [100, 200], renew: 0,
    pitch: [{ thing: 'campfire', at: [0, 0] }],
    needs: { rest: 0.02, word: 0.02, coin: 0.02, grudge: 0, ready: 0 }, journeys: ['lieLow', 'arm', 'askAfter', 'settle', 'drift'],
    names: [],
  },
  caravan: {
    way: 'ground', winters: 0.1, member: 'villager', light: 'torch', writ: 'waybill', count: 3, size: [2, 4], pace: 0.9, homes: ['city', 'megacity', 'village'], out: [100, 180], renew: 36,
    pitch: [{ thing: 'campfire', at: [0, 0] }, { thing: 'handcart', at: [-3, 1.5] }],
    needs: { trade: 0.03, rest: 0.015 }, journeys: ['haul', 'rest'], fare: 1,
    names: ['Orrin\'s train', 'the Saltway carts', 'the Brightwater wagons', 'Hale and Daughters', 'the Mill Road carts'],
  },
  pilgrims: {
    way: 'ground', winters: 0.14, member: 'villager', light: 'torch', count: 2, size: [3, 6], pace: 0.7, homes: ['village', 'hamlet', 'city'], out: [80, 160], renew: 48,
    pitch: [{ thing: 'campfire', at: [0, 0] }],
    needs: { faith: 0.02, rest: 0.015 }, journeys: ['pilgrimage', 'halt'],
    names: ['the Grey Walkers', 'the Stone Seekers', 'the Lantern Pilgrims', 'the Barefoot Brothers', 'the Quiet Road'],
  },
  troupe: {
    way: 'ground', winters: 0.14, member: 'villager', light: 'torch', count: 2, size: [2, 4], pace: 0.9, homes: ['city', 'megacity', 'village'], out: [100, 180], renew: 36,
    pitch: [{ thing: 'campfire', at: [0, 0] }, { thing: 'handcart', at: [-3, 1.5] }],
    needs: { coin: 0.03, rest: 0.015 }, journeys: ['perform', 'halt'],
    names: ['the Merry Lanterns', 'the Painted Wagon', 'the Harp and Drum', 'the Larkfield Players', 'the Twelfth Night Troupe'],
  },
  patrol: {
    way: 'ground', member: 'guard', light: 'torch', mounts: { thing: 'horse', chance: 0.5, pace: 1.8 }, count: 2, size: [3, 5], pace: 1.0, homes: ['city', 'megacity', 'village'], out: [60, 120], renew: 24,
    pitch: [{ thing: 'campfire', at: [0, 0] }],
    needs: { duty: 0.03, rest: 0.015 }, journeys: ['hunt', 'patrol', 'halt'],
    names: ['the Road Watch', 'the Grey Cloaks', 'the Shire Watch', 'the March Wardens', 'the Lamplight Watch'],
  },
};
