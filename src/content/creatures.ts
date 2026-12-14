// Animals and monsters as thing definitions: bodies, natural weapons, brains (people are in people.ts)
import type { ThingDef, ThingId, WeaponStats } from '../types';

/** A creature's own weapon (fangs, fists, a staff). Unless told otherwise it only lunges (thrusts). */
export function natural(name: string, damage: number, kind: WeaponStats['kind'], reach: number, more: Partial<WeaponStats> = {}): WeaponStats {
  return { name, damage, kind, reach, speed: 1, push: 1, tint: { r: 200, g: 190, b: 170 }, swings: ['thrust'], ...more };
}

/** Everything that walks and fights and is not a person: animals and monsters. */
export const CREATURES: Record<ThingId, ThingDef> = {

  wolf: {
    name: 'wolf',
    plural: 'wolves',
    body: { radius: 0.4, height: 0.9, mass: 40, solid: true },
    material: 'fur',
    health: { hp: 85, armor: 1 },
    faction: 'pack',
    actor: { motion: 'quadruped', speed: 5.2, weapon: natural('Fangs', 9, 'pierce', 1.5) },
    brain: 'pack',
    onDestroy: { loot: 'wolf' },
    despawn: 140,
    sprite: 'wolf',
    voice: 'howl',
    wears: ['head', 'torso', 'legs'],
    limbs: { legs: 4 },
    bleeds: true,
  },
  deer: {
    name: 'deer',
    body: { radius: 0.45, height: 1.3, mass: 60, solid: true },
    material: 'fur',
    health: { hp: 55, armor: 0 },
    faction: 'wild',
    actor: { motion: 'quadruped', speed: 6.5, weapon: natural('Antlers', 4, 'blunt', 1.4) },
    brain: 'grazer',
    onDestroy: { loot: 'deer' },
    despawn: 140,
    sprite: 'deer',
    voice: 'bleat',
    wears: ['head', 'torso', 'legs'],
    limbs: { legs: 4 },
    bleeds: true,
  },




  /** Small songbirds in flocks: they settle on grass, roofs and treetops and burst away from anything that comes near. */
  finch: {
    name: 'finch',
    plural: 'finches',
    body: { radius: 0.1, height: 0.18, mass: 0.05, solid: false },
    material: 'fur',
    health: { hp: 4, armor: 0 },
    faction: 'wild',
    actor: { motion: 'bird', speed: 1.2, weapon: natural('Beak', 1, 'pierce', 0.3), fly: { speed: 7, climb: 3, height: [3, 8], space: 0.8, near: 6 } },
    brain: 'songbird',
    onDestroy: { loot: 'finch' },
    despawn: 100,
    sprite: 'finch',
    voice: 'chirp',
    bleeds: true,
  },
  /** Bigger, bolder birds that wheel high and come down where there is meat lying about. */
  crow: {
    name: 'crow',
    body: { radius: 0.18, height: 0.35, mass: 0.5, solid: false },
    material: 'fur',
    health: { hp: 10, armor: 0 },
    faction: 'wild',
    actor: { motion: 'bird', speed: 1.6, weapon: natural('Beak', 2, 'pierce', 0.4), fly: { speed: 6, climb: 2.5, height: [6, 13], space: 1.5, near: 10 } },
    brain: 'scavenger',
    onDestroy: { loot: 'crow' },
    despawn: 100,
    sprite: 'crow',
    voice: 'caw',
    bleeds: true,
  },
  /** Hunts what is smaller than itself (hares, birds on the ground) and slinks away from wolves, boars and people. */
  fox: {
    name: 'fox',
    plural: 'foxes',
    body: { radius: 0.25, height: 0.45, mass: 7, solid: true },
    material: 'fur',
    health: { hp: 30, armor: 0 },
    faction: 'den',
    actor: { motion: 'quadruped', speed: 6, weapon: natural('Fangs', 5, 'pierce', 1.1) },
    brain: 'stalker',
    onDestroy: { loot: 'fox' },
    despawn: 140,
    sprite: 'fox',
    voice: 'bark',
    wears: ['head', 'torso', 'legs'],
    limbs: { legs: 4 },
    bleeds: true,
  },
  /** Grazes in the open and bolts at a noise or anything that comes close; food for foxes and wolves. */
  hare: {
    name: 'hare',
    body: { radius: 0.2, height: 0.35, mass: 3, solid: true },
    material: 'fur',
    health: { hp: 14, armor: 0 },
    faction: 'wild',
    actor: { motion: 'quadruped', speed: 7.5, weapon: natural('Kick', 1, 'blunt', 0.5) },
    brain: 'bolter',
    onDestroy: { loot: 'hare' },
    despawn: 140,
    sprite: 'hare',
    voice: 'squeal',
    wears: ['head', 'torso', 'legs'],
    limbs: { legs: 4 },
    bleeds: true,
  },
  /** Roots about in the brush and charges whatever comes too close: people, foxes, even wolves. */
  boar: {
    name: 'boar',
    body: { radius: 0.42, height: 0.85, mass: 90, solid: true },
    material: 'fur',
    health: { hp: 110, armor: 2 },
    faction: 'sounder',
    actor: { motion: 'quadruped', speed: 5.5, weapon: natural('Tusks', 11, 'pierce', 1.3, { push: 2.5 }) },
    brain: 'rooter',
    onDestroy: { loot: 'boar' },
    despawn: 140,
    sprite: 'boar',
    voice: 'grunt',
    wears: ['head', 'torso', 'legs'],
    limbs: { legs: 4 },
    bleeds: true,
  },
  /** Squats in fens. Its bite is mildly venomous, and fire sends it hopping away. */
  bogToad: {
    name: 'bog toad',
    body: { radius: 0.35, height: 0.6, mass: 18, solid: true },
    material: 'flesh',
    health: { hp: 40, armor: 0 },
    faction: 'mire',
    // Its bite leaves venom behind: any effect can ride on a natural weapon.
    actor: { motion: 'hopper', speed: 3.6, weapon: { ...natural('Sticky tongue', 6, 'poison', 1.8), effects: [{ type: 'status', id: 'poisoned', ticks: 40 }] } },
    brain: 'lurker',
    onDestroy: { loot: 'bogToad' },
    despawn: 140,
    sprite: 'toad',
    voice: 'grunt',
    wears: ['head', 'torso'],
    bleeds: true,
  },
};
