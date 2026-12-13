// The map window (M): a parchment-framed overview painted a few rows per frame from the world sampler, names and marks drawn crisp over it.
import type { BiomeId, Entity, SimState, WorldSampler } from '../../types';
import { CONTENT } from '../../content';
import { makeMovable } from './movable';
import { el } from './pieces';

/** Map colour of a biome, from its definition (map colour, else its far colour). */
function biomeMapColour(id: BiomeId): readonly [number, number, number] {
  const b = CONTENT.biomes[id];
  return b?.map ?? b?.far ?? [92, 132, 62];
}

/** Ground cells across the map, and metres per cell. */
const N = 220;
const SCALE = 12;

export class MapWindow {
  readonly el: HTMLElement;
  open = false;
  private readonly canvas: HTMLCanvasElement;
  /** Marks and names at the screen's own resolution: drawn on the stretched ground they came out as blurry 8px blocks. */
  private readonly marks: HTMLCanvasElement;
  private job: { cx: number; cy: number; row: number; img: ImageData } | null = null;
  private size = 0;
  private font = '';

  constructor(host: HTMLElement, private readonly sampler: () => WorldSampler | null, close: () => void) {
    this.el = el('div', 'panel page map hidden', host, '<div class="title-row grip"><h2>Map</h2><button data-close>×</button></div>');
    this.el.querySelector('button[data-close]')?.addEventListener('click', close);
    const view = el('div', 'map-view', el('div', 'slot', this.el));
    this.canvas = el('canvas', '', view);
    this.canvas.width = N;
    this.canvas.height = N;
    this.marks = el('canvas', 'marks', view);
    new ResizeObserver(() => (this.size = view.clientWidth)).observe(view);
    makeMovable(this.el, 'map');
  }

  toggle(force?: boolean): void {
    this.open = force ?? !this.open;
    this.job = null;
    this.el.classList.toggle('hidden', !this.open);
  }

  /** Paints the overview map a few rows per frame from the world sampler. */
  update(state: SimState, e: Entity): void {
    const sampler = this.sampler();
    const ctx = this.canvas.getContext('2d');
    if (!sampler || !ctx) return;
    if (!this.job || Math.hypot(this.job.cx - e.pos.x, this.job.cy - e.pos.y) > 400) {
      this.job = { cx: Math.round(e.pos.x), cy: Math.round(e.pos.y), row: 0, img: ctx.createImageData(N, N) };
    }
    const job = this.job;
    if (job.row < N) {
      const end = Math.min(N, job.row + 12);
      for (let y = job.row; y < end; y++) {
        for (let x = 0; x < N; x++) {
          const wx = job.cx + (x - N / 2) * SCALE;
          const wy = job.cy + (y - N / 2) * SCALE;
          const s = sampler.sample(wx, wy, 64);
          const c = biomeMapColour(s.biome);
          const shade = s.ground < 0 ? 1 : 0.75 + Math.min(1, s.ground / 200) * 0.45;
          const forest = s.trees > 0.08 ? 0.75 : 1;
          const o = (y * N + x) * 4;
          const rd = s.road > 0.2;
          job.img.data[o] = rd ? 150 : c[0] * shade * forest;
          job.img.data[o + 1] = rd ? 126 : c[1] * shade * forest;
          job.img.data[o + 2] = rd ? 90 : c[2] * shade * forest;
          job.img.data[o + 3] = 255;
        }
      }
      job.row = end;
      ctx.putImageData(job.img, 0, 0);
    }
    this.drawMarks(state, e, job.cx, job.cy);
  }

  private drawMarks(state: SimState, e: Entity, cx: number, cy: number): void {
    const dpr = window.devicePixelRatio || 1;
    const px = Math.round(this.size * dpr);
    const ctx = this.marks.getContext('2d');
    if (!ctx || px <= 0) return;
    if (this.marks.width !== px) this.marks.width = this.marks.height = px;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, px, px);
    const k = px / N;
    const toMap = (x: number, y: number): [number, number] => [(N / 2 + (x - cx) / SCALE) * k, (N / 2 + (y - cy) / SCALE) * k];
    const hud = CONTENT.hud;
    if (!this.font) this.font = getComputedStyle(this.el).getPropertyValue('--serif').trim() || 'Georgia, serif';
    const fs = Math.round(12 * dpr);
    ctx.font = `${fs}px ${this.font}`;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3 * dpr;
    ctx.strokeStyle = '#000c';
    const r = 2.5 * dpr;
    const taken: [number, number, number, number][] = [];
    const free = (x: number, y: number, w: number, h: number): boolean =>
      x >= 0 && y >= 0 && x + w <= px && y + h <= px && !taken.some(([a, b, c, d]) => x < a + c && a < x + w && y < b + d && b < y + h);
    // Nearest places get their names first; a name that would cover another, or run off the map, is left out.
    const near = state.locations
      .map((l) => ({ l, d: Math.hypot(l.pos.x - e.pos.x, l.pos.y - e.pos.y), at: toMap(l.pos.x, l.pos.y) }))
      .filter(({ at: [x, y] }) => x >= -r && y >= -r && x <= px + r && y <= px + r)
      .sort((a, b) => a.d - b.d);
    for (const { l, at: [x, y] } of near) {
      ctx.fillStyle = l.discovered ? hud.mapFound : hud.mapUnknown;
      ctx.strokeRect(x - r, y - r, r * 2, r * 2);
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      if (!l.discovered) continue;
      const w = ctx.measureText(l.name).width;
      const h = fs * 1.1;
      const gap = r + 3 * dpr;
      const spot = [x + gap, x - gap - w].find((lx) => free(lx, y - h / 2, w, h));
      if (spot === undefined) continue;
      taken.push([spot, y - h / 2, w, h]);
      ctx.strokeText(l.name, spot, y);
      ctx.fillText(l.name, spot, y);
    }
    for (const id of Object.values(state.players)) {
      const o = state.entities.get(id);
      if (!o) continue;
      const [x, y] = toMap(o.pos.x, o.pos.y);
      const me = o === e;
      // An arrow for where each traveller faces; yours bigger.
      const s = (me ? 7 : 5) * dpr;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(o.angle);
      ctx.beginPath();
      ctx.moveTo(s, 0);
      ctx.lineTo(-s * 0.7, s * 0.65);
      ctx.lineTo(-s * 0.35, 0);
      ctx.lineTo(-s * 0.7, -s * 0.65);
      ctx.closePath();
      ctx.lineWidth = 2 * dpr;
      ctx.stroke();
      ctx.fillStyle = me ? hud.mapFoe : hud.mapFriend;
      ctx.fill();
      ctx.restore();
      if (!me && o.player) {
        ctx.fillStyle = hud.mapFriend;
        ctx.lineWidth = 3 * dpr;
        ctx.strokeText(o.player.name, x + s + 2 * dpr, y);
        ctx.fillText(o.player.name, x + s + 2 * dpr, y);
      }
    }
  }
}
