// Interface looks as data: real-world materials (iron, leather, parchment…) and the pieces every window is built from.
import type { HudTheme } from './rules';

/** How a material's surface is laid out, read by one painter (render/ui/materials.ts). */
export type UiGrain = 'brushed' | 'hide' | 'weave' | 'planks' | 'blocks' | 'fibre';

/** One real material the interface is made of. Traits, not ids: the painter reads these only. */
export interface UiMaterialDef {
  /** Base colour, 0..255. */
  base: readonly [number, number, number];
  grain: UiGrain;
  /** How much the light varies across the surface, 0..1. */
  rough: number;
  /** Rust blooms and pitting (metals), 0..1. */
  rust?: number;
  /** Scratches, scuffs and darkened worn edges, 0..1. */
  wear?: number;
  /** Rips, frayed edges and small holes (cloth, parchment), 0..1. */
  tears?: number;
  /** A stitched seam just inside a rim made of it. */
  stitch?: boolean;
  /** Rivets at the corners and along the edges of a rim made of it. */
  rivets?: boolean;
  /** Bevel light on raised edges, 0..1. */
  sheen?: number;
}

/** The modular pieces. Each maps to a CSS class (or a plain element) in render/ui/pieces.ts. */
export type UiPieceId = 'panel' | 'page' | 'note' | 'book' | 'sack' | 'belt' | 'shelf' | 'button' | 'pressed' | 'slot' | 'plate' | 'band' | 'slab' | 'field' | 'tag';

/**
 * The outline of a piece painted whole (render/ui/skins.ts), so it is a shaped object, not a box,
 * and its surface never repeats. Sizes are screen px.
 */
export interface UiShapeDef {
  /** Corners cut off, rounded, square, or square with riveted metal brackets over them. */
  corners: 'cut' | 'round' | 'square' | 'bracket';
  corner: number;
  /** A ragged outline: torn (deckled paper, frayed cloth) or chipped (stone, old wood). */
  edge?: 'torn' | 'chipped';
  /** Rolled scroll ends top and bottom, points at both sides (a band), or an arched top. */
  ends?: 'scroll' | 'points' | 'arch';
  /** How deep the ends are (scroll radius, point depth, arch height). */
  endSize?: number;
  /** Material of the corner brackets (corners 'bracket'). */
  brackets?: string;
  /**
   * A whole real object instead of an outline (render/ui/skinForms.ts): an open book (face = pages, rim = cover),
   * an open bag (face = leather, rim = lining), a belt (rim = buckle), a shelf (face = plank, rim = brackets).
   * `endSize` is its depth: page bow, leather below the bag's mouth, bracket height.
   */
  form?: 'book' | 'sack' | 'belt' | 'shelf';
  /** Grain toned down this much (0..1) under the text, so lettering stays easy to read. */
  calm?: number;
}

/** One piece: a face material, an optional rim around it, and the colours used on it. */
export interface UiPieceDef {
  face: string;
  rim?: string;
  /** Rim thickness on screen, px. */
  rimWidth?: number;
  /** Sunk into the surface (shadow inside) rather than raised. */
  sunk?: boolean;
  /** Painted whole in this shape; without one the piece is a CSS tile with a border-image rim. */
  shape?: UiShapeDef;
  /** Room inside for the content, px [top/bottom, sides]; shapes add their own rim and ends to it. */
  pad?: readonly [number, number];
  /** Colours that change on this piece, e.g. dark ink on parchment. */
  vars?: Partial<HudTheme>;
}

export interface UiLookDef {
  materials: Readonly<Record<string, UiMaterialDef>>;
  pieces: Readonly<Record<UiPieceId, UiPieceDef>>;
}

type Rgb = readonly [number, number, number];

/** The map (M): a knee-high miniature of the land round you, how it looks and how it opens and closes (content/miniMap.ts). */
export interface MiniMapDef {
  /** Metres from you to its rim as it stands round you, and its base over your feet (knee height). */
  radius: number;
  height: number;
  /** World metres from you to the rim, and world metres one block of land stands for (a power of two: the far land's cells). */
  reach: number;
  block: number;
  /** How many times taller than true scale the land, its trees and its buildings stand. */
  relief: { land: number; trees: number; houses: number };
  /** Metres the land may rise over / sink under the base: higher peaks flatten softly into it. */
  up: number;
  down: number;
  /** Heights rise in steps of this share of a block (1: whole cubes). */
  tier: number;
  /** Drawn over everything near (true), or hidden behind what stands nearer (false). */
  overWorld: boolean;
  /** Most blocks one ray crosses (cost cap on the graphics card). */
  steps: number;
  look: {
    /** Light of its own (share of its colour), more at night, so it reads in the dark. */
    glow: number;
    nightGlow: number;
    /** How much the sun and its own light shade its faces, and how dark its sides are. */
    sunShade: number;
    sides: number;
    /** Earth showing on the sides under the top blocks, reached `soilDepth` blocks down. */
    soil: Rgb;
    soilDepth: number;
    /** Colour drift from block to block (share), and darker leaves on wooded blocks. */
    patch: number;
    leaves: number;
    /** Water: how much it glints and how fast. */
    water: { glint: number; speed: number };
    /** Thin light along every block's edge (colour, width as a share of a block, strength). */
    line: Rgb;
    lineWidth: number;
    lineGlow: number;
    /** The rim's glow (colour, strength, width in blocks). */
    rim: Rgb;
    rimGlow: number;
    rimWidth: number;
    /** Faint bands of light rising through it (per metre, metres a second, strength). */
    scan: { density: number; speed: number; glow: number };
    /** A beam sweeping round over the land like a lighthouse (seconds a turn, width as share of a turn, strength). */
    sweep: { seconds: number; width: number; glow: number };
    /** Share of pixels drawn (the rest dithered away: a hint of see-through). */
    opacity: number;
  };
  /** Marks on it: beams over places and friends (radius, height in metres, glow), your own arrow, how many places and names. */
  marks: { beam: number; beamHeight: number; beamGlow: number; pulse: number; you: number; places: number; names: number };
  /** Opening: seconds, the width of the growing edge (metres), the share of it drawn as bare outlines, the rise's overshoot,
   * and how much of the knee height it climbs up from your feet. */
  open: { seconds: number; band: number; wire: number; overshoot: number; lift: number };
  /** Closing: seconds (it sinks back to your feet from the rim inwards). */
  close: { seconds: number };
}
