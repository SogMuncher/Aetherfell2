// Finds and pickings as art pieces, each its own shape: feather, tusk, pearl, tooth, herbs, berries, mushroom caps; and the little house a building kit is drawn as
import type { ArtDef, ArtId, ArtPart } from '../types';

/** Read like itemGoodsArt.ts: `fill` the item's tint, `glow` its look.glow (a flower's colour), `seam`/`trim` darker and lighter fill; the side axis (+) faces the viewer. */
const WILD = { fill: ['@clay'], shell: ['@stone'], seam: ['#3a2a1c'], trim: ['#e8e0c8'], stem: ['#5a7a38'], leaf: ['#4e7a3a'], twine: ['#8a6a44'], glow: ['@aether'], shine: ['#ffffff'] };
const wild = (parts: ArtPart[], tilt = 0, metres = 0.2): ArtDef => ({ metres, colors: WILD, features: { glow: 0, chimney: 0 }, tilt, variants: 1, views: 1, parts });
const P = (shape: ArtPart['shape'], color: string, at: [number, number, number], size: [number, number, number], o: Partial<ArtPart> = {}): ArtPart => ({ shape, color, at, size, ...o });

/** A curved, tapering thing: beads along an arc from a thick root to a point. */
const curve = (n: number, from: number, step: number, r: number, thick: number, color: string): ArtPart[] =>
  Array.from({ length: n }, (_, i): ArtPart => {
    const a = ((from + i * step) * Math.PI) / 180;
    const w = thick * (1 - i / (n + 0.3));
    return P('ball', color, [Math.cos(a) * r, 0.4 + Math.sin(a) * r, 0], [w + 0.012, w + 0.012, w + 0.012], { surface: 'smooth', shade: i * 0.015 });
  });

