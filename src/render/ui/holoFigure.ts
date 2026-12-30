// The body in the paperdoll's hologram: its owner's own sprite painted fine from any side, cut into the parts it comes together from, slowly turning, and pointable part by part
import type { ArtDef, Entity } from '../../types';
import { CONTENT, thingDef } from '../../content';
import { HOLO as D } from '../../content/holoDoll';
import { ArtSprites } from '../entities/artSprites';
import { artPaintBudget, artPaintNear, NOT_YET, VIEW_DIRS } from '../entities/assembler';
import type { Sprite } from '../entities/sprites';
import { codeColour } from '../spriteInk';
import type { RuneBrush } from '../vfx/runeBrush';
import { css, TAU } from '../vfx/runeBrush';
import { INK } from '../vfx/runeColour';
import { flight, type HoloClock } from './holoClock';

/** The side it is first seen from: facing you. */
const FRONT = 2;
const DETAIL = 3;
/** Pictures between two of the world's eight sides: enough that it turns without jumps. */
const STEPS = 8;
/** What no part owns goes with the part at most this many pixels off. */
const NEAR = 3;
const RIM = [255, 214, 120] as const;

interface Part {
  region: string;
  /** Its middle on the picture. */
  x: number;
  y: number;
  own: HTMLCanvasElement;
  light: HTMLCanvasElement;
}

/** For each pixel of the picture the part it comes with: 0 none, else 1 + index into `ids` (a region and, for paired limbs, which side of the body's own middle). */
export function cutParts(s: Sprite): { of: Uint8Array; ids: { region: string; half: number }[] } {
  const { w, h } = s;
  const n = w * h;
  const names = s.wearIds ?? [];
  const near = new Int16Array(n).fill(-1);
  let edge: number[] = [];
  for (let i = 0; i < n; i++) if (s.px[i] && s.wear?.[i]) near[i] = (s.wear[i] as number) - 1, edge.push(i);
  for (let r = 0; r < NEAR; r++) {
    const next: number[] = [];
    for (const i of edge) for (const j of [i % w ? i - 1 : i, i % w < w - 1 ? i + 1 : i, i - w, i + w]) if (j >= 0 && j < n && s.px[j] && near[j] === -1) near[j] = near[i] as number, next.push(j);
    edge = next;
  }
  const mid = names.map(() => [0, 0]);
  for (let i = 0; i < n; i++) if ((near[i] as number) >= 0) (mid[near[i] as number] as number[])[0]! += i % w, (mid[near[i] as number] as number[])[1]!++;
  const ids: { region: string; half: number }[] = [];
  const of = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (!s.px[i]) continue;
    const k = near[i] as number;
    const region = k < 0 ? '' : (names[k] ?? '');
    const m = mid[k];
    const half = m && (CONTENT.gear.regions[region]?.limb?.count ?? 1) > 1 && i % w > (m[0] as number) / Math.max(1, m[1] as number) ? 1 : 0;
    let at = ids.findIndex((q) => q.region === region && q.half === half);
    if (at < 0) at = ids.push({ region, half }) - 1;
    of[i] = at + 1;
  }
  return { of, ids };
}

const canvasOf = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};

export class HoloFigure {
  private art = new ArtSprites(DETAIL, false, STEPS);
  /** Which side it shows, in the world's eighths of a turn, and how fast it is turning. */
  side = FRONT;
  private speed = 0;
  held = false;
  hover: string | null = null;
  private s: Sprite | null = null;
  private colours: Uint32Array | null = null;
  private key = '';
  private whole: HTMLCanvasElement | null = null;
  private glow: HTMLCanvasElement | null = null;
  private parts: Part[] | null = null;
  private readonly lit = new Map<string, number>();
  private time = 0;
  /** The body's own height on its picture (a pose leaves room above it), measured once so its size never jumps. */
  private stands = 0;
  /** Where the picture lies on the sheet, and its whole-pixel size. */
  private at = { x: 0, y: 0, k: 1 };

  /** Facing you again, everything forgotten. */
  reset(): void {
    this.art = new ArtSprites(DETAIL, false, STEPS);
    this.side = FRONT;
    this.speed = 0;
    this.stands = 0;
    this.s = this.parts = null;
    this.key = '';
    this.hover = null;
    this.lit.clear();
  }

  /** Pushed round by a wheel notch or a flick, in eighths of a turn a second. */
  push(speed: number): void {
    this.speed = speed;
  }

  drag(by: number, dt: number): void {
    this.side += by;
    if (dt > 0) this.speed += (Math.max(-14, Math.min(14, by / dt)) - this.speed) * 0.4;
  }

  /** Something was put on or taken off there: it flares. */
  flare(region: string): void {
    this.lit.set(region, 1);
  }

