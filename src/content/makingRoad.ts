// The road a new traveller is made on (render/ui/making): where everything stands on it, its light from night to dawn, and how things move
import type { ArtDef } from '../types';

/** What is made for this road alone, grown from forms like every prop: forward faces you, side runs along the road. */
const wood = { wood: ['@plank'], post: ['@bark'], iron: ['@iron'], hide: ['#5a3a22'], dye: ['#808080'], stone: ['@stone'], moss: ['#4c5a34'], clay: ['#7a5a40'] } as const;
const art = (parts: ArtDef['parts']): ArtDef => ({ ppm: 20, variants: 1, views: 8, above: 1, colors: wood, parts });
const shelf = (half: number, heights: readonly number[], top: number): ArtDef =>
  art([
    ...[-1, 1].map((s) => ({ shape: 'box' as const, at: [-0.05, top / 2, s * half] as const, size: [0.04, top / 2, 0.04] as const, color: 'post', surface: 'bark' as const })),
    ...heights.map((h, i) => ({ shape: 'box' as const, at: [0, h - 0.025, 0] as const, size: [0.13, 0.025, half + 0.08] as const, roll: (i % 2 ? 1 : -1) * 0.5, color: 'wood', surface: 'wood' as const, shade: 0.12 })),
  ]);

/** Heights (m) of the boards of each shelf, and of what stands on them. */
const DYES = [1.88, 1.665, 1.45, 1.235, 1.02, 0.805, 0.59, 0.375] as const;
const BUSTS = [1.6, 1.16, 0.7, 0.26] as const;
const SKINS = [1.8, 1.54] as const;

