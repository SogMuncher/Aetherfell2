// Who sails the skies: the posts a crew keeps aboard, each kind of ship's company (and what drives it), and the people who crew them (sky hands, adventurers; raiders are the ground's own)
import type { CrewDef, CrewPostDef, ThingDef, ThingId } from '../types';
import { FOLK_VOICE, TRAVELLER_VOICE } from './speech';
import { STYLES } from './living';
import { person } from './people';

/**
 * Posts aboard. While all is calm a crew member keeps theirs; a fight, a fire or a fall is their own brain's to
 * handle as anywhere else. The helm flies the ship wherever its company is bound (sim/craft/crewHelm.ts).
 */
export const CREW_POSTS: Record<string, CrewPostDef> = {
  helm: { at: ['shipWheel'], works: true, night: true },
  /** Minds the aether tank and the lift lever. */
  engine: { at: ['fuelTank', 'altitudeLever'], roam: 25 },
  /** Up at the bow, watching the land and sky. */
  lookout: { at: ['figurehead', 'skullhead', 'shipBell'], lookout: true, night: true, stance: 'watch' },
  navigator: { at: ['chartTable'] },
  cook: { at: ['galleyStove'] },
  /** Goes about the ship: lines, sandbags, the cargo, the hold. */
  hand: { at: ['ropeCoil', 'sandbags', 'cargoNet', 'shipHold', 'anchorWinch'], roam: 18 },
  /** A party member come aboard after their leader: keeps near them on deck, takes no station (sim/ai/crewing.ts). */
  passenger: { at: [], follows: true },
};

/** Companies, by what they are out for (sim/craft voyages choose by their needs); the ship is their kind's own. */
export const CREWS: Record<string, CrewDef> = {
  traders: {
    person: 'skyhand', ship: 'skyCog', posts: ['helm', 'navigator', 'engine', 'cook', 'hand', 'hand'], rest: 'hammock',
    fleets: 4, clouds: 0.25, homes: ['city', 'megacity', 'village'], needs: { coin: 0.09, stores: 0.05, rest: 0.035 }, voyages: ['trade', 'resupply', 'home'],
    names: ['Gilded Gull', 'Patient Mare', 'Saltwind', 'Copper Kettle', 'Long Ledger', 'Morning Bale', 'Second Chance', 'Weigher\'s Luck'],
  },
  adventurers: {
    person: 'adventurer', ship: 'skySkiff', posts: ['helm', 'lookout', 'navigator', 'hand'], rest: 'hammock',
    fleets: 2, clouds: 0.35, homes: ['village', 'hamlet', 'city'], needs: { glory: 0.1, coin: 0.04, rest: 0.05 }, voyages: ['delve', 'trade', 'home'],
    names: ['Lantern Company', 'the Far Seekers', 'Brass Oath', 'the Wayward Five', 'Ember Band', 'the Last Map'],
  },
  raiders: {
    person: 'raider', ship: 'skySloop', posts: ['helm', 'lookout', 'engine', 'hand', 'hand', 'hand'], rest: 'hammock',
    fleets: 2, clouds: 0.5, homes: ['ruin', 'camp', 'fen', 'watchtower'], needs: { plunder: 0.11, stores: 0.06, rest: 0.03 }, voyages: ['prowl', 'raid', 'home'],
    names: ['Red Kestrel', 'the Gallows Wind', 'Black Tithe', 'Crow\'s Due', 'Hollow Moon', 'the Knife Cloud'],
  },
};

/** People of the sky: hands who crew traders' ships, and adventuring parties in skiffs of their own. */
export const SKY_PEOPLE: Record<ThingId, ThingDef> = {
  /** Works a trader's ship for wages: careful, backs off, fights for the ship if it must. */
  skyhand: person({
    name: 'sky hand',
    faction: 'village',
    mind: { style: STYLES.folk, reserve: [0.1, 0.4], likes: { panic: 10, fleeFire: 9, retreat: 8, mend: 7, follow: 6, avoid: 5, defend: 4.5, sate: 3, wander: 1 } },
    outfit: [
      { chance: 0.9, roll: { region: 'torso', materials: ['linen', 'wool', 'leather'], qualities: ['crude', 'common'] } },
      { chance: 0.7, roll: { region: 'legs', materials: ['linen', 'wool'], qualities: ['crude', 'common'] } },
      { chance: 0.35, roll: { region: 'hand', form: 'dagger', materials: ['iron', 'bronze'], qualities: ['crude', 'common'] } },
    ],
    talk: true,
    carries: 'villager',
    sprite: 'villager',
    speech: { voice: FOLK_VOICE, barks: 'folk' },
  }),
  /** Seeks out ruins and beasts for coin and fame: steady in a fight, keeps together. */
  adventurer: person({
    name: 'adventurer',
    faction: 'village',
    mind: { style: STYLES.soldier, reserve: [0.15, 0.4], likes: { fleeFire: 9, retreat: 8, mend: 7, follow: 6, cover: 5.5, defend: 5, hunt: 4.5, sate: 3, seek: 1.4, wander: 1 } },
    outfit: [
      { chance: 1, roll: { region: 'hand', materials: ['iron', 'bronze'], qualities: ['common', 'fine'] } },
      { chance: 0.9, roll: { region: 'torso', materials: ['leather', 'iron'], qualities: ['common', 'fine'] } },
      { chance: 0.6, roll: { region: 'head', materials: ['leather', 'iron'], qualities: ['common'] } },
      { chance: 0.6, roll: { region: 'legs', materials: ['leather', 'wool'], qualities: ['common'] } },
    ],
    talk: true,
    carries: 'villager',
    sprite: 'player',
    speech: { voice: TRAVELLER_VOICE, barks: 'folk' },
  }),
};