  /** `idle`: whole, and nobody is pointing at it. */
  turn(dt: number, idle: boolean): void {
    const T = D.turn;
    const want = idle ? VIEW_DIRS / T.round : 0;
    if (this.held) return;
    this.speed += (want - this.speed) * (1 - Math.exp(-dt * (Math.abs(this.speed) > (VIEW_DIRS / T.round) * 1.5 ? T.drag : idle ? T.ease : T.stop)));
    this.side = (((this.side + this.speed * dt) % VIEW_DIRS) + VIEW_DIRS) % VIEW_DIRS;
  }

  /** Its picture as it is now. The painting is done on another core where there is one; until it comes the last one stays. */
  look(e: Entity, dt: number): void {
    this.time += dt;
    const id = thingDef(CONTENT, e.def).sprite;
    const bare = id ? (CONTENT.art[id] as ArtDef | undefined) : undefined;
    if (!id || !bare) return;
    artPaintBudget(6);
    artPaintNear(0);
    const { sprite: s, colours } = this.art.pick(e, id, bare, { dir: Math.round(this.side * STEPS) / STEPS }, performance.now() / 1000);
    if (s === NOT_YET) return;
    const key = this.hover ?? '';
    if (s === this.s && key === this.key && colours === this.colours) return;
    if (s !== this.s || colours !== this.colours) this.parts = null;
    this.s = s;
    if (!this.stands) this.stands = s.h - Math.floor(s.px.findIndex((c) => c !== 0) / s.w);
    this.colours = colours;
    this.key = key;
    this.paint(s, colours);
  }

  private inks(s: Sprite, colours: Uint32Array): Uint32Array {
    return s.px.map((c, i) => (c && s.code?.[i] ? codeColour(s.code[i] as number, colours) : c));
  }

