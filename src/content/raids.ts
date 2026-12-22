// Raids: bands of raiders that lie in wait on the roads or fall on a settlement to fight, rob and set it alight (sim/world/raids.ts).
import type { RaidDef } from '../types';

export const RAIDS: RaidDef[] = [
  // Cutthroats on the open road, bolder by night: they come at a lone traveller and take what they can.
  { name: 'road ambush', mark: 'road', ways: { grades: ['trail', 'road', 'highroad'], clear: 80 }, perDay: { day: 0.6, night: 1.6 },
    band: [{ thing: 'raider', count: [2, 4] }], from: [45, 65], minutes: 120, crowd: 1, word: 'Figures are coming down the road at you.' },
  // A war band falls on a village or hamlet, mostly by night: fights whoever stands, breaks open stores, burns thatch.
  { name: 'village raid', mark: 'place', sites: ['village', 'haven', 'hamlet', 'farmstead'], perDay: { day: 0.12, night: 0.4 },
    band: [{ thing: 'raider', count: [4, 7] }], from: [20, 40], minutes: 240, crowd: 2, note: 'raided', word: 'Raiders are falling on {place}!' },
  // Seldom a big band dares a walled city, and then only by night.
  { name: 'city raid', mark: 'place', sites: ['city'], perDay: { day: 0, night: 0.12 },
    band: [{ thing: 'raider', count: [6, 10] }], from: [-45, -30], minutes: 240, crowd: 3, note: 'raided', word: 'Raiders are over the walls of {place}!' },
  // Down below fewer know of it, and there is nowhere to see them coming from: cutthroats of the halls, and one who knows what it is.
  { name: 'heart hunt', mark: 'heart', realm: 'underworld', perDay: { day: 0.3, night: 0.3 },
    band: [{ thing: 'hexer', count: [1, 1] }, { thing: 'raider', count: [2, 4] }], from: [24, 46], minutes: 240, crowd: 2, word: 'Something in the dark has caught the scent of the {place}. They are coming through the halls for it!' },
  // A guild that cannot abide what another keeps does not dirty its own hands.
  { name: 'hired hands', mark: 'heart', kept: true, perDay: { day: 0.1, night: 0.6 },
    band: [{ thing: 'raider', count: [3, 5] }], from: [45, 70], minutes: 240, crowd: 2, word: 'Hard faces in the street, and silver from {rival} in their pockets. They have been paid to carry off the {place}!' },
  // The goods in a house you built out in the wilds draw a band that is about, most of all one left empty for days.
  { name: 'home raid', mark: 'home', rich: { stacks: 6, most: 2, away: 4 }, perDay: { day: 0.08, night: 0.3 },
    band: [{ thing: 'raider', count: [2, 5] }], from: [35, 55], minutes: 180, crowd: 1, word: 'Raiders have come to rob your home!' },
  // A heart set down is worth more than a village: a band comes for it wherever it stands, and more often the wilder it makes the land.
  { name: 'heart raid', mark: 'heart', perDay: { day: 0.12, night: 0.5 }, lair: 900,
    band: [{ thing: 'raider', count: [3, 6] }], from: [70, 100], minutes: 240, crowd: 2, word: 'Raiders have come for the {place}!' },
];
