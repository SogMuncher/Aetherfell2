// The words beside the paperdoll's figure: laid in two columns, each letter flying out of the owner's chest to its place in reading order, and only what changes written anew
import { CONTENT } from '../../content';
import { HOLO as D } from '../../content/holoDoll';
import { css, DARK, FONT } from '../vfx/runeBrush';
import { INK } from '../vfx/runeColour';
import { flight, moved } from './holoClock';
import type { DollLine } from './paperdollStats';

class Line {
  /** How far each letter has come, and how newly it was written. */
  readonly u: Float32Array;
  readonly fresh: Float32Array;
  /** The bar's share as shown, on its way to what it is. */
  share = 0;
  constructor(
    public l: DollLine,
    readonly id: string,
    readonly text: string,
    readonly x: number,
    readonly y: number,
    readonly size: number,
    readonly tall: number,
    /** Where each letter starts along the line, and one more for its end. */
    readonly at: readonly number[],
    /** Number of its first letter, counted over the whole page. */
    readonly first: number,
    readonly wide: number,
  ) {
    this.u = new Float32Array(text.length);
    this.fresh = new Float32Array(text.length);
  }
}

const TONES: Record<string, string> = { '': CONTENT.hud.text, dim: CONTENT.hud.dim, warn: CONTENT.hud.warn, title: CONTENT.hud.gold, head: CONTENT.hud.rune };
const BARS: Record<string, [string, string]> = { hp: [CONTENT.hud.hpTop, CONTENT.hud.hpBottom], st: [CONTENT.hud.stTop, CONTENT.hud.stBottom], mp: [CONTENT.hud.mpTop, CONTENT.hud.mpBottom], '': [CONTENT.hud.rune, CONTENT.hud.rune] };
const SIZE = { title: 1.35, head: 0.92, text: 1, bar: 0.95, skill: 1 } as const;
/** Room round a line on the page its letters are cut from. */
const PAD = 4;

export class HoloText {
  private lines: Line[] = [];
  private key = '';
  private said = '';
  private readonly page = document.createElement('canvas');
  private n = 0;
  private scroll = 0;
  private over = 0;

  reset(): void {
    this.lines = [];
    this.key = this.said = '';
    this.scroll = this.over = 0;
  }

  get home(): boolean {
    return this.lines.every((l) => l.u.every((u) => u === 0));
  }

  wheel(by: number): void {
    this.scroll = Math.max(0, Math.min(this.over, this.scroll + by));
  }

  /** Lays the words in a box `w` by `h`, the view `H` high. */
  lay(lines: readonly DollLine[], w: number, h: number, H: number): void {
    const key = `${w}|${h}|${lines.map((l) => l.key).join()}`;
    const said = lines.map((l) => `${l.text}${l.tone ?? ''}`).join('|');
    if (key === this.key && said === this.said) {
      lines.forEach((l) => { for (const q of this.lines) if (q.l.key === l.key) q.l = { ...q.l, share: l.share }; });
      return;
    }
    const g = this.page.getContext('2d');
    if (!g) return;
    const was = new Map(this.lines.map((l) => [l.id, l]));
    let size = D.text.size * H;
    let made = this.set(g, lines, w, size, H);
    while (made.tall > h && size > D.text.least * H) made = this.set(g, lines, w, (size *= 0.96), H);
    this.over = Math.max(0, made.tall - h);
    this.scroll = Math.min(this.scroll, this.over);
    const fresh = this.key === '';
    this.key = key;
    this.said = said;
    this.lines = made.lines;
    this.n = made.n;
    for (const l of this.lines) {
      const old = was.get(l.id);
      if (!old || fresh) continue;
      l.share = old.share;
      for (let i = 0; i < l.u.length; i++) {
        l.u[i] = old.u[i] ?? (old.u[0] as number);
        l.fresh[i] = l.text[i] === old.text[i] ? (old.fresh[i] ?? 0) : 1;
      }
    }
    if (this.page.width !== Math.ceil(w) + PAD * 2 || this.page.height < made.tall + PAD * 2) {
      this.page.width = Math.ceil(w) + PAD * 2;
      this.page.height = Math.ceil(made.tall) + PAD * 2;
    } else g.clearRect(0, 0, this.page.width, this.page.height);
    g.lineJoin = 'round';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    for (const l of this.lines) {
      g.font = `600 ${l.size}px ${FONT}`;
      g.lineWidth = Math.max(2.5, l.size * 0.2);
      g.strokeStyle = `${DARK}.85)`;
      g.fillStyle = TONES[l.l.tone ?? l.l.kind] ?? CONTENT.hud.text;
      const y = PAD + l.y + l.tall / 2;
      for (const how of ['strokeText', 'fillText'] as const) l.text.split('').forEach((c, i) => g[how](c, PAD + l.x + (l.at[i] as number), y));
    }
  }

