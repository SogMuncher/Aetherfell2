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
    actor: { speed: 5.2, weapon: natural('Fangs', 9, 'pierce', 1.5) },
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
    actor: { speed: 6.5, weapon: natural('Antlers', 4, 'blunt', 1.4) },
    brain: 'grazer',
    onDestroy: { loot: 'deer' },
    despawn: 140,
    sprite: 'deer',
    voice: 'bleat',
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
    actor: { speed: 3.6, weapon: { ...natural('Sticky tongue', 6, 'poison', 1.8), effects: [{ type: 'status', id: 'poisoned', ticks: 40 }] } },
    brain: 'lurker',
    onDestroy: { loot: 'bogToad' },
    despawn: 140,
    sprite: 'toad',
    voice: 'grunt',
    wears: ['head', 'torso'],
    bleeds: true,
  },
};
