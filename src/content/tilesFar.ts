// Tiles, looks and grown shapes of the far countries (countries.ts): old ice, cinders, salt and mould, and what stands on them.
import type { ArtDef, ArtId, SurfaceDef } from '../types';
import type { TileEntry } from './tiles';
import { clumps, stones, trunk } from './forms';

export const FAR_TILES: Record<string, TileEntry> = {
  // The White Reach: ice older than anyone, and what little grows through the snow.
  oldIce: { name: 'old ice', floor: 'oldIce', material: 'ice', durability: 60, breaksInto: 'snow', yield: { loot: 'yield.oldIce', tool: 'quarry', skill: 'labour', without: 0 }, slide: 0.45, far: [170, 204, 224] },
  iceSpire: { name: 'ice spire', floor: 'snow', material: 'ice', shape: 'billboard', solid: true, sprite: 'iceSpire', height: 4.5, durability: 140, breaksInto: 'oldIce', yield: { loot: 'yield.iceSpire', tool: 'quarry', skill: 'labour', without: 0.5 } },
  frostPine: { name: 'white pine', floor: 'snow', material: 'wood', shape: 'billboard', solid: true, sprite: 'frostPine', height: 9.5, durability: 190, breaksInto: 'pineStump', yield: { loot: 'yield.timber', tool: 'chop', skill: 'labour' }, leafy: 0.8, leaf: 0xdfe8f0, sway: 0.02, flammability: 0.3, fuel: 160, burnsInto: 'burntTree', crown: 1 },
  frostBerries: { name: 'frostberry', floor: 'snow', material: 'grass', shape: 'billboard', sprite: 'frostBerries', height: 0.5, durability: 3, breaksInto: 'snow', yield: { loot: 'yield.frostBerries', tool: 'cut', skill: 'labour', without: 1 }, leafy: 0.2, flammability: 0.3, fuel: 30, burnsInto: 'snow' },
  snowBoulder: { name: 'snowed boulder', floor: 'snow', material: 'stone', shape: 'billboard', solid: true, sprite: 'snowBoulder', height: 1.3, durability: 200, breaksInto: 'snow', yield: { loot: 'yield.stone', tool: 'quarry', skill: 'labour' } },
  // The Cinder Hills: ground that never went out.
  cinders: { wild: { into: 'grass', chance: 0.3 }, name: 'cinders', floor: 'cinders', material: 'ash', durability: 14, breaksInto: 'cinders', yield: { loot: 'yield.gravel', tool: 'dig', skill: 'labour', without: 0 }, far: [66, 58, 56] },
  emberCrack: { name: 'burning crack', floor: 'emberCrack', material: 'ash', hot: 1, far: [190, 84, 34] },
  basaltSpire: { name: 'basalt pillars', floor: 'cinders', material: 'stone', shape: 'billboard', solid: true, sprite: 'basaltSpire', height: 4.2, durability: 260, breaksInto: 'gravel', yield: { loot: 'yield.stone', tool: 'quarry', skill: 'labour' } },
  glassRock: { name: 'black glass', floor: 'cinders', material: 'stone', shape: 'billboard', solid: true, sprite: 'glassRock', height: 1.4, durability: 90, breaksInto: 'cinders', yield: { loot: 'yield.blackGlass', tool: 'quarry', skill: 'labour', without: 0.4 } },
  cinderVein: { name: 'baked ore', floor: 'cinders', material: 'stone', shape: 'billboard', solid: true, sprite: 'cinderVein', height: 1.4, durability: 220, breaksInto: 'gravel', yield: { loot: 'yield.oreRich', tool: 'quarry', skill: 'labour', grade: 0.5 } },
  cinderTrunk: { name: 'smouldering trunk', floor: 'cinders', material: 'wood', shape: 'billboard', solid: true, sprite: 'cinderTrunk', height: 5, durability: 90, breaksInto: 'cinders', yield: { loot: 'yield.charcoal', tool: 'chop', skill: 'labour', without: 0.5 }, flammability: 0.9, fuel: 255, burnsInto: 'cinders' },
  emberBloom: { name: 'ember bloom', floor: 'cinders', material: 'grass', shape: 'billboard', sprite: 'emberBloom', height: 0.5, durability: 3, breaksInto: 'cinders', yield: { loot: 'yield.emberBloom', tool: 'cut', skill: 'labour', without: 0.5 }, leafy: 0.1, sway: 0.08 },
  // The Glare: a dead sea's floor and the red land round it.
  saltCrust: { name: 'salt pan', floor: 'saltCrust', material: 'sand', durability: 12, breaksInto: 'saltCrust', yield: { loot: 'yield.salt', tool: 'dig', skill: 'labour', without: 0 }, far: [226, 220, 208] },
  saltSpire: { name: 'salt spire', floor: 'saltCrust', material: 'stone', shape: 'billboard', solid: true, sprite: 'saltSpire', height: 3.4, durability: 90, breaksInto: 'saltCrust', yield: { loot: 'yield.saltSpire', tool: 'quarry', skill: 'labour' } },
  redEarth: { wild: { into: 'brush', chance: 0.3 }, name: 'red earth', floor: 'redEarth', material: 'earth', durability: 14, breaksInto: 'redEarth', yield: { loot: 'yield.clay', tool: 'dig', skill: 'labour', without: 0 }, far: [164, 96, 62] },
  thornTree: { name: 'thorn tree', floor: 'redEarth', material: 'wood', shape: 'billboard', solid: true, sprite: 'thornTree', height: 5, durability: 130, breaksInto: 'redEarth', yield: { loot: 'yield.timber', tool: 'chop', skill: 'labour' }, leafy: 0.5, leaf: 0x7a8050, sway: 0.02, flammability: 0.7, fuel: 140, burnsInto: 'burntTree', crown: 0.6 },
  waterRoot: { name: 'water root', floor: 'redEarth', material: 'grass', shape: 'billboard', sprite: 'waterRoot', height: 0.6, durability: 4, breaksInto: 'redEarth', yield: { loot: 'yield.waterRoot', tool: 'cut', skill: 'labour', without: 0.6 }, leafy: 0.2 },
  dryBones: { name: 'bleached bones', floor: 'saltCrust', material: 'bone', shape: 'billboard', sprite: 'dryBones', height: 0.7 },
  rootBed: { made: true, durability: 14, breaksInto: 'redEarth', name: 'root bed', floor: 'mud', material: 'earth', sown: 'rootBed', later: { into: 'rootRow', minutes: [40, 70] } },
  rootRow: { made: true, durability: 4, breaksInto: 'rootBed', yield: { loot: 'yield.waterRoot', tool: 'cut', skill: 'labour', without: 0.3 }, name: 'water root row', floor: 'mud', material: 'grass', shape: 'billboard', sprite: 'waterRoot', height: 0.6, leafy: 0.2, sown: 'rootBed' },
  // The Gloamwood: a wood of mushrooms over a floor of rot.
  mould: { wild: { into: 'fern', chance: 0.2 }, name: 'mould', floor: 'mould', material: 'peat', durability: 12, breaksInto: 'mould', yield: { loot: 'yield.peat', tool: 'dig', skill: 'labour', without: 0 }, moss: 0.7, far: [58, 62, 58] },
  gloamCap: { name: 'gloamcap', floor: 'mould', material: 'wood', shape: 'billboard', solid: true, sprite: 'gloamCap', height: 12, durability: 120, breaksInto: 'mould', yield: { loot: 'yield.gloamCap', tool: 'chop', skill: 'labour' }, leafy: 0.3, sway: 0.015, flammability: 0.05, fuel: 90, burnsInto: 'mould', crown: 1, moss: 0.6, far: [92, 64, 96] },
  glowCaps: { name: 'glowcaps', floor: 'mould', material: 'grass', shape: 'billboard', sprite: 'glowCaps', height: 0.6, durability: 3, breaksInto: 'mould', yield: { loot: 'yield.glowCap', tool: 'cut', skill: 'labour', without: 0.5 }, moss: 1 },
  gloamFern: { name: 'grey fern', floor: 'mould', material: 'grass', shape: 'billboard', sprite: 'gloamFern', height: 1.2, durability: 4, breaksInto: 'mould', yield: { loot: 'yield.fibre', tool: 'cut', skill: 'labour', without: 0.3 }, leafy: 0.5, sway: 0.1, flammability: 0.2, fuel: 40, burnsInto: 'mould', moss: 0.4 },
  sporePod: { name: 'spore pod', floor: 'mould', material: 'grass', shape: 'billboard', sprite: 'sporePod', height: 0.8, durability: 2, breaksInto: 'mould', yield: { loot: 'yield.sporePod', tool: 'cut', skill: 'labour', without: 0 }, moss: 0.5, bursts: { radius: 2.2, effects: [{ type: 'status', id: 'spored', ticks: 240 }] } },
};

