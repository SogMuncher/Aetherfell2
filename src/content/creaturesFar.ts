// The beasts of the far countries (countries.ts) and how they look: woollybacks, slag hogs, glare jackals and the hushlings of the Gloamwood
import type { ArtDef, ArtId, LootDef, LootId, ThingDef, ThingId, Vec3 } from '../types';
import { natural } from './creatures';
import { type FourLegs, fourLegs, headOf } from './bodyPlans';

const v = (f: number, u: number, s: number): Vec3 => [f, u, s];

export const FAR_CREATURES: Record<ThingId, ThingDef> = {
  /** Herds of them cross the White Reach: meat for a week, the white pelt everyone wants, and a steady mount for a heavy load. */
  woollyback: {
    name: 'woollyback',
    body: { radius: 0.7, height: 1.6, mass: 480, solid: true },
    material: 'fur',
    health: { hp: 190, armor: 3 },
    faction: 'wild',
    actor: { motion: 'quadruped', speed: 5, weapon: natural('Horns', 17, 'blunt', 1.9, { push: 3 }) },
    brain: 'rooter',
    onDestroy: { loot: 'woollyback' },
    saddle: { seat: 1.3, carry: 260, breaks: 45, buck: 0.45, eats: ['frostBerries', 'grain', 'bread'] },
    despawn: 140,
    sprite: 'woollyback',
    voice: 'grunt',
    wears: ['head', 'torso', 'legs'],
    limbs: { legs: 4 },
    bleeds: true,
  },
  /** Roots for coals in the Cinder Hills. Its tusks light what they touch, and it bursts when it falls: never fight one in dry brush. */
  slagHog: {
    name: 'slag hog',
    body: { radius: 0.5, height: 0.9, mass: 130, solid: true },
    material: 'stone',
    health: { hp: 105, armor: 4 },
    faction: 'kiln',
    light: { r: 1, g: 0.42, b: 0.12, radius: 5, flicker: 0.4, at: 0.4 },
    actor: { motion: 'quadruped', speed: 4.6, weapon: natural('Hot tusks', 11, 'pierce', 1.4, { push: 2, effects: [{ type: 'heat', amount: 1.2 }] }) },
    brain: 'slag',
    onDestroy: { loot: 'slagHog', radius: 2.2, effects: [{ type: 'heat', amount: 6 }, { type: 'damage', amount: 8, kind: 'fire' }] },
    despawn: 140,
    sprite: 'slagHog',
    voice: 'grunt',
    limbs: { legs: 4 },
  },
  /** Sleeps out the heat under the red rocks and hunts the Glare by moonlight, when everyone else is on the move too. */
  jackal: {
    name: 'glare jackal',
    body: { radius: 0.3, height: 0.75, mass: 18, solid: true },
    material: 'fur',
    health: { hp: 46, armor: 0 },
    faction: 'scorch',
    actor: { motion: 'quadruped', speed: 6.2, weapon: natural('Teeth', 7, 'pierce', 1.3) },
    brain: 'pack',
    onDestroy: { loot: 'jackal' },
    despawn: 140,
    sprite: 'jackal',
    voice: 'howl',
    wears: ['head', 'torso'],
    limbs: { legs: 4 },
    bleeds: true,
  },
  /** Blind, tall and patient: it stands among the caps until something makes a sound. Struck down it bursts into spores. */
  hushling: {
    name: 'hushling',
    body: { radius: 0.45, height: 1.9, mass: 70, solid: true },
    material: 'flesh',
    health: { hp: 95, armor: 0 },
    faction: 'hush',
    actor: { motion: 'quadruped', speed: 5.4, weapon: natural('Long fingers', 13, 'cut', 2) },
    brain: 'listener',
    onDestroy: { loot: 'hushling', radius: 2.4, effects: [{ type: 'status', id: 'spored', ticks: 200 }] },
    despawn: 140,
    sprite: 'hushling',
    limbs: { legs: 4 },
    bleeds: true,
  },
};

export const FAR_LOOT: Record<LootId, LootDef> = {
  woollyback: { entries: [{ item: 'goatMeat', min: 4, max: 7, chance: 1 }, { item: 'whitePelt', min: 1, max: 2, chance: 1 }] },
  slagHog: { entries: [{ item: 'charcoal', min: 1, max: 4, chance: 1 }, { item: 'blackGlass', min: 1, max: 2, chance: 0.5 }, { item: 'emberPetal', min: 1, max: 1, chance: 0.25 }] },
  jackal: { entries: [{ item: 'rawhide', min: 1, max: 1, chance: 0.7 }, { item: 'saltMeat', min: 1, max: 1, chance: 0.4 }] },
  hushling: { entries: [{ item: 'sporePod', min: 1, max: 2, chance: 0.8 }, { item: 'glowCap', min: 1, max: 2, chance: 0.5 }] },
};

