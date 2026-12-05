// The life, stamina and aether flasks: glass vessels whose liquid level is the value, sloshing when it changes.
import { CONTENT } from '../../content';
import type { HudTheme } from '../../types';
import { el } from './pieces';

/** One flask: what it holds and the theme colours of its liquid (top, bottom). */
interface VesselDef {
  name: string;
  top: keyof HudTheme;
  bottom: keyof HudTheme;
}
const VESSELS: readonly VesselDef[] = [
  { name: 'Life', top: 'hpTop', bottom: 'hpBottom' },
  { name: 'Stamina', top: 'stTop', bottom: 'stBottom' },
  { name: 'Aether', top: 'mpTop', bottom: 'mpBottom' },
];

const W = 15;
const H = 32;
/** Liquid fills the straight body only, so the level reads as a plain share of full. */
const BODY_TOP = 11;
const BODY_BOTTOM = 30;
/** Below this share the flask's rim glows a warning. */
const LOW = 0.25;

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Half-width of the glass at a row (cork, neck, shoulder, body, rounded foot); -1 = outside. */
function halfWidth(y: number): number {
  if (y < 1) return -1;
  if (y < 8) return 2;
  if (y < BODY_TOP) return 2 + (y - 7) * 1.4;
  if (y < BODY_BOTTOM - 1) return 6;
  if (y < BODY_BOTTOM) return 5.5;
  if (y < BODY_BOTTOM + 1) return 4.5;
  return -1;
}

class Vessel {
  readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D | null;
  private readonly img: ImageData;
  private readonly top: [number, number, number];
  private readonly bottom: [number, number, number];
  private shown = -1;
  private slosh = 0;

  constructor(parent: HTMLElement, private readonly def: VesselDef) {
    this.canvas = el('canvas', 'vessel', parent);
    this.canvas.width = W;
    this.canvas.height = H;
    this.g = this.canvas.getContext('2d');
    this.img = new ImageData(W, H);
    this.top = rgb(CONTENT.hud[def.top]);
    this.bottom = rgb(CONTENT.hud[def.bottom]);
  }

  update(now: number, max: number, t: number): void {
    const v = max > 0 ? Math.max(0, Math.min(1, now / max)) : 0;
    if (Math.abs(v - this.shown) > 0.002) {
      if (this.shown >= 0) this.slosh = Math.min(1.6, this.slosh + Math.abs(v - this.shown) * 12);
      this.shown = v;
      this.canvas.dataset.tip = `${this.def.name}\n${Math.round(now)} of ${Math.round(max)}`;
    } else if (this.slosh < 0.02 && v >= LOW) return;
    this.slosh *= 0.94;
    this.paint(v, t);
  }

  private paint(v: number, t: number): void {
    const d = this.img.data;
    const cx = (W - 1) / 2;
    const level = BODY_BOTTOM - v * (BODY_BOTTOM - BODY_TOP);
    const low = v < LOW ? 0.5 + 0.5 * Math.sin(t * 6) : 0;
    for (let y = 0; y < H; y++) {
      const hw = halfWidth(y);
      for (let x = 0; x < W; x++) {
        const o = (y * W + x) * 4;
        const dx = x - cx;
        const inside = hw >= 0 && Math.abs(dx) <= hw - 0.5;
        const rim = !inside && ((hw >= 0 && Math.abs(dx) <= hw + 0.6) || (halfWidth(y - 1) >= 0 && Math.abs(dx) <= halfWidth(y - 1)) || (halfWidth(y + 1) >= 0 && Math.abs(dx) <= halfWidth(y + 1)));
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        if (y < 4 && inside) {
          // Cork, waxed dark at the top.
          const k = 0.8 + ((x * 7 + y * 3) % 5) * 0.06 - (y === 1 ? 0.25 : 0);
          [r, g, b, a] = [118 * k, 82 * k, 48 * k, 255];
        } else if (inside) {
          const curve = Math.cos((dx / Math.max(1, hw)) * 1.3);
          const wave = Math.sin(x * 0.9 + t * 7) * this.slosh;
          if (y >= level + wave) {
            const s = Math.max(0, Math.min(1, (y - BODY_TOP) / (BODY_BOTTOM - BODY_TOP)));
            const k = 0.45 + 0.6 * curve + (y < level + wave + 1 ? 0.35 : 0);
            r = (this.top[0] + (this.bottom[0] - this.top[0]) * s) * k;
            g = (this.top[1] + (this.bottom[1] - this.top[1]) * s) * k;
            b = (this.top[2] + (this.bottom[2] - this.top[2]) * s) * k;
            a = 255;
          } else {
            // Empty glass: dark and faintly tinted by what it held.
            r = 20 + this.top[0] * 0.06;
            g = 22 + this.top[1] * 0.06;
            b = 26 + this.top[2] * 0.06;
            a = 150;
          }
          // Highlight down the left of the glass, and etched quarter marks on the right.
          if (Math.round(dx) === -Math.round(hw * 0.5) && y > 3) [r, g, b, a] = [r * 0.4 + 150, g * 0.4 + 150, b * 0.4 + 150, Math.max(a, 190)];
          if (y >= BODY_TOP && Math.round(dx) === Math.round(hw) - 1 && (BODY_BOTTOM - y) % ((BODY_BOTTOM - BODY_TOP) / 4) < 1 && y < BODY_BOTTOM) [r, g, b, a] = [r * 0.5 + 110, g * 0.5 + 100, b * 0.5 + 80, 255];
        } else if (rim && y > 0) {
          [r, g, b, a] = [14 + low * 200, 12 + low * 40, 12 + low * 20, 255];
        }
        d[o] = r;
        d[o + 1] = g;
        d[o + 2] = b;
        d[o + 3] = a;
      }
    }
    this.g?.putImageData(this.img, 0, 0);
  }
}

/** The flasks set in an iron-bound plate: life, stamina, aether, left to right. */
export class Vessels {
  private readonly all: Vessel[];

  constructor(parent: HTMLElement) {
    this.all = VESSELS.map((d) => new Vessel(parent, d));
  }

  /** `values` in the order of VESSELS: [now, max] each. */
  update(values: readonly (readonly [number, number])[]): void {
    const t = performance.now() / 1000;
    this.all.forEach((v, i) => v.update(values[i]?.[0] ?? 0, values[i]?.[1] ?? 0, t));
  }
}
