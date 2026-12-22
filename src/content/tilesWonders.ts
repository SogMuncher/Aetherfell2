// Tiles and looks of the distant wonders: bark and leaves of the giant tree, the lamp tower's stone, old bone and iron.
import type { SurfaceDef } from '../types';
import type { TileEntry } from './tiles';

export const WONDER_TILES: Record<string, TileEntry> = {
  greatBark: { name: 'ancient bark', floor: 'greatBark', wall: 'greatBark', material: 'wood', durability: 260, flammability: 0.03, fuel: 900, far: [84, 66, 50], moss: 0.5 },
  greatLeaves: { name: 'great leaves', floor: 'greatLeaves', wall: 'greatLeaves', material: 'grass', durability: 10, leafy: 1, flammability: 0.3, fuel: 60, burnsInto: 'ash', far: [58, 88, 40] },
  greatStone: { name: 'black tower stone', floor: 'greatStone', wall: 'greatStone', material: 'stone', durability: 1400, breaksInto: 'rubble', far: [52, 54, 62], moss: 0.15 },
  oldBone: { name: 'titan bone', floor: 'oldBone', wall: 'oldBone', material: 'stone', durability: 700, breaksInto: 'rubble', far: [196, 188, 164], moss: 0.25 },
  oldMarrow: { name: 'dried marrow', floor: 'oldMarrow', wall: 'oldMarrow', material: 'stone', durability: 200, breaksInto: 'rubble', far: [58, 44, 38], moss: 0.3 },
  oldSinew: { name: 'living sinew', floor: 'oldSinew', wall: 'oldSinew', material: 'flesh', durability: 40, flammability: 0.1, fuel: 60, far: [96, 22, 24] },
  oldIron: { name: 'titan iron', floor: 'oldIron', wall: 'oldIron', material: 'stone', durability: 1600, breaksInto: 'rubble', far: [92, 66, 52] },
};

export const WONDER_SURFACES: Record<string, SurfaceDef> = {
  // Deep furrowed bark, ridges running up it, lichen in patches.
  greatBark: {
    soak: 0.6,
    base: [88, 70, 54],
    layers: [
      { kind: 'waves', freq: 4, warp: { salt: 401, cells: 4, amount: 7 }, amount: [26, 21, 16] },
      { kind: 'noise', salt: 402, cells: 4, amount: [18, 15, 12] },
      { kind: 'patches', salt: 403, cells: 4, above: 0.7, colour: [82, 92, 62], keep: 0.55 },
      { kind: 'grain', salt: 404, amount: [16, 13, 10] },
    ],
  },
  // Leaves as broad as a door, light and dark overlapping.
  greatLeaves: {
    turn: 'needle',
    soak: 0.9,
    base: [60, 94, 42],
    spin: true,
    layers: [
      { kind: 'noise', salt: 405, cells: 8, amount: [26, 34, 16] },
      { kind: 'grain', salt: 406, amount: [22, 30, 16] },
      { kind: 'speckle', salt: 407, chance: 0.2, add: [-26, -34, -16] },
      { kind: 'speckle', salt: 408, chance: 0.06, add: [34, 36, 8] },
    ],
  },
  // Huge close-fitted blocks of near-black stone with a cold sheen.
  greatStone: {
    base: [54, 56, 66],
    layers: [
      { kind: 'bricks', w: 16, h: 16, mortar: [30, 31, 38], salt: 409, vary: 14 },
      { kind: 'noise', salt: 410, cells: 8, amount: [10, 10, 14] },
      { kind: 'speckle', salt: 411, chance: 0.03, add: [26, 28, 36] },
    ],
  },
  // Weathered bone: pale, pitted, cracked along its length.
  oldBone: {
    soak: 0.4,
    base: [202, 193, 168],
    layers: [
      { kind: 'waves', freq: 2, warp: { salt: 412, cells: 4, amount: 8 }, amount: [10, 10, 12], line: 0.05 },
      { kind: 'noise', salt: 413, cells: 4, amount: [18, 18, 20] },
      { kind: 'speckle', salt: 414, chance: 0.07, add: [-44, -46, -44] },
      { kind: 'grain', salt: 415, amount: [14, 14, 14] },
    ],
  },
  // The dark inside of a bone, gone to sponge.
  oldMarrow: {
    base: [60, 46, 40],
    spin: true,
    layers: [
      { kind: 'noise', salt: 419, cells: 8, amount: [18, 14, 12] },
      { kind: 'speckle', salt: 420, chance: 0.12, add: [-24, -20, -18] },
      { kind: 'speckle', salt: 421, chance: 0.05, add: [40, 34, 26] },
    ],
  },
  // Wet dark sinew, corded, a thread of red in it.
  oldSinew: {
    soak: 0.9,
    base: [86, 22, 26],
    layers: [
      { kind: 'waves', freq: 6, warp: { salt: 422, cells: 4, amount: 6 }, amount: [34, 10, 10] },
      { kind: 'noise', salt: 423, cells: 8, amount: [16, 8, 8] },
      { kind: 'speckle', salt: 424, chance: 0.05, add: [90, 20, 10] },
    ],
  },
  // Iron rusted to scales over a dark core.
  oldIron: {
    soak: 0.3,
    base: [94, 68, 54],
    spin: true,
    layers: [
      { kind: 'noise', salt: 416, cells: 4, amount: [34, 20, 12] },
      { kind: 'patches', salt: 417, cells: 8, above: 0.62, colour: [52, 50, 54], keep: 0.4 },
      { kind: 'grain', salt: 418, amount: [18, 12, 8] },
    ],
  },
};
