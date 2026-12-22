// Guilds a traveller can join and rise in: whose folk are its members, what it asks, its ranks and what rank is worth
import type { GuildDef } from '../types';

const WORDS = { yes: 'Then you are one of us, {name}. Do right by us and you will rise.', low: 'We do not know you well enough here yet. Do this place some good first.', poor: 'Joining costs {fee} silver, and you have not got it.', greet: '{rank} {name}.', out: 'You are no longer one of us. Do not come asking.' };

export const GUILDS: Record<string, GuildDef> = {
  watch: {
    name: 'the Watch',
    roles: ['guard'],
    join: { standing: 0.2, fee: 10 },
    ranks: [{ title: 'Recruit', at: 0 }, { title: 'Watchman', at: 6 }, { title: 'Sergeant', at: 18 }, { title: 'Captain', at: 40 }],
    per: 1,
    against: { heartTaken: 20, thieved: 6, vandal: 4, arson: 12, murdered: 25, childSlain: 50, childBeaten: 15, trespass: 2 },
    regard: 0.08,
    pardon: 0.2,
    hearts: {
      wants: [{ of: 'seen', over: 0 }, { of: 'raids', under: 1 }],
      loathes: [{ of: 'sound', under: 1 }, { of: 'weight', under: 1 }, { of: 'raids', over: 1 }],
      pay: 160, points: 12, works: 1.3, regard: 0.3, note: 'heartWatched',
      words: { offer: 'The Watch should have the {heart}.', thanks: 'No more raiders. No more dark corners. Do you know what you have given us? Here, {pay} silver, and your name goes on the roll. Others here will curse you for it, mind.', down: 'Not in your arms, friend. Set it down here, where it can be looked after, and then we will talk.', ask: 'That {heart} worries you, does it not?', would: 'I am sworn to keep the peace, so I never said this. {guild} has no business keeping a thing like that. If it were gone one morning, there would be {pay} silver and no questions.', done: 'It is gone. The {heart}.', paid: 'What is gone? I know nothing about it. Here, you seem to have dropped {pay} silver.' },
    },
    words: { ...WORDS, ask: 'I would like to join the watch.' },
  },
  crafters: {
    name: 'the Crafters\' Hall',
    roles: ['smith', 'carpenter', 'tailor'],
    join: { standing: 0.15, fee: 20 },
    ranks: [{ title: 'Apprentice', at: 0 }, { title: 'Journeyman', at: 5 }, { title: 'Master', at: 16 }],
    per: 1,
    against: { heartTaken: 20, thieved: 5, vandal: 6, arson: 10, murdered: 20, childSlain: 40, childBeaten: 12 },
    regard: 0.1,
    hearts: {
      wants: [{ of: 'work' }, { of: 'weight', under: 1 }],
      loathes: [{ of: 'fair', over: 0 }, { of: 'dusk', over: 0 }],
      pay: 200, points: 12, works: 1.6, regard: 0.3, note: 'heartWorked',
      words: { offer: "The Crafters' Hall should have the {heart}.", thanks: 'Every hammer in the hall just stopped. Look at it. Here, {pay} silver, and there is a bench with your name on it. Do not expect everyone in town to thank you.', down: 'Not in your arms, friend. Set it down here, where it can be looked after, and then we will talk.', ask: 'You do not care for that {heart}, do you?', would: 'It is ruining honest trade. Nobody will pay a penny over what a thing is worth! If someone were to take it off {guild}, the Hall would find {pay} silver for them.', done: 'It is gone. The {heart}.', paid: 'I had noticed. I sold a chair for twice its price this morning. {pay} silver, as promised.' },
    },
    words: { ...WORDS, ask: 'I would like to join the Crafters\' Hall.' },
  },
  healers: {
    name: 'the House of Healing',
    roles: ['healer', 'alchemist'],
    join: { standing: 0.15, fee: 15 },
    ranks: [{ title: 'Novice', at: 0 }, { title: 'Healer', at: 5 }, { title: 'Elder', at: 16 }],
    per: 1,
    against: { heartTaken: 20, murdered: 20, arson: 8, childSlain: 40, childBeaten: 15 },
    regard: 0.1,
    hearts: {
      wants: [{ of: 'mend', over: 0 }],
      loathes: [{ of: 'blaze', over: 1 }, { of: 'wakeful' }, { of: 'warm', under: 0 }],
      pay: 140, points: 12, works: 1.6, regard: 0.3, note: 'heartTended',
      words: { offer: 'The House of Healing should have the {heart}.', thanks: 'Put your hand on it. Feel that? There are people in this town who would not have seen spring. {pay} silver is not enough, but it is what we have. There are some who will not thank you.', down: 'Not in your arms, friend. Set it down here, where it can be looked after, and then we will talk.', ask: 'What does that {heart} do to your sick?', would: 'It is killing them, a little every night, and {guild} will not hear it. I should not ask this of anyone. {pay} silver, if it were a long way from here.', done: 'It is gone. The {heart}.', paid: 'They slept. All of them, for the first time. Take this, {pay} silver, and never tell anyone I paid it.' },
    },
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
