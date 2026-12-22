// culled billboards (out of view, behind walls) dissolve over a moment, picture and shadow, instead of popping
import type { Sprite } from './sprites';
import { GPU_LIGHT } from '../gpu/gpuLight';

/**
 * Seconds a culled thing's picture and shadow take to dissolve; then it costs nothing. Only within `reach` m of the eye:
 * past where sprite shadows have faded out (GPU_LIGHT.nearFade), a culled thing shows nothing to fade.
 */
export const CULL_FADE = { time: 0.4, reach: GPU_LIGHT.nearFade[1] } as const;

/** Anything drawn that lasts between frames (a grown tree, an entity's drawn record): enough to draw it again as it was. */
export interface CullKey {
  x: number;
  y: number;
  z: number;
  sprite: Sprite;
  scale: number;
  flip?: boolean;
  colours: Uint32Array | null;
  snow?: number;
  /** Its own colour cast, 0..255 per channel. */
  tint?: { r: number; g: number; b: number };
  /** The frame it was last drawn in and how faded it was then. */
  cullFrame?: number;
  cullFade?: number;
}

interface Fading {
  key: CullKey;
  /** The entity it shows (-1: a tile's picture). */
  id: number;
  from: number;
}

/**
 * Remembers what was drawn last frame (by reference: nothing is copied). Whatever is not drawn again this frame is
 * handed back for CULL_FADE.time s with how much of it is left, so its picture and shadow dissolve together.
 */
export class CullFade {
  private frame = 0;
  private last: CullKey[] = [];
  private lastIds: number[] = [];
  private cur: CullKey[] = [];
  private curIds: number[] = [];
  private fading: Fading[] = [];

  begin(): void {
    this.frame++;
    [this.last, this.cur] = [this.cur, this.last];
    [this.lastIds, this.curIds] = [this.curIds, this.lastIds];
    this.cur.length = 0;
    this.curIds.length = 0;
  }

  /** `key` (entity `id`, or -1 for a tile) was drawn this frame at `fade`. */
  drawn(key: CullKey, id: number, fade: number): void {
    key.cullFrame = this.frame;
    key.cullFade = fade;
    this.cur.push(key);
    this.curIds.push(id);
  }

  /** After everything drawn: each culled thing still dissolving, with `k` left of it (1 to 0). `alive` may move it. */
  end(time: number, alive: (key: CullKey, id: number) => boolean, out: (key: CullKey, k: number) => void): void {
    const f = this.frame;
    for (let i = 0; i < this.last.length; i++) {
      const key = this.last[i];
      if (key && key.cullFrame !== f) this.fading.push({ key, id: this.lastIds[i] ?? -1, from: time });
    }
    let n = 0;
    for (const r of this.fading) {
      const k = 1 - (time - r.from) / CULL_FADE.time;
      if (r.key.cullFrame === f || k <= 0 || !alive(r.key, r.id)) continue;
      this.fading[n++] = r;
      out(r.key, k * (r.key.cullFade ?? 1));
    }
    this.fading.length = n;
  }
}
