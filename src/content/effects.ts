import type { BurstDef } from '../types';

/**
 * Bursts of motes for things that happen in the world (not spells: those have their own look in
 * content/spellcraft.ts). Colours are 0xRRGGBB; `colourTo` makes each mote a random mix between
 * the two. Counts and speeds are the base: harder blows scale them up in the drawing code.
 * Continuous ones (fire, torches, rain) are read every frame.
 */
export const EFFECTS: Record<string, BurstDef> = {
  // Blows
  parry: { kind: 'spark', count: 14, speed: 5, colour: 0xffe68c, glow: true, life: 0.35, size: 0.06 },
  block: { kind: 'spark', count: 7, speed: 3, colour: 0xffc878, glow: true, life: 0.3, size: 0.06 },
  blood: { kind: 'blood', count: 8, speed: 2.5, colour: 0x9a1616, colourTo: 0x5c0c0c, life: 0.6, size: 0.08 },
  hitDust: { kind: 'dust', count: 8, speed: 2, colour: 0x967850, colourTo: 0xb8a482, life: 0.6, size: 0.1 },
  strikeSpark: { kind: 'spark', count: 8, speed: 3.5, colour: 0xffdc8c, glow: true, life: 0.35, size: 0.05 },
  strikeDust: { kind: 'dust', count: 5, speed: 2, colour: 0x96948c, colourTo: 0xbab8b0, life: 0.5, size: 0.07 },
  recoil: { kind: 'spark', count: 6, speed: 4.5, colour: 0xfff5c8, glow: true, life: 0.25, size: 0.05 },
  chargeGleam: { kind: 'spark', count: 5, speed: 1.2, colour: 0xfff0be, glow: true, life: 0.3, size: 0.04 },
  // Things breaking and falling
  impact: { kind: 'dust', count: 4, speed: 2, colour: 0x8c785a, colourTo: 0xab9878, life: 0.6, size: 0.1 },
  death: { kind: 'dust', count: 16, speed: 2, colour: 0x786450, colourTo: 0x9c8c74, life: 1, size: 0.12 },
  splash: { kind: 'water', count: 10, speed: 3, colour: 0xaac8f0, colourTo: 0xf4faff, life: 0.9, size: 0.07 },
  // Drinking and eating: keyed by the item's category, tinted toward the item's own colour
  potion: { kind: 'magic', count: 16, speed: 0.6, colour: 0xf0f8ff, glow: true, life: 1.1, size: 0.07 },
  food: { kind: 'crumb', count: 7, speed: 1.2, colour: 0xd8c8a0, life: 0.7, size: 0.05 },
  // Fire, frost and water on tiles
  ignite: { kind: 'flame', count: 4, speed: 1.5, colour: 0xffa03c, glow: true, life: 0.5, size: 0.2 },
  douse: { kind: 'smoke', count: 6, speed: 0.8, colour: 0xc8c8c8, life: 2, size: 0.4 },
  frostCreep: { kind: 'frost', count: 4, speed: 1.5, colour: 0xd2f0ff, glow: true, life: 0.8, size: 0.08 },
  trapFire: { kind: 'flame', count: 70, speed: 5, colour: 0xff7828, colourTo: 0xffc828, glow: true, life: 0.7, size: 0.3 },
  // Continuous: one mote each time
  tileFlame: { kind: 'flame', count: 1, speed: 0, colour: 0xff7828, colourTo: 0xffd228, glow: true, life: 0.7, size: 0.18 },
  tileSmoke: { kind: 'smoke', count: 1, speed: 0, colour: 0x464240, life: 4, size: 0.5 },
  propWake: { kind: 'magic', count: 1, speed: 0, colour: 0x5fdccd, colourTo: 0xd2fff6, glow: true, life: 3.5, size: 0.4 },
  // Making: a puff of what is worked at each stroke (tinted to its stuff's debris), a glint as the thing is done (tinted toward what was made)
  workDust: { kind: 'dust', count: 3, speed: 0.9, colour: 0x9a8a70, life: 0.45, size: 0.05 },
  crafted: { kind: 'magic', count: 14, speed: 0.8, colour: 0xffe6a8, colourTo: 0xfff8e8, glow: true, life: 0.9, size: 0.05 },
  kitGhost: { kind: 'magic', count: 1, speed: 0, colour: 0xc8dcff, colourTo: 0xf0f6ff, glow: true, life: 0.4, size: 0.12 },
  // A held building piece's ghost, laid again many times a second so it follows the view: pale where it can go, red where it cannot
  pieceGhost: { kind: 'magic', count: 1, speed: 0, colour: 0xc8dcff, colourTo: 0xf0f6ff, glow: true, life: 0.14, size: 0.09 },
  pieceGhostBad: { kind: 'magic', count: 1, speed: 0, colour: 0xff7a64, colourTo: 0xffb4a0, glow: true, life: 0.14, size: 0.09 },
  glideTrail: { kind: 'magic', count: 1, speed: 0, colour: 0x3cf0ff, colourTo: 0xc8ffff, glow: true, life: 1.6, size: 0.24 },
  torchFlame: { kind: 'flame', count: 1, speed: 0, colour: 0xff9632, colourTo: 0xffdc32, glow: true, life: 0.35, size: 0.14 },
  burningBody: { kind: 'flame', count: 1, speed: 0, colour: 0xff8c28, glow: true, life: 0.5, size: 0.22 },
  wetDrip: { kind: 'water', count: 1, speed: 0, colour: 0x9ec4ee, life: 0.45, size: 0.05 },
  frozenGlint: { kind: 'frost', count: 1, speed: 0, colour: 0xf0faff, glow: true, life: 0.5, size: 0.09 },
  chilledBody: { kind: 'frost', count: 1, speed: 0, colour: 0xd2f0ff, glow: true, life: 0.6, size: 0.06 },
  ember: { kind: 'spark', count: 1, speed: 0, colour: 0xffbe5a, glow: true, life: 0.15, size: 0.07 },
  rainSplash: { kind: 'water', count: 1, speed: 0, colour: 0xbed2f0, life: 0.18, size: 0.05 },
};