  private set(g: CanvasRenderingContext2D, lines: readonly DollLine[], w: number, size: number, H: number): { lines: Line[]; tall: number; n: number } {
    const gap = D.text.gap * H;
    const wide = (w - gap) / 2;
    const y = [0, 0];
    const out: Line[] = [];
    let n = 0;
    for (const col of [0, 1] as const) for (const l of lines) {
      if (l.col !== col) continue;
      const s = Math.round(size * SIZE[l.kind]);
      g.font = `600 ${s}px ${FONT}`;
      const text = l.kind === 'head' ? l.text.toUpperCase() : l.text;
      if (l.kind === 'head' && y[col]) y[col] += s * 0.45;
      const in0 = l.kind === 'bar' ? s * 0.4 : 0;
      let k = 0;
      for (const row of wrap(g, text, wide - in0)) {
        const at = [0];
        for (let i = 1; i <= row.length; i++) at.push(g.measureText(row.slice(0, i)).width);
        const tall = Math.round(s * D.text.line);
        out.push(new Line(l, `${l.key}#${k++}`, row, col * (wide + gap) + in0, y[col] as number, s, tall, at, n, wide));
        n += row.length;
        y[col] += tall + (l.kind === 'bar' ? 3 : 0);
      }
    }
    return { lines: out, tall: Math.max(...y), n };
  }

  /** Moves every letter on; tells how many tore free, struck home and went back, for the ear. */
  step(back: boolean, t: number, dt: number): { left: number; landed: number; home: number } {
    const done = { left: 0, landed: 0, home: 0 };
    for (const l of this.lines) {
      l.share += ((l.l.share ?? 0) * Number((l.u.at(-1) ?? 0) >= D.flight.arrive) - l.share) * (1 - Math.exp(-dt * 11));
      for (let i = 0; i < l.u.length; i++) {
        const was = l.u[i] as number;
        const u = (l.u[i] = moved(was, 'text', l.first + i, this.n, back, t, dt));
        if (was < D.flight.arrive && u >= D.flight.arrive) done.landed++, (l.fresh[i] = 1);
        if (back && was === 1 && u < 1) done.left++;
        if (was > 0 && u === 0) done.home++;
        if (u >= D.flight.arrive) l.fresh[i] = Math.max(0, (l.fresh[i] as number) - dt * 5);
      }
    }
    return done;
  }

