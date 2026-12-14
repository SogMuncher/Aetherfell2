// What your first-person hand is made of: its lumps (fist from behind, hand round a grip), the light on it, and the colour and texture at each point of the arm
import type { Surface as Texture } from '../../types';
import type { ArmLook } from './viewArm';

/** A lump of the hand in its own units (u across the knuckles toward the thumb, v toward the wrist), `p` how square (2 round, 4 a rounded box). */
export interface Lump {
  u: number;
  v: number;
  ru: number;
  rv: number;
  p: number;
  id: number;
  tone: number;
  /** Turn of the lump, as its cosine and sine. */
  rc: number;
  rs: number;
  /** On the back of the hand: a worn piece that reaches over the hand covers it. */
  back: boolean;
  nail: boolean;
}

const lump = (u: number, v: number, ru: number, rv: number, p: number, id: number, tone: number, back = false, rot = 0, nail = false): Lump => ({ u, v, ru, rv, p, id, tone, rc: Math.cos(rot), rs: Math.sin(rot), back, nail });
export const ARM = 1;
export const BAR = 9;
const FINGERS = (v: number, rv: number, tone: number, wide: number): Lump[] => [0, 1, 2, 3].map((k) => lump(-0.66 + 0.44 * k, k === 0 ? v + 0.04 : v, (k === 0 ? 0.2 : 0.225) * wide, k === 0 ? rv * 0.9 : rv, 4, 3 + k, tone));
/** The back of a fist, knuckles up, wrist down: what a punch or a raised hand shows. */
export const BACK: Lump[] = [
  lump(0.9, -0.1, 0.26, 0.5, 2, 8, 1),
  lump(0.94, -0.52, 0.13, 0.1, 2, 8, 1.2, false, 0, true),
  lump(0, 0.88, 0.6, 0.4, 2, 2, 1, true),
  lump(0, 0.08, 0.88, 0.74, 4, 2, 1, true),
  ...FINGERS(-0.84, 0.2, 0.86, 1.06),
  ...[0, 1, 2, 3].map((k) => lump(-0.66 + 0.44 * k, -0.64, 0.23, 0.14, 2, 2, 1.1, true)),
];
/** A hand wrapped round a grip seen from beside it: four fingers across it, the thumb over the top one, the back of the hand behind. */
export const GRIP: Lump[] = [
  lump(-0.1, 0.84, 0.6, 0.32, 2, 2, 0.95, true),
  lump(-0.05, 0.42, 0.92, 0.46, 4, 2, 1, true),
  ...[0, 1, 2, 3].map((k) => lump(-0.72 + 0.48 * k, -0.16, k === 0 ? 0.2 : 0.235, k === 0 ? 0.56 : 0.62, 4, 3 + k, 1)),
  lump(0.74, -0.02, 0.21, 0.56, 2, 8, 1.1, false, 0.45),
  lump(0.9, -0.46, 0.11, 0.12, 2, 8, 1.25, false, 0.45, true),
];

export const LX = -0.45;
export const LY = -0.62;
export const LZ = 0.64;
export const AMB = 0.42;
export const DIF = 0.72;

/** How bright a texture is at a point: its weave, grain or shine on top of the light (`n·l`, `spec` its highlight). */
export function textured(tex: Texture, lambert: number, spec: number, along: number, across: number, x: number, y: number): number {
  const grain = (((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 8) & 255) / 255;
  if (tex === 'metal') return AMB * 0.7 + DIF * 0.6 * lambert + 0.9 * Math.max(0, (spec - 0.72) / 0.28) * Math.max(0, (spec - 0.72) / 0.28) + (grain - 0.5) * 0.05;
  if (tex === 'cloth') return (AMB + DIF * lambert) * (0.93 + 0.07 * grain) * (frac(along * 7 + across * 0.7) < 0.14 ? 0.78 : 1);
  if (tex === 'skin' || tex === 'scales') {
    const s2 = spec * spec;
    const s4 = s2 * s2;
    return (AMB + DIF * lambert) * (0.96 + 0.04 * grain) + 0.14 * s4 * s4 * s2;
  }
  return (AMB + DIF * lambert) * (0.95 + 0.05 * grain);
}
const frac = (v: number): number => v - Math.floor(v);

/** Colour (packed) and texture of the arm at `along` (0 wrist .. 1 elbow, more up the upper arm), `across` (-1..1 over its face). */
const mat: { c: number; tex: Texture } = { c: 0, tex: 'cloth' };
const is = (c: number, tex: Texture): { c: number; tex: Texture } => {
  mat.c = c;
  mat.tex = tex;
  return mat;
};
export function armAt(look: ArmLook, along: number, across: number, cuff: number): { c: number; tex: Texture } {
  const piece = look.piece;
  if (!piece) return along < cuff ? is(look.skin, 'skin') : is(look.sleeve, 'cloth');
  if (along <= 1) {
    // The piece's own parts in its shell's units (bands round it, plates and studs on its face), as on a body.
    const y = -1 + 2 * along;
    for (let i = piece.details.length - 1; i >= 0; i--) {
      const q = piece.details[i];
      if (!q?.at) continue;
      const sy = typeof q.size[1] === 'number' ? q.size[1] : (q.size[1][0] + q.size[1][1]) / 2;
      const sz = typeof q.size[2] === 'number' ? q.size[2] : (q.size[2][0] + q.size[2][1]) / 2;
      const dy = (y - q.at[1]) / Math.max(0.02, sy);
      const hit = q.shape === 'drum' ? Math.abs(dy) < 1 : q.at[0] > 0.5 && dy * dy + ((across - q.at[2]) / Math.max(0.05, sz)) ** 2 < 1;
      if (hit) return is(q.color.startsWith('#') ? 0xff141210 : piece.colour(q.color), q.color === 'trim' ? 'metal' : q.color === 'rune' ? 'glow' : piece.surface);
    }
  }
  return is(piece.colour('shell'), piece.surface);
}
