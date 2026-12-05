import type { HudTheme, UiLookDef } from '../types';

/**
 * Colours of the screen furniture (bars, panels, menus, map marks). The interface turns each into a
 * CSS colour variable (`--gold`, `--hp-top`…), so a new look is a change here only.
 */
export const HUD: HudTheme = {
  text: '#eadfc3',
  textSoft: '#cfc4a6',
  dim: '#a49c86',
  bright: '#fff2c0',
  gold: '#f4d77a',
  brass: '#c9a24a',
  brassFaint: '#c9a24a88',
  brassGlow: '#c9a24a55',
  brassLit: '#e7c45a',
  ink: '#0d101c',
  inkGlass: '#0d101ccc',
  inkSoft: '#0d101caa',
  inkKbd: '#0d101cb0',
  inkDeep: '#0d101cee',
  panel: '#121626ee',
  button: '#1c2440',
  buttonOn: '#2a3050',
  edge: '#3a3424',
  leather: '#2a1c10',
  rune: '#9fe8dc',
  aether: '#9fb8f0',
  warn: '#f0a090',
  warnEdge: '#8a3a2a',
  danger: '#b0563a',
  go: '#6a8a3a',
  place: '#9fd8ff',
  friend: '#8cf08c',
  hpTop: '#e0574a',
  hpBottom: '#9a2a22',
  stTop: '#cfd36a',
  stBottom: '#7c8a2a',
  mpTop: '#6aa0f0',
  mpBottom: '#2a4c9a',
  mapFound: '#f4d77a',
  mapUnknown: '#ffffff55',
  mapFoe: '#ff5050',
  mapFriend: '#80ff80',
};

/** Light lettering for dark pieces that may sit on a page (buttons, slots). */
const LIGHT: Partial<HudTheme> = { text: HUD.text, textSoft: HUD.textSoft, dim: HUD.dim, bright: HUD.bright, gold: HUD.gold, brass: HUD.brass, rune: HUD.rune, aether: HUD.aether, warn: HUD.warn, edge: HUD.edge };

/** Dark ink on parchment and vellum: headings rubricated red-brown, like an old hand-written book. */
const INK: Partial<HudTheme> = {
  text: '#2b1d10', textSoft: '#3d2a16', dim: '#6e5a3c', bright: '#1a0f06', gold: '#7a2a12', brass: '#5e3c16',
  rune: '#1e4f4a', aether: '#2a3c72', warn: '#8a1e10', place: '#22405c', friend: '#2a5a1e',
  ink: '#5a3a1418', inkGlass: '#5a3a1420', inkSoft: '#5a3a1420', inkDeep: '#5a3a1428', edge: '#7a5a34', brassFaint: '#5e3c1666',
};

/**
 * What the interface is made of. Materials are traits read by one painter (render/ui/materials.ts);
 * pieces say which material faces and rims each building block (render/ui/pieces.ts). A new look is a change here.
 */
export const UI_LOOK: UiLookDef = {
  materials: {
    iron: { base: [86, 84, 80], grain: 'brushed', rough: 0.35, rust: 0.55, wear: 0.5, rivets: true, sheen: 0.6 },
    brass: { base: [150, 112, 52], grain: 'brushed', rough: 0.25, rust: 0.15, wear: 0.4, sheen: 0.8 },
    leather: { base: [74, 46, 26], grain: 'hide', rough: 0.45, wear: 0.55, stitch: true, sheen: 0.25 },
    hide: { base: [40, 27, 17], grain: 'hide', rough: 0.4, wear: 0.4 },
    oak: { base: [92, 62, 36], grain: 'planks', rough: 0.4, wear: 0.45, sheen: 0.35 },
    oakLit: { base: [122, 84, 46], grain: 'planks', rough: 0.35, wear: 0.3, sheen: 0.45 },
    parchment: { base: [214, 192, 146], grain: 'fibre', rough: 0.22, wear: 0.3, tears: 0.06 },
    cloth: { base: [70, 26, 22], grain: 'weave', rough: 0.35, wear: 0.4, tears: 0.6, stitch: true },
    slate: { base: [38, 38, 42], grain: 'blocks', rough: 0.45, wear: 0.3 },
  },
  pieces: {
    panel: { face: 'leather', rim: 'iron', rimWidth: 8 },
    page: { face: 'parchment', rim: 'leather', rimWidth: 7, vars: INK },
    button: { face: 'oak', rim: 'brass', rimWidth: 3, vars: LIGHT },
    pressed: { face: 'oakLit', rim: 'brass', rimWidth: 3, sunk: true, vars: LIGHT },
    slot: { face: 'hide', sunk: true, vars: LIGHT },
    plate: { face: 'slate', rim: 'iron', rimWidth: 5, vars: LIGHT },
    field: { face: 'parchment', sunk: true, vars: INK },
    tag: { face: 'brass', sunk: false, vars: { gold: '#1a1006', text: '#1a1006' } },
  },
};