  /** Drawn with its top left corner at `x`, `y` in a box `w` by `h`; letters on their way fly from `from`. */
  draw(g: CanvasRenderingContext2D, from: { x: number; y: number }, x: number, y: number, w: number, h: number, H: number): void {
    const top = y - Math.round(this.scroll);
    for (const l of this.lines) {
      // What is scrolled out of the box is not there; what is on its way in or out is let past.
      const ly = top + l.y;
      if (ly < y - 1 || ly + l.tall > y + h + 1) continue;
      const seen = l.u.reduce((a, b) => a + Number(b >= D.flight.arrive), 0) / Math.max(1, l.u.length);
      if (seen > 0) this.bar(g, l, x, ly, seen);
      const [sy, sh] = [l.y, l.tall];
      if (seen === 1 && l.fresh.every((v) => v === 0) && l.u.every((u) => u === 1)) {
        const end = (l.at.at(-1) as number) + PAD * 2;
        g.drawImage(this.page, l.x, sy + PAD, end, sh, x + l.x - PAD, ly, end, sh);
        continue;
      }
      for (let i = 0; i < l.u.length; i++) {
        const u = l.u[i] as number;
        const [a, b] = [l.at[i] as number, l.at[i + 1] as number];
        const cw = b - a;
        if (u <= 0 || l.text[i] === ' ' || cw <= 0) continue;
        const to = { x: x + l.x + a + cw / 2, y: ly + sh / 2 };
        const put = (px: number, py: number, k: number): void => g.drawImage(this.page, PAD + l.x + a, sy + PAD, cw, sh, px - (cw * k) / 2, py - (sh * k) / 2, cw * k, sh * k);
        if (u >= 1) put(to.x, to.y, 1);
        else {
          const f = flight(u, from, to, D.flight.bow.text, H);
          g.globalAlpha = Math.min(1, 0.25 + u * 1.2);
          put(f.x, f.y, Math.max(D.text.small, f.size));
        }
        const hot = u < D.flight.arrive ? 0.5 : (l.fresh[i] as number);
        if (hot > 0) {
          const f = u >= 1 ? { ...to, size: 1 } : flight(u, from, to, D.flight.bow.text, H);
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = hot * 0.9;
          put(f.x, f.y, Math.max(D.text.small, f.size) * (1 + 0.25 * hot));
          g.globalCompositeOperation = 'source-over';
        }
        g.globalAlpha = 1;
      }
    }
    if (this.over > 0) {
      const tall = h * (h / (h + this.over));
      g.fillStyle = css(INK, 0.4);
      g.fillRect(x + w + 3, y + (h - tall) * (this.scroll / this.over), 2, tall);
    }
  }

  private bar(g: CanvasRenderingContext2D, l: Line, x: number, y: number, seen: number): void {
    const [a, b] = BARS[l.l.tone ?? ''] ?? BARS[''] as [string, string];
    const [x0, w] = [x + (l.l.kind === 'bar' ? l.x - l.size * 0.4 : l.x), l.wide];
    if (l.l.kind === 'bar') {
      g.fillStyle = `${DARK}${(0.55 * seen).toFixed(2)})`;
      g.fillRect(x0, y, w, l.tall);
      const paint = g.createLinearGradient(0, y, 0, y + l.tall);
      paint.addColorStop(0, a);
      paint.addColorStop(1, b);
      g.fillStyle = paint;
      g.globalAlpha = 0.72 * seen;
      g.fillRect(x0 + 1, y + 1, Math.max(0, (w - 2) * l.share), l.tall - 2);
      g.globalAlpha = 1;
      g.fillStyle = css(INK, 0.9 * seen);
      g.fillRect(x0 + 1 + (w - 2) * l.share - 1, y + 1, 1.5, l.tall - 2);
      g.strokeStyle = css(INK, 0.35 * seen);
      g.lineWidth = 1;
      g.strokeRect(x0 + 0.5, Math.round(y) + 0.5, w - 1, l.tall - 1);
    } else if (l.l.kind === 'skill') {
      const from = x0 + w * 0.5;
      const yy = Math.round(y + l.tall * 0.5) - 1;
      g.fillStyle = css(INK, 0.18 * seen);
      g.fillRect(from, yy, w * 0.5, 3);
      g.fillStyle = css(INK, 0.95 * seen);
      g.fillRect(from, yy, w * 0.5 * l.share, 3);
    } else if (l.l.kind === 'head') {
      const from = x0 + (l.at.at(-1) as number) + l.size * 0.5;
      g.fillStyle = css(INK, 0.3 * seen);
      g.fillRect(from, Math.round(y + l.tall / 2), Math.max(0, (x0 + w - from) * seen), 1);
    }
  }
}

/** The words of a line in rows no wider than `w`; a row after the first stands in a little. */
function wrap(g: CanvasRenderingContext2D, text: string, w: number): string[] {
  const inset = text.match(/^ */)?.[0] ?? '';
  const out: string[] = [];
  let row = '';
  for (const word of text.trim().split(' ')) {
    const next = row ? `${row} ${word}` : (out.length ? `   ${word}` : inset + word);
    if (row && g.measureText(next).width > w) out.push(row), (row = `   ${word}`);
    else row = next;
  }
  return [...out, row];
}
