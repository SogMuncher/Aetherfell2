// The ribbon a fast sweep leaves behind the held item in first person, kept by time so it is as long at any frame rate.
import { glowTriangle } from '../vfx/glow';
import type { Surface } from '../vfx/glow';

interface TrailPoint {
  tx: number;
  ty: number;
  mx: number;
  my: number;
  t: number;
}

/** Where the tip and middle of the item were on screen over the last `span` s; painted as a fading ribbon. */
export class ViewTrail {
  readonly points: TrailPoint[] = [];

  clear(): void {
    this.points.length = 0;
  }

  /** Adds this frame's tip and middle (px) at `time` s and drops what is older than `span` s. */
  push(tx: number, ty: number, mx: number, my: number, time: number, span: number): void {
    this.points.push({ tx, ty, mx, my, t: time });
    while (this.points.length > 2 && time - (this.points[0] as TrailPoint).t > span) this.points.shift();
  }

  /** Paints the ribbon, brightest at the newest end, `strength` 0..1, in colour r, g, b (0..255). */
  paint(vp: Surface, strength: number, r: number, g: number, b: number): void {
    const pts = this.points;
    const n = pts.length;
    if (strength <= 0.02 || n < 2) return;
    const t0 = (pts[0] as TrailPoint).t;
    const span = Math.max(1e-3, (pts[n - 1] as TrailPoint).t - t0);
    // Faded by age, not by index, so a high frame rate does not make it fainter or shorter.
    const k = (p: TrailPoint): number => strength * Math.pow(0.1 + (0.9 * (p.t - t0)) / span, 1.7);
    for (let i = 0; i < n - 1; i++) {
      const q0 = pts[i] as TrailPoint;
      const q1 = pts[i + 1] as TrailPoint;
      if (q1.t - q0.t > 0.12) continue;
      const k0 = k(q0) * 0.9;
      const k1 = k(q1) * 0.9;
      glowTriangle(vp, q0.tx, q0.ty, k0, q1.tx, q1.ty, k1, q1.mx, q1.my, 0, r, g, b);
      glowTriangle(vp, q0.tx, q0.ty, k0, q1.mx, q1.my, 0, q0.mx, q0.my, 0, r, g, b);
    }
  }
}
