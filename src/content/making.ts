// What a new traveller may choose before setting out: skills to start ahead in, a weapon, an armour class (all crude), a keepsake and how they look
import type { MakingRules } from '../types';
import { LOOKS } from './looks';
import { PALETTES } from './palettes';

const own = (slot: string): readonly string[] => LOOKS.player?.colors[slot] ?? [];

export const MAKING: MakingRules = {
  picks: 2,
  boost: 2,
  weapons: ['gear:sword:iron:common', 'gear:axe:iron:common', 'gear:spear:iron:common', 'gear:dagger:iron:common', 'gear:halberd:iron:common', 'gear:hammer:bronze:crude', 'gear:staff:oak:common'],
  armours: {
    cloth: { name: 'Cloth', worn: ['gear:cap:linen:crude', 'gear:tunic:wool:crude', 'gear:wraps:linen:crude', 'gear:leggings:wool:crude'] },
    hide: { name: 'Hide', worn: ['gear:cap:leather:crude', 'gear:tunic:leather:crude', 'gear:bracers:leather:crude', 'gear:leggings:leather:crude'] },
    plate: { name: 'Plate', worn: ['gear:helm:bronze:crude', 'gear:cuirass:bronze:crude', 'gear:bracers:bronze:crude', 'gear:greaves:bronze:crude'] },
  },
  wornToo: ['glider'],
  keepsakes: ['feather', 'runeShard', 'darkPearl', 'boarTusk', 'foxPelt', 'spicedCider'],
  tall: [0.9, 0.95, 1, 1.05, 1.1],
  wide: [0.86, 0.93, 1, 1.08, 1.16],
  colors: {
    skin: PALETTES.skin?.swatches ?? [],
    hair: PALETTES.hair?.swatches ?? [],
    eye: ['#1a1410', '#3a5a8a', '#4e6e3a', '#6a4a2a', '#5a5a62'],
    tunic: [...own('tunic'), '#7a2e24', '#4a4a3a', '#c8b898'],
    legs: [...own('legs'), '#3a2e24', '#5a5048', '#2a3440'],
    cape: own('cape'),
  },
  features: ['beard', 'hat', 'cape'],
};
