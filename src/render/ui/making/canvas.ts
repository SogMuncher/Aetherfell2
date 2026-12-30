// The making road's picture: a small frame of whole pixels, its sky, hills and ground, and pictures laid on it turned, stretched or plain
import { ROAD } from '../../../content/makingRoad';
import { surfaceTexture, TEX } from '../../materials';
import { rhash } from '../../color';
import type { Lamp, Sky } from './light';
import { near } from './light';

const V = ROAD.view;
/** Pixels per metre at 1 m off: everything nearer or farther follows from it. */
export const FOCAL = V.metre * V.near;
export const HORIZON = Math.round(V.high * V.horizon);
export const ppmAt = (z: number): number => FOCAL / z;
export const rowAt = (h: number, z: number): number => HORIZON + (V.eye - h) * ppmAt(z);

/** The sky at share `u` of the way along the road. */
export function skyAt(u: number): Sky & { top: number[]; mid: number[]; low: number[] } {
  const K = ROAD.sky;
  let i = 1;
  while (i < K.length - 1 && u > K[i]!.at) i++;
  const a = K[i - 1]!;
  const b = K[i]!;
  const t = Math.max(0, Math.min(1, (u - a.at) / (b.at - a.at)));
  const mix = (p: readonly number[], q: readonly number[]): number[] => p.map((v, k) => v + (q[k]! - v) * t);
  return { top: mix(a.top, b.top), mid: mix(a.mid, b.mid), low: mix(a.low, b.low), shed: mix(a.shed, b.shed), sun: a.sun + (b.sun - a.sun) * t };
}

/** Smooth noise as one table that joins at its edges (32 cells across, 8 steps to a cell): the whole picture is laid from it every frame. */
const CELLS = 32;
const STEPS = 8;
const SIDE = CELLS * STEPS;
const NOISE = new Float32Array(SIDE * SIDE);
for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
  const [cx, cy] = [Math.floor(x / STEPS), Math.floor(y / STEPS)];
  const [u, v] = [(x / STEPS) % 1, (y / STEPS) % 1].map((t) => t * t * (3 - 2 * t)) as [number, number];
  const at = (i: number, j: number): number => rhash((cx + i) % CELLS, (cy + j) % CELLS, 733);
  NOISE[y * SIDE + x] = (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}
/** The noise at (u, v), in cells. */
const noise = (u: number, v: number): number => NOISE[((v * STEPS) & (SIDE - 1)) * SIDE + ((u * STEPS) & (SIDE - 1))]!;

