// Body moves seen from outside: how arms, torso, head (or a beast's neck) turn through each swing direction and the throw
import type { MoveDef, MoveId, Turn } from '../types';
import { blendShape } from './swingAngle';

type Roles = MoveDef['roles'];
/**
 * A four-legged body's part in a blow, the same for every beast that has the joints: it sinks and gathers over folded legs, chin to the
 * ground, forelegs braced wide, then springs up and out, forelegs reaching, off its straightened hind legs. A body with no legs to
 * gather (`breach`) rears up instead and comes down with its jaws. A bird on the ground
 * opens its wings to threaten and beats them down with the peck.
 */
const pounce = (neck: { windup: Turn; strike: Turn; follow: Turn }): Roles => ({
  neck,
  trunk: { windup: [12, 0, 0], strike: [-16, 0, 0], follow: [-5, 0, 0] },
  foreleg: { windup: [-44, 0, -20], strike: [-62, 0, -10], follow: [-24, 0, -8] },
  forelegLow: { windup: [66, 0, 0], strike: [30, 0, 0], follow: [12, 0, 0] },
  hindleg: { windup: [-30, 0, -12], strike: [34, 0, -8], follow: [14, 0, -6] },
  hindlegLow: { windup: [52, 0, 0], strike: [6, 0, 0], follow: [10, 0, 0] },
  breach: { windup: [-26, 0, 0], strike: [12, 0, 0], follow: [4, 0, 0] },
  wing: { windup: [0, 0, -95], strike: [0, 0, -30], follow: [0, 0, -60] },
});
const BEAST = {
  high: pounce({ windup: [20, 0, 0], strike: [16, 0, 0], follow: [22, 0, 0] }),
  low: pounce({ windup: [30, 0, 0], strike: [10, 0, 0], follow: [18, 0, 0] }),
  fromLeft: pounce({ windup: [22, 38, 0], strike: [14, -12, 0], follow: [14, -38, 0] }),
  fromRight: pounce({ windup: [22, -38, 0], strike: [14, 12, 0], follow: [14, 38, 0] }),
} as const;

/**
 * Turns are [tilt, yaw, roll] degrees about each joint's pivot (see ArtPart), at wind-up, release
 * and follow-through. Tilt: negative raises a hanging arm forward. Yaw: positive brings the right
 * shoulder forward. Roll: positive lifts the right arm out sideways (the left arm, 'off', uses
 * negative). 'grip' turns a held item at the wrist so its blade leads the blow along the arm (yaw twists it so the
 * edge, the card's forward side, faces where the cut travels).
 * Every wind-up has an outline of its own from where the foe stands, legs and all: a tall column, a low wedge, a bar out to one side or the other.
 * Any body whose joints carry these roles (`act` in content/looks.ts) plays them; the
 * sim's timing sets the pace, so a slow axe and a quick knife play the same move at their own speed.
 */