export const FAR_SURFACES: Record<string, SurfaceDef> = {
  oldIce: {
    holds: 0.4,
    shine: 0.8,
    base: [142, 186, 214],
    layers: [
      { kind: 'grain', salt: 450, amount: [18, 18, 14] },
      { kind: 'waves', freq: 0.4, tilt: 0.3, warp: { salt: 451, cells: 4, amount: 16 }, amount: [64, 58, 36], line: 0.05 },
      { kind: 'patches', salt: 452, cells: 4, above: 0.68, colour: [214, 230, 240], keep: 0.5 },
    ],
  },
  cinders: {
    holds: 0.8,
    soak: 0.8,
    print: { dent: 0.6, dark: 0.3 },
    base: [64, 57, 56],
    spin: true,
    layers: [
      { kind: 'grain', salt: 453, amount: [34, 30, 28] },
      { kind: 'noise', salt: 454, cells: 8, amount: [16, 10, 8] },
      { kind: 'speckle', salt: 455, chance: 0.012, add: [120, 44, 0] },
    ],
  },
  emberCrack: {
    base: [56, 34, 28],
    layers: [
      { kind: 'grain', salt: 456, amount: [20, 14, 12] },
      { kind: 'waves', freq: 0.5, tilt: 0.4, warp: { salt: 457, cells: 4, amount: 18 }, amount: [199, 110, 30], line: 0.12 },
      { kind: 'speckle', salt: 458, chance: 0.06, add: [150, 60, 0] },
    ],
  },
  saltCrust: {
    soak: 0.5,
    print: { dent: 0.4, dark: 0.12 },
    base: [224, 217, 204],
    layers: [
      { kind: 'grain', salt: 459, amount: [18, 18, 18] },
      { kind: 'waves', freq: 0.5, tilt: 0.5, warp: { salt: 460, cells: 4, amount: 20 }, amount: [-44, -44, -40], line: 0.05 },
      { kind: 'speckle', salt: 461, chance: 0.05, add: [28, 28, 34] },
    ],
  },
  redEarth: {
    soak: 0.8,
    print: { dent: 0.6, dark: 0.25 },
    base: [160, 92, 58],
    spin: true,
    layers: [
      { kind: 'grain', salt: 462, amount: [34, 24, 16] },
      { kind: 'noise', salt: 463, cells: 8, amount: [18, 14, 8] },
      { kind: 'speckle', salt: 464, chance: 0.05, add: [-28, -20, -14] },
    ],
  },
  mould: {
    soak: 0.95,
    print: { dent: 0.6, dark: 0.4 },
    base: [52, 56, 50],
    spin: true,
    layers: [
      { kind: 'grain', salt: 465, amount: [24, 26, 22] },
      { kind: 'patches', salt: 466, cells: 8, above: 0.62, colour: [92, 98, 104], keep: 0.5 },
      { kind: 'speckle', salt: 467, chance: 0.02, add: [10, 60, 56] },
    ],
  },
};

