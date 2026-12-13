// The map window (M): a parchment-framed overview painted a few rows per frame from the world sampler.
import type { BiomeId, Entity, SimState, WorldSampler } from '../../types';
import { CONTENT } from '../../content';
import { makeMovable } from './movable';
import { el } from './pieces';

/** Map colour of a biome, from its definition (map colour, else its far colour). */
function biomeMapColour(id: BiomeId): readonly [number, number, number] {
  const b = CONTENT.biomes[id];
  return b?.map ?? b?.far ?? [92, 132, 62];
}

export class MapWindow {
  readonly el: HTMLElement;
  open = false;
  private readonly canvas: HTMLCanvasElement;
  private job: { cx: number; cy: number; row: number; img: ImageData } | null = null;

  constructor(host: HTMLElement, private readonly sampler: () => WorldSampler | null, close: () => void) {
    this.el = el('div', 'panel page map hidden', host, '<div class="title-row grip"><h2>Map</h2><button data-close>×</button></div>');
    this.el.querySelector('button[data-close]')?.addEventListener('click', close);
    this.canvas = el('canvas', 'slot', this.el);
    this.canvas.width = 220;
    this.canvas.height = 220;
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
    const N = this.canvas.width;
    const scale = 12;
    if (!this.job || Math.hypot(this.job.cx - e.pos.x, this.job.cy - e.pos.y) > 400) {
      this.job = { cx: Math.round(e.pos.x), cy: Math.round(e.pos.y), row: 0, img: ctx.createImageData(N, N) };
    }
    const job = this.job;
    const end = Math.min(N, job.row + 12);
    for (let y = job.row; y < end; y++) {
      for (let x = 0; x < N; x++) {
        const wx = job.cx + (x - N / 2) * scale;
        const wy = job.cy + (y - N / 2) * scale;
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
    const toMap = (x: number, y: number): [number, number] => [N / 2 + (x - job.cx) / scale, N / 2 + (y - job.cy) / scale];
    ctx.font = '8px monospace';
    for (const l of state.locations) {
      const [mx, my] = toMap(l.pos.x, l.pos.y);
      ctx.fillStyle = l.discovered ? CONTENT.hud.mapFound : CONTENT.hud.mapUnknown;
      ctx.fillRect(mx - 2, my - 2, 4, 4);
      if (l.discovered) ctx.fillText(l.name, mx + 4, my + 3);
    }
    for (const id of Object.values(state.players)) {
      const o = state.entities.get(id);
      if (!o) continue;
      const [mx, my] = toMap(o.pos.x, o.pos.y);
      ctx.fillStyle = o === e ? CONTENT.hud.mapFoe : CONTENT.hud.mapFriend;
      ctx.beginPath();
      ctx.arc(mx, my, 3, 0, Math.PI * 2);
      ctx.fill();
      if (o === e) {
        ctx.strokeStyle = CONTENT.hud.mapFoe;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(e.angle) * 9, my + Math.sin(e.angle) * 9);
        ctx.stroke();
      }
    }
  }

}
