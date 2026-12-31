// The held item painted this frame, so the hand drawn after it closes round it
export interface HeldCover {
  on: boolean;
  /** Its depth cell by cell (itemSolid.ts, a bow's from viewCells.ts). */
  grid?: DepthGrid | null;
}

/** Depths (m) over the whole view in cells `g` px square, `w` x `h` of them. */
export interface DepthGrid {
  g: number;
  w: number;
  h: number;
  z: Float32Array;
}

export const heldCover: HeldCover = { on: false };
