// Weapon pictures as art pieces: grips, guards, blades, pommels, hafts and heads, with the made variants gear makes swap in
import type { ArtDef, ArtId, ArtPart } from '../types';

/**
 * Pieces of weapon pictures, built by the one sprite assembler like creatures and trees. A gear form
 * lists its pieces (content/gear.ts `parts`); a make can swap one for a variant ('item.guard.cross')
 * or switch on a feature (fuller, shod, knob). The item picture is the pieces together, in the colours
 * of the item's material and quality, stretched by its numbers and make. Colour slots: metal (the
 * material), dark (the metal in shadow), fittings (bronze, gold when fine), grip, haft, gem, rune.
 *
 * Weapons stand upright from the butt (up 0) to the tip (up 1) and lie corner to corner in their
 * picture (`tilt`); their cutting edge is on the back side (-forward), which ends up on the LEFT,
 * upper side of the picture, so in the hand it faces the foe. Positive part tilt leans a part's top forward.
 */

const WEAPON = { metal: ['@iron'], dark: ['#50545c'], fittings: ['@brass'], grip: ['@leather'], haft: ['@haft'], gem: ['#5ac8e6'], rune: ['@aether'] };
const EDGE = '#eef2f6';
const WRAP = '#2a1e14';

function weapon(parts: ArtPart[]): ArtDef {
  return { colors: WEAPON, features: { gem: 0, rune: 0, fuller: 0, shod: 0, knob: 0 }, tilt: 45, variants: 1, views: 1, parts };
}

const rune = (at: [number, number, number], size: [number, number, number]): ArtPart => ({ shape: 'box', at, size, color: 'rune', surface: 'glow', feature: 'rune' });
const gem = (y: number, z: number): ArtPart => ({ shape: 'ball', at: [0, y, z], size: [0.03, 0.03, 0.03], color: 'gem', surface: 'glow', feature: 'gem' });
const socket = (y: number, r = 0.075): ArtPart => ({ shape: 'drum', at: [0, y, 0], size: [r, r, r], color: 'fittings', surface: 'metal' });

/** A haft: wood with a leather wrap where the hands go; a staff may be shod in metal or end in a knob. */
const HAFT: ArtPart[] = [
  { shape: 'drum', at: [0, 0.46, 0], size: [0.036, 0.46, 0.036], color: 'haft', surface: 'wood' },
  { shape: 'drum', at: [0, 0.12, 0], size: [0.042, 0.09, 0.042], color: 'grip', surface: 'cloth' },
  { shape: 'box', at: [0, 0.08, 0], size: [0.044, 0.006, 0.044], color: WRAP },
  { shape: 'box', at: [0, 0.16, 0], size: [0.044, 0.006, 0.044], color: WRAP },
  { shape: 'drum', at: [0, 0.89, 0], size: [0.044, 0.04, 0.044], color: 'metal', surface: 'metal', feature: 'shod' },
  { shape: 'drum', at: [0, 0.03, 0], size: [0.044, 0.04, 0.044], color: 'metal', surface: 'metal', feature: 'shod' },
  { shape: 'ball', at: [0, 0.94, 0], size: [0.075, 0.085, 0.075], color: 'haft', surface: 'wood', feature: 'knob' },
];

