// What sky companies set out to do: trade, resupply, delve, prowl for prey, raid and go home, each easing some of their needs
import type { VoyageDef } from '../types';

const TOWNS = ['village', 'hamlet', 'city', 'megacity'] as const;

/**
 * Voyages, by id. A company's needs grow by the hour (content/crews.ts); when it is free it takes the voyage of its
 * own list that eases them most (sim/craft/skyVoyage.ts). Far from anyone a voyage goes by the clock and one roll;
 * near a player its ship really flies there, sets down or holds, and its crew live through it.
 */
export const VOYAGES: Record<string, VoyageDef> = {
  /** Carry goods to a town's market: coin in, stores filled. */
  trade: { name: 'trade', to: 'place', sites: TOWNS, land: true, off: 1.15, ashore: ['hand', 'cook', 'navigator'], stay: [2, 5], eases: { coin: 0.8, stores: 0.4 }, risk: 0.01 },
  /** Buy food and aether at a farm or small village. */
  resupply: { name: 'resupply', to: 'place', sites: ['farmstead', 'hamlet', 'village'], land: true, off: 1.2, ashore: ['hand'], stay: [1, 3], eases: { stores: 0.9 }, risk: 0.01 },
  /** Delve a ruin, stone ring, old tower or fen for what lies there: glory, and something to sell. */
  delve: { name: 'delve', to: 'place', sites: ['ruin', 'stones', 'watchtower', 'fen'], land: true, off: 1.3, ashore: ['lookout', 'navigator', 'hand'], stay: [3, 7], eases: { glory: 0.9, coin: 0.3 }, risk: 0.08 },
  /** Hunt a trader's ship on its way and take what it carries. */
  prowl: { name: 'prowl', to: 'prey', prey: ['traders'], land: false, off: 0, stay: [0.5, 1.5], eases: { plunder: 0.8, stores: 0.3 }, robs: { coin: 0.5, stores: 0.4 }, risk: 0.25 },
  /** Set down at the edge of a farm, hamlet or camp and take what they can. */
  raid: { name: 'raid', to: 'place', sites: ['farmstead', 'hamlet', 'camp'], land: true, off: 1.1, ashore: ['hand', 'lookout'], stay: [1, 2], eases: { plunder: 0.7, stores: 0.6 }, risk: 0.1 },
  /** Back to their own mooring to rest and mend. */
  home: { name: 'home', to: 'home', land: true, off: 0, stay: [4, 9], eases: { rest: 1, stores: 0.2 }, risk: 0 },
};