const SNOW = ['#e6ecf4', '#dfe7f1', '#eef2f8'];
const ROUND = { vary: 0.15, views: 8 } as const;

export const FAR_FORMS: Record<ArtId, ArtDef> = {
  /** Splinters of ice as tall as a house, leaning out of one root. */
  iceSpire: {
    ppm: 12,
    colors: { ice: ['#a8d0e8', '#8fc0e0', '#c0e0f0'], root: ['#d6e6f0'] },
    variants: 6,
    ...ROUND,
    parts: [
      { shape: 'cone', size: [[0.45, 0.65], [3.4, 5.2], 0], lean: [0, 10], lift: -0.1, color: 'ice', surface: 'metal', shade: 0.12 },
      { shape: 'cone', count: [3, 5], size: [[0.2, 0.4], [1.2, 2.8], 0], spread: [0.1, 0.5], lean: [10, 38], lift: -0.1, color: 'ice', surface: 'metal', shade: 0.15 },
      { shape: 'ball', count: [3, 5], size: [[0.3, 0.5], [0.15, 0.25], 0], spread: [0.2, 0.7], lift: -0.1, color: 'root' },
    ],
  },
  /** A tall thin pine, every bough loaded white. */
  frostPine: {
    ppm: 8,
    colors: { bark: ['#4a3b32', '#554438'], needle: ['#5d7a78', '#54706e', '#67857f'], snow: SNOW },
    variants: 8,
    ...ROUND,
    parts: [
      { shape: 'cone', size: [[0.18, 0.26], [3, 3.6], 0], color: 'bark', surface: 'bark', lift: -0.1 },
      { shape: 'cone', raise: [1.2, 1.7], size: [[1.4, 1.9], [4.2, 5], 0], color: 'needle', surface: 'leaves', shade: 0.08 },
      { shape: 'cone', raise: [2.1, 2.5], size: [[1.25, 1.6], [3.6, 4.2], 0], color: 'snow', shade: 0.06 },
      { shape: 'cone', raise: [3.4, 4], size: [[1, 1.3], [3.2, 3.8], 0], color: 'needle', surface: 'leaves', shade: 0.08 },
      { shape: 'cone', raise: [4.6, 5.2], size: [[0.8, 1], [3, 3.6], 0], color: 'snow', shade: 0.06 },
    ],
  },
  frostBerries: {
    ppm: 16,
    colors: { twig: ['#6a5548', '#7a6454'], berry: ['#4a78c8', '#6a94e0', '#3a5cae'], snow: SNOW },
    views: 1,
    vary: 0.2,
    variants: 5,
    parts: [
      { shape: 'cone', count: [6, 10], size: [[0.015, 0.025], [0.25, 0.5], 0], spread: [0, 0.2], lean: [5, 45], color: 'twig', children: [{ shape: 'ball', on: 'along', along: [0.4, 1], count: [1, 3], size: [[0.03, 0.05], [0.03, 0.05], 0], color: 'berry' }] },
      { shape: 'ball', count: [2, 3], size: [[0.15, 0.25], [0.06, 0.1], 0], spread: [0.05, 0.3], lift: -0.05, color: 'snow' },
    ],
  },
  snowBoulder: {
    ppm: 12,
    colors: { stone: ['#7c8088', '#6e737c', '#888c92'], snow: SNOW },
    variants: 6,
    ...ROUND,
    parts: [
      { shape: 'ball', count: [2, 3], size: [[0.6, 0.95], [0.6, 0.95], 0], spread: [0.1, 0.45], lift: -0.25, color: 'stone', surface: 'stone', shade: 0.1 },
      { shape: 'ball', count: [2, 3], raise: [0.7, 1], size: [[0.45, 0.7], [0.16, 0.26], 0], spread: [0, 0.3], color: 'snow' },
    ],
  },
  /** Six-sided columns broken off at different heights. */
  basaltSpire: {
    ppm: 10,
    colors: { stone: ['#3c3a40', '#464349', '#333138'] },
    variants: 6,
    ...ROUND,
    parts: [
      { shape: 'box', count: [5, 8], size: [[0.35, 0.5], [1, 2.4], [0.35, 0.5]], spread: [0.05, 0.8], lean: [0, 5], lift: -0.1, color: 'stone', surface: 'stone', shade: 0.16 },
      stones([3, 5], [0.25, 0.5], [0.6, 1.1]),
    ],
  },
  glassRock: {
    ppm: 14,
    colors: { glass: ['#1c1a26', '#262234', '#14131c'], stone: ['#4a4448'] },
    variants: 6,
    vary: 0.2,
    parts: [
      { shape: 'ball', size: [[0.5, 0.7], [0.2, 0.3], [0.45, 0.6]], lift: -0.12, color: 'stone', surface: 'stone' },
      { shape: 'box', count: [4, 7], size: [[0.12, 0.3], [0.4, 0.9], [0.08, 0.2]], spread: [0, 0.35], lean: [5, 42], lift: -0.08, color: 'glass', surface: 'metal', shade: 0.25 },
    ],
  },
  cinderVein: {
    ppm: 12,
    colors: { stone: ['#4e464a', '#57504f'], ore: ['#c0582c', '#b8a070', '#8a4a32'] },
    variants: 6,
    vary: 0.15,
    parts: [
      { shape: 'ball', count: [2, 4], size: [[0.45, 0.8], [0.5, 0.85], 0], spread: [0.1, 0.4], lift: -0.2, color: 'stone', surface: 'stone', shade: 0.12, children: [{ shape: 'ball', count: [2, 4], size: [[0.08, 0.16], [0.08, 0.16], 0], spread: [0.1, 0.4], color: 'ore', surface: 'metal' }] },
    ],
  },
  /** A black trunk with fire still in its splits. */
  cinderTrunk: {
    ppm: 8,
    colors: { bark: ['#1e1a1a', '#282222', '#181516'], ember: ['#ff7a28', '#e85a18'] },
    variants: 6,
    ...ROUND,
    parts: [
      ...trunk({ radius: [0.24, 0.34], length: [2, 2.8], links: [2, 3], bend: [4, 18], children: [
        { shape: 'cone', on: 'along', along: [0.4, 1], count: [2, 5], size: [[0.05, 0.09], [0.6, 1.4], 0], lean: [30, 70], color: 'bark', surface: 'bark' },
        { shape: 'ball', on: 'along', along: [0.1, 0.9], count: [2, 4], size: [[0.06, 0.12], [0.12, 0.26], 0], spread: [0.14, 0.2], color: 'ember', surface: 'glow' },
      ] }),
    ],
  },
  emberBloom: {
    ppm: 18,
    colors: { stem: ['#3a3230', '#463a34'], petal: ['#ff8a30', '#ff6a20', '#ffb048'] },
    views: 1,
    vary: 0.2,
    variants: 5,
    parts: [
      { shape: 'cone', count: [2, 4], size: [[0.015, 0.025], [0.25, 0.45], 0], spread: [0, 0.15], lean: [0, 22], color: 'stem', children: [{ shape: 'cone', count: [4, 6], size: [[0.03, 0.05], [0.1, 0.16], 0], lean: [25, 60], color: 'petal', surface: 'glow' }] },
    ],
  },
  saltSpire: {
    ppm: 12,
    colors: { salt: ['#efe9dc', '#e2dbcc', '#f4efe6'], band: ['#d8b8a0', '#cfae98'] },
    variants: 6,
    ...ROUND,
    parts: [
      { shape: 'cone', size: [[0.6, 0.9], [2.8, 4], 0], lean: [0, 6], lift: -0.1, color: 'salt', surface: 'stone', shade: 0.1 },
      { shape: 'ball', count: [2, 3], raise: [0.6, 1.8], size: [[0.45, 0.65], [0.14, 0.24], 0], color: 'band' },
      { shape: 'cone', count: [2, 4], size: [[0.25, 0.45], [0.7, 1.7], 0], spread: [0.3, 0.8], lean: [0, 14], lift: -0.1, color: 'salt', surface: 'stone', shade: 0.12 },
    ],
  },
  /** Flat-topped and spiny: more shade than leaf. */
  thornTree: {
    ppm: 8,
    colors: { bark: ['#5a4634', '#664f3a'], leaf: ['#7a8050', '#6e7446', '#868a5a'] },
    turns: { leaf: 'needle' },
    variants: 6,
    ...ROUND,
    parts: trunk({ radius: [0.16, 0.24], length: [1.6, 2.1], links: [2, 3], bend: [8, 22], children: [
      { shape: 'cone', on: 'top', count: [3, 5], size: [[0.07, 0.1], [1.2, 1.9], 0], lean: [48, 68], color: 'bark', surface: 'bark', children: [{ shape: 'ball', on: 'top', count: [2, 3], size: [[0.6, 0.95], [0.14, 0.22], 0], spread: [0.1, 0.5], color: 'leaf', surface: 'leaves', shade: 0.14 }] },
    ] }),
  },
  /** Fat pale leaves round a swollen root, all of it full of water. */
  waterRoot: {
    ppm: 16,
    colors: { root: ['#c8a890', '#bc9a80'], leaf: ['#8fb8a0', '#7ea890', '#a0c8b0'], bloom: ['#e87a9a', '#f0c050'] },
    features: { bloom: 0.35 },
    views: 1,
    vary: 0.2,
    variants: 5,
    parts: [
      { shape: 'ball', size: [[0.16, 0.24], [0.16, 0.24], 0], lift: -0.08, color: 'root' },
      { shape: 'cone', count: [6, 9], raise: 0.1, size: [[0.05, 0.08], [0.3, 0.5], 0], lean: [15, 62], color: 'leaf', shade: 0.12 },
      { shape: 'cone', feature: 'bloom', raise: 0.15, size: [[0.02, 0.03], [0.5, 0.7], 0], color: 'bloom' },
    ],
  },
  dryBones: {
    ppm: 14,
    colors: { bone: ['#e4dcc8', '#d8cfb8'] },
    vary: 0.15,
    variants: 5,
    parts: [
      { shape: 'cone', count: [5, 8], size: [[0.03, 0.05], [0.5, 0.95], 0], spread: [0.1, 0.6], lean: [18, 40], lift: -0.06, color: 'bone' },
      { shape: 'ball', size: [[0.16, 0.22], [0.14, 0.2], 0], spread: [0.5, 0.7], lift: -0.04, color: 'bone' },
    ],
  },
  /** A mushroom as tall as an oak: a pale stalk, a wide cap, a ring of light under it. */
  gloamCap: {
    ppm: 8,
    colors: { stalk: ['#b8aea0', '#a89e94', '#c4bcb0'], cap: ['#6a4468', '#5c4a70', '#7a4a58', '#4a5268'], gill: ['#58d8c0', '#70e0d8', '#8ad0f0'] },
    variants: 8,
    ...ROUND,
    parts: [
      {
        shape: 'cone', size: [[0.45, 0.65], [6.5, 9], 0], lift: -0.1, color: 'stalk', surface: 'bark', chain: { links: [2, 3], shrink: [0.72, 0.82], bend: [2, 9], step: 0.6 },
        children: [
          { shape: 'ball', on: 'top', size: [[2.1, 2.9], [0.75, 1.05], 0], lift: -0.35, color: 'cap', shade: 0.12 },
          { shape: 'ball', on: 'top', size: [[1.5, 2], [0.14, 0.2], 0], lift: -0.42, color: 'gill', surface: 'glow' },
        ],
      },
      { shape: 'cone', count: [1, 3], size: [[0.12, 0.2], [0.9, 2], 0], spread: [0.6, 1.1], lean: [0, 12], lift: -0.05, color: 'stalk', children: [{ shape: 'ball', on: 'top', size: [[0.4, 0.7], [0.2, 0.3], 0], lift: -0.1, color: 'cap' }] },
    ],
  },
  glowCaps: {
    ppm: 18,
    colors: { cap: ['#60e8d0', '#80d8ff', '#a0f0c0'], stem: ['#c8d8d0', '#b8c8c4'] },
    views: 1,
    vary: 0.25,
    variants: 6,
    parts: [
      { shape: 'cone', count: [3, 7], size: [[0.02, 0.04], [0.15, 0.5], 0], spread: [0.03, 0.3], lean: [0, 15], color: 'stem', children: [{ shape: 'ball', on: 'top', size: [[0.06, 0.14], [0.05, 0.09], 0], lift: -0.03, color: 'cap', surface: 'glow' }] },
    ],
  },
  gloamFern: {
    ppm: 14,
    colors: { leaf: ['#5e7470', '#6a8078', '#54686a'] },
    views: 1,
    vary: 0.2,
    variants: 5,
    parts: [{ shape: 'cone', count: [8, 13], size: [[0.04, 0.07], [0.6, 1.15], 0], spread: [0, 0.12], lean: [15, 66], color: 'leaf', surface: 'leaves', shade: 0.16 }],
  },
  /** A bladder tight with dust, on a clutch of roots. */
  sporePod: {
    ppm: 16,
    colors: { pod: ['#a89a58', '#b8a860', '#988a60'], vein: ['#d8e070', '#c8d860'], root: ['#4a4438'] },
    vary: 0.25,
    variants: 5,
    parts: [
      { shape: 'cone', count: [3, 5], size: [[0.03, 0.05], [0.2, 0.35], 0], spread: [0.05, 0.25], lean: [30, 70], color: 'root' },
      { shape: 'ball', raise: 0.1, size: [[0.24, 0.36], [0.32, 0.48], 0], color: 'pod', shade: 0.08, children: [{ shape: 'ball', count: [3, 5], size: [[0.04, 0.07], [0.04, 0.07], 0], spread: [0.18, 0.28], lift: [-0.2, 0.05], color: 'vein', surface: 'glow' }] },
      clumps([2, 3], [0.08, 0.14], [0.2, 0.4], [-0.02, 0.05], 'pod'),
    ],
  },
};
