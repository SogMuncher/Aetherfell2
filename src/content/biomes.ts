import type { BiomeDef, BiomeWeights } from '../types';

/**
 * Kinds of landscape. Each point of land takes the first biome (in this order) whose `when` fits
 * its height and moisture. A biome says what its ground is, which trees grow and how thickly, what
 * is scattered about, and how it looks from far away. A new landscape is a new entry here.
 */
export const BIOMES: Record<string, BiomeDef> = {
  ocean: { name: 'sea', when: { below: 0 }, ground: 'water', roads: false, far: [30, 70, 100], map: [34, 70, 104] },
  beach: { name: 'beach', when: { below: 2.2 }, ground: 'sand', roads: false, bareSlopes: false, far: [198, 184, 138], map: [196, 182, 136] },
  // The far countries (content/countries.ts): each their own ground, so what lives, burns and is dug up there follows.
  whiteWaste: {
    name: 'white waste',
    air: { count: 420, colour: [240, 246, 252], alpha: 0.75, drift: [2.2, 0.8, -0.35], box: 24, size: 1 },
    when: { country: 'rime', drier: 0.4 },
    ground: 'snow',
    patches: [{ tile: 'oldIce', salt: 540, scale: 60, above: 0.52 }],
    scatter: [{ tile: 'iceSpire', chance: 0.004 }, { tile: 'snowBoulder', chance: 0.004 }, { tile: 'dryBones', chance: 0.0008 }],
    far: [214, 226, 240],
    map: [210, 224, 240],
    surfaceFog: 0.8,
    mood: { wind: 1, moor: 0.3 },
  },
  rimewood: {
    name: 'rimewood',
    air: { count: 240, colour: [236, 242, 250], alpha: 0.65, drift: [0.5, 0.2, -0.4], box: 22, size: 1 },
    when: { country: 'rime' },
    ground: 'snow',
    trees: { tile: 'frostPine', density: 0.045, mix: [{ tile: 'deadTree', share: 0.06 }] },
    patches: [{ tile: 'oldIce', salt: 541, scale: 34, above: 0.74 }],
    scatter: [{ tile: 'frostBerries', chance: 0.012 }, { tile: 'snowBoulder', chance: 0.007 }, { tile: 'iceSpire', chance: 0.0012 }, { tile: 'log', chance: 0.002 }],
    far: [178, 196, 206],
    map: [172, 192, 206],
    canopy: 70,
    mood: { moor: 0.6, wind: 0.4 },
  },
  emberfield: {
    name: 'emberfields',
    air: { count: 260, colour: [255, 150, 70], alpha: 0.7, drift: [0.4, 0.2, 0.9], box: 24, size: 1 },
    when: { country: 'cinder', drier: 0.38 },
    ground: 'cinders',
    patches: [{ tile: 'emberCrack', salt: 542, scale: 11, above: 0.83 }, { tile: 'gravel', salt: 543, scale: 30, above: 0.72 }],
    scatter: [{ tile: 'basaltSpire', chance: 0.005 }, { tile: 'glassRock', chance: 0.004 }, { tile: 'cinderVein', chance: 0.003 }, { tile: 'emberBloom', chance: 0.006 }],
    far: [84, 62, 56],
    map: [112, 74, 62],
    surfaceFog: 0.4,
    mood: { moor: 0.7, murk: 0.5 },
  },
  ashwood: {
    name: 'ashwood',
    air: { count: 320, colour: [150, 142, 138], alpha: 0.6, drift: [0.5, 0.2, -0.25], box: 24, size: 1 },
    when: { country: 'cinder' },
    ground: 'cinders',
    trees: { tile: 'cinderTrunk', density: 0.03, mix: [{ tile: 'burntTree', share: 0.4 }] },
    patches: [{ tile: 'ash', salt: 544, scale: 26, above: 0.6 }, { tile: 'emberCrack', salt: 545, scale: 9, above: 0.88 }],
    scatter: [{ tile: 'emberBloom', chance: 0.012 }, { tile: 'glassRock', chance: 0.0015 }, { tile: 'basaltSpire', chance: 0.0015 }, { tile: 'cinderVein', chance: 0.0012 }],
    far: [70, 62, 60],
    map: [92, 76, 72],
    canopy: 40,
    surfaceFog: 1.2,
    mood: { murk: 0.6, moor: 0.4 },
  },
  saltPan: {
    name: 'salt pan',
    air: { count: 120, colour: [255, 250, 236], alpha: 0.45, drift: [1.4, 0.5, 0.05], box: 30, size: 1 },
    when: { country: 'salt', below: 24 },
    ground: 'saltCrust',
    scatter: [{ tile: 'saltSpire', chance: 0.0016 }, { tile: 'dryBones', chance: 0.0016 }],
    far: [230, 223, 208],
    map: [234, 226, 208],
    surfaceFog: 0,
    mood: { plains: 0.7, wind: 0.6 },
  },
  redScrub: {
    name: 'red scrub',
    air: { count: 260, colour: [214, 140, 96], alpha: 0.5, drift: [1.2, 0.5, 0.1], box: 28, size: 1 },
    when: { country: 'salt' },
    ground: 'redEarth',
    trees: { tile: 'thornTree', density: 0.008, mix: [{ tile: 'deadTree', share: 0.2 }] },
    patches: [{ tile: 'saltCrust', salt: 546, scale: 36, above: 0.7 }, { tile: 'gravel', salt: 547, scale: 26, above: 0.76 }],
    scatter: [{ tile: 'waterRoot', chance: 0.007 }, { tile: 'rock', chance: 0.005 }, { tile: 'dryBones', chance: 0.001 }, { tile: 'saltSpire', chance: 0.0006 }],
    far: [168, 102, 68],
    map: [180, 112, 78],
    surfaceFog: 0.1,
    mood: { plains: 1, wind: 0.3 },
  },
  sporefen: {
    name: 'sporefen',
    air: { count: 340, colour: [170, 220, 150], alpha: 0.6, drift: [0.1, 0.05, 0.2], box: 20, size: 1 },
    when: { country: 'gloam', below: 13 },
    ground: 'mould',
    trees: { tile: 'gloamCap', density: 0.018 },
    patches: [{ tile: 'peat', salt: 548, scale: 26, above: 0.6 }, { tile: 'mud', salt: 549, scale: 20, above: 0.68 }],
    scatter: [{ tile: 'sporePod', chance: 0.03 }, { tile: 'glowCaps', chance: 0.02 }, { tile: 'gloamFern', chance: 0.04 }, { tile: 'reeds', chance: 0.02 }],
    far: [72, 74, 62],
    map: [80, 84, 74],
    surfaceFog: 3,
    mood: { murk: 1 },
  },
  gloamwood: {
    name: 'gloamwood',
    air: { count: 300, colour: [130, 230, 210], alpha: 0.6, drift: [0.08, 0.05, 0.1], box: 22, size: 1 },
    when: { country: 'gloam' },
    ground: 'mould',
    trees: { tile: 'gloamCap', density: 0.055, mix: [{ tile: 'deadTree', share: 0.08 }] },
    scatter: [{ tile: 'gloamFern', chance: 0.08 }, { tile: 'glowCaps', chance: 0.022 }, { tile: 'sporePod', chance: 0.008 }, { tile: 'log', chance: 0.01 }, { tile: 'mushrooms', chance: 0.02 }],
    far: [78, 60, 84],
    map: [74, 62, 86],
    canopy: 100,
    surfaceFog: 2,
    mood: { murk: 0.8, moor: 0.3 },
  },
  snow: {
    name: 'snowfields',
    air: { count: 260, colour: [235, 240, 250], alpha: 0.7, drift: [0.8, 0.3, -0.5], box: 22, size: 1 },
    when: { colder: 0.12 },
    ground: 'snow',
    // Sparse pine with the odd birch, wind-scoured boulders, and ore showing where the snow lies thin.
    trees: { tile: 'pine', density: 0.02, mix: [{ tile: 'birch', share: 0.15 }] },
    scatter: [
      { tile: 'rock', chance: 0.006 },
      { tile: 'oreOutcrop', chance: 0.0006 },
      { tile: 'crystals', chance: 0.0008 },
    ],
    far: [226, 232, 242],
    map: [226, 232, 240],
  },
  highland: {
    name: 'highlands',
    when: { above: 85 },
    ground: 'grass',
    // Pine and birch on stony ground: scree runs, boulders, bracken, and outcrops where the ore breaks the surface.
    trees: { tile: 'pine', density: 0.028, mix: [{ tile: 'deadTree', share: 0.08 }, { tile: 'birch', share: 0.15 }] },
    patches: [{ tile: 'gravel', salt: 510, scale: 30, above: 0.68 }],
    scatter: [
      { tile: 'rock', chance: 0.016 },
      { tile: 'oreOutcrop', chance: 0.0015 },
      { tile: 'fern', chance: 0.012 },
      { tile: 'cairn', chance: 0.0015 },
      { tile: 'crystals', chance: 0.0005 },
      { tile: 'stump', chance: 0.002 },
    ],
    far: [104, 116, 82],
    map: [112, 118, 92],
    surfaceFog: 1.3,
    mood: { moor: 0.85 },
  },
  // Low, wet ground near the sea: sedge with sunken pools of peat and a few bushes.
  marsh: {
    name: 'marsh',
    air: { count: 120, colour: [190, 210, 170], alpha: 0.4, drift: [0.1, 0.05, 0.15], box: 20, size: 1 },
    when: { below: 14, wetter: 0.6 },
    ground: 'sedge',
    trees: { tile: 'willow', density: 0.01, mix: [{ tile: 'oak', share: 0.25 }] },
    patches: [
      { tile: 'peat', salt: 500, scale: 40, above: 0.6 },
      // Mud flats, where the clay is.
      { tile: 'mud', salt: 520, scale: 24, above: 0.68 },
    ],
    scatter: [
      { tile: 'bush', chance: 0.03 },
      { tile: 'reeds', chance: 0.07 },
      { tile: 'mushrooms', chance: 0.008 },
      { tile: 'log', chance: 0.003 },
    ],
    far: [74, 100, 60],
    map: [70, 98, 74],
    surfaceFog: 2.4,
    mood: { murk: 0.55 },
  },
  forest: {
    name: 'forest',
    air: { count: 160, colour: [236, 222, 150], alpha: 0.55, drift: [0.15, 0.1, 0.12], box: 24, size: 1 },
    when: { wetter: 0.56 },
    ground: 'grass',
    // Thin enough to walk between and to draw: a woodland patch peaks near one tile in ten.
    trees: { tile: 'oak', density: 0.06, mix: [{ tile: 'birch', share: 0.25 }] },
    // Old woods: thick undergrowth, deadfall, and mushrooms in the leaf litter.
    scatter: [
      { tile: 'bush', chance: 0.05 },
      { tile: 'fern', chance: 0.07 },
      { tile: 'mushrooms', chance: 0.014 },
      { tile: 'log', chance: 0.009 },
      { tile: 'stump', chance: 0.004 },
    ],
    far: [56, 90, 42],
    map: [48, 86, 42],
    canopy: 90,
    surfaceFog: 1.4,
  },
  steppe: {
    name: 'steppe',
    air: { count: 200, colour: [214, 190, 146], alpha: 0.5, drift: [1.1, 0.4, 0.05], box: 28, size: 1 },
    when: { drier: 0.42 },
    ground: 'brush',
    // Lone wind-bent trees, scrub, stony flats where flint lies loose, and old cairns on the skyline.
    trees: { tile: 'oak', density: 0.006, mix: [{ tile: 'deadTree', share: 0.45 }] },
    patches: [{ tile: 'gravel', salt: 530, scale: 45, above: 0.72 }],
    scatter: [
      { tile: 'bush', chance: 0.025 },
      { tile: 'rock', chance: 0.007 },
      { tile: 'oreOutcrop', chance: 0.0003 },
      { tile: 'cairn', chance: 0.0008 },
    ],
    far: [150, 136, 82],
    map: [160, 144, 90],
    surfaceFog: 0.35,
    mood: { plains: 0.85, wind: 0.15 },
  },
  meadow: {
    name: 'meadow',
    air: { count: 140, colour: [250, 236, 170], alpha: 0.5, drift: [0.3, 0.2, 0.1], box: 26, size: 1 },
    when: {},
    ground: 'grass',
    trees: { tile: 'oak', density: 0.025, mix: [{ tile: 'birch', share: 0.3 }] },
    scatter: [
      { tile: 'bush', chance: 0.006 },
      { tile: 'rock', chance: 0.002 },
      { tile: 'flowers', chance: 0.035 },
      { tile: 'stump', chance: 0.001 },
    ],
    far: [82, 124, 54],
    map: [92, 132, 62],
  },
};

/** A thing's weight in this biome (1 when it names none). */
export function biomeShare(w: BiomeWeights | undefined, biome: string): number {
  return w ? (w.weights[biome] ?? w.elsewhere ?? 1) : 1;
}
/** The most any biome scales it: more than this it can never be, wherever it stands. */
export function biomeTop(w: BiomeWeights | undefined): number {
  return w ? Math.max(w.elsewhere ?? 1, ...Object.values(w.weights)) : 1;
}
