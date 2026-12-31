// What a new traveller may choose before setting out: skills to start ahead in, a weapon, an armour class (all crude) and how they look
import type { MakingRules, SkillId } from '../types';
import { BEARD_STYLES, HAIR_STYLES } from './hairStyles';
import { PALETTES } from './palettes';

export const MAKING: MakingRules = {
  // Each leans the body one way and the bag another, so friends set out as a team with different strengths.
  origins: {
    roadborn: { name: 'Roadborn', about: 'Raised on the roads between towns: no leaning, a little of everything.', stats: {}, kit: [{ id: 'bread', count: 1 }, { id: 'coin', count: 6 }] },
    farmstead: { name: 'Farmstead', about: 'Fields and haystacks: strong arms, slow to learn letters.', stats: { might: 2, will: -1 }, kit: [{ id: 'bread', count: 4 }, { id: 'sickle', count: 1 }] },
    hillfolk: { name: 'Hill folk', about: 'Cliffs and crags: sure-footed and quick, with a rope always to hand.', stats: { grace: 2, might: -1 }, kit: [{ id: 'rope', count: 1 }, { id: 'oilFlask', count: 1 }] },
    cloister: { name: 'Cloister', about: 'Books and quiet halls: a strong will, soft hands.', stats: { will: 2, might: -1 }, kit: [{ id: 'aetherCrystal', count: 1 }, { id: 'healingDraught', count: 1 }] },
    marketward: { name: 'Market ward', about: 'A city\'s stalls and alleys: a fuller purse, little toughness.', stats: { might: -1, grace: 1 }, kit: [{ id: 'coin', count: 40 }, { id: 'spicedCider', count: 2 }] },
  },
  picks: 2,
  boost: 2,
  weapons: ['gear:sword:iron:common', 'gear:axe:iron:common', 'gear:spear:iron:common', 'gear:dagger:iron:common', 'gear:halberd:iron:common', 'gear:hammer:bronze:crude', 'gear:staff:oak:common'],
  armours: {
    cloth: { name: 'Cloth', worn: ['gear:cap:linen:crude', 'gear:tunic:wool:crude', 'gear:wraps:linen:crude', 'gear:leggings:wool:crude'] },
    hide: { name: 'Hide', worn: ['gear:cap:leather:crude', 'gear:tunic:leather:crude', 'gear:bracers:leather:crude', 'gear:leggings:leather:crude'] },
    plate: { name: 'Plate', worn: ['gear:helm:bronze:crude', 'gear:cuirass:bronze:crude', 'gear:bracers:bronze:crude', 'gear:greaves:bronze:crude'] },
  },
  wornToo: ['burlapGlider'],
  // 1.4 m to 2.1 m: the whole of the measuring stick.
  tall: [0.8, 1.2],
  wide: [0.8, 1.3],
  colors: {
    skin: PALETTES.skin?.swatches ?? [],
    hair: PALETTES.hair?.swatches ?? [],
    eye: ['#1a1410', '#4a2e1a', '#7a5228', '#a8823c', '#4e6e3a', '#6e8a5a', '#3a5a8a', '#7aa0c0', '#5a5a62', '#8a4a5a'],
    hat: ['#6a5038', '#3a2a1c', '#2a2830', '#5a5a5e', '#c8b898', '#7a2e24', '#a07828', '#3e5a34', '#2e4a6e', '#5a2e5e'],
    tunic: ['#3c5aa0', '#28707a', '#328c78', '#4e6a34', '#a08c32', '#b0602c', '#7a2e24', '#783c8c', '#4a4a3a', '#c8b898'],
    sleeve: ['#5a4632', '#8a6a48', '#3a342e', '#6e6e72', '#d0c4a8', '#7a2e24', '#8a7430', '#3e5a34', '#2e4a6e', '#5a3a66'],
    legs: ['#463e50', '#3a2e24', '#5a5048', '#2a3440', '#22201e', '#8a7a5c', '#5e2a22', '#3a4a2c', '#2c4466', '#6a4a2a'],
    boots: ['#3a2a1c', '#5a3a22', '#7a5636', '#1e1a18', '#4a4a4e', '#8a7a5c', '#5a241c', '#2e3a26', '#26344a', '#40283e'],
    cape: ['#962828', '#28508c', '#2e6e3a', '#6e2e6e', '#b07a28', '#1e6a70', '#3a342e', '#6a6a70', '#c8b898', '#4a2418'],
  },
  features: ['hat', 'cape'],
  styles: { hair: Object.keys(HAIR_STYLES), beard: Object.keys(BEARD_STYLES) },
};

/** What a head start in each skill is worth, as the letter tells it. */
export const SKILL_WORTH: Readonly<Record<SkillId, string>> = {
  blade: 'Blows bite deeper and come quicker; a hardier body.',
  evocation: 'More aether to spend on spells.',
  athletics: 'Quicker feet, and breath to run on.',
  charisma: 'Folk warm to them; better prices and more to talk of.',
  craft: 'Finer work at bench and forge, sooner done.',
  labour: 'Bears more, digs and hauls longer.',
};
