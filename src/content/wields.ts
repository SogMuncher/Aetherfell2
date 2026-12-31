// How each kind of weapon is fought with, seen from outside: the blow it is made for, both hands or one, how its weight hangs, and what its bearer does otherwise than the plain moves (moves.ts)
import type { Content, ItemId, MoveDef, MoveId, WieldDef } from '../types';
import { itemDef, itemWeapon } from './itemDefs';
import { movesWith } from './moves';

/** Drawing: side-on, the bow arm straight out at the mark, the other hand hauling the string to the cheek by the back; let go, it flies on past the ear. */
const DRAW: Partial<MoveDef> = {
  roles: {
    grip: { windup: [54, -12, 0], strike: [57, -18, 0], follow: [63, -24, 0] },
    arm: { windup: [-64, 2, 30], strike: [-60, 0, 33], follow: [-66, 6, 34] },
    fore: { windup: [-45, 0, 0], strike: [-50, 0, 0], follow: [-44, 0, 0] },
    off: { windup: [-147, 152, -73], strike: [-140, 156, -76], follow: [-130, 150, -76] },
    offFore: { windup: [-91, 0, 0], strike: [-66, 0, 0], follow: [-60, 0, 0] },
    torso: { windup: [-2, 44, 0], strike: [-3, 48, 0], follow: [0, 44, 0] },
    head: { windup: [0, -40, 0], strike: [0, -44, 0], follow: [0, -40, 0] },
  },
  feet: { 'leg.r': { windup: [0.24, 0.12, 0] }, 'leg.l': { windup: [-0.24, 0.14, 0] } },
  hips: { windup: [0, 0.05, 0], strike: [-0.02, 0.05, 0], follow: [0, 0.05, 0] },
  body: [0, 0, 0],
};

/**
 * Told by what a thing in the hand is like (hands, pace, the only way it strikes), never by its name, so a chair leg or a new weapon falls in with
 * its like. Tried in order; the last fits everything. Turns and footwork as in content/moves.ts.
 */