const BASE: Readonly<Record<'overhead' | 'thrust' | 'left' | 'right' | 'throw', MoveDef>> = {
  // Chop, a tall column: both hands high, back arched, weight on the rear leg; brought down in front as the lead leg steps in deep.
  overhead: {
    roles: {
      grip: { windup: [110, 0, 0], strike: [74, 0, 0], follow: [84, 0, 0] },
      arm: { windup: [-168, 0, 16], strike: [-60, 0, -4], follow: [-34, 12, -10] },
      fore: { windup: [-38, 0, 0], strike: [-8, 0, 0], follow: [-10, 0, 0] },
      off: { windup: [-146, 0, -26], strike: [-30, 0, -26], follow: [26, 0, -34] },
      offFore: { windup: [-44, 0, 0], strike: [-40, 0, 0], follow: [-24, 0, 0] },
      torso: { windup: [-14, -12, 0], strike: [28, 8, 0], follow: [40, 12, 0] },
      head: { windup: [2, 8, 0], strike: [-12, -4, 0], follow: [-18, -6, 0] },
      'leg.l': { windup: [-30, 0, -8], strike: [-46, 0, -8], follow: [-54, 0, -8] },
      'shin.l': { windup: [12, 0, 0], strike: [44, 0, 0], follow: [60, 0, 0] },
      'leg.r': { windup: [10, 0, -12], strike: [28, 0, -8], follow: [32, 0, -8] },
      'shin.r': { windup: [22, 0, 0], strike: [14, 0, 0], follow: [18, 0, 0] },
      ...BEAST.high,
    },
    body: [-0.3, 0.5, 0.35],
  },
  // Thrust, a low wedge: sunk deep and turned side-on, elbow winged out behind the hilt, the empty hand reaching at the foe; driven out in a long lunge.
  thrust: {
    roles: {
      grip: { windup: [66, 0, 0], strike: [96, 0, 0], follow: [92, 0, 0] },
      arm: { windup: [28, -34, 62], strike: [-94, 0, 2], follow: [-80, 4, 4] },
      fore: { windup: [-96, 0, 0], strike: [-2, 0, 0], follow: [-14, 0, 0] },
      off: { windup: [-62, 0, -44], strike: [36, 0, -42], follow: [24, 0, -34] },
      offFore: { windup: [-14, 0, 0], strike: [-12, 0, 0], follow: [-20, 0, 0] },
      torso: { windup: [22, -34, 0], strike: [22, 26, 0], follow: [18, 18, 0] },
      head: { windup: [-14, 26, 0], strike: [-14, -18, 0], follow: [-10, -12, 0] },
      'leg.l': { windup: [-58, 0, -26], strike: [-66, 0, -8], follow: [-60, 0, -8] },
      'shin.l': { windup: [86, 0, 0], strike: [62, 0, 0], follow: [58, 0, 0] },
      'leg.r': { windup: [-22, 0, -32], strike: [42, 0, -10], follow: [36, 0, -10] },
      'shin.r': { windup: [80, 0, 0], strike: [8, 0, 0], follow: [12, 0, 0] },
      ...BEAST.low,
    },
    body: [-0.4, 0.5, 0.35],
  },
  // Backhand to the left (seen from outside): wound across the body with the blade standing out past its left shoulder, cut level out to its right.
  left: {
    roles: {
      grip: { windup: [104, 0, 0], strike: [112, 0, 0], follow: [116, 0, 0] },
      arm: { windup: [-84, 66, -10], strike: [-88, -12, 28], follow: [-60, -50, 66] },
      fore: { windup: [-30, 0, 0], strike: [-6, 0, 0], follow: [-8, 0, 0] },
      off: { windup: [22, 0, -20], strike: [-14, 0, -44], follow: [-24, 0, -62] },
      offFore: { windup: [-46, 0, 0], strike: [-24, 0, 0], follow: [-20, 0, 0] },
      torso: { windup: [8, 44, 0], strike: [10, -12, 0], follow: [8, -42, 0] },
      head: { windup: [-4, -36, 0], strike: [-4, 8, 0], follow: [-4, 30, 0] },
      'leg.l': { windup: [-34, 0, -16], strike: [-30, 0, -14], follow: [-16, 0, -14] },
      'shin.l': { windup: [46, 0, 0], strike: [30, 0, 0], follow: [22, 0, 0] },
      'leg.r': { windup: [16, 0, -12], strike: [4, 0, -20], follow: [-20, 0, -26] },
      'shin.r': { windup: [14, 0, 0], strike: [16, 0, 0], follow: [38, 0, 0] },
      ...BEAST.fromLeft,
    },
    body: [-0.15, 0.5, 0.3],
  },
  // Sweep to the right (seen from outside): the whole arm and blade held out wide to its right, cut level across the front, ends out to its left.
  right: {
    roles: {
      grip: { windup: [112, 0, 24], strike: [112, 0, 0], follow: [106, 0, 0] },
      arm: { windup: [-8, -14, 98], strike: [-88, 12, 8], follow: [-80, 66, -10] },
      fore: { windup: [-10, 0, 0], strike: [-6, 0, 0], follow: [-24, 0, 0] },
      off: { windup: [-56, 0, 16], strike: [6, 0, -28], follow: [30, 0, -30] },
      offFore: { windup: [-70, 0, 0], strike: [-30, 0, 0], follow: [-30, 0, 0] },
      torso: { windup: [6, -40, -6], strike: [10, 14, 0], follow: [10, 42, 0] },
      head: { windup: [-4, 34, 4], strike: [-4, -8, 0], follow: [-4, -28, 0] },
      'leg.l': { windup: [-20, 0, -14], strike: [-34, 0, -12], follow: [-38, 0, -12] },
      'shin.l': { windup: [16, 0, 0], strike: [36, 0, 0], follow: [46, 0, 0] },
      'leg.r': { windup: [-8, 0, -28], strike: [12, 0, -18], follow: [22, 0, -12] },
      'shin.r': { windup: [40, 0, 0], strike: [14, 0, 0], follow: [18, 0, 0] },
      ...BEAST.fromRight,
    },
    body: [-0.15, 0.5, 0.3],
  },
  // Overarm throw: the item drawn back over the shoulder, the other arm points at the target, let go in front over a long step.
  throw: {
    roles: {
      arm: { windup: [-145, -25, 32], strike: [-95, 4, 4], follow: [-15, 18, -14] },
      fore: { windup: [-80, 0, 0], strike: [-12, 0, 0], follow: [-10, 0, 0] },
      off: { windup: [-75, 0, -8], strike: [-10, 0, -30], follow: [28, 0, -34] },
      offFore: { windup: [-5, 0, 0], strike: [-30, 0, 0], follow: [-25, 0, 0] },
      torso: { windup: [-10, -30, 0], strike: [16, 18, 0], follow: [30, 28, 0] },
      head: { windup: [0, 18, 0], strike: [-4, -10, 0], follow: [-12, -16, 0] },
      'leg.l': { windup: [-36, 0, -6], strike: [-42, 0, -8], follow: [-46, 0, -8] },
      'shin.l': { windup: [14, 0, 0], strike: [36, 0, 0], follow: [46, 0, 0] },
      'leg.r': { windup: [8, 0, -10], strike: [26, 0, -8], follow: [30, 0, -8] },
      'shin.r': { windup: [30, 0, 0], strike: [12, 0, 0], follow: [18, 0, 0] },
      ...BEAST.high,
    },
    body: [-0.3, 0.5, 0.5],
    time: 0.55,
  },
};

/**
 * Every body move. The diagonal swings are the moves either side of them, half and half: a slash down-right lies
 * between the sweep right and the chop, a rising cut between the sweep and the thrust (thrusts are the upward blow).
 */
export const MOVES: Readonly<Record<MoveId, MoveDef>> = {
  ...BASE,
  downRight: blendShape<MoveDef>(BASE.right, BASE.overhead, 0.5),
  downLeft: blendShape<MoveDef>(BASE.left, BASE.overhead, 0.5),
  upRight: blendShape<MoveDef>(BASE.right, BASE.thrust, 0.5),
  upLeft: blendShape<MoveDef>(BASE.left, BASE.thrust, 0.5),
};
