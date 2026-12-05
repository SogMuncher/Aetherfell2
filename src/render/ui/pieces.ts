// The modular pieces every window and HUD part is built from (panel, page, button, slot, plate, field, tag), as CSS from content/hud.ts.
import type { HudTheme, UiLookDef, UiPieceDef, UiPieceId } from '../../types';
import { TILE, faceUrl, rimUrl } from './materials';

/** Where each piece appears: a class any window can put on an element, or a plain element that always gets it. */
const SELECTOR: Readonly<Record<UiPieceId, string>> = {
  panel: '.panel',
  page: '.page',
  button: 'button',
  pressed: 'button.on, button:active:not([disabled])',
  slot: '.slot',
  plate: '.plate',
  field: 'input, select, textarea',
  tag: 'kbd',
};

/** `hpTop` → `--hp-top`. */
export function cssVar(k: string): string {
  return `--${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}`;
}

/** The HUD colours (content/hud.ts) as CSS variables on #ui. */
export function themeCss(theme: HudTheme): string {
  return `#ui { ${Object.entries(theme).map(([k, v]) => `${cssVar(k)}: ${v};`).join(' ')} }\n`;
}

function pieceCss(look: UiLookDef, id: UiPieceId, p: UiPieceDef, face: (m: string) => string, rim: (m: string, b: number) => string): string {
  const mat = look.materials[p.face];
  if (!mat) return '';
  const light = mat.base[0] * 0.3 + mat.base[1] * 0.59 + mat.base[2] * 0.11 > 120;
  const shade = p.sunk
    ? 'linear-gradient(#0000006a, #0000 45%), radial-gradient(ellipse at center, #0000 50%, #0000005a)'
    : 'linear-gradient(#ffffff12, #0000 35%, #0000003a), radial-gradient(ellipse at center, #0000 55%, #0000004a)';
  const out = [
    `background: ${shade}, url(${face(p.face)}) 0 0 / ${TILE * 2}px ${TILE * 2}px`,
    'image-rendering: pixelated',
    'color: var(--text)',
    `text-shadow: ${light ? 'none' : '1px 1px 0 #000'}`,
    `box-shadow: ${p.sunk ? 'inset 0 2px 5px #000c, inset 0 0 0 1px #0009' : '0 3px 8px #000b'}`,
  ];
  const rm = p.rim ? look.materials[p.rim] : undefined;
  if (p.rim && rm) {
    const b = Math.max(2, Math.ceil((p.rimWidth ?? 6) / 2));
    out.push(`border: ${b * 2}px solid transparent`, `border-image: url(${rim(p.rim, b)}) ${b} / ${b * 2}px round`, 'background-clip: padding-box');
  } else out.push('border: 0');
  for (const [k, v] of Object.entries(p.vars ?? {})) out.push(`${cssVar(k)}: ${v}`);
  return SELECTOR[id].split(',').map((s) => `#ui ${s.trim()}`).join(', ') + ` { ${out.join('; ')}; }\n`;
}

/** Paints every material once and returns the stylesheet of all pieces. */
export function piecesCss(look: UiLookDef): string {
  const faces = new Map<string, string>();
  const rims = new Map<string, string>();
  const face = (m: string): string => {
    let u = faces.get(m);
    const def = look.materials[m];
    if (u === undefined && def) faces.set(m, (u = faceUrl(def)));
    return u ?? '';
  };
  const rim = (m: string, b: number): string => {
    const key = `${m}/${b}`;
    let u = rims.get(key);
    const def = look.materials[m];
    if (u === undefined && def) rims.set(key, (u = rimUrl(def, b)));
    return u ?? '';
  };
  let css = '';
  for (const id of Object.keys(SELECTOR) as UiPieceId[]) css += pieceCss(look, id, look.pieces[id], face, rim);
  return css + PIECE_RULES;
}

/** How pieces behave, whatever they are made of. */
const PIECE_RULES = `
#ui button { font: inherit; padding: 2px 10px; margin: 2px; cursor: pointer; }
#ui button:hover:not([disabled]) { filter: brightness(1.25) saturate(1.1); }
#ui button[disabled] { opacity: .45; cursor: default; filter: grayscale(.6); }
#ui input, #ui select, #ui textarea { font: inherit; padding: 3px 7px; }
#ui kbd { font: inherit; font-size: .85em; font-weight: bold; padding: 0 4px; border-radius: 2px; }
#ui .slot { border-radius: 2px; }
#ui .plate { pointer-events: auto; }
#ui .panel h2, #ui .panel h1, #ui .page h2, #ui .grip, #ui [data-drag=all] { cursor: move; }
#ui .dragging { opacity: .85; }
#ui .panel h2, #ui .page h2 { margin: 0 0 8px; font: 22px var(--serif); color: var(--gold); letter-spacing: .03em; }
#ui .panel h3, #ui .page h3 { border-bottom: 1px solid var(--edge); padding-bottom: 2px; }
`;

/** Makes an element with classes (pieces and layout) inside `parent`: the one builder the windows use. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

export function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
}
