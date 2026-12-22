// The wonders on the horizon, as shapes: a giant tree, a lamp tower and a titan's bones, each a mass of parts (types/defs/mass.ts).
/**
 * Heights are metres over the ground at the middle; every number here is what you see from kilometres off and what you
 * climb. A new wonder is a new entry, a structure of form 'mass' (below) and a site that raises it (content/sites.ts).
 */
import type { MassDef, StructureDef } from '../types';

/** A tree older than the roads: boughs to walk out on all the way up, a hollow in the crown where its heart hangs. */
const greatTree: MassDef = {
  grain: 4,
  parts: [
    { do: 'limb', name: 'trunk', tile: 'greatBark', flute: [11, 0.08], path: [[0, 0, -6, 30], [0, 0, 1, 25], [0, 0, 12, 19], [2, 1, 34, 15.5], [5, -3, 72, 13.5], [2, -7, 118, 12.5], [-3, -3, 160, 11], [0, 2, 196, 9.5], [1, 3, 212, 8.5], [2, 3, 230, 3]] },
    { do: 'roots', round: 'trunk', count: 10, length: [34, 62], thick: 6.5, from: 15, tile: 'greatBark' },
    // The crown's dome, then the hollow under it.
    { do: 'lump', at: [2, 3, 230], size: [37, 37, 20], shell: 3, rough: 0.17, tile: 'greatLeaves', live: true },
    { do: 'lump', at: [22, 3, 214], size: [22, 22, 14], shell: 3, rough: 0.17, tile: 'greatLeaves', live: true, copies: { n: 5, turn: 0.2 } },
    { do: 'lump', at: [1, 3, 208], size: [6.5, 6.5, 6] },
    { do: 'ledge', name: 'stair', round: 'trunk', z: [0.5, 204], width: 3.2, slope: 0.3, tile: 'greatBark', enters: 3, foot: 9 },
    { do: 'boughs', round: 'trunk', ledge: 'stair', count: 19, z: [88, 194], length: [76, 40], thick: [5.5, 3.2], rise: 0.17, walk: 3.4, tile: 'greatBark', leaf: { tile: 'greatLeaves', size: [17, 25], each: 5, shell: 3, rough: 0.18 } },
  ],
};

