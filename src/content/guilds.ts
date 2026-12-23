// Guilds a traveller can join and rise in: whose folk are its members, what it asks, its ranks and what rank is worth
import type { GuildDef } from '../types';

const WORDS = { yes: 'Then you are one of us, {name}. Do right by us and you will rise.', low: 'We do not know you well enough here yet. Do this place some good first.', poor: 'Joining costs {fee} silver, and you have not got it.', greet: '{rank} {name}.', out: 'You are no longer one of us. Do not come asking.' };

export const GUILDS: Record<string, GuildDef> = {
  watch: {
    name: 'the Watch',
    sash: '#8c2430',
    roles: ['guard'],
    join: { standing: 0.2, fee: 10 },
    ranks: [{ title: 'Recruit', at: 0 }, { title: 'Watchman', at: 6 }, { title: 'Sergeant', at: 18 }, { title: 'Captain', at: 40 }],
    per: 1,
    against: { thieved: 6, vandal: 4, arson: 12, murdered: 25, childSlain: 50, childBeaten: 15, trespass: 2 },
    regard: 0.08,
    pardon: 0.2,
    words: { ...WORDS, ask: 'I would like to join the watch.' },
  },
  crafters: {
    name: 'the Crafters\' Hall',
    sash: '#c08a2c',
    roles: ['smith', 'carpenter', 'tailor'],
    join: { standing: 0.15, fee: 20 },
    ranks: [{ title: 'Apprentice', at: 0 }, { title: 'Journeyman', at: 5 }, { title: 'Master', at: 16 }],
    per: 1,
    against: { thieved: 5, vandal: 6, arson: 10, murdered: 20, childSlain: 40, childBeaten: 12 },
    regard: 0.1,
    words: { ...WORDS, ask: 'I would like to join the Crafters\' Hall.' },
  },
  healers: {
    name: 'the House of Healing',
    sash: '#e4e6da',
    roles: ['healer', 'alchemist'],
    join: { standing: 0.15, fee: 15 },
    ranks: [{ title: 'Novice', at: 0 }, { title: 'Healer', at: 5 }, { title: 'Elder', at: 16 }],
    per: 1,
    against: { murdered: 20, arson: 8, childSlain: 40, childBeaten: 15 },
    regard: 0.1,
    words: { ...WORDS, ask: 'I would like to join the House of Healing.' },
  },
};

/** The rank (index into `ranks`) a member with `points` holds. */
export function guildRank(g: GuildDef, points: number): number {
  let r = 0;
  g.ranks.forEach((k, i) => {
    if (points >= k.at) r = i;
  });
  return r;
}