export const WIELDS: Readonly<Record<string, WieldDef>> = {
  bow: { fits: { shoots: true }, best: 'thrust', heft: 1, moves: { overhead: DRAW, thrust: DRAW, left: DRAW, right: DRAW } },
  // A long point: both hands on the shaft, held level at the hip; the whole body drives it down its own line and draws it straight back.
  pole: {
    fits: { only: 'thrust' },
    best: 'thrust',
    both: 0.36,
    heft: 0.95,
    moves: {
      thrust: {
        roles: {
          grip: { windup: [42, 42, 0], strike: [84, 30, 0], follow: [87, 36, 0] },
          arm: { windup: [66, 0, 14], strike: [-56, 0, 4], follow: [-50, 0, 4] },
          fore: { windup: [-88, 0, 0], strike: [-34, 0, 0], follow: [-40, 0, 0] },
          torso: { windup: [6, -46, 0], strike: [20, -14, 0], follow: [16, -14, 0] },
          head: { windup: [-4, 38, 0], strike: [-12, 10, 0], follow: [-8, 10, 0] },
        },
        feet: { 'leg.r': { windup: [-0.44, 0.16, 0] }, 'leg.l': { strike: [0.6, 0.03, 0] } },
        hips: { windup: [-0.26, 0.14, -0.05], strike: [0.14, 0.24, 0.02], follow: [0.12, 0.22, 0.02] },
      },
      overhead: {
        roles: {
          arm: { windup: [-128, 0, 26], strike: [-74, 0, 0], follow: [-56, 6, -4] },
          fore: { windup: [-66, 0, 0], strike: [-12, 0, 0], follow: [-14, 0, 0] },
          grip: { windup: [104, 0, 0], strike: [102, -24, 0], follow: [87, -36, 0] },
          torso: { windup: [-12, -20, 0], strike: [22, 6, 0], follow: [30, 8, 0] },
        },
      },
    },
  },
  // Great weight on a long haft: hauled up by the whole back and let fall; the hips drop under it, it stays down a moment and is heaved home.
  great: {
    fits: { hands: 2, slowest: 1.15 },
    best: 'overhead',
    both: 0.26,
    heft: 1.5,
    moves: {
      overhead: {
        roles: {
          grip: { windup: [44, 0, 0], strike: [70, 0, 0], follow: [66, 0, 0] },
          arm: { windup: [-150, 0, -24], strike: [-66, 0, -22], follow: [-34, 6, -20] },
          fore: { windup: [-48, 0, 0], strike: [-8, 0, 0], follow: [-8, 0, 0] },
          torso: { windup: [-24, -6, 0], strike: [38, 4, 0], follow: [56, 6, 0] },
          head: { windup: [10, 4, 0], strike: [-22, -2, 0], follow: [-34, -4, 0] },
        },
        feet: { 'leg.r': { windup: [-0.34, 0.2, 0] }, 'leg.l': { strike: [0.42, 0.22, 0] } },
        hips: { windup: [-0.16, 0.02, 0], strike: [0.1, 0.24, 0], follow: [0.06, 0.4, 0] },
      },
      right: {
        roles: {
          arm: { windup: [-44, -30, 44], strike: [-76, 6, 4], follow: [-70, 60, -14] },
          fore: { windup: [-40, 0, 0], strike: [-8, 0, 0], follow: [-20, 0, 0] },
          torso: { windup: [10, -62, -4], strike: [16, 8, 0], follow: [14, 58, 0] },
          head: { windup: [-6, 50, 0], strike: [-8, -4, 0], follow: [-6, -40, 0] },
        },
        hips: { windup: [-0.12, 0.18, -0.18], strike: [0.06, 0.24, 0], follow: [0.1, 0.24, 0.16] },
      },
      left: {
        roles: {
          arm: { windup: [-66, 62, -14], strike: [-76, -8, 18], follow: [-56, -36, 48] },
          torso: { windup: [12, 62, 0], strike: [16, -8, 0], follow: [12, -56, 0] },
          head: { windup: [-6, -48, 0], strike: [-8, 4, 0], follow: [-6, 40, 0] },
        },
        hips: { windup: [-0.06, 0.18, 0.18], strike: [0.06, 0.24, 0], follow: [0.08, 0.24, -0.16] },
      },
    },
  },
  // A heavy head in one hand: thrown from the shoulder, the other arm flung out against it, the body carried after.
  heavy: {
    fits: { slowest: 1.15 },
    best: 'overhead',
    heft: 1.25,
    moves: {
      overhead: {
        roles: {
          grip: { windup: [84, 0, 0], strike: [70, 0, 0], follow: [78, 0, 0] },
          arm: { windup: [-150, 0, 30], strike: [-62, 0, 2], follow: [-22, 16, -16] },
          fore: { windup: [-70, 0, 0], strike: [-6, 0, 0], follow: [-10, 0, 0] },
          off: { windup: [-88, 0, -20], strike: [22, 0, -46], follow: [40, 0, -44] },
          offFore: { windup: [-22, 0, 0], strike: [-30, 0, 0], follow: [-24, 0, 0] },
          torso: { windup: [-16, -30, -6], strike: [30, 18, 4], follow: [44, 26, 4] },
          head: { windup: [4, 24, 4], strike: [-16, -12, 0], follow: [-24, -18, 0] },
        },
        hips: { windup: [-0.16, 0.06, -0.08], strike: [0.18, 0.2, 0.03], follow: [0.22, 0.3, 0.05] },
      },
    },
  },
  // Short and quick: kept in close behind the elbow, darting out on a half step and back before it is seen.
  light: {
    fits: { quickest: 0.72 },
    best: 'thrust',
    heft: 0.72,
    moves: {
      thrust: {
        roles: {
          grip: { windup: [84, 24, 0], strike: [78, -66, 0], follow: [80, -50, 0] },
          arm: { windup: [34, 0, 16], strike: [-82, 6, 0], follow: [-66, 6, 2] },
          fore: { windup: [-112, 0, 0], strike: [-8, 0, 0], follow: [-34, 0, 0] },
          off: { windup: [-48, 0, 12], strike: [-20, 0, -6], follow: [-30, 0, 0] },
          offFore: { windup: [-88, 0, 0], strike: [-96, 0, 0], follow: [-90, 0, 0] },
          torso: { windup: [18, -26, 0], strike: [14, 30, 0], follow: [12, 20, 0] },
          head: { windup: [-12, 20, 0], strike: [-8, -22, 0], follow: [-6, -14, 0] },
        },
        feet: { 'leg.r': { windup: [-0.3, 0.12, 0] }, 'leg.l': { strike: [0.42, 0.04, 0] } },
        hips: { windup: [-0.06, 0.2, -0.04], strike: [0.2, 0.14, 0.02], follow: [0.14, 0.14, 0.02] },
      },
    },
  },
  // A blade in one hand: laid across, level, with the turn of the hips.
  blade: { fits: {}, best: 'right', heft: 1, moves: {} },
};

/** The way a thing in the hand (null: bare fists) is fought with. */
export function wieldOf(c: Content, held: ItemId | null | undefined): WieldDef {
  const w = held ? itemWeapon(c, held) : null;
  const hands = held ? itemDef(c, held)?.hands : undefined;
  const pace = w?.speed ?? 1;
  const rows = Object.values(c.wields);
  const fit = w ? rows.find(({ fits: f }) => !!f.shoots === !!w.shoots && (!f.hands || f.hands === hands) && pace >= (f.slowest ?? 0) && pace <= (f.quickest ?? Infinity) && (!f.only || (w.swings?.includes(f.only) && !w.swings.includes('right')))) : undefined;
  return fit ?? rows.at(-1)!;
}

const made = new WeakMap<WieldDef, Readonly<Record<MoveId, MoveDef>>>();
/** Every body move as this kind of weapon does it. */
export function wieldMoves(w: WieldDef): Readonly<Record<MoveId, MoveDef>> {
  let m = made.get(w);
  if (!m) made.set(w, (m = movesWith(w.moves)));
  return m;
}