export const ITEM_WILD_ART: Record<ArtId, ArtDef> = {
  'item.feather': wild([
    P('drum', 'trim', [0, 0.38, 0], [0.012, 0.38, 0.012]),
    ...[0.24, 0.32, 0.4, 0.48, 0.56, 0.64, 0.71].flatMap((y, i): ArtPart[] => {
      const w = [0.07, 0.1, 0.115, 0.115, 0.1, 0.075, 0.045][i] ?? 0.08;
      return [P('ball', 'fill', [w * 0.62, y, 0.005], [w, 0.045, 0.012], { tilt: 38, shade: i % 2 ? 0.1 : 0 }), P('ball', 'fill', [-w * 0.5, y, 0.005], [w * 0.8, 0.045, 0.012], { tilt: -38, shade: i % 2 ? -0.06 : -0.14 })];
    }),
  ], 32, 0.28),
  'item.tusk': wild([...curve(13, -120, 11, 0.32, 0.1, 'fill'), P('drum', 'seam', [Math.cos(-2.15) * 0.32, 0.4 + Math.sin(-2.15) * 0.32, 0], [0.075, 0.02, 0.075], { tilt: 60 })], 0, 0.22),
  'item.tooth': wild([
    P('cone', 'fill', [0, 0.3, 0], [0.13, 0.58, 0.1], { surface: 'smooth', tilt: 8 }),
    P('drum', 'fill', [-0.012, 0.25, 0], [0.13, 0.05, 0.1], { surface: 'smooth', tilt: 8, shade: 0.12 }),
    P('drum', 'seam', [-0.02, 0.18, 0], [0.105, 0.035, 0.09], { surface: 'stone', tilt: 8 }),
    P('box', 'trim', [-0.03, 0.5, 0.1], [0.012, 0.14, 0.01], { tilt: 8 }),
  ], 158, 0.3),
  'item.pearl': wild([
    P('ball', 'fill', [0, 0.3, 0], [0.24, 0.24, 0.24], { surface: 'smooth' }),
    P('ball', 'trim', [-0.06, 0.38, 0.17], [0.09, 0.07, 0.05], { surface: 'smooth' }),
    P('ball', 'shine', [-0.08, 0.41, 0.21], [0.03, 0.025, 0.02], { surface: 'glow' }),
  ], 0, 0.12),
  // Stems tied in a bunch, heads of its own colour.
  'item.herb': wild([
    ...[-30, -18, -7, 5, 16, 28].flatMap((t, i): ArtPart[] => {
      const a = (t * Math.PI) / 180;
      const l = i % 2 ? 0.5 : 0.42;
      const at = (d: number): [number, number, number] => [Math.sin(a) * d, 0.2 + Math.cos(a) * d, (i % 3) * 0.02];
      return [P('drum', 'fill', at(l * 0.5), [0.014, l * 0.5, 0.014], { tilt: t }), P('ball', 'fill', at(l * 0.55), [0.08, 0.035, 0.015], { tilt: t + (i % 2 ? 50 : -50), shade: 0.1 }), P('ball', 'glow', at(l), [0.055, 0.045, 0.045]), P('ball', 'trim', [at(l)[0], at(l)[1], 0.06], [0.018, 0.016, 0.016])];
    }),
    P('drum', 'twine', [0, 0.23, 0.01], [0.05, 0.025, 0.045]),
    P('cone', 'fill', [0, 0.02, 0], [0.05, 0.2, 0.03]),
  ], 0, 0.26),
  'item.berries': wild([
    P('drum', 'twine', [0.02, 0.56, 0], [0.012, 0.12, 0.012], { tilt: 14 }),
    P('ball', 'leaf', [0.14, 0.58, 0], [0.13, 0.05, 0.015], { tilt: 22 }),
    P('ball', 'leaf', [-0.12, 0.56, 0], [0.11, 0.045, 0.015], { tilt: -24, shade: 0.12 }),
    ...([[-0.13, 0.4, 0], [0.02, 0.44, -0.02], [0.15, 0.39, 0], [-0.06, 0.29, 0.06], [0.09, 0.28, 0.06], [0.01, 0.17, 0.02]] as const).flatMap(([x, y, z], i): ArtPart[] => [P('ball', 'fill', [x, y, z], [0.085, 0.085, 0.085], { surface: 'smooth', shade: (i % 3) * 0.08 }), P('ball', 'shine', [x - 0.03, y + 0.035, z + 0.07], [0.016, 0.014, 0.012])]),
  ], 0, 0.14),
  'item.caps': wild([
    P('drum', 'trim', [-0.1, 0.22, 0], [0.05, 0.14, 0.05], { tilt: -8 }),
    P('ball', 'fill', [-0.12, 0.4, 0], [0.19, 0.11, 0.17]),
    P('drum', 'seam', [-0.12, 0.35, 0.01], [0.16, 0.012, 0.15]),
    P('drum', 'trim', [0.14, 0.16, 0.05], [0.04, 0.1, 0.04], { tilt: 14 }),
    P('ball', 'fill', [0.17, 0.29, 0.05], [0.13, 0.08, 0.12], { shade: 0.1 }),
    P('drum', 'seam', [0.17, 0.255, 0.06], [0.11, 0.01, 0.1]),
  ], 0, 0.14),
  // A round of bread, scored across the top; a haunch keeps its bone.
  'item.loaf': wild([
    P('ball', 'fill', [0, 0.24, 0], [0.34, 0.2, 0.28], { surface: 'smooth' }),
    P('ball', 'seam', [0, 0.13, 0], [0.33, 0.09, 0.27], { shade: 0.1 }),
    ...[-0.15, 0, 0.15].map((x): ArtPart => P('ball', 'trim', [x, 0.37 - Math.abs(x) * 0.25, 0.16], [0.028, 0.075, 0.09], { tilt: 28 })),
  ], 0, 0.28),
  // A model of what the kit raises, on its roll of poles.
  'item.house': wild([
    P('drum', 'twine', [0, 0.06, 0.12], [0.03, 0.44, 0.03], { tilt: 90, surface: 'wood' }),
    P('drum', 'twine', [0, 0.06, -0.1], [0.03, 0.44, 0.03], { tilt: 90, surface: 'wood', shade: 0.15 }),
    P('box', 'fill', [0, 0.26, 0], [0.3, 0.17, 0.2], { surface: 'wood' }),
    P('box', 'seam', [0.03, 0.2, 0.2], [0.06, 0.11, 0.01]),
    P('box', 'glow', [-0.17, 0.27, 0.2], [0.045, 0.045, 0.01]),
    P('box', 'glow', [0.2, 0.27, 0.2], [0.045, 0.045, 0.01]),
    P('box', 'shell', [0, 0.52, 0.11], [0.36, 0.17, 0.025], { surface: 'thatch', roll: -48 }),
    P('box', 'shell', [0, 0.52, -0.11], [0.36, 0.17, 0.025], { surface: 'thatch', roll: 48, shade: 0.2 }),
    P('box', 'trim', [0.2, 0.66, -0.02], [0.05, 0.13, 0.05], { surface: 'stone', feature: 'chimney' }),
  ], 0, 0.8),
};
