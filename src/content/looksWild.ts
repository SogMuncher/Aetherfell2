// How the wilderness's smaller folk look: songbirds, crows, foxes, hares and boars (same body plans as every creature)
import type { ArtDef, ArtId, Vec3 } from '../types';
import { bird, type FourLegs, fourLegs, headOf } from './bodyPlans';

const v = (f: number, u: number, s: number): Vec3 => [f, u, s];

const BOAR: FourLegs = {
  back: 0.8, body: v(0.5, 0.22, 0.18), leg: 0.05, legAt: 0.3, legApart: 0.1, swing: 24,
  neck: 0.15, neckTilt: 75, neckThick: 0.15, head: v(0.16, 0.13, 0.11), muzzle: 0.18, muzzleThick: 0.08,
  ears: v(0.04, 0.08, 0.02), tail: v(0.02, 0.12, 0.02), tailDroop: 150, eyeSize: 0.015, foot: 'hoof',
};
const boarHead = headOf(BOAR);

export const WILD_LOOKS: Record<ArtId, ArtDef> = {
  finch: {
    ppm: 64,
    parts: bird(1),
    colors: {
      coat: ['#7a5a3c', '#6a6040', '#8a6a48', '#5a5048'],
      belly: ['#c8a070', '#d8c8a0', '#b86a4a', '#c8c060'],
      head: ['#5a4a3a', '#3a3a40', '#7a5a3c', '#b84a3a'],
      wing: ['#4a3a2c', '#5a4a38', '#3e3a34'],
      beak: ['#3a3430', '#c8a060'],
      eye: ['#100c0a'],
      legs: ['#6a5040'],
    },
    gait: { stride: 1.2, bounce: 0.02, hop: true },
    vary: 0.12,
  },
  crow: {
    ppm: 40,
    parts: bird(2.1, 1.4),
    colors: {
      coat: ['#1e1e24', '#24222a', '#1a1c20'],
      belly: ['#26262e', '#2a2830'],
      head: ['#1a1a20'],
      wing: ['#141418', '#1c1c26'],
      beak: ['#141414'],
      eye: ['#3a3020'],
      legs: ['#1a1a1a'],
    },
    gait: { stride: 2.4, bounce: 0.03, hop: true },
    vary: 0.1,
  },
  fox: {
    ppm: 18,
    parts: fourLegs({
      back: 0.38, body: v(0.24, 0.09, 0.08), leg: 0.03, legAt: 0.15, legApart: 0.05, swing: 32,
      neck: 0.12, neckTilt: 55, neckThick: 0.06, head: v(0.08, 0.065, 0.06), muzzle: 0.1, muzzleThick: 0.03,
      ears: v(0.03, 0.08, 0.015), tail: v(0.05, 0.3, 0.045), tailDroop: 115, eyeSize: 0.012, foot: 'legs',
    }),
    colors: {
      coat: ['#b8562a', '#c4642e', '#a84e26', '#9a5a36'],
      back: ['#9a4422', '#8a3e20'],
      belly: ['#e8dcc8', '#d8ccb4'],
      legs: ['#2a2220', '#3a2a22'],
      tail: ['#b8562a', '#a84e26'],
      muzzle: ['#e8dcc8'],
      nose: ['#141010'],
      eye: ['#e0b030'],
    },
    gait: { stride: 1.1, bounce: 0.025, sway: 2 },
    attack: { lean: 12, lunge: 0.2 },
    build: { tall: [0.92, 1.06], wide: [0.9, 1.1] },
    vary: 0.1,
  },
  hare: {
    ppm: 22,
    parts: fourLegs({
      back: 0.28, body: v(0.15, 0.08, 0.07), leg: 0.025, legAt: 0.09, legApart: 0.045, swing: 40,
      neck: 0.05, neckTilt: 30, neckThick: 0.05, head: v(0.06, 0.055, 0.045), muzzle: 0.03, muzzleThick: 0.03,
      ears: v(0.02, 0.13, 0.012), tail: v(0.03, 0.03, 0.03), tailDroop: 60, eyeSize: 0.012, foot: 'legs',
    }),
    colors: {
      coat: ['#8a7a60', '#7a6a54', '#968670', '#a89880'],
      back: ['#6e604c', '#7a6a56'],
      belly: ['#d8d0c0'],
      legs: ['#8a7a60', '#968670'],
      tail: ['#f0ece2'],
      muzzle: ['#9a8a70'],
      nose: ['#3a2a2a'],
      eye: ['#2a1a10'],
    },
    gait: { stride: 1.4, bounce: 0.12, hop: true },
    attack: { lean: -6, lunge: 0.1 },
    build: { tall: [0.9, 1.08], wide: [0.9, 1.1] },
    vary: 0.12,
  },
  boar: {
    ppm: 18,
    parts: [
      ...fourLegs(BOAR),
      { parent: 'head', shape: 'cone', at: v(boarHead[0] + 0.2, boarHead[1] - 0.05, 0.06), size: v(0.012, 0.07, 0.012), tilt: 25, roll: 15, color: 'tusk', surface: 'shell', mirror: true },
    ],
    colors: {
      coat: ['#4a3a2e', '#3e3028', '#5a4434'],
      back: ['#2e241e', '#3a2c22'],
      belly: ['#5a4a3c'],
      legs: ['#3a2e26'],
      hoof: ['#1a1614'],
      tail: ['#3a2e26'],
      muzzle: ['#6a5048'],
      nose: ['#8a6a60'],
      eye: ['#1a1010'],
      tusk: ['#e8e0c8', '#d8d0b0'],
    },
    gait: { stride: 1.5, bounce: 0.03, sway: 2 },
    attack: { lean: 14, lunge: 0.3 },
    build: { tall: [0.9, 1.05], wide: [0.92, 1.15] },
    vary: 0.12,
  },
};
