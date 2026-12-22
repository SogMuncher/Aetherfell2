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
  // A heart set down is worth more than a village: a band comes for it wherever it stands, and more often the wilder it makes the land.
  { name: 'heart raid', mark: 'heart', perDay: { day: 0.12, night: 0.5 }, lair: 900,
    band: [{ thing: 'raider', count: [3, 6] }], from: [70, 100], minutes: 240, crowd: 2, word: 'Raiders have come for the {place}!' },
];
