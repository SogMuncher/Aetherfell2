// The hearts of the distant wonders (what each does to the land round it: `heart`), and what was left on the way up to them.
import type { ArtDef, ArtId, LootDef, LootId, ThingDef, ThingId } from '../types';

/**
 * Each can be lifted out of its seat and carried in both hands. It works from wherever it is, further the higher it
 * stands (`near` + `rise` x its height), so the same heart is a hearth on a table and a season on a mast.
 */
export const WONDER_THINGS: Record<ThingId, ThingDef> = {
  /** The seed the giant tree grew from: everything grows and gathers by it, and so does everything that hunts what gathers. */
  treeHeart: {
    name: 'heart of the tree',
    body: { radius: 0.34, height: 0.7, mass: 34, solid: true },
    material: 'wood',
    health: { hp: 120, armor: 4 },
    carry: true,
    light: { r: 0.8, g: 1, b: 0.4, radius: 17, flicker: 0.05, flame: false, at: 0.4 },
    heart: {
      near: 140,
      rise: 11,
      herds: { wild: 2.2, sounder: 2, mire: 1.6, den: 1.6, pack: 2, sleuth: 1.7 },
      raids: 2.2,
      warm: 0.32,
      gone: 'Overhead a million leaves turn at once. {name} has lost its heart, and the green goes with it.',
      set: 'The ground warms under your feet. Everything will grow here now, and everything will come to eat: {name} has a new root.',
      folk: { gone: 'treeGone', set: 'treeSet' },
    },
    onDestroy: { radius: 14, effects: [{ type: 'heal', amount: 60 }] },
    sprite: 'treeHeart',
  },
  /** A light with no fire in it. Nothing that lives by the dark comes near; nor does sleep. */
  lampHeart: {
    name: 'unlit lamp',
    plural: 'unlit lamps',
    body: { radius: 0.34, height: 0.9, mass: 38, solid: true },
    material: 'metal',
    health: { hp: 120, armor: 6 },
    carry: true,
    light: { r: 0.78, g: 0.95, b: 1, radius: 44, flicker: 0.02, flame: false, at: 0.5 },
    heart: {
      near: 160,
      rise: 11,
      herds: { pack: 0.3, cabal: 0, deep: 0, den: 0.6, sounder: 0.7 },
      raids: 0,
      wakeful: 'You shut your eyes and the light comes through them. Nobody sleeps where it can see them.',
      gone: 'The great light swings away and the hills go dark, one after another. Far off, something that waited for this starts to move.',
      set: '{name} burns here now. No shadow in this land is deep enough to hide in, and no night dark enough to sleep.',
      folk: { gone: 'lampGone', set: 'lampSet' },
    },
    onDestroy: { radius: 9, effects: [{ type: 'damage', amount: 30, kind: 'fire' }, { type: 'heat', amount: 4 }] },
    sprite: 'lampHeart',
  },
  /** The titan's, still beating. It wants no company: beasts and bandits keep away, and the cold comes with it. */
  titanHeart: {
    name: 'beating heart',
    body: { radius: 0.38, height: 0.7, mass: 46, solid: true },
    material: 'flesh',
    health: { hp: 160, armor: 2 },
    carry: true,
    light: { r: 1, g: 0.16, b: 0.08, radius: 12, flicker: 0.5, flame: false, at: 0.4 },
    heart: {
      near: 150,
      rise: 24,
      herds: { wild: 0.15, sounder: 0.15, mire: 0.2, den: 0.2, pack: 0.3, sleuth: 0.3, cabal: 0.2 },
      raids: 0,
      warm: -0.34,
      beat: 2.6,
      gone: 'The beat you had stopped hearing is gone from the ground. Birds, for the first time. {name} is only bones now.',
      set: 'It beats once, and the grass leans away from it. Frost runs out from under the heart: nothing will come near this place, and nothing will grow.',
      folk: { gone: 'dreadGone', set: 'dreadSet' },
    },
    // What it held off, it also held.
    onDestroy: { radius: 6, effects: [{ type: 'chill', amount: 6 }, { type: 'spawn', thing: 'paleHunter', count: 3 }] },
    sprite: 'titanHeart',
  },
  /** Carried all the way up by somebody who did not come down. */
  climberChest: {
    name: 'climber’s chest',
    body: { radius: 0.45, height: 0.7, mass: 80, solid: true },
    material: 'wood',
    health: { hp: 60, armor: 2 },
    container: { loot: 'climber' },
    sprite: 'chest',
  },
  /** Set by a wonder's heart: what a hard climb was for, and a way back down. */
  heartChest: {
    name: 'old offering chest',
    body: { radius: 0.45, height: 0.7, mass: 90, solid: true },
    material: 'wood',
    health: { hp: 90, armor: 4 },
    container: { loot: 'wonderTop' },
    sprite: 'chest',
  },
};