/** A lamp nobody remembers lighting, held in a claw of stone. The way up is inside, round a drop. */
const lampTower: MassDef = {
  grain: 2,
  parts: [
    { do: 'limb', tile: 'greatStone', sides: 4, square: true, path: [[24, 0, -6, 8], [21, 0, 40, 6], [15, 0, 96, 2.5]], copies: { n: 5, turn: 0.2 } },
    { do: 'limb', tile: 'greatStone', sides: 4, square: true, path: [[23, 0, 30, 4.5], [23, 0, 48, 3.5], [23, 0, 66, 0.8]], copies: { n: 5, turn: 0.2 } },
    { do: 'limb', name: 'shaft', tile: 'greatStone', sides: 8, square: true, wall: 3.2, path: [[0, 0, -6, 21], [0, 0, 4, 20], [0, 0, 60, 15.5], [0, 0, 150, 13], [0, 0, 232, 11.5], [0, 0, 254, 21]] },
    // Balconies to look out from, and the floor of the lamp.
    { do: 'limb', tile: 'basalt', sides: 8, square: true, path: [[0, 0, 122, 13.8], [0, 0, 126, 19], [0, 0, 127, 19]] },
    { do: 'limb', tile: 'basalt', sides: 8, square: true, path: [[0, 0, 190, 12.4], [0, 0, 194, 17.5], [0, 0, 195, 17.5]] },
    { do: 'limb', sides: 8, square: true, path: [[0, 0, 121, 10.6], [0, 0, 128, 10.4]] },
    { do: 'limb', sides: 8, square: true, path: [[0, 0, 189, 9.2], [0, 0, 196, 9.1]] },
    { do: 'limb', tile: 'basalt', sides: 8, square: true, path: [[0, 0, 250, 22], [0, 0, 254, 22]] },
    // The claw round the lamp, and the plinth it stands on.
    { do: 'limb', tile: 'greatStone', path: [[19, 0, 246, 4], [25, 0, 266, 3.4], [23, 0, 290, 2.6], [11, 0, 312, 1.6], [3, 0, 322, 0.8]], copies: { n: 5, turn: 0.2 } },
    { do: 'limb', tile: 'basalt', sides: 8, square: true, path: [[0, 0, 253, 4], [0, 0, 255, 3]] },
    // Ways in, narrow windows climbing with the stair, doors onto the balconies, and holes where the weather won.
    { do: 'limb', square: true, path: [[8, 0, 2, 3], [34, 0, 2, 3]], copies: { n: 5, turn: 0.2 } },
    { do: 'limb', square: true, path: [[17, 0, 2, 3], [-34, 0, 2, 3]] },
    { do: 'limb', square: true, path: [[8, 2, 30, 1.3], [26, 2, 30, 1.3]], copies: { n: 24, turn: 0.18, lift: 9 } },
    { do: 'limb', square: true, path: [[7, 5, 129, 1.9], [22, 5, 129, 1.9]], copies: { n: 4, turn: 0.25 } },
    { do: 'limb', square: true, path: [[7, 5, 197, 1.9], [22, 5, 197, 1.9]], copies: { n: 4, turn: 0.25 } },
    { do: 'lump', at: [-12, 8, 98], size: [7, 7, 10], rough: 0.3 },
    { do: 'lump', at: [11, -8, 162], size: [6, 6, 9], rough: 0.3 },
    { do: 'lump', at: [-6, -10, 220], size: [5, 6, 7], rough: 0.3 },
    { do: 'ledge', name: 'stair', round: 'shaft', z: [0.5, 254], width: 3.6, slope: 0.3, inside: true, foot: 18, tile: 'greatStone' },
  ],
  beacons: [{ at: [0, 0, 262], lights: 16, reach: 40, color: [0.75, 0.95, 1] }],
};