export const ITEM_WEAPON_ART: Record<ArtId, ArtDef> = {
  'item.grip': weapon([
    { shape: 'drum', at: [0, 0.1, 0], size: [0.042, 0.1, 0.042], color: 'grip', surface: 'cloth' },
    { shape: 'box', at: [0, 0.05, 0], size: [0.044, 0.007, 0.044], color: WRAP },
    { shape: 'box', at: [0, 0.1, 0], size: [0.044, 0.007, 0.044], color: WRAP },
    { shape: 'box', at: [0, 0.15, 0], size: [0.044, 0.007, 0.044], color: WRAP },
  ]),
  'item.guard': weapon([{ shape: 'box', at: [0, 0.215, 0], size: [0.17, 0.03, 0.045], color: 'fittings', surface: 'metal' }]),
  'item.guard.cross': weapon([
    { shape: 'box', at: [0, 0.215, 0], size: [0.24, 0.02, 0.035], color: 'fittings', surface: 'metal' },
    { shape: 'box', at: [-0.235, 0.19, 0], size: [0.02, 0.04, 0.035], color: 'fittings', surface: 'metal' },
    { shape: 'box', at: [0.235, 0.19, 0], size: [0.02, 0.04, 0.035], color: 'fittings', surface: 'metal' },
    { shape: 'ball', at: [0, 0.215, 0], size: [0.045, 0.04, 0.05], color: 'fittings', surface: 'metal' },
  ]),
  'item.guard.swept': weapon([
    { shape: 'box', at: [0, 0.215, 0], size: [0.15, 0.026, 0.04], color: 'fittings', surface: 'metal' },
    { shape: 'box', at: [-0.17, 0.265, 0], size: [0.022, 0.065, 0.035], color: 'fittings', surface: 'metal', tilt: 28 },
    { shape: 'box', at: [0.17, 0.265, 0], size: [0.022, 0.065, 0.035], color: 'fittings', surface: 'metal', tilt: -28 },
  ]),
  'item.guard.disc': weapon([
    { shape: 'ball', at: [0, 0.215, 0], size: [0.115, 0.04, 0.115], color: 'fittings', surface: 'metal' },
    { shape: 'box', at: [0, 0.215, 0], size: [0.12, 0.008, 0.12], color: 'dark', surface: 'metal' },
  ]),
  'item.blade': weapon([
    { shape: 'box', at: [0, 0.58, 0], size: [0.098, 0.35, 0.019], color: 'metal', surface: 'metal' },
    { shape: 'cone', at: [0, 0.93, 0], size: [0.098, 0.12, 0.019], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [-0.091, 0.58, 0], size: [0.016, 0.35, 0.022], color: EDGE, surface: 'metal' },
    { shape: 'box', at: [0.016, 0.55, 0], size: [0.014, 0.3, 0.024], color: 'dark', surface: 'metal', feature: 'fuller' },
    rune([0.016, 0.55, 0], [0.018, 0.28, 0.026]),
  ]),
  'item.blade.leaf': weapon([
    { shape: 'ball', at: [-0.014, 0.62, 0], size: [0.1, 0.43, 0.018], color: EDGE, surface: 'metal' },
    { shape: 'ball', at: [0.006, 0.62, 0], size: [0.1, 0.42, 0.02], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [0.01, 0.56, 0], size: [0.012, 0.26, 0.024], color: 'dark', surface: 'metal', feature: 'fuller' },
    rune([0.01, 0.56, 0], [0.016, 0.24, 0.026]),
  ]),
  'item.blade.cleaver': weapon([
    { shape: 'box', at: [0, 0.47, 0], size: [0.09, 0.24, 0.019], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [-0.035, 0.81, 0], size: [0.125, 0.12, 0.019], color: 'metal', surface: 'metal' },
    { shape: 'cone', at: [-0.035, 0.93, 0], size: [0.125, 0.08, 0.019], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [-0.095, 0.47, 0], size: [0.014, 0.24, 0.022], color: EDGE, surface: 'metal' },
    { shape: 'box', at: [-0.155, 0.83, 0], size: [0.016, 0.12, 0.022], color: EDGE, surface: 'metal' },
    { shape: 'box', at: [0.08, 0.62, 0], size: [0.01, 0.38, 0.021], color: 'dark', surface: 'metal' },
    { shape: 'box', at: [0.01, 0.55, 0], size: [0.014, 0.25, 0.024], color: 'dark', surface: 'metal', feature: 'fuller' },
    rune([0.01, 0.55, 0], [0.018, 0.22, 0.026]),
  ]),
  'item.pommel': weapon([{ shape: 'ball', at: [0, -0.02, 0], size: [0.065, 0.055, 0.065], color: 'fittings', surface: 'metal' }, gem(-0.02, 0.045)]),
  'item.pommel.disc': weapon([
    { shape: 'ball', at: [0, -0.035, 0], size: [0.075, 0.075, 0.03], color: 'fittings', surface: 'metal' },
    { shape: 'ball', at: [0, -0.035, 0.012], size: [0.045, 0.045, 0.025], color: 'dark', surface: 'metal' },
    gem(-0.035, 0.035),
  ]),
  'item.pommel.fishtail': weapon([
    { shape: 'ball', at: [0, -0.005, 0], size: [0.035, 0.03, 0.035], color: 'fittings', surface: 'metal' },
    { shape: 'box', at: [-0.035, -0.05, 0], size: [0.022, 0.05, 0.03], color: 'fittings', surface: 'metal', tilt: 32 },
    { shape: 'box', at: [0.035, -0.05, 0], size: [0.022, 0.05, 0.03], color: 'fittings', surface: 'metal', tilt: -32 },
    gem(-0.01, 0.035),
  ]),
  'item.pommel.spike': weapon([
    { shape: 'ball', at: [0, -0.005, 0], size: [0.045, 0.035, 0.045], color: 'fittings', surface: 'metal' },
    { shape: 'cone', at: [0, -0.02, 0], size: [0.038, 0.11, 0.038], color: 'metal', surface: 'metal', tilt: 180 },
    gem(-0.005, 0.045),
  ]),
  'item.haft': weapon(HAFT),
  'item.axeBit': weapon([
    { shape: 'box', at: [-0.165, 0.84, 0], size: [0.165, 0.12, 0.024], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [-0.33, 0.84, 0], size: [0.045, 0.24, 0.027], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [-0.375, 0.84, 0], size: [0.018, 0.24, 0.03], color: EDGE, surface: 'metal' },
    { shape: 'box', at: [-0.12, 0.84, 0.02], size: [0.1, 0.012, 0.008], color: 'dark', surface: 'metal' },
    { shape: 'box', at: [0.068, 0.84, 0], size: [0.06, 0.075, 0.06], color: 'metal', surface: 'metal' },
    rune([-0.195, 0.84, 0.027], [0.09, 0.024, 0.006]),
  ]),
  'item.axeBit.bearded': weapon([
    { shape: 'box', at: [-0.15, 0.89, 0], size: [0.15, 0.07, 0.024], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [-0.3, 0.76, 0], size: [0.045, 0.22, 0.027], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [-0.22, 0.64, 0], size: [0.05, 0.07, 0.024], color: 'metal', surface: 'metal', tilt: -30 },
    { shape: 'box', at: [-0.345, 0.76, 0], size: [0.018, 0.22, 0.03], color: EDGE, surface: 'metal' },
    { shape: 'box', at: [0.068, 0.87, 0], size: [0.06, 0.075, 0.06], color: 'metal', surface: 'metal' },
    rune([-0.17, 0.89, 0.027], [0.08, 0.02, 0.006]),
  ]),
  'item.axeBit.spiked': weapon([
    { shape: 'box', at: [-0.165, 0.84, 0], size: [0.165, 0.12, 0.024], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [-0.33, 0.84, 0], size: [0.045, 0.24, 0.027], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [-0.375, 0.84, 0], size: [0.018, 0.24, 0.03], color: EDGE, surface: 'metal' },
    { shape: 'box', at: [0.068, 0.84, 0], size: [0.06, 0.075, 0.06], color: 'metal', surface: 'metal' },
    { shape: 'cone', at: [0.12, 0.84, 0], size: [0.045, 0.17, 0.026], color: 'metal', surface: 'metal', tilt: 90 },
    rune([-0.195, 0.84, 0.027], [0.09, 0.024, 0.006]),
  ]),
  'item.axeBit.crescent': weapon([
    { shape: 'box', at: [-0.15, 0.84, 0], size: [0.15, 0.08, 0.024], color: 'metal', surface: 'metal' },
    { shape: 'ball', at: [-0.355, 0.84, 0], size: [0.065, 0.32, 0.025], color: EDGE, surface: 'metal' },
    { shape: 'ball', at: [-0.33, 0.84, 0], size: [0.065, 0.31, 0.027], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [0.068, 0.84, 0], size: [0.06, 0.075, 0.06], color: 'metal', surface: 'metal' },
    rune([-0.18, 0.84, 0.027], [0.08, 0.022, 0.006]),
  ]),
  'item.hammerHead': weapon([
    { shape: 'box', at: [0, 0.88, 0], size: [0.255, 0.128, 0.12], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [-0.262, 0.88, 0], size: [0.022, 0.143, 0.135], color: EDGE, surface: 'metal' },
    { shape: 'box', at: [0.12, 0.88, 0.122], size: [0.012, 0.128, 0.004], color: 'dark', surface: 'metal' },
    socket(0.78),
    rune([0, 0.88, 0.12], [0.135, 0.024, 0.006]),
  ]),
  'item.hammerHead.beaked': weapon([
    { shape: 'box', at: [-0.04, 0.88, 0], size: [0.17, 0.11, 0.11], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [-0.22, 0.88, 0], size: [0.022, 0.125, 0.125], color: EDGE, surface: 'metal' },
    { shape: 'cone', at: [0.12, 0.88, 0], size: [0.075, 0.26, 0.06], color: 'metal', surface: 'metal', tilt: 100 },
    socket(0.78),
    rune([-0.04, 0.88, 0.11], [0.11, 0.022, 0.006]),
  ]),
  'item.hammerHead.maul': weapon([
    { shape: 'ball', at: [0, 0.88, 0], size: [0.23, 0.17, 0.17], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [-0.13, 0.88, 0], size: [0.022, 0.165, 0.165], color: 'fittings', surface: 'metal' },
    { shape: 'box', at: [0.13, 0.88, 0], size: [0.022, 0.165, 0.165], color: 'fittings', surface: 'metal' },
    socket(0.74),
    rune([0, 0.88, 0.17], [0.09, 0.024, 0.006]),
  ]),
  'item.clubHead': weapon([
    { shape: 'ball', at: [0, 0.82, 0], size: [0.15, 0.27, 0.15], color: 'haft', surface: 'wood' },
    { shape: 'ball', at: [-0.15, 0.86, 0], size: [0.038, 0.038, 0.038], color: 'metal', surface: 'metal' },
    { shape: 'ball', at: [0.15, 0.78, 0], size: [0.038, 0.038, 0.038], color: 'metal', surface: 'metal' },
    { shape: 'ball', at: [0, 0.9, 0.15], size: [0.038, 0.038, 0.038], color: 'metal', surface: 'metal' },
  ]),
  'item.spearHead': weapon([
    { shape: 'cone', at: [0, 0.86, 0], size: [0.128, 0.42, 0.027], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [0, 1.0, 0.026], size: [0.01, 0.13, 0.004], color: 'dark', surface: 'metal' },
    socket(0.84),
    rune([0, 0.95, 0.027], [0.018, 0.12, 0.006]),
  ]),
  'item.spearHead.leaf': weapon([
    { shape: 'ball', at: [0, 1.03, 0], size: [0.085, 0.22, 0.025], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [0, 1.03, 0.024], size: [0.01, 0.17, 0.004], color: 'dark', surface: 'metal' },
    socket(0.84, 0.055),
    rune([0, 1.02, 0.027], [0.016, 0.1, 0.006]),
  ]),
  'item.spearHead.winged': weapon([
    { shape: 'cone', at: [0, 0.86, 0], size: [0.11, 0.4, 0.027], color: 'metal', surface: 'metal' },
    { shape: 'box', at: [0, 0.8, 0], size: [0.15, 0.022, 0.025], color: 'metal', surface: 'metal' },
    { shape: 'ball', at: [-0.15, 0.81, 0], size: [0.025, 0.035, 0.025], color: 'metal', surface: 'metal' },
    { shape: 'ball', at: [0.15, 0.81, 0], size: [0.025, 0.035, 0.025], color: 'metal', surface: 'metal' },
    socket(0.84),
    rune([0, 0.95, 0.027], [0.018, 0.12, 0.006]),
  ]),
  'item.spearHead.awl': weapon([
    { shape: 'cone', at: [0, 0.86, 0], size: [0.045, 0.5, 0.035], color: 'metal', surface: 'metal' },
    socket(0.84, 0.065),
    { shape: 'drum', at: [0, 0.79, 0], size: [0.05, 0.02, 0.05], color: 'dark', surface: 'metal' },
    rune([0, 0.98, 0.03], [0.012, 0.14, 0.006]),
  ]),
};