export const ROAD_ART = {
  dyeShelf: shelf(1.04, DYES, 2.06),
  bustShelf: shelf(0.64, BUSTS, 2.02),
  bodyShelf: shelf(0.95, [...SKINS, 0.62], 2.02),
  bowl: art([
    { shape: 'drum', at: [0, 0.034, 0], size: [0.078, 0.034, 0.078], curve: [0.6, 0.9, 1], color: 'clay', surface: 'stone' },
  ]),
  strap: art([
    { shape: 'box', at: [0, 0.07, 0], size: [0.012, 0.06, 0.92], color: 'hide', surface: 'leather' },
    { shape: 'box', at: [0.012, 0.115, 0], size: [0.006, 0.006, 0.9], color: '#a8875a', surface: 'cloth' },
    { shape: 'box', at: [0.012, 0.025, 0], size: [0.006, 0.006, 0.9], color: '#a8875a', surface: 'cloth' },
    ...[-0.6, -0.3, 0, 0.3, 0.6].map((s) => ({ shape: 'ball' as const, at: [0.014, 0.07, s] as const, size: [0.01, 0.017, 0.017] as const, color: '#140c08', surface: 'smooth' as const })),
  ]),
  buckle: art([
    { shape: 'box', at: [0, 0.175, 0], size: [0.012, 0.014, 0.075], color: '#c8a050', surface: 'metal' },
    { shape: 'box', at: [0, 0.025, 0], size: [0.012, 0.014, 0.075], color: '#c8a050', surface: 'metal' },
    { shape: 'box', at: [0, 0.1, 0.07], size: [0.012, 0.085, 0.014], color: '#c8a050', surface: 'metal' },
    { shape: 'box', at: [0, 0.1, -0.07], size: [0.012, 0.085, 0.014], color: '#c8a050', surface: 'metal' },
    { shape: 'box', at: [0.01, 0.1, 0.03], size: [0.01, 0.01, 0.045], color: '#e0bc6c', surface: 'metal' },
  ]),
  gauge: art([
    { shape: 'box', at: [0, 1.08, 0], size: [0.045, 1.08, 0.06], color: 'wood', surface: 'wood' },
    { shape: 'cone', at: [0, 2.2, 0], size: [0.08, 0.14, 0.08], color: 'post', surface: 'wood' },
    ...Array.from({ length: 9 }, (_, i) => ({ shape: 'box' as const, at: [0.046, 1.4 + i * 0.0875, 0.02] as const, size: [0.006, 0.007, i % 2 ? 0.035 : 0.055] as const, color: '#1c120a', surface: 'smooth' as const })),
  ]),
  /** A tall pole with an iron basket for a flame. */
  standTorch: art([
    { shape: 'box', at: [0, 0.98, 0], size: [0.026, 0.98, 0.026], color: 'post', surface: 'bark' },
    { shape: 'cone', at: [0, 0, 0], size: [0.09, 0.12, 0.09], color: 'stone', surface: 'stone' },
    { shape: 'drum', at: [0, 1.98, 0], size: [0.075, 0.05, 0.075], curve: [0.5, 0.9, 1], color: 'iron', surface: 'metal' },
    { shape: 'drum', at: [0, 1.9, 0], size: [0.036, 0.03, 0.036], color: 'iron', surface: 'metal' },
  ]),
  /** A pole with an arm out to its right for a lantern to hang from. */
  crook: art([
    { shape: 'box', at: [0, 1.14, 0], size: [0.026, 1.14, 0.026], color: 'post', surface: 'bark' },
    { shape: 'cone', at: [0, 0, 0], size: [0.09, 0.12, 0.09], color: 'stone', surface: 'stone' },
    { shape: 'box', at: [0, 2.24, -0.13], size: [0.02, 0.02, 0.17], color: 'wood', surface: 'wood' },
    { shape: 'box', at: [0, 2.14, -0.06], size: [0.014, 0.012, 0.1], roll: 45, color: 'wood', surface: 'wood' },
  ]),
  lantern: art([
    { shape: 'drum', at: [0, 0.32, 0], size: [0.006, 0.05, 0.006], color: 'iron', surface: 'metal' },
    { shape: 'cone', at: [0, 0.22, 0], size: [0.085, 0.07, 0.085], color: 'iron', surface: 'metal' },
    { shape: 'box', at: [0, 0.015, 0], size: [0.075, 0.015, 0.075], color: 'iron', surface: 'metal' },
    ...[-1, 1].map((s) => ({ shape: 'box' as const, at: [0.02, 0.12, s * 0.066] as const, size: [0.009, 0.1, 0.009] as const, color: 'iron', surface: 'metal' as const })),
  ]),
  /** What the hat and the cape hang on while they are not worn. */
  clothesPole: art([
    { shape: 'box', at: [-0.05, 0.86, 0], size: [0.028, 0.86, 0.028], color: 'post', surface: 'wood' },
    { shape: 'ball', at: [-0.05, 1.76, 0], size: [0.06, 0.07, 0.06], color: 'wood', surface: 'wood' },
    { shape: 'drum', at: [-0.04, 1.42, 0], size: [0.018, 0.2, 0.018], roll: 90, color: 'wood', surface: 'wood' },
    { shape: 'box', at: [-0.05, 0.03, 0], size: [0.18, 0.03, 0.03], color: 'post', surface: 'wood' },
    { shape: 'box', at: [-0.05, 0.03, 0], size: [0.03, 0.03, 0.2], color: 'post', surface: 'wood' },
  ]),
  hungHat: art([
    { shape: 'drum', at: [0, 0.014, 0], size: [0.17, 0.014, 0.175], color: 'dye', surface: 'cloth' },
    { shape: 'drum', at: [0, 0.085, 0], size: [0.108, 0.066, 0.102], curve: [1, 0.94, 0.66], color: 'dye', surface: 'cloth' },
    { shape: 'drum', at: [0, 0.036, 0], size: [0.112, 0.011, 0.106], color: '#2a1c12', surface: 'leather' },
  ]),
  hungCape: art([
    { shape: 'drum', at: [0, 0.42, 0], size: [0.07, 0.42, 0.21], curve: [1, 0.84, 0.62], color: 'dye', surface: 'cloth' },
    ...[-0.62, -0.2, 0.24, 0.6].map((s, i) => ({ shape: 'drum' as const, at: [0.045, 0.36, s * 0.2] as const, size: [0.03, 0.36, 0.026] as const, curve: [1, 0.8, 0.3] as const, roll: -s * 6, color: 'dye', surface: 'cloth' as const, shade: i % 2 ? 0.16 : 0.3 })),
    { shape: 'drum', at: [0, 0.86, 0], size: [0.085, 0.04, 0.17], curve: [1, 0.86, 0.6], color: 'dye', surface: 'cloth', shade: 0.2 },
  ]),
  peg: art([
    { shape: 'box', at: [0.05, 0.04, -0.16], size: [0.025, 0.018, 0.24], color: '#c8a050', surface: 'metal' },
    { shape: 'ball', at: [0.06, 0.04, 0.1], size: [0.035, 0.035, 0.035], color: '#e0bc6c', surface: 'metal' },
  ]),
  finger: art([
    { shape: 'box', at: [0, 1.2, 0], size: [0.055, 1.2, 0.055], color: 'post', surface: 'bark' },
    { shape: 'cone', at: [0, 2.48, 0], size: [0.1, 0.16, 0.1], color: 'wood', surface: 'wood' },
    { shape: 'box', at: [0, 0.06, 0.05], size: [0.14, 0.1, 0.17], yaw: 20, color: 'stone', surface: 'stone' },
    { shape: 'box', at: [0.05, 0.05, -0.12], size: [0.12, 0.08, 0.12], yaw: -25, color: 'stone', surface: 'stone' },
  ]),
  arm: art([
    { shape: 'box', at: [0.07, 0.13, 0], size: [0.022, 0.115, 0.54], color: 'wood', surface: 'wood' },
    { shape: 'box', at: [0.07, 0.13, 0.54], size: [0.021, 0.081, 0.081], roll: 45, color: 'wood', surface: 'wood' },
    { shape: 'ball', at: [0.095, 0.18, -0.12], size: [0.012, 0.014, 0.014], color: 'iron', surface: 'metal' },
    { shape: 'ball', at: [0.095, 0.08, -0.12], size: [0.012, 0.014, 0.014], color: 'iron', surface: 'metal' },
  ]),
  menhir: { ...art([
    { shape: 'box', size: [0.13, [0.56, 0.72], 0.31], lean: [0, 4], lift: -0.06, color: 'stone', surface: 'stone' },
    { shape: 'ball', at: [-0.01, 1.2, 0.02], size: [0.12, 0.16, 0.27], color: 'stone', surface: 'stone' },
    { shape: 'ball', at: [0.03, 0.03, 0.2], size: [0.16, 0.1, 0.2], color: 'moss', surface: 'leaves' },
    { shape: 'ball', at: [0.02, 0.02, -0.22], size: [0.15, 0.07, 0.17], color: 'moss', surface: 'leaves' },
  ]), variants: 6 },
  rack: art([
    ...[-1, 1].map((s) => ({ shape: 'box' as const, at: [-0.04, 0.5, s * 1.08] as const, size: [0.05, 0.5, 0.05] as const, color: 'post', surface: 'bark' as const })),
    { shape: 'drum', at: [-0.02, 0.84, 0], size: [0.035, 1.16, 0.035], roll: 90, color: 'post', surface: 'bark' },
    { shape: 'drum', at: [-0.02, 0.2, 0], size: [0.03, 1.12, 0.03], roll: 90, color: 'post', surface: 'bark' },
  ]),
  stand: art([
    { shape: 'box', at: [0, 0.72, 0], size: [0.03, 0.72, 0.03], color: 'wood', surface: 'wood' },
    { shape: 'drum', at: [0, 1.3, 0], size: [0.022, 0.24, 0.022], roll: 90, color: 'wood', surface: 'wood' },
    { shape: 'ball', at: [0, 1.5, 0], size: [0.07, 0.09, 0.07], color: 'wood', surface: 'wood' },
    { shape: 'box', at: [0, 0.04, 0], size: [0.16, 0.03, 0.03], color: 'post', surface: 'wood' },
    { shape: 'box', at: [0, 0.03, 0], size: [0.03, 0.03, 0.2], color: 'post', surface: 'wood' },
  ]),
} satisfies Record<string, ArtDef>;

