// Boat fittings as art: oars in the strokes of their pull, a tiller by how far it is over, sail lines, bucket, cleat, mending chest, small anchor
import type { ArtDef, ArtId, ArtPart } from '../types';

const COLORS = {
  wood: ['@plank'],
  dark: ['#3a2a1c'],
  pale: ['#b89468', '#a88458'],
  iron: ['#4a4e54'],
  rope: ['#9a8458', '#8a7448'],
  tar: ['#2c241e'],
  canvas: ['#c8bc9c'],
  brass: ['#b08838', '#c09a48'],
};
const RAD = Math.PI / 180;
const STROKES = 8;
const GAUGE = 9;
const prop = (parts: ArtPart[]): ArtDef => ({ ppm: 24, variants: 1, colors: COLORS, parts });

/** A round shaft from a to b, as a row of short staves (no turned part needed). */
function shaft(a: readonly [number, number, number], b: readonly [number, number, number], r: number, color: string, n: number): ArtPart[] {
  return Array.from({ length: n }, (_, i): ArtPart => {
    const k = (i + 0.5) / n;
    const at = (j: 0 | 1 | 2): number => a[j] + (b[j] - a[j]) * k;
    const half = (j: 0 | 1 | 2): number => Math.max(r, Math.abs(b[j] - a[j]) / n / 2 + 0.01);
    return { shape: 'box', at: [at(0), at(1), at(2)], size: [half(0), half(1), half(2)], color, surface: 'wood' };
  });
}

/** A pair of oars at one moment of the stroke (0..1): forward high over the water, then drawn back through it. */
function oars(t: number): ArtDef {
  const sweep = Math.cos(t * Math.PI * 2) * 32 * RAD;
  const dip = Math.sin(t * Math.PI * 2) > 0 ? 0 : 0.55;
  const parts: ArtPart[] = [];
  for (const s of [-1, 1]) {
    const lock: [number, number, number] = [0, 1.5, s * 1.35];
    const out = (d: number): [number, number, number] => [lock[0] + Math.sin(sweep) * d, lock[1] - d * (1.45 - dip) * 0.42, lock[2] + s * Math.cos(sweep) * d];
    parts.push(...shaft(out(-0.95), out(1.7), 0.03, 'pale', 14));
    parts.push(...shaft(out(1.7), out(2.4), 0.07, 'wood', 5));
    parts.push({ shape: 'box', at: [lock[0], lock[1] + 0.02, lock[2]], size: [0.05, 0.07, 0.03], color: 'iron', surface: 'metal' });
  }
  return prop(parts);
}

/** A tiller on its rudder post, swung `turn` degrees. */
function tiller(turn: number): ArtDef {
  const r = turn * RAD;
  const tip: [number, number, number] = [-0.55 + Math.cos(r) * 1.25, 0.95, Math.sin(r) * 1.25];
  return prop([
    { shape: 'drum', at: [-0.6, 0.5, 0], size: [0.07, 0.5, 0.07], color: 'dark', surface: 'wood' },
    { shape: 'box', at: [-0.6, 0.86, 0], size: [0.09, 0.04, 0.09], color: 'iron', surface: 'metal' },
    ...shaft([-0.55, 0.86, 0], tip, 0.035, 'pale', 10),
    { shape: 'ball', at: tip, size: [0.05, 0.05, 0.05], color: 'dark', surface: 'wood' },
  ]);
}

/** A cleat on a post with the sail's line made fast to it. */
const SHEETS = prop([
  { shape: 'box', at: [0, 0.4, 0], size: [0.08, 0.4, 0.08], color: 'wood', surface: 'wood' },
  { shape: 'box', at: [0, 0.72, 0], size: [0.04, 0.03, 0.22], color: 'dark', surface: 'wood' },
  ...[0.5, 0.56, 0.62].map((y): ArtPart => ({ shape: 'drum', at: [0, y, 0], size: [0.11, 0.025, 0.11], color: 'rope', surface: 'cloth' })),
  { shape: 'drum', at: [0.02, 0.95, 0.12], size: [0.014, 0.25, 0.014], color: 'rope', surface: 'cloth' },
  { shape: 'drum', at: [0.02, 0.95, -0.12], size: [0.014, 0.25, 0.014], color: 'rope', surface: 'cloth' },
]);

const BAILER = prop([
  { shape: 'cone', at: [0, 0.2, 0], size: [0.2, 0.24, 0.2], tilt: 180, color: 'wood', surface: 'wood' },
  { shape: 'drum', at: [0, 0.13, 0], size: [0.13, 0.13, 0.13], color: 'wood', surface: 'wood' },
  { shape: 'drum', at: [0, 0.08, 0], size: [0.14, 0.015, 0.14], color: 'iron', surface: 'metal' },
  { shape: 'drum', at: [0, 0.27, 0], size: [0.17, 0.015, 0.17], color: 'iron', surface: 'metal' },
  { shape: 'drum', at: [0, 0.31, 0], size: [0.13, 0.012, 0.13], color: 'tar', surface: 'smooth' },
  { shape: 'box', at: [0, 0.42, 0], size: [0.012, 0.012, 0.15], color: 'rope', surface: 'cloth' },
]);

