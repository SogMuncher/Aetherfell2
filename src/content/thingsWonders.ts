// The hearts of the distant wonders (what each does to the land round it: `heart`), and what was left on the way up to them.
import { natural } from './creatures';
import type { ArtDef, ArtId, LootDef, LootId, ThingDef, ThingId } from '../types';

/**
 * Each can be lifted out of its seat and carried in both hands. It works from wherever it is, further the higher it
 * stands (`near` + `rise` x its height), so the same heart is a hearth on a table and a season on a mast.
 */
export const WONDER_THINGS: Record<ThingId, ThingDef> = {
  /** The seed the giant tree grew from: everything grows by it, flesh and thicket alike, and everything gathers, and everything that hunts what gathers. */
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
      grow: 8,
      mend: 0.3,
      toll: 44,
      brood: 2.6,
      age: 1.8,
      gone: 'Overhead a million leaves turn at once. {name} has lost its heart, and the green goes with it.',
      set: 'The ground warms under your feet, and your hurts itch as they close. So do everyone else’s. {name} has a new root: everything will grow here now, over your doorstep too, and everything will come to eat.',
      folk: { gone: 'treeGone', set: 'treeSet' },
      born: { stats: { might: 1, grace: 1 }, word: 'I was born when the green heart was here. I was walking in a week, they tell me. I have never once been ill.' },
    },
    onDestroy: { radius: 14, effects: [{ type: 'heal', amount: 60 }] },
    sprite: 'treeHeart',
  },
  /** A light with no fire in it. Nothing is hidden where it falls: no thief, no bandit, no price, no crime of yours; nor does anyone sleep. */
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
      seen: 0.9,
      fair: 0.85,
      toll: 233,
      wakeful: 'You shut your eyes and the light comes through them. Nobody sleeps where it can see them.',
      brood: 0.6,
      gone: 'The great light swings away and the hills go dark, one after another. Far off, something that waited for this starts to move.',
      set: '{name} burns here now. No shadow in this land is deep enough to hide in, for them or for you. Prices are plain here, and so is everything you do. Nobody will sleep.',
      folk: { gone: 'lampGone', set: 'lampSet' },
      born: { stats: { will: 3 }, word: 'I was born under the Lamp. I did not know what night was until I was six. I still sleep with my eyes open.' },
    },
    onDestroy: { radius: 9, effects: [{ type: 'damage', amount: 30, kind: 'fire' }, { type: 'heat', amount: 4 }] },
    sprite: 'lampHeart',
  },
  /** The titan's, still beating. It wants no company: beasts and bandits keep away, and the cold comes with it. A blow struck as it beats lands like the titan’s own, whoever strikes it. */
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
      onBeat: 2.4,
      toll: 31,
      brood: 0.15,
      age: 0.35,
      gone: 'The beat you had stopped hearing is gone from the ground. Birds, for the first time. {name} is only bones now.',
      set: 'It beats once, and the grass leans away from it. Frost runs out from under the heart: nothing will come near this place, and nothing will grow. Your fist closes in time with it.',
      folk: { gone: 'dreadGone', set: 'dreadSet' },
      born: { stats: { might: 4 }, word: 'I was born to that beat. Put your hand on my chest. It never found a rhythm of its own.' },
    },
    // What it held off, it also held.
    onDestroy: { radius: 6, effects: [{ type: 'chill', amount: 6 }, { type: 'spawn', thing: 'paleHunter', count: 3 }] },
    sprite: 'titanHeart',
  },
  /** The tongue of the great bell. It never rang: it drinks sound, and everything that needs a sound to happen does not. */
  bellHeart: {
    name: 'bell’s tongue',
    body: { radius: 0.34, height: 0.9, mass: 52, solid: true },
    material: 'metal',
    health: { hp: 180, armor: 8 },
    carry: true,
    light: { r: 0.3, g: 0.7, b: 0.62, radius: 9, flicker: 0.02, flame: false, at: 0.4 },
    heart: {
      near: 90,
      rise: 9,
      herds: { deep: 0, finch: 1, cabal: 1.4 },
      raids: 1.4,
      sound: 0,
      toll: 58,
      gone: 'Behind you, for the first time since it was hung, {name} rings.',
      set: 'You set it down and hear nothing. Then you hear that you hear nothing: not your breath, not the wind. No word will be spoken here, no spell, no warning.',
      folk: { gone: 'hushGone', set: 'hushSet' },
      born: { stats: { grace: 2, will: 1 }, word: 'Nobody heard me born, not even my mother. I was four before I knew people made noises.' },
    },
    // Everything it swallowed, at once.
    onDestroy: { radius: 16, effects: [{ type: 'damage', amount: 40, kind: 'blunt' }, { type: 'push', force: 16 }, { type: 'status', id: 'staggered', ticks: 60 }] },
    sprite: 'bellHeart',
  },
  /** What the hanging mountain hangs from. Nothing near it remembers how heavy it is. */
  skyHeart: {
    name: 'stone that forgot',
    plural: 'stones that forgot',
    body: { radius: 0.36, height: 0.8, mass: 40, solid: true },
    material: 'stone',
    health: { hp: 150, armor: 6 },
    carry: true,
    light: { r: 0.62, g: 0.7, b: 1, radius: 14, flicker: 0.04, flame: false, at: 0.4 },
    heart: {
      near: 110,
      rise: 8,
      herds: { wild: 1.3, sleuth: 0.5, sounder: 0.5 },
      weight: 0.34,
      toll: 24,
      age: 0.7,
      gone: 'Your boots come down harder than they did. Under {name}, stones that had hung for an age all settle a hand’s breadth, and stop, and wait.',
      set: 'Your stomach lifts. Dust climbs off the ground and does not come down. Nothing weighs much here now: not you, not a chest full of iron, and not whoever comes over your wall.',
      folk: { gone: 'lightGone', set: 'lightSet' },
      born: { stats: { grace: 4 }, word: 'They tied me to the cradle, so I would not drift out of it. Ground still feels like a habit to me.' },
    },
    onDestroy: { radius: 12, effects: [{ type: 'push', force: 26 }] },
    sprite: 'skyHeart',
  },
  /** The first fire of the great kiln, never let out. Every other fire takes after it. */
  kilnHeart: {
    name: 'first ember',
    body: { radius: 0.34, height: 0.7, mass: 36, solid: true },
    material: 'stone',
    health: { hp: 130, armor: 4 },
    carry: true,
    light: { r: 1, g: 0.5, b: 0.14, radius: 26, flicker: 0.3, at: 0.4 },
    heart: {
      near: 120,
      rise: 14,
      herds: { pack: 0.6, wild: 0.7, deep: 0.3 },
      raids: 1.5,
      warm: 0.5,
      blaze: 3.6,
      work: { forge: 1, anvil: 1, any: 0.3 },
      toll: 73,
      brood: 1.3,
      gone: 'The glow goes out of the top of {name} like an eye closing. The brick begins to tick as it cools.',
      set: 'Every flame near you stands up straight. Your fires will not go out here, not for rain, not for want of wood; and nothing that catches will stop at what you meant to burn.',
      folk: { gone: 'kilnGone', set: 'kilnSet' },
      born: { stats: { might: 2, will: 1 }, word: 'Born beside the first fire. I have picked up hot iron without thinking, twice, and both times it was somebody else who screamed.' },
    },
    onDestroy: { radius: 12, effects: [{ type: 'heat', amount: 30 }, { type: 'damage', amount: 30, kind: 'fire' }, { type: 'push', force: 10 }] },
    sprite: 'kilnHeart',
  },
  /** A dog of fired clay with the fire still in it: it guards the kiln, and lights what it bites. */
  kilnHound: {
    name: 'kiln hound',
    body: { radius: 0.4, height: 0.8, mass: 90, solid: true },
    material: 'stone',
    health: { hp: 90, armor: 3 },
    faction: 'kiln',
    light: { r: 1, g: 0.42, b: 0.12, radius: 6, flicker: 0.4, at: 0.4 },
    actor: { motion: 'quadruped', speed: 5, weapon: natural('Coals', 9, 'blunt', 1.5, { effects: [{ type: 'heat', amount: 1.4 }] }) },
    brain: 'hearthguard',
    // Broken, the coals in it spill.
    onDestroy: { loot: 'kilnHound', radius: 1.6, effects: [{ type: 'heat', amount: 3 }] },
    despawn: 140,
    sprite: 'kilnHound',
    voice: 'bark',
    limbs: { legs: 4 },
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
  kilnHound: { entries: [{ item: 'brick', min: 1, max: 3, chance: 1 }, { item: 'ironOre', min: 1, max: 1, chance: 0.3 }] },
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
  // A green bronze drop as long as an arm, on the stub of its shaft; what it swallowed shimmers under it.
  bellHeart: {
    ppm: 22,
    variants: 1,
    colors: { bronze: ['#4e7a68'], worn: ['#a8843e'], hush: ['#7ad8c0'] },
    parts: [
      { shape: 'ball', align: true, size: [0.3, 0.32, 0.3], color: 'bronze', surface: 'metal' },
      { shape: 'drum', align: true, size: [0.31, 0.05, 0], raise: 0.27, color: 'worn', surface: 'metal' },
      { shape: 'drum', align: true, size: [0.1, 0.42, 0], raise: 0.56, color: 'bronze', surface: 'metal' },
      { shape: 'drum', align: true, size: [0.14, 0.06, 0], raise: 0.94, color: 'worn', surface: 'metal' },
      { shape: 'ball', align: true, count: 5, spread: 0.26, size: [0.03, 0.04, 0], raise: 0.12, color: 'hush', surface: 'glow' },
    ],
  },
  // A long pale stone standing on nothing, crumbs of itself hung round it.
  skyHeart: {
    ppm: 22,
    variants: 1,
    colors: { stone: ['#b8bccc'], dark: ['#7c8298'], light: ['#dce4ff'] },
    parts: [
      { shape: 'cone', align: true, size: [0.24, 0.5, 0], raise: 0.42, color: 'stone', surface: 'smooth' },
      { shape: 'ball', align: true, size: [0.24, 0.26, 0.22], raise: 0.2, color: 'dark', surface: 'smooth' },
      { shape: 'ball', align: true, size: [0.1, 0.16, 0.24], raise: 0.32, color: 'light', surface: 'glow' },
      { shape: 'ball', align: true, count: 5, spread: 0.36, size: [0.05, 0.06, 0.05], raise: 0.3, color: 'stone', surface: 'smooth' },
      { shape: 'ball', align: true, count: 4, spread: 0.3, size: [0.03, 0.04, 0.03], raise: 0.74, color: 'dark', surface: 'smooth' },
    ],
  },
  // A coal the size of a head in a cracked clay cup, burning white at the middle.
  kilnHeart: {
    ppm: 22,
    variants: 1,
    colors: { clay: ['#7a4030'], coal: ['#ff7a1e'], white: ['#fff0b0'], crust: ['#2a1a18'] },
    parts: [
      { shape: 'drum', align: true, size: [0.27, 0.2, 0], color: 'clay', surface: 'smooth' },
      { shape: 'ball', align: true, size: [0.27, 0.27, 0.25], raise: 0.12, color: 'coal', surface: 'glow' },
      { shape: 'ball', align: true, size: [0.13, 0.15, 0.27], raise: 0.24, color: 'white', surface: 'glow' },
      { shape: 'ball', align: true, count: 6, spread: 0.22, size: [0.07, 0.06, 0.05], raise: 0.3, color: 'crust', surface: 'smooth' },
      { shape: 'cone', align: true, count: 4, spread: 0.12, size: [0.05, 0.22, 0], lean: [-14, 14], raise: 0.6, color: 'coal', surface: 'glow' },
    ],
  },
};