/** Ordered dither (0..1): long gradients stay grainy, never banded. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

export class Picture {
  w = 0;
  readonly h = V.high;
  px = new Uint32Array(0);
  /** Where the traveller stands across the picture. */
  mid = 0;
  /** What the eye is over (m along the road), with its shake (px). */
  cam = 0;
  shakeY = 0;
  private readonly stars = Array.from({ length: 170 }, (_, i) => [rhash(i, 1, 77), rhash(i, 2, 77) ** 1.4, rhash(i, 3, 77)] as const);

  size(w: number, mid: number): void {
    this.mid = mid;
    if (w === this.w) return;
    this.w = w;
    this.px = new Uint32Array(w * this.h);
  }

  col(x: number, z: number): number {
    return this.mid + (x - this.cam) * ppmAt(z);
  }

  add(x: number, y: number, r: number, g: number, b: number): void {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const o = y * this.w + x;
    const c = this.px[o]!;
    this.px[o] = (0xff000000 | (Math.min(255, ((c >>> 16) & 255) + b) << 16) | (Math.min(255, ((c >>> 8) & 255) + g) << 8) | Math.min(255, (c & 255) + r)) >>> 0;
  }

  /** A soft round light in the air. */
  halo(x: number, y: number, rad: number, r: number, g: number, b: number): void {
    for (let j = -rad; j <= rad; j += 1) for (let i = -rad; i <= rad; i += 1) {
      const d = 1 - Math.hypot(i, j) / rad;
      if (d <= 0) continue;
      const k = d * d + (BAYER[((y + j) & 3) * 4 + ((x + i) & 3)]! - 0.5) * 0.06 * d;
      this.add(x + i, y + j, r * k, g * k, b * k);
    }
  }

  /** Darkens a flat ellipse of ground: what stands there keeps the light out. */
  shade(x: number, y: number, rx: number, ry: number, k: number): void {
    for (let j = Math.ceil(-ry); j <= ry; j++) for (let i = Math.ceil(-rx); i <= rx; i++) {
      const d = 1 - (i * i) / (rx * rx) - (j * j) / (ry * ry);
      const [u, v] = [(x + i) | 0, (y + j) | 0];
      if (d <= 0 || u < 0 || v < 0 || u >= this.w || v >= this.h) continue;
      const m = 1 - k * Math.min(1, d * 1.6);
      const o = v * this.w + u;
      const c = this.px[o]!;
      this.px[o] = (0xff000000 | ((((c >>> 16) & 255) * m) << 16) | ((((c >>> 8) & 255) * m) << 8) | ((c & 255) * m)) >>> 0;
    }
  }

  /** Lays a lit picture down: its foot's middle at (x, y), stretched by (sx, sy), turned by `ang` about its own middle. */
  lay(px: Uint32Array, w: number, h: number, x: number, y: number, sx = 1, sy = 1, ang = 0): void {
    const W = this.w;
    if (!ang) {
      const [dw, dh] = [Math.max(1, Math.round(w * sx)), Math.max(1, Math.round(h * sy))];
      const x0 = Math.round(x - dw / 2);
      const y0 = Math.round(y - dh);
      for (let j = Math.max(0, -y0); j < dh && y0 + j < this.h; j++) {
        const row = Math.min(h - 1, Math.floor(((j + 0.5) / dh) * h)) * w;
        for (let i = Math.max(0, -x0); i < dw && x0 + i < W; i++) {
          const c = px[row + (dw === w ? i : Math.min(w - 1, Math.floor(((i + 0.5) / dw) * w)))]!;
          if (c) this.px[(y0 + j) * W + x0 + i] = c;
        }
      }
      return;
    }
    const cy = y - (h * sy) / 2;
    const r = Math.ceil(Math.hypot(w * sx, h * sy) / 2);
    const [co, si] = [Math.cos(ang), Math.sin(ang)];
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const [px_, py] = [Math.round(x + i), Math.round(cy + j)];
      if (px_ < 0 || py < 0 || px_ >= W || py >= this.h) continue;
      const u = Math.floor((i * co + j * si) / sx + w / 2);
      const v = Math.floor((-i * si + j * co) / sy + h / 2);
      if (u < 0 || v < 0 || u >= w || v >= h) continue;
      const c = px[v * w + u]!;
      if (c) this.px[py * W + px_] = c;
    }
  }

  private air = new Uint32Array(0);
  private airAge = 0;

  /** The sky changes slowly: worked out every few frames, laid down on each. */
  sky(u: number, time: number): void {
    const n = this.w * (HORIZON + 1);
    if (this.air.length !== n || --this.airAge <= 0) {
      this.airAge = 4;
      if (this.air.length !== n) this.air = new Uint32Array(n);
      this.paintSky(u, time);
      this.air.set(this.px.subarray(0, n));
    } else this.px.set(this.air);
    this.ridges(u);
  }

  private paintSky(u: number, time: number): void {
    const s = skyAt(u);
    const { w, px } = this;
    const sunX = this.mid + w * 0.3;
    for (let y = 0; y <= HORIZON; y++) {
      const t = y / HORIZON;
      const [a, b, k] = t < 0.55 ? [s.top, s.mid, t / 0.55] : [s.mid, s.low, (t - 0.55) / 0.45];
      for (let x = 0; x < w; x++) {
        const d = (BAYER[(y & 3) * 4 + (x & 3)]! - 0.5) * 5;
        // The day comes up out of the road's end.
        const warm = s.sun > 0 ? Math.max(0, 1 - Math.hypot(x - sunX, (y - HORIZON) * 1.5) / (w * 0.6)) ** 2 * s.sun * 80 : 0;
        const cloud = Math.max(0, noise((x + this.cam * 3 + time * 1.6) * 0.012, y * 0.055) * 0.65 + noise((x + this.cam * 3 + time * 2.4) * 0.035, y * 0.14) * 0.35 - 0.5) * 2 * (0.35 + 0.65 * t);
        const R = a[0]! + (b[0]! - a[0]!) * k;
        const G = a[1]! + (b[1]! - a[1]!) * k;
        const B = a[2]! + (b[2]! - a[2]!) * k;
        px[y * w + x] = (0xff000000 | (Math.max(0, Math.min(255, B + (s.low[2]! - B) * cloud * 0.6 + warm * 0.3 + d)) << 16) | (Math.max(0, Math.min(255, G + (s.low[1]! - G) * cloud * 0.6 + warm * 0.65 + d)) << 8) | Math.max(0, Math.min(255, R + (s.low[0]! - R) * cloud * 0.6 + warm + d))) >>> 0;
      }
    }
    const night = Math.max(0, 1 - u * 1.35);
    for (const [x, y, own] of this.stars) {
      const k = night * (0.35 + 0.65 * own) * (0.75 + 0.25 * Math.sin(time * (1 + own * 3) + own * 40)) * 190;
      if (k > 6) this.add(((x * w * 1.3 - this.cam * 1.2) % w + w) % w, y * HORIZON * 0.8, k * 0.9, k * 0.93, k);
    }
  }

  private ridges(u: number): void {
    const s = skyAt(u);
    const { w, px } = this;
    // Three ridges, each nearer one darker and quicker past.
    for (let l = 0; l < 3; l++) {
      const near_ = (l + 1) / 3;
      const tone = s.low.map((v, i) => v * (0.62 - near_ * 0.36) + s.top[i]! * 0.2);
      const c = (0xff000000 | (tone[2]! << 16) | (tone[1]! << 8) | tone[0]!) >>> 0;
      for (let x = 0; x < w; x++) {
        const at = (x - this.mid) + this.cam * (5 + l * 7);
        const rise = noise(at * (0.012 + l * 0.006), 3) * (40 - l * 9) + noise(at * 0.05, 7) * (7 + l * 2) - l * 3;
        for (let y = Math.max(0, Math.round(HORIZON + 1 - rise)); y <= HORIZON; y++) px[y * w + x] = c;
      }
    }
  }

  private floor = new Uint32Array(0);
  private floorAt = NaN;
  private half = 0;

  /** The verge and the trodden road, each row at its own distance, lit by what burns near. */
  ground(u: number, lamps: readonly Lamp[]): void {
    const s = skyAt(u);
    const w = this.w;
    // Standing still only its light changes: every other row each frame.
    const still = Math.abs(this.cam - this.floorAt) < 0.001 && this.floor.length === this.px.length;
    if (this.floor.length !== this.px.length) this.floor = new Uint32Array(this.px.length);
    this.floorAt = this.cam;
    this.half ^= 1;
    const px = this.floor;
    const [grass, mud] = [surfaceTexture('grass'), surfaceTexture('trail')];
    for (let y = HORIZON + 1; y < this.h; y++) {
      if (still && (y & 1) === this.half) continue;
      const z = (V.eye * FOCAL) / (y - HORIZON);
      const ppm = ppmAt(z);
      const haze = 1 - Math.exp(-z / 34);
      const own = near(lamps, this.cam, z, w / ppm / 2);
      const far = z > 11;
      let lr = 0;
      let lg = 0;
      let lb = 0;
      for (let x = 0; x < w; x++) {
        const wx = this.cam + (x - this.mid) / ppm;
        if ((x & 3) === 0) {
          lr = s.shed[0]! * 0.8 + s.sun * 0.34;
          lg = s.shed[1]! * 0.8 + s.sun * 0.27;
          lb = s.shed[2]! * 0.8 + s.sun * 0.17;
          for (const l of own) {
            const d = Math.hypot(l.x - wx, l.h, l.z - z) + 0.2;
            if (d > l.reach) continue;
            const f = ((l.h + 0.25) / d) * (1 - d / l.reach) ** 2 * 1.25;
            lr += l.rgb[0] * f;
            lg += l.rgb[1] * f;
            lb += l.rgb[2] * f;
          }
        }
        const edge = noise(wx * 1.7, z * 2.2) * 0.55;
        const lane = z > ROAD.lane[0] + edge * 0.5 && z < ROAD.lane[1] + edge;
        const t = lane ? mud : grass;
        const c = far ? t.avg : t.px[((Math.floor(z * TEX) & (TEX - 1)) * TEX) + (Math.floor(wx * TEX) & (TEX - 1))]!;
        let k = 0.82 + noise(wx * 0.8, z * 0.9) * 0.4;
        // Two ruts worn by carts.
        if (lane) k *= 1 - 0.3 * Math.max(0, 1 - Math.min(Math.abs(z - 3.75 - edge * 0.2), Math.abs(z - 4.6 - edge * 0.2)) * 9);
        const m = k * (1 - haze);
        const R = (c & 255) * lr * m + s.low[0]! * haze * 0.55;
        const G = ((c >>> 8) & 255) * lg * m + s.low[1]! * haze * 0.55;
        const B = ((c >>> 16) & 255) * lb * m + s.low[2]! * haze * 0.55;
        px[y * w + x] = (0xff000000 | ((B > 255 ? 255 : B) << 16) | ((G > 255 ? 255 : G) << 8) | (R > 255 ? 255 : R)) >>> 0;
      }
    }
    this.px.set(px.subarray((HORIZON + 1) * w), (HORIZON + 1) * w);
  }

  /** Mist lying at distance `z`, drifting. */
  mist(z: number, u: number, time: number, thick: number): void {
    const s = skyAt(u);
    const y0 = rowAt(0.9, z);
    const y1 = rowAt(-0.15, z);
    for (let y = Math.max(0, y0 | 0); y < y1; y++) {
      const t = (y - y0) / (y1 - y0);
      const body = Math.sin(t * Math.PI) ** 1.3;
      for (let x = 0; x < this.w; x++) {
        const wx = this.cam + (x - this.mid) / ppmAt(z);
        const n = noise(wx * 0.5 + time * 0.09, t * 1.5 + z) * 0.7 + noise(wx * 1.4 - time * 0.06, t * 3 + z) * 0.3;
        const k = Math.max(0, n - 0.32) * body * thick;
        if (k * 16 > BAYER[(y & 3) * 4 + (x & 3)]!) {
          const o = y * this.w + x;
          const c = this.px[o]!;
          const m = (v: number, q: number): number => v + (q * 0.8 - v) * k;
          this.px[o] = (0xff000000 | (m((c >>> 16) & 255, s.low[2]!) << 16) | (m((c >>> 8) & 255, s.low[1]!) << 8) | m(c & 255, s.low[0]!)) >>> 0;
        }
      }
    }
  }
}