const CLEAT = prop([
  { shape: 'box', at: [0, 0.05, 0], size: [0.14, 0.05, 0.12], color: 'dark', surface: 'wood' },
  { shape: 'box', at: [0, 0.18, 0], size: [0.04, 0.1, 0.05], color: 'iron', surface: 'metal' },
  { shape: 'box', at: [0, 0.29, 0], size: [0.035, 0.03, 0.2], color: 'iron', surface: 'metal' },
  { shape: 'drum', at: [0, 0.14, 0], size: [0.11, 0.03, 0.13], color: 'rope', surface: 'cloth' },
  { shape: 'drum', at: [0, 0.21, 0], size: [0.1, 0.03, 0.12], color: 'rope', surface: 'cloth' },
]);

/** An open chest of a boatwright's things: planks on end, a roll of canvas, a mallet, a pot of tar. */
const MEND_CHEST = prop([
  { shape: 'box', at: [0, 0.16, 0], size: [0.22, 0.16, 0.36], color: 'wood', surface: 'wood' },
  { shape: 'box', at: [0, 0.31, 0], size: [0.23, 0.02, 0.37], color: 'dark', surface: 'wood' },
  { shape: 'box', at: [-0.2, 0.46, 0], size: [0.02, 0.16, 0.36], color: 'wood', surface: 'wood' },
  { shape: 'box', at: [-0.05, 0.42, -0.2], size: [0.04, 0.16, 0.05], tilt: -12, color: 'pale', surface: 'wood' },
  { shape: 'box', at: [0.02, 0.4, -0.12], size: [0.04, 0.14, 0.05], tilt: -8, color: 'pale', surface: 'wood' },
  { shape: 'drum', at: [0, 0.37, 0.12], size: [0.07, 0.16, 0.07], roll: 90, color: 'canvas', surface: 'cloth' },
  { shape: 'drum', at: [0.12, 0.36, 0.28], size: [0.05, 0.05, 0.05], color: 'tar', surface: 'smooth' },
]);

/** A small four-clawed anchor. */
const BOAT_ANCHOR = prop([
  { shape: 'drum', at: [0, 0.56, 0], size: [0.05, 0.012, 0.05], tilt: 90, color: 'iron', surface: 'metal' },
  { shape: 'box', at: [0, 0.3, 0], size: [0.025, 0.25, 0.025], color: 'iron', surface: 'metal' },
  ...[0, 90, 180, 270].flatMap((a): ArtPart[] => {
    const [c, s] = [Math.cos(a * RAD), Math.sin(a * RAD)];
    return [...shaft([0, 0.06, 0], [c * 0.2, 0.1, s * 0.2], 0.022, 'iron', 3), ...shaft([c * 0.2, 0.1, s * 0.2], [c * 0.24, 0.24, s * 0.24], 0.022, 'iron', 2)];
  }),
]);

/** A mooring post: a tarred oak pile, a collar of iron and two turns of rope round it. */
const MOORING_POST: ArtDef = prop([
  { shape: 'drum', at: [0, 0.34, 0], size: [0.13, 0.34, 0.13], color: 'tar', surface: 'wood' },
  { shape: 'drum', at: [0, 0.7, 0], size: [0.15, 0.03, 0.15], color: 'dark', surface: 'wood' },
  { shape: 'drum', at: [0, 0.6, 0], size: [0.14, 0.025, 0.14], color: 'iron', surface: 'metal' },
  ...[0.38, 0.45].map((y): ArtPart => ({ shape: 'drum', at: [0, y, 0], size: [0.16, 0.03, 0.16], color: 'rope', surface: 'cloth' })),
]);

export const BOAT_PROPS: Record<ArtId, ArtDef> = { sheets: SHEETS, bailer: BAILER, anchorCleat: CLEAT, mendChest: MEND_CHEST, boatAnchor: BOAT_ANCHOR, mooringPost: MOORING_POST };
for (let i = 0; i < STROKES; i++) BOAT_PROPS[`oars${i}`] = oars(i / STROKES);
for (let i = 0; i < GAUGE; i++) BOAT_PROPS[`tiller${i}`] = tiller(((i / (GAUGE - 1)) * 2 - 1) * -40);
BOAT_PROPS.oars = BOAT_PROPS.oars0 as ArtDef;
BOAT_PROPS.tiller = BOAT_PROPS[`tiller${(GAUGE - 1) / 2}`] as ArtDef;
