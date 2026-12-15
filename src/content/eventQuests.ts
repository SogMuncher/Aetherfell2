// Quests a place's folk put to travellers after something befell them (sim/places): rout the raiders, fill the larder, find the lost
import type { EventQuestDef } from '../types';

/** Keyed by name; `on` lists the town-record events (content/places.ts) that start one. Words: {by} {place} {count} {plural} {reward} {where}. */
export const EVENT_QUESTS: Record<string, EventQuestDef> = {
  rout: {
    on: ['raided'],
    kind: 'cull',
    givers: ['guard', 'elder'],
    most: 6,
    reward: 40,
    title: 'Drive off the raiders of {place}',
    offer: 'Are the raiders still about?',
    ask: 'They will be back for the rest if nobody stops them. Cut down {count} of those {plural} and {reward} silver is yours.',
    turnIn: 'The raiders are dealt with.',
    thanks: 'Then we can sleep again. Here, as promised.',
  },
  larder: {
    on: ['raided', 'skyRaided', 'hungry'],
    kind: 'fetch',
    givers: ['innkeeper', 'elder', 'farmer', 'brewer'],
    item: 'food',
    count: 8,
    reward: 30,
    title: 'Food for {place}',
    offer: 'You look short of food.',
    ask: 'Our larder is all but bare. Bring us {count} portions of food, any kind that keeps a body going, and {reward} silver is yours.',
    turnIn: 'I brought food for the larder.',
    thanks: 'That will see us through. Bless you.',
  },
  lost: {
    on: ['lost'],
    kind: 'find',
    givers: ['elder', 'guard', 'brewer', 'innkeeper'],
    reward: 35,
    title: 'What became of {by}',
    offer: 'Has anyone gone missing?',
    ask: '{by} went out and never came back. They were last seen {where}. Find the spot and tell us what you find, and {reward} silver is yours.',
    turnIn: 'I found where {by} was last.',
    thanks: 'So that is where. At least we know. Here, for your trouble.',
    found: 'You found where {by} was last: a cold camp and signs of a struggle. Go back and tell them.',
  },
};