/** A titan who sat down to rest and never got up, one hand still on its sword. Climb the spine; look out through its eyes. */
const titan: MassDef = {
  grain: 2,
  parts: [
    // The seat of it: hips, then the legs drawn up before it.
    { do: 'lump', at: [15, -4, 12], size: [17, 15, 17], shell: 4, rough: 0.12, tile: 'oldBone', mirror: true },
    { do: 'lump', at: [0, -4, 13], size: [9, 7, 9] },
    { do: 'limb', tile: 'oldBone', path: [[20, 2, 12, 8], [25, 22, 32, 5.5], [30, 46, 56, 5.5], [32, 54, 62, 8]], mirror: true },
    { do: 'limb', tile: 'oldBone', path: [[32, 56, 60, 7.5], [34, 60, 34, 4.8], [35, 62, 8, 5], [35, 66, 0, 7]], mirror: true },
    { do: 'limb', tile: 'oldBone', path: [[35, 62, 1, 6], [36, 80, -1, 5], [36, 92, -3, 3]], mirror: true },
    // Spine and cage.
    { do: 'limb', name: 'spine', tile: 'oldBone', knuckle: [8, 0.32], path: [[0, -8, -4, 10], [0, -14, 14, 9.5], [0, -24, 48, 8], [0, -28, 82, 7.5], [0, -20, 118, 7], [0, -8, 142, 6.5], [0, 0, 158, 6.5]] },
    { do: 'ribs', round: 'spine', count: 9, z: [66, 122], wide: [16, 20], deep: [30, 24], drop: 12, thick: 3.4, tile: 'oldBone' },
    { do: 'limb', tile: 'oldBone', path: [[0, 24, 66, 3], [0, 24, 92, 4.5], [0, 14, 116, 4]] },
    // Shoulders and arms: one hand on its knee, the other on the hilt.
    { do: 'limb', tile: 'oldBone', path: [[2, 8, 124, 3], [24, -2, 130, 3.6], [42, -14, 128, 7]], mirror: true },
    { do: 'lump', at: [26, -26, 114], size: [14, 4, 20], tile: 'oldBone', rough: 0.1, mirror: true },
    { do: 'limb', tile: 'oldBone', path: [[-42, -14, 128, 7], [-50, -4, 100, 4.6], [-52, 8, 76, 6.5]] },
    { do: 'limb', tile: 'oldBone', path: [[-52, 8, 76, 6], [-44, 34, 70, 4], [-34, 54, 72, 4.4], [-30, 66, 66, 3.4]] },
    { do: 'limb', tile: 'oldBone', path: [[42, -14, 128, 7], [62, 0, 112, 4.6], [70, 16, 100, 6.5]] },
    { do: 'limb', tile: 'oldBone', path: [[70, 16, 100, 6], [70, 34, 112, 4], [66, 48, 126, 4.4]] },
    // The sword, driven into the ground beside it.
    { do: 'limb', tile: 'oldIron', sides: 4, square: true, path: [[66, 50, -8, 3.2], [66, 50, 100, 4.4], [66, 50, 112, 4.4]] },
    { do: 'limb', tile: 'oldIron', sides: 4, square: true, path: [[46, 50, 112, 2.8], [86, 50, 112, 2.8]] },
    { do: 'limb', tile: 'oldIron', path: [[66, 50, 112, 2.6], [66, 50, 142, 2.4], [66, 50, 146, 4.5]] },
    { do: 'lump', at: [66, 49, 127], size: [6.5, 7, 7], tile: 'oldBone', rough: 0.2 },
    // The skull, bowed: brow, jaw, sockets, nose.
    { do: 'lump', at: [0, 4, 172], size: [19, 23, 19], tile: 'oldBone', rough: 0.05 },
    { do: 'lump', at: [0, 15, 159], size: [11, 11, 7], tile: 'oldBone', rough: 0.05 },
    { do: 'limb', tile: 'oldBone', path: [[14, 5, 160, 5.5], [12, 16, 151, 5], [0, 24, 148, 5], [-12, 16, 151, 5], [-14, 5, 160, 5.5]] },
    { do: 'lump', at: [0, 3, 173], size: [16.5, 20.5, 16.5], tile: 'oldMarrow' },
    { do: 'lump', at: [0, 2, 173], size: [14.5, 18, 14.5] },
    { do: 'limb', path: [[8, 10, 170, 5.4], [9, 32, 169, 6]], mirror: true, square: true },
    { do: 'limb', path: [[0, 16, 160, 2.4], [0, 32, 157, 4]], square: true },
    { do: 'limb', tile: 'oldBone', path: [[0, 2, 157, 11], [0, 4, 163, 12.5]], square: true },
    { do: 'ledge', name: 'stair', round: 'spine', z: [0.5, 163], width: 3, slope: 0.36, start: 0.75, foot: 9, tile: 'oldBone', enters: 3 },
    { do: 'walk', path: [[0, 2, 163], [7, 12, 164.5], [8.5, 24, 164.5]], width: 3.4, tile: 'oldBone' },
    { do: 'walk', path: [[0, 2, 163], [-7, 12, 164.5], [-8.5, 24, 164.5]], width: 3.4, tile: 'oldBone' },
  ],
  beacons: [{ at: [8.5, 25, 168], lights: 4, reach: 14, color: [1, 0.22, 0.1] }, { at: [-8.5, 25, 168], lights: 4, reach: 14, color: [1, 0.22, 0.1] }],
};

const wonder = (name: string, mass: MassDef, wall: string): StructureDef => ({ name, form: 'mass', width: [16, 16], depth: [16, 16], dwelling: false, materials: { wall: [wall], floor: [wall], roof: [wall] }, mass });

export const WONDER_STRUCTURES: Record<string, StructureDef> = {
  greatTree: wonder('giant tree', greatTree, 'greatBark'),
  lampTower: wonder('lamp tower', lampTower, 'greatStone'),
  titan: wonder('titan’s bones', titan, 'oldBone'),
};
