// Things you make and haul: a storage crate carried in both hands, a handcart hitched behind you (merged into THINGS), and the cart's picture
import type { ArtDef, ArtId, ThingDef, ThingId } from '../types';

export const MADE_THINGS: Record<ThingId, ThingDef> = {
  /** Lifted full (F) and set down anywhere; what is inside stays inside. */
  storeCrate: {
    name: 'storage crate',
    body: { radius: 0.4, height: 0.8, mass: 26, solid: true },
    material: 'wood',
    health: { hp: 30, armor: 0 },
    carry: true,
    store: { slots: 16 },
    sprite: 'crate',
  },
  /** Hitched behind you (F) it rolls after you; mud, sand and snow drag, stairs and walls stop it. */
  handcart: {
    name: 'handcart',
    body: { radius: 0.55, height: 0.9, mass: 70, solid: true },
    material: 'wood',
    health: { hp: 60, armor: 0 },
    store: { slots: 40 },
    hitch: { gap: 1.7, drag: 0.004, loose: 5 },
    sprite: 'handcart',
  },
};

export const MADE_ART: Record<ArtId, ArtDef> = {
  handcart: {
    ppm: 20,
    variants: 2,
    vary: 0.05,
    colors: { wood: ['@plank'], slat: ['@plank'], iron: ['#3a3a40', '#4a4440'] },
    parts: [
      { shape: 'box', at: [0, 0.45, 0], size: [0.55, 0.05, 0.35], color: 'wood', surface: 'wood' },
      { shape: 'box', at: [0, 0.6, 0.33], size: [0.55, 0.12, 0.025], color: 'slat', surface: 'wood', mirror: true },
      { shape: 'box', at: [0.53, 0.6, 0], size: [0.025, 0.12, 0.33], color: 'slat', surface: 'wood' },
      { shape: 'box', at: [-0.53, 0.6, 0], size: [0.025, 0.12, 0.33], color: 'slat', surface: 'wood' },
      { shape: 'drum', at: [0, 0.3, 0.41], size: [0.3, 0.03, 0.3], roll: 90, color: 'wood', surface: 'wood', mirror: true },
      { shape: 'drum', at: [0, 0.3, 0.43], size: [0.31, 0.015, 0.31], roll: 90, color: 'iron', surface: 'metal', mirror: true },
      { shape: 'ball', at: [0, 0.3, 0.46], size: [0.05, 0.05, 0.05], color: 'iron', surface: 'metal', mirror: true },
      { shape: 'box', at: [0.85, 0.5, 0.24], size: [0.35, 0.025, 0.025], color: 'wood', surface: 'wood', mirror: true },
      { shape: 'box', at: [-0.48, 0.22, 0.26], size: [0.025, 0.2, 0.025], color: 'wood', surface: 'wood', mirror: true },
    ],
  },
};
