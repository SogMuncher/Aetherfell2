// The paperdoll as a runic hologram out of its owner's chest: where it stands in the view, when each piece flies out and home, how it moves, and what it weighs
/** Lengths are in view heights, places from the middle of the view (x right, y down); times in seconds. */
export const HOLO = {
  /** The sheet it is painted on: about this many lines down the window. */
  lines: 900,
  /** The pane in the top left half: gaps to the view's edges and its middle, its bottom, the widest it gets, and the share of it the figure stands in. */
  pane: { left: 0.028, top: 0.066, right: 0.04, bottom: 0.036, most: 1.02, stage: 0.37, pad: 0.026 },
  /** Out of your own chest: how far below and ahead of the eye it is (m), and how low in the view it may lie while you look ahead. */
  chest: { down: 0.42, ahead: 0.16, lowest: 0.6, share: 0.68 },
  /** Coming out: when each kind of piece starts, how far apart they go (all of a kind within `spread`), and how long each flies. */
  open: {
    corner: { at: 0.04, step: 0.03, spread: 0.12, fly: 0.3 },
    rune: { at: 0.13, step: 0.01, spread: 0.17, fly: 0.28 },
    rail: { at: 0.24, step: 0, spread: 0, fly: 0.16 },
    pane: { at: 0.33, step: 0, spread: 0, fly: 0.17 },
    ring: { at: 0.4, step: 0, spread: 0, fly: 0.24 },
    part: { at: 0.44, step: 0.055, spread: 0.42, fly: 0.3 },
    text: { at: 0.92, step: 0.004, spread: 0.5, fly: 0.24 },
  },
  /** Going home, the last to come the first to go: quicker, as it is only in the way by then. */
  shut: {
    text: { at: 0, step: 0.001, spread: 0.16, fly: 0.2 },
    part: { at: 0.12, step: 0.03, spread: 0.2, fly: 0.22 },
    ring: { at: 0.34, step: 0, spread: 0, fly: 0.14 },
    pane: { at: 0.4, step: 0, spread: 0, fly: 0.13 },
    rune: { at: 0.42, step: 0.006, spread: 0.09, fly: 0.2 },
    rail: { at: 0.46, step: 0, spread: 0, fly: 0.11 },
    corner: { at: 0.55, step: 0.016, spread: 0.06, fly: 0.2 },
  },
  /** The order the body goes together in, from the middle out ('': hair, cloak, whatever is no part you can point at). */
  body: ['torso', 'legs', 'arms', '', 'back', 'head', 'hand'],
  /** A flight: the share of it spent on the way (the rest settles), how it bows, how far past its place it runs, its size as it leaves the chest, its stretch at speed. */
  flight: { arrive: 0.74, bow: { corner: 0.2, rune: 0.26, part: 0.18, text: 0.12 }, over: 0.012, from: 0.1, stretch: 0.45, echoes: 3 },
  /** The knock each landing gives the whole pane (view heights a second) and the spring that takes it up. */
  knock: { corner: 0.1, rune: 0.012, part: 0.11, pane: 0.05, stiff: 520, damp: 26 },
  /** The figure turns by itself once round in `round` s; left alone after the pointer it takes it up again at `ease` (1/s), pointed at it stops at `stop` (1/s). `wheel`: the push of a notch (eighths of a turn a second). */
  turn: { round: 15, ease: 2.6, stop: 9, wheel: 2.6 },
  /** Light running up the figure: seconds between, and how long it takes. */
  scan: { every: 4.5, takes: 1.1 },
  /** Letters never fly smaller than `small` of their size, so they are letters all the way; type sizes, the least they shrink to when there is much to say. */
  text: { small: 0.45, size: 0.0165, least: 0.0115, line: 1.3, gap: 0.02 },
  /** How dark the pane is behind the words, and how strong the light from the chest is: at rest and while pieces fly. */
  shade: 0.62,
  beam: { rest: 0.03, fly: 0.2, motes: 9 },
} as const;

/**
 * Any figure turned by hand, in eighths of a turn: `pull` a pixel (below 0: its near side goes with the pointer, so dragged left it turns
 * clockwise seen from above). Let go it keeps the speed of the last `recall` ms, up to `most` a second, slowed by `drag` (1/s) till `least`.
 */
export const HAND_TURN = { pull: -0.03, recall: 80, most: 14, drag: 1.4, least: 0.5 } as const;

export type HoloKind = keyof typeof HOLO.open;
