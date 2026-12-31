// Fire and flying bits on the making road: a small heat field per fire that burns upward, and motes under gravity, wind and bounce
import { ROAD } from '../../../content/makingRoad';
import type { Lamp } from './light';
import { type Picture, ppmAt, rowAt } from './canvas';

const COLS = 22;
const ROWS = 30;

/** Heat fed in at the foot, carried up cell by cell, cooling and blown as it goes: its light is what it really gives off. */
export class Flame {
  private readonly heat = new Float32Array(COLS * ROWS);
  private left = 0;
  /** Heat now against its usual (about 1): the flicker everything near is lit by. */
  power = 1;
  /** Fed harder for a moment (something thrown on, a blow of air). */
  fed = 0;
  constructor(public x: number, readonly h: number, readonly z: number, readonly wide: number, private readonly bright = 1) {}

  step(dt: number, wind: number): void {
    this.fed *= Math.exp(-dt * 3);
    this.left += dt * 34;
    while (this.left >= 1) {
      this.left--;
      for (let c = 0; c < COLS; c++) {
        const mid = 1 - Math.abs(c - (COLS - 1) / 2) / (COLS / 2);
        this.heat[c] = Math.random() < 0.3 + mid ? mid ** 0.6 * (0.72 + Math.random() * 0.5 + this.fed) : this.heat[c]! * 0.7;
      }
      for (let r = ROWS - 1; r > 0; r--) for (let c = 0; c < COLS; c++) {
        const blown = c - Math.round((Math.random() - 0.5) * 2.2 + wind * (r / ROWS) * 1.4);
        const from = blown < 0 || blown >= COLS ? 0 : this.heat[(r - 1) * COLS + blown]!;
        this.heat[r * COLS + c] = Math.max(0, from - 0.012 - Math.random() * 0.062);
      }
    }
    let sum = 0;
    for (const v of this.heat) sum += v;
    this.power += (sum / (COLS * ROWS * 0.23) - this.power) * Math.min(1, dt * 14);
  }

  lamp(): Lamp {
    const F = ROAD.fire;
    const k = F.strong * this.bright * Math.sqrt(this.wide * 2) * this.power;
    return { x: this.x, h: this.h + this.wide * 0.9, z: this.z, rgb: [F.colour[0] * k, F.colour[1] * k, F.colour[2] * k], reach: F.reach * Math.max(0.85, Math.sqrt(this.wide * 2)) * (0.9 + this.power * 0.1) };
  }

  draw(p: Picture): void {
    const ppm = ppmAt(this.z);
    const w = Math.max(6, Math.round(this.wide * ppm));
    const h = Math.round(w * 1.65);
    const x0 = Math.round(p.col(this.x, this.z) - w / 2);
    const y0 = Math.round(rowAt(this.h, this.z)) + p.shakeY;
    if (x0 > p.w + 80 || x0 + w < -80) return;
    p.halo(x0 + w / 2, y0 - (h * 0.35) | 0, (w * 1.9) | 0, 74 * this.power, 34 * this.power, 10 * this.power);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const v = this.heat[Math.floor((j / h) * ROWS) * COLS + Math.floor((i / w) * COLS)]!;
      if (v < 0.1) continue;
      // Few steps of colour, hard edged: red, orange, gold, white.
      const q = Math.floor(v * 6) / 6 + 0.1;
      p.add(x0 + i, y0 - j, Math.min(255, q * 420), Math.min(235, q * q * 300), Math.min(170, q ** 4 * 190));
    }
  }
}

interface Mote {
  x: number;
  h: number;
  z: number;
  vx: number;
  vh: number;
  t: number;
  life: number;
  rgb: readonly [number, number, number];
  /** Shines (added to the light) or is lit stuff. */
  lit: boolean;
  /** m/s² down (embers rise: below nothing), pixels across. */
  fall: number;
  size: number;
  /** Drawn in toward this spot as it dies. */
  to?: { x: number; h: number };
}

export class Motes {
  private all: Mote[] = [];

  /** `n` bits thrown out from a spot at up to `speed` m/s. */
  burst(n: number, x: number, h: number, z: number, speed: number, rgb: Mote['rgb'], o: Partial<Pick<Mote, 'lit' | 'fall' | 'life' | 'size' | 'to'>> & { up?: number; wide?: number } = {}): void {
    for (let i = 0; i < n && this.all.length < 700; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * Math.sqrt(Math.random());
      this.all.push({
        x: x + (Math.random() - 0.5) * (o.wide ?? 0.05), h: h + (Math.random() - 0.5) * (o.wide ?? 0.05), z: z - 0.05, vx: Math.cos(a) * v, vh: Math.sin(a) * v + (o.up ?? 0), t: 0,
        life: (o.life ?? 0.6) * (0.6 + Math.random() * 0.7), rgb, lit: o.lit ?? false, fall: o.fall ?? 9, size: o.size ?? (Math.random() < 0.3 ? 2 : 1), ...(o.to ? { to: o.to } : {}),
      });
    }
  }

  step(dt: number, wind: number, time: number): void {
    for (const m of this.all) {
      m.t += dt;
      m.vh -= m.fall * dt;
      const drag = Math.exp(-dt * (m.fall < 3 ? 2.2 : 0.8));
      m.vx = m.vx * drag + (m.fall < 3 ? (wind * 0.5 + Math.sin(time * 5 + m.life * 90) * 0.9) * dt : 0);
      m.vh *= drag;
      if (m.to) {
        const k = Math.min(1, dt * (4 + 26 * (m.t / m.life) ** 2));
        m.x += (m.to.x - m.x) * k;
        m.h += (m.to.h - m.h) * k;
      }
      m.x += m.vx * dt;
      m.h += m.vh * dt;
      if (m.h < 0.01 && m.vh < 0) {
        m.h = 0.01;
        m.vh *= -0.35;
        m.vx *= 0.5;
      }
    }
    this.all = this.all.filter((m) => m.t < m.life);
  }

  draw(p: Picture, shed: readonly number[]): void {
    for (const m of this.all) {
      const k = 1 - (m.t / m.life) ** 2;
      const x = p.col(m.x, m.z);
      const y = rowAt(m.h, m.z);
      for (let j = 0; j < m.size; j++) for (let i = 0; i < m.size; i++) {
        if (m.lit) p.add(x + i, y + j, m.rgb[0] * k, m.rgb[1] * k, m.rgb[2] * k);
        else if (k > 0.2 && x + i >= 0 && x + i < p.w && y + j >= 0 && y + j < p.h) p.px[((y + j) | 0) * p.w + ((x + i) | 0)] = (0xff000000 | (Math.min(255, m.rgb[2] * (shed[2]! + 0.35)) << 16) | (Math.min(255, m.rgb[1] * (shed[1]! + 0.45)) << 8) | Math.min(255, m.rgb[0] * (shed[0]! + 0.6))) >>> 0;
      }
    }
  }
}