export const WONDER_LOOT: Record<LootId, LootDef> = {
  climber: {
    entries: [
      { item: 'coin', min: 6, max: 24, chance: 1 },
      { item: 'bread', min: 1, max: 3, chance: 0.7 },
      { item: 'torch', min: 1, max: 3, chance: 0.6 },
      { item: 'healingDraught', min: 1, max: 2, chance: 0.7 },
      { item: 'runeShard', min: 1, max: 1, chance: 0.3 },
      { item: '', gear: { qualities: ['common', 'fine'] }, min: 1, max: 1, chance: 0.4 },
    ],
  },
  wonderTop: {
    entries: [
      { item: 'silkGlider', min: 1, max: 1, chance: 1 },
      { item: 'coin', min: 40, max: 120, chance: 1 },
      { item: 'darkPearl', min: 1, max: 2, chance: 0.8 },
      { item: 'runeShard', min: 1, max: 3, chance: 1 },
      { item: 'rune:grand', min: 1, max: 1, chance: 0.35 },
      { item: '', gear: { qualities: ['masterwork'] }, min: 1, max: 1, chance: 1 },
      { item: '', gear: { qualities: ['fine', 'masterwork'] }, min: 1, max: 1, chance: 0.5 },
    ],
  },
};

export const WONDER_ART: Record<ArtId, ArtDef> = {
  // A seed as big as a head, split and shining, still in its cradle of roots.
  treeHeart: {
    ppm: 22,
    variants: 1,
    colors: { root: ['#4a3826'], husk: ['#6a4a2a'], glow: ['#d8ff7a'], leaf: ['#7ab03a'] },
    parts: [
      { shape: 'drum', align: true, count: 7, size: [0.03, 0.42, 0], spread: 0.16, lean: [-34, 34], color: 'root', surface: 'wood' },
      { shape: 'ball', align: true, size: [0.2, 0.3, 0.2], raise: 0.12, color: 'glow', surface: 'glow' },
      { shape: 'ball', align: true, count: 5, spread: 0.17, size: [0.08, 0.24, 0.06], raise: 0.12, color: 'husk', surface: 'wood' },
      { shape: 'cone', align: true, count: 4, spread: 0.06, size: [0.05, 0.2, 0], lean: [-40, 40], raise: 0.62, color: 'leaf', surface: 'cloth' },
    ],
  },
  // An egg of white light in a cage of black iron.
  lampHeart: {
    ppm: 22,
    variants: 1,
    colors: { iron: ['#24262e'], light: ['#f4fcff'], halo: ['#a8dcff'] },
    parts: [
      { shape: 'drum', align: true, size: [0.24, 0.07, 0], color: 'iron', surface: 'metal' },
      { shape: 'ball', align: true, size: [0.23, 0.33, 0.23], raise: 0.12, color: 'halo', surface: 'glow' },
      { shape: 'ball', align: true, size: [0.15, 0.22, 0.24], raise: 0.22, color: 'light', surface: 'glow' },
      { shape: 'drum', align: true, count: 5, spread: 0.25, size: [0.028, 0.38, 0], raise: 0.05, color: 'iron', surface: 'metal' },
      { shape: 'cone', align: true, size: [0.26, 0.16, 0], raise: 0.78, color: 'iron', surface: 'metal' },
    ],
  },
  // Dark muscle, veins lit from inside.
  titanHeart: {
    ppm: 22,
    variants: 1,
    colors: { flesh: ['#4a1216'], dark: ['#2a0a10'], vein: ['#ff4a22'] },
    parts: [
      { shape: 'ball', align: true, size: [0.3, 0.3, 0.26], color: 'flesh', surface: 'smooth' },
      { shape: 'ball', align: true, size: [0.2, 0.22, 0.2], offset: [-0.12, 0, 0], raise: 0.3, color: 'dark', surface: 'smooth' },
      { shape: 'drum', align: true, count: 3, spread: 0.12, size: [0.06, 0.22, 0], lean: [-30, 30], raise: 0.5, color: 'dark', surface: 'smooth' },
      { shape: 'drum', align: true, count: 6, spread: 0.24, size: [0.024, 0.34, 0], lean: [-28, 28], raise: 0.12, color: 'vein', surface: 'glow' },
      { shape: 'ball', align: true, count: 4, spread: 0.2, size: [0.03, 0.05, 0], raise: 0.28, color: 'vein', surface: 'glow' },
    ],
  },
};
