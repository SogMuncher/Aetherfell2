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