export type RoadArt = keyof typeof ROAD_ART;
export type StopId = 'body' | 'looks' | 'home' | 'skills' | 'gear';

export const ROAD = {
  /** Picture height in pixels (whole ones on the screen), pixels per metre where the traveller walks, and how far off (m) that is, and where across the picture. */
  view: { high: 270, metre: 84, near: 4, eye: 1.2, horizon: 0.475, at: 0.42 },
  /** Metres between stops, and past the last one where they walk out of sight. */
  gap: 7,
  stops: [
    { id: 'body', name: 'Body' },
    { id: 'looks', name: 'Looks' },
    { id: 'home', name: 'Home' },
    { id: 'skills', name: 'Skills' },
    { id: 'gear', name: 'Gear' },
  ] as readonly { id: StopId; name: string }[],
  /** Spots by stop, metres from the traveller (x along the road, h up, z off from the eye). */
  body: { shelf: { x: -1.62, z: 4.7 }, skin: { heights: SKINS, step: 0.255 }, shapes: { h: 0.62, step: 0.315, scale: 0.46 }, belt: { h: 0.27, half: 0.78 }, gauge: { x: 0.86, z: 4.3, from: 1.4, to: 2.1 } },
  looks: { shelf: { x: -1.74, z: 4.7 }, dyes: { heights: DYES, step: 0.168, from: -0.62 }, busts: { x: 1.62, z: 4.7, heights: BUSTS, step: 0.31, scale: 1.08, cut: 1.34, wide: 0.15 }, pole: { x: 0.68, z: 4.5, hat: 1.7, cape: 0.52 } },
  home: { post: { x: -1.5, z: 4.6 }, arms: { h: 2.18, step: 0.31, off: 0.2 } },
  skills: { at: [[-2.4, 5], [-1.76, 5.4], [-1.14, 5], [0.76, 5], [1.36, 5.4], [1.95, 5]] as readonly (readonly [number, number])[], hues: { blade: '#ff7050', evocation: '#9a80ff', athletics: '#70e078', charisma: '#ffb0d0', craft: '#ffb850', labour: '#70c8ff' } as Readonly<Record<string, string>>,
    /** How high a chosen stone floats, how high its light stands over it, and the sign cut in each. */
    lift: 0.13, beam: 1.5, sign: 0.5,
    signs: {
      blade: ['....#....', '....#....', '....#....', '....#....', '....#....', '....#....', '..#####..', '....#....', '....#....'],
      evocation: ['....#....', '.#..#..#.', '..#...#..', '....#....', '##.###.##', '....#....', '..#...#..', '.#..#..#.', '....#....'],
      athletics: ['...###...', '...#.#...', '...#.#...', '...#.#...', '...#.##..', '...#...#.', '...#....#', '...######', '...#..#..'],
      charisma: ['.##...##.', '#..#.#..#', '#...#...#', '#.......#', '.#.....#.', '..#...#..', '...#.#...', '....#....', '.........'],
      craft: ['.#######.', '.#######.', '.#######.', '....#....', '....#....', '....#....', '....#....', '....#....', '....#....'],
      labour: ['...###...', '....#....', '....#....', '....#....', '....#....', '..#####..', '..#...#..', '..#...#..', '...###...'],
    } as Readonly<Record<string, readonly string[]>> },
  gear: { rack: { x: -1.62, z: 4.8 }, step: 0.31, rail: 0.84, stands: { x: 0.84, z: 4.8, step: 0.6 } },
  /** Fires: metres along the road from a stop, how far off, how high and wide the flames are (m), on what prop; hung (`hang`: from what, and how far off to its side) it swings in the wind. High up where what is chosen lies low. */
  fires: [
    { stop: 0, x: -0.5, z: 3.5, wide: 0.17, on: 'standTorch', h: 1.98, bright: 2.9 },
    { stop: 1, x: -0.46, z: 3.5, wide: 0.1, on: 'lantern', h: 1.93, bright: 3.7, hang: { on: 'crook', side: -0.24 } },
    { stop: 2, x: -0.62, z: 3.1, wide: 0.36, on: 'lowCampfire', h: 0.05, bright: 1.75 },
    { stop: 3, x: -0.5, z: 3.5, wide: 0.17, on: 'standTorch', h: 1.98, bright: 2.1 },
    { stop: 4, x: -0.46, z: 3.5, wide: 0.1, on: 'lantern', h: 1.93, bright: 3.4, hang: { on: 'crook', side: -0.24 } },
  ] as readonly { stop: number; x: number; z: number; wide: number; on: string; h: number; bright: number; hang?: { on: string; side: number } }[],
  /** Firelight: its colour, how far it carries (m) for a flame a metre wide, and how strong. */
  fire: { colour: [1, 0.56, 0.22], reach: 9, strong: 2.1 },
  /** What grows and stands about: art ids of the game, how many over the road, and how far off. */
  scatter: [
    { art: ['oak', 'birch', 'pine'], count: 24, z: [13, 21] },
    { art: ['deadTree', 'stump'], count: 9, z: [9] },
    { art: ['bush', 'berryBush', 'fern'], count: 30, z: [6.8, 9] },
    { art: ['boulder', 'log', 'cairn'], count: 8, z: [7.4] },
    { art: ['flowers', 'fern', 'mushrooms', 'reeds'], count: 22, z: [6.1] },
    { art: ['fern', 'flowers'], count: 10, z: [2.8] },
  ] as readonly { art: readonly string[]; count: number; z: readonly number[] }[],
  /** The road's near and far edge (m off). */
  lane: [3.25, 5] as readonly [number, number],
  /** The sky at shares of the way: top, middle and skyline, the light it sheds, and how strongly the low sun shines. */
  sky: [
    { at: 0, top: [10, 12, 30], mid: [22, 28, 58], low: [48, 56, 92], shed: [0.3, 0.36, 0.6], sun: 0 },
    { at: 0.6, top: [20, 22, 52], mid: [52, 48, 92], low: [122, 84, 104], shed: [0.38, 0.38, 0.58], sun: 0 },
    { at: 0.84, top: [44, 52, 98], mid: [138, 98, 122], low: [236, 146, 96], shed: [0.55, 0.48, 0.56], sun: 0.3 },
    { at: 1, top: [92, 122, 172], mid: [226, 172, 142], low: [255, 212, 140], shed: [0.8, 0.7, 0.66], sun: 1.1 },
  ],
  /** Walking: seconds at least, more per root of the metres, at most; seconds to turn a half side; how quickly the eye follows, and how far (m) it may trail. */
  walk: { least: 0.55, per: 0.42, most: 2.3, turn: 0.05, lag: 5.5, trail: 0.95 },
  /** Springs [stiffness, damping]: the body as it is changed, and the thing touched. */
  spring: { body: [420, 17], thing: [520, 13] },
  /** A thing thrown to the traveller: seconds, how high it arcs (m), seconds between pieces of a set. */
  toss: { time: 0.34, arc: 0.55, gap: 0.07 },
  /** Seconds they take to walk off, and letters the pen writes a second. */
  out: 2.1,
  pen: 95,
} as const;