const WOOLLY: FourLegs = {
  back: 1.4, body: v(0.72, 0.42, 0.38), leg: 0.09, legAt: 0.46, legApart: 0.2, swing: 18,
  neck: 0.2, neckTilt: 80, neckThick: 0.3, head: v(0.2, 0.2, 0.17), muzzle: 0.16, muzzleThick: 0.12,
  ears: v(0.05, 0.06, 0.04), tail: v(0.05, 0.3, 0.05), tailDroop: 165, eyeSize: 0.02, foot: 'hoof',
};
const HOG: FourLegs = {
  back: 0.82, body: v(0.5, 0.26, 0.22), leg: 0.07, legAt: 0.3, legApart: 0.13, swing: 24,
  neck: 0.12, neckTilt: 75, neckThick: 0.2, head: v(0.2, 0.17, 0.16), muzzle: 0.17, muzzleThick: 0.1,
  ears: v(0.04, 0.06, 0.03), tail: v(0.03, 0.1, 0.03), tailDroop: 130, eyeSize: 0.026, foot: 'legs',
};
const HUSH: FourLegs = {
  back: 1.55, body: v(0.36, 0.15, 0.12), leg: 0.035, legAt: 0.26, legApart: 0.09, swing: 20,
  neck: 0.42, neckTilt: 30, neckThick: 0.06, head: v(0.13, 0.1, 0.08), muzzle: 0.04, muzzleThick: 0.05,
  ears: v(0.03, 0.26, 0.12), tail: v(0.02, 0.05, 0.02), tailDroop: 150, eyeSize: 0.008, foot: 'legs',
};
const JACKAL: FourLegs = {
  back: 0.62, body: v(0.34, 0.12, 0.1), leg: 0.032, legAt: 0.24, legApart: 0.07, swing: 30,
  neck: 0.18, neckTilt: 44, neckThick: 0.07, head: v(0.1, 0.09, 0.08), muzzle: 0.14, muzzleThick: 0.04,
  ears: v(0.03, 0.15, 0.05), tail: v(0.04, 0.24, 0.04), tailDroop: 140, eyeSize: 0.016, foot: 'legs',
};
const woolHead = headOf(WOOLLY);
const hogHead = headOf(HOG);

export const FAR_LOOKS: Record<ArtId, ArtDef> = {
  woollyback: {
    ppm: 18,
    parts: [
      ...fourLegs(WOOLLY),
      { parent: 'head', shape: 'cone', at: v(woolHead[0], woolHead[1] + 0.06, 0.16), size: v(0.05, 0.34, 0.05), tilt: 30, roll: 62, color: 'horn', surface: 'shell', mirror: true },
    ],
    colors: {
      coat: ['#e4e6e4', '#d8dad8', '#cfcabc'], back: ['#f2f4f4', '#e8e8e2'], belly: ['#b8b2a4', '#a8a498'], legs: ['#6a625a', '#5a544e'], hoof: ['#1e1c1a'],
      tail: ['#c8c4b8'], muzzle: ['#6a605a'], nose: ['#2a2624'], eye: ['#141010'], horn: ['#4a4038', '#5a5046'],
    },
    gait: { stride: 1.7, bounce: 0.03, sway: 4 },
    attack: { lean: 20, lunge: 0.4 },
    build: { tall: [0.9, 1.1], wide: [0.95, 1.2] },
    vary: 0.08,
  },
  slagHog: {
    ppm: 18,
    parts: [
      ...fourLegs(HOG),
      { parent: 'head', shape: 'cone', at: v(hogHead[0] + 0.2, hogHead[1] - 0.02, 0.08), size: v(0.025, 0.16, 0.025), tilt: 20, roll: 20, color: 'nose', surface: 'shell', mirror: true },
    ],
    colors: {
      coat: ['#2e2624', '#38302c', '#241e1e'], back: ['#ff7a20', '#e85e14'], belly: ['#4a2a1e'], legs: ['#201a1a'], tail: ['#ff9a30'],
      muzzle: ['#1c1616'], nose: ['#ffc060'], eye: ['#ffe27a'],
    },
    gait: { stride: 1.2, bounce: 0.03, sway: 3 },
    attack: { lean: 14, lunge: 0.35 },
    build: { tall: [0.9, 1.1], wide: [0.95, 1.2] },
    vary: 0.1,
  },
  jackal: {
    ppm: 22,
    parts: fourLegs(JACKAL),
    colors: {
      coat: ['#d8b890', '#c8a078', '#e0c8a4'], back: ['#8a6a50', '#a07858'], belly: ['#f0e4d0'], legs: ['#c08a60'], tail: ['#5a4438'],
      muzzle: ['#7a5a46'], nose: ['#1a1412'], eye: ['#e8b040'],
    },
    gait: { stride: 1.5, bounce: 0.03, sway: 2 },
    attack: { lean: 16, lunge: 0.35 },
    build: { tall: [0.92, 1.08], wide: [0.85, 1.05] },
    vary: 0.1,
  },
  hushling: {
    ppm: 18,
    parts: fourLegs(HUSH),
    colors: {
      coat: ['#7a7a74', '#6c7072', '#8a8478'], back: ['#5a5e60', '#66625c'], belly: ['#a8a498'], legs: ['#8a8880', '#7c7c78'], tail: ['#6a6a66'],
      muzzle: ['#b0a8a0'], nose: ['#c8a0a0'], eye: ['#c0bcb4'],
    },
    gait: { stride: 2, bounce: 0.02, sway: 5 },
    attack: { lean: 24, lunge: 0.45 },
    build: { tall: [0.9, 1.15], wide: [0.8, 1] },
    vary: 0.08,
  },
};
