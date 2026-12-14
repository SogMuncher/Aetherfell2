// First-person held item: rest and guard poses, the path of every swing, and how it moves and reacts.
import type { ArcKey, HandPose, SwingArcDef, ViewmodelDef } from '../types';

const pose = (x: number, y: number, z: number, lean: number, pitch: number, roll: number, reach = 1): HandPose => ({ x, y, z, lean, pitch, roll, reach });
const key = (at: [number, number, number], d: [number, number, number], roll: number): ArcKey => ({ at, d, roll });
const arc = (pivot: [number, number, number], from: ArcKey, hit: ArcKey, to: ArcKey): SwingArcDef => ({ pivot, from, hit, to });

/**
 * The item in your hand, in the first-person view. Each swing is a path (see SwingArcDef): the hand turns about a
 * pivot while the blade turns from drawn back, through the hit, to the end of its follow-through. Cuts are made from
 * one recipe at any analog angle (`cut`); the thrust has its own path. The drawing code (render/entities/viewModel.ts) warps the item's own flat picture
 * to the pose (tilt, foreshorten, slant, taper) for every held item alike.
 */
export const VIEWMODEL: ViewmodelDef = {
  focal: 1.0,
  warp: { side: 0.36, flat: 0.3, shear: 0.35, taper: 0.5, long: 0.6 },
  rest: pose(0.28, -0.25, 0.52, -0.3, 0.42, 0.5),
  guard: pose(0.1, -0.2, 0.55, -1.45, 0.5, 0.2),
  // Thrust: pulled back low and pointing ahead, driven straight out, held there.
  thrust: arc([0.2, -0.3, -2], key([0.17, -0.23, 0.42], [-0.2, 0.6, 0.75], 0.4), key([0.07, -0.15, 0.62], [-0.1, 0.55, 0.83], 0.3), key([0.07, -0.16, 0.66], [-0.1, 0.52, 0.85], 0.3)),
  // Any cut, at any angle: drawn back against the way it will move, across the front, out the other side. A level sweep
  // stays level; a chop starts high and keeps the blade raised into the hit; diagonals are what lies between.
  cut: { hit: [0.03, -0.1, 0.6], travel: 0.2, sink: 0.12, back: 0.45, drop: 0.28, blade: { from: [-0.75, 0.6, 0], hit: [0.7, 0.7, 1.1], to: [0.95, 0.3, 0] }, roll: { side: 1.4, down: 0.4 } },
  motion: { aim: 11, home: 7, draw: 0.3, lag: 0.35, through: 0.45, tapWind: 0.45, windReach: 0.25, hold: 0.08, ease: 0.14 },
  carry: { y: -0.12 },
  sway: { walk: 0.012, breath: 0.004, turn: 0.35, follow: 9, winded: { from: 0.5, depth: 2.5, rate: 1.3, ease: 0.8 } },
  inertia: { side: 0.15, up: 0.1, ahead: 0.12, stiff: 120, damp: 16, most: 0.06, tilt: 2, reset: 2 },
  bobFade: 10,
  work: { place: { x: -0.07, y: -0.03, z: 0.04 }, lift: 0.09, back: 0.03, tip: 0.5, rise: 0.72, ring: 0.3, stir: 0.035, ease: 7, pause: 0.25 },
  hands: {
    size: 0.045,
    arm: { shoulder: { x: 0.19, y: -0.26, z: -0.02 }, upper: 0.3, fore: 0.27, bend: { x: 0.5, y: -1, z: -0.2 }, wrist: 0.033, elbow: 0.045, inHand: 0.18, near: 0.1, skin: 'skin', sleeve: 'sleeve', cuff: 0.18, texels: 15, region: 'arms', overHand: { cloth: 0.85, skin: 0.25 } },
    off: { x: -0.27, y: -0.3, z: 0.52 },
    offGuard: { x: -0.13, y: -0.2, z: 0.5 },
    work: { x: -0.17, y: -0.2, z: 0.52 },
    cast: { x: -0.17, y: -0.15, z: 0.46 },
    away: { x: -0.3, y: -0.75, z: 0.5 },
    rest: { x: 0, y: 0.09, z: 0 },
    climb: { x: 0.045, y: -0.1, z: 0.42, reach: 0.09, grip: 0.45 },
    release: { push: { x: 0.1, y: 0.06, z: 0.07 }, time: 0.4, snap: 0.2, flare: 4.5, judder: 0.012 },
    eat: { from: { x: -0.2, y: -0.7, z: 0.45 }, to: { x: -0.08, y: -0.13, z: 0.34 }, size: 0.12, time: 0.9, rise: 0.3, fall: 0.3, lean: 0.2, tip: 1.3 },
    take: { from: { x: -0.22, y: -0.7, z: 0.45 }, to: { x: -0.14, y: -0.15, z: 0.4 }, size: 0.1, time: 0.55, rise: 0.35, fall: 0.4, lean: 0.5, tip: 0 },
    follow: 9,
    glow: 0.9,
    shiver: 0.004,
  },
  kick: { stiff: 260, damp: 14, push: 0.07, twist: 0.35 },
  // A caught blow pushes the guard the way it travelled: a sweep to the attacker's left comes from your left and shoves right, a chop drives it down, a thrust back at you.
  // Diagonals left out are the mix of their neighbours, read at the blow's analog angle.
  block: {
    dirs: {
      left: { x: 1.3, y: -0.2, z: -0.3, roll: 4 },
      right: { x: -1.3, y: -0.2, z: -0.3, roll: -4 },
      overhead: { x: 0.1, y: -1.5, z: -0.2, roll: 1.5 },
      thrust: { x: 0.15, y: 0.1, z: -1.6, roll: 0.5 },
    },
    base: 0.6,
    charge: 1.1,
    damage: 12,
    cap: 0.8,
    shove: 0.12,
    parry: 0.45,
    flash: 0.8,
    parryFlash: 1.6,
  },
  fling: { x: -0.16, y: 0.16, z: 0.45, pitch: -0.5, time: 0.11 },
  swim: { low: 0.1, ease: 4, up: 18 },
  stow: { time: 0.55, pose: pose(0.36, -0.78, 0.45, 0.5, 1.0, 1.1) },
  trail: { time: 0.16, from: 1.1, strength: 0.55, root: 0.62, tail: 0.12, fade: 1.6, body: 0.55, edge: { width: 0.12, strength: 1.5 }, bend: 0.025, pieces: 6 },
  glint: { time: 0.12, size: 0.035, strength: 0.75 },
  impact: { flash: 0.16, sparks: 7, fly: 0.35, gravity: 1.6 },
  flame: {
    height: 30,
    width: 10,
    flicker: 0.07,
    sway: { hz: 0.9, amount: 0.08 },
    drag: 0.045,
    follow: 18,
    most: 1.3,
    stretch: 0.5,
    thin: 0.2,
    bend: 0.25,
    lick: { waves: 1.6, speed: 9, depth: 0.45 },
    fork: { from: 0.45, depth: 0.9, wobble: 3.3 },
    cool: 0.55,
    bands: [
      { heat: 0.7, colour: 0xfff4d2, alpha: 1 },
      { heat: 0.46, colour: 0xffd260, alpha: 1 },
      { heat: 0.24, colour: 0xff8c2a, alpha: 0.95 },
      { heat: 0.06, colour: 0xd04418, alpha: 0.7 },
    ],
    halo: { size: 26, strength: 0.22 },
    cinders: { rate: 6, rise: 32, spread: 14, life: [0.5, 1.1] },
  },
};