  private paint(s: Sprite, colours: Uint32Array): void {
    const [own, g] = canvasOf(s.w, s.h);
    const [glow, q] = canvasOf(s.w, s.h);
    if (!g || !q) return;
    const [a, b] = [g.createImageData(s.w, s.h), q.createImageData(s.w, s.h)];
    const ink = this.inks(s, colours);
    const lit = this.hover && s.wearIds ? s.wearIds.indexOf(this.hover) + 1 : 0;
    const wear = (x: number, y: number): number => (x < 0 || y < 0 || x >= s.w || y >= s.h ? 0 : (s.wear?.[y * s.w + x] ?? 0));
    const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < s.w && y < s.h && !!s.px[y * s.w + x];
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
      const o = y * s.w + x;
      const c = ink[o] as number;
      if (!c) {
        // A thread of light round the whole body, as light holds it together.
        if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) a.data.set([INK.r, INK.g, INK.b, 120], o * 4);
        continue;
      }
      b.data.set([INK.r, INK.g, INK.b, 255], o * 4);
      let rgb = [c & 255, (c >>> 8) & 255, (c >>> 16) & 255];
      if (lit && wear(x, y) === lit) {
        const edge = wear(x - 1, y) !== lit || wear(x + 1, y) !== lit || wear(x, y - 1) !== lit || wear(x, y + 1) !== lit;
        rgb = edge ? [...RIM] : rgb.map((v) => v * 1.25 + 24);
      } else {
        const k = (lit ? 0.62 : 1) * (y & 1 ? 0.94 : 1.06);
        rgb = [rgb[0]! * k + 6, rgb[1]! * k + 14, rgb[2]! * k + 14];
      }
      a.data.set([rgb[0]!, rgb[1]!, rgb[2]!, 255], o * 4);
    }
    g.putImageData(a, 0, 0);
    q.putImageData(b, 0, 0);
    this.whole = own;
    this.glow = glow;
  }

  /** The parts of the picture, in the order they come. */
  private cut(): Part[] {
    if (this.parts || !this.s || !this.colours) return this.parts ?? [];
    const s = this.s;
    const { of, ids } = cutParts(s);
    const ink = this.inks(s, this.colours);
    const out = ids.map(({ region, half }, k) => {
      const [own, g] = canvasOf(s.w, s.h);
      const [light, q] = canvasOf(s.w, s.h);
      const [a, b] = [g?.createImageData(s.w, s.h), q?.createImageData(s.w, s.h)];
      let [x, y, n] = [0, 0, 0];
      for (let i = 0; i < of.length; i++) {
        if (of[i] !== k + 1) continue;
        const c = ink[i] as number;
        a?.data.set([c & 255, (c >>> 8) & 255, (c >>> 16) & 255, 255], i * 4);
        b?.data.set([INK.r, INK.g, INK.b, 255], i * 4);
        x += i % s.w;
        y += Math.floor(i / s.w);
        n++;
      }
      if (a) g?.putImageData(a, 0, 0);
      if (b) q?.putImageData(b, 0, 0);
      const order = (D.body as readonly string[]).indexOf(region);
      return { region, x: x / n + 0.5, y: y / n + 0.5, own, light, order: (order < 0 ? D.body.length : order) * 2 + half };
    });
    return (this.parts = out.sort((p, q) => p.order - q.order));
  }

  /** How many parts it is in just now (0: no picture yet). */
  get count(): number {
    return this.cut().length;
  }

  /** The body part (region id or the hand slot) under this point of the sheet. */
  partAt(x: number, y: number): string | null {
    const s = this.s;
    if (!s?.wear || !s.wearIds) return null;
    const [px, py] = [Math.floor((x - this.at.x) / this.at.k), Math.floor((y - this.at.y) / this.at.k)];
    // Forgiving: the nearest part within a couple of pixels, so thin limbs are easy to hit.
    for (let rad = 0; rad <= 2; rad++) for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const [sx, sy] = [px + dx, py + dy];
      const code = sx < 0 || sy < 0 || sx >= s.w || sy >= s.h ? 0 : (s.wear[sy * s.w + sx] ?? 0);
      if (code) return s.wearIds[code - 1] ?? null;
    }
    return null;
  }

  /** Where part `i` belongs on the sheet. */
  place(i: number): { x: number; y: number } {
    const p = this.parts?.[i];
    return { x: this.at.x + (p?.x ?? 0) * this.at.k, y: this.at.y + (p?.y ?? 0) * this.at.k };
  }

  /** Stood with its feet at `x`, `y`, as tall as `tall` lets whole pixels be; parts on their way fly from `from`. */
  draw(g: CanvasRenderingContext2D, brush: RuneBrush, clock: HoloClock, from: { x: number; y: number }, x: number, y: number, tall: number, H: number, dt: number): void {
    const s = this.s;
    if (!s || !this.whole || !this.glow) return;
    const k = Math.max(1, Math.floor(tall / this.stands));
    this.at = { x: Math.round(x - (s.w * k) / 2), y: Math.round(y - s.h * k), k };
    g.imageSmoothingEnabled = false;
    const ps = clock.pieces.filter((p) => p.kind === 'part');
    if (ps.length && ps.every((p) => p.u >= 1)) {
      g.drawImage(this.whole, this.at.x, this.at.y, s.w * k, s.h * k);
      g.globalCompositeOperation = 'lighter';
      const t = (this.time % D.scan.every) / D.scan.takes;
      if (t < 1) for (const [up, a] of [[0, 0.4], [1, 0.22], [2, 0.12], [3, 0.06]] as const) {
        const row = Math.floor((1 - t) * s.h) + up;
        g.globalAlpha = a;
        if (row < s.h) g.drawImage(this.glow, 0, row, s.w, 1, this.at.x, this.at.y + row * k, s.w * k, k);
      }
      for (const [region, v] of this.lit) {
        g.globalAlpha = v * 0.85;
        for (const p of this.cut()) if (p.region === region) g.drawImage(p.light, this.at.x, this.at.y, s.w * k, s.h * k);
        if (v > dt * 3) this.lit.set(region, v - dt * 3);
        else this.lit.delete(region);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      return;
    }
    this.cut().forEach((p, i) => {
      const u = clock.u('part', i);
      if (u <= 0) return;
      const to = this.place(i);
      const lay = (at: number, own: number, light: number): void => {
        const f = flight(at, from, to, D.flight.bow.part, H);
        g.save();
        g.translate(f.x, f.y);
        g.rotate(f.angle);
        g.scale(f.stretch, 1 / f.stretch);
        g.rotate(-f.angle);
        g.scale(f.size * k, f.size * k);
        g.translate(-p.x, -p.y);
        if (own > 0) g.globalAlpha = own, g.drawImage(p.own, 0, 0);
        g.globalCompositeOperation = own > 0 ? 'lighter' : 'source-over';
        if (light > 0) g.globalAlpha = light, g.drawImage(p.light, 0, 0);
        g.restore();
      };
      const f = flight(u, from, to, D.flight.bow.part, H);
      if (u < D.flight.arrive) {
        for (let j = D.flight.echoes; j > 0; j--) if (u - j * 0.05 > 0) lay(u - j * 0.05, 0, 0.3 / j);
        lay(u, 0.35, 0.8);
        brush.dot(g, f.x, f.y, H * 0.05 * f.size, INK, 0.5);
        return;
      }
      lay(u, 1, f.light);
      // The seam closing: a ring thrown off where it struck.
      if (f.light > 0) {
        g.strokeStyle = css(INK, f.light * 0.8);
        g.lineWidth = 1 + 2 * f.light;
        g.beginPath();
        g.arc(to.x, to.y, H * (0.02 + 0.07 * (1 - f.light)), 0, TAU);
        g.stroke();
      }
    });
  }
}
