// The light the paperdoll's hologram is made of: the beam from its owner's chest, the runed frame that locks together, its dim pane, and the circle the figure stands on
import type { RuneId } from '../../types';
import { CONTENT } from '../../content';
import { HOLO as D } from '../../content/holoDoll';
import { demoCircle } from '../entities/viewPages';
import { flight, type HoloClock } from '../ui/holoClock';
import { css, DARK, TAU, type RuneBrush } from './runeBrush';
import { INK, legible, runeColour, type Rgb } from './runeColour';

export interface P2 {
  x: number;
  y: number;
}
/** The pane on the sheet, from the middle of the view. */
export interface Pane extends P2 {
  w: number;
  h: number;
  /** Where the words begin. */
  split: number;
}

const WHITE: Rgb = { r: 255, g: 255, b: 255 };
const easeOut = (t: number): number => 1 - (1 - Math.min(1, t)) ** 3;

/** The pane in a view `W` by `H`: the top left half, clear of the middle. */
export function paneOf(W: number, H: number): Pane {
  const P = D.pane;
  const x = -W / 2 + P.left * H;
  const y = -H / 2 + P.top * H;
  const w = Math.min(P.most * H, -P.right * H - x);
  return { x, y, w, h: P.bottom * H - y, split: x + w * P.stage };
}

/** The four corners, clockwise from the bottom right: nearest the chest first. */
const corners = (p: Pane): P2[] => [{ x: p.x + p.w, y: p.y + p.h }, { x: p.x, y: p.y + p.h }, { x: p.x, y: p.y }, { x: p.x + p.w, y: p.y }];

/** Where rune `i` of `n` sits on the rim: evenly round it from the bottom right, never on a corner. */
export function rimSpot(p: Pane, i: number, n: number): P2 {
  const sides = [p.w, p.h, p.w, p.h];
  const round = 2 * (p.w + p.h);
  const counts = sides.map((s) => Math.floor((n * s) / round));
  for (let k = 0; counts.reduce((a, b) => a + b, 0) < n; k = (k + 2) % 4) counts[k]!++;
  const cs = corners(p);
  for (let s = 0; s < 4; s++) {
    const c = counts[s] as number;
    if (i >= c) { i -= c; continue; }
    const [a, b] = [cs[s] as P2, cs[(s + 1) % 4] as P2];
    const t = (i + 1) / (c + 1);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }
  return { x: p.x, y: p.y };
}

/** A faint cone of light from the chest to the pane, motes climbing in it, and the glow in the chest itself. */
export function beam(g: CanvasRenderingContext2D, brush: RuneBrush, p: Pane, from: P2, shown: number, busy: number, H: number, time: number): void {
  const cs = corners(p);
  // The two corners the cone is widest across, as seen from the chest.
  const way = (c: P2): number => Math.atan2(c.y - from.y, c.x - from.x);
  const mid = Math.atan2(p.y + p.h / 2 - from.y, p.x + p.w / 2 - from.x);
  const off = (c: P2): number => Math.atan2(Math.sin(way(c) - mid), Math.cos(way(c) - mid));
  const [a, b] = [cs.reduce((m, c) => (off(c) < off(m) ? c : m)), cs.reduce((m, c) => (off(c) > off(m) ? c : m))];
  const k = (D.beam.rest + D.beam.fly * busy) * shown * (0.92 + 0.08 * Math.sin(time * 9));
  const inside = from.x > p.x && from.x < p.x + p.w && from.y > p.y && from.y < p.y + p.h;
  if (!inside && k > 0.002) {
    const far = Math.max(1, Math.hypot(p.x + p.w / 2 - from.x, p.y + p.h / 2 - from.y));
    const paint = g.createRadialGradient(from.x, from.y, 0, from.x, from.y, far * 1.1);
    paint.addColorStop(0, css(INK, k * 1.6));
    paint.addColorStop(0.45, css(INK, k * 0.7));
    paint.addColorStop(1, css(INK, 0));
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = paint;
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.lineTo(from.x + (a.x - from.x) * shown, from.y + (a.y - from.y) * shown);
    g.lineTo(from.x + (b.x - from.x) * shown, from.y + (b.y - from.y) * shown);
    g.fill();
    for (let i = 0; i < D.beam.motes; i++) {
      const t = (time * 0.22 + i * 0.618) % 1;
      const s = (i * 0.383) % 1;
      const to = { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s };
      brush.dot(g, from.x + (to.x - from.x) * t * 0.9, from.y + (to.y - from.y) * t * 0.9, H * 0.005, INK, 0.5 * Math.sin(Math.PI * t) * shown);
    }
    g.globalCompositeOperation = 'source-over';
  }
  brush.dot(g, from.x, from.y, H * (0.05 + 0.16 * busy), INK, (0.18 + 0.6 * busy) * Math.min(1, shown + busy));
  brush.dot(g, from.x, from.y, H * 0.05 * busy, WHITE, 0.8 * busy);
}

/** A line of light: a dark edge to read against, a soft glow, and its bright core. */
function light(g: CanvasRenderingContext2D, draw: () => void, w: number, a: number, c: Rgb = INK): void {
  for (const [wide, ink] of [[w + 3, `${DARK}${(0.5 * a).toFixed(3)})`], [w + 5, css(c, 0.16 * a)], [w, css(c, 0.95 * a)]] as const) {
    g.lineWidth = wide;
    g.strokeStyle = ink;
    draw();
  }
}

/** The dim pane: light wipes up it from the side nearest the chest and leaves it dark enough to read on. */
export function pane(g: CanvasRenderingContext2D, p: Pane, u: number, H: number): void {
  if (u <= 0) return;
  const k = easeOut(u);
  const y = p.y + p.h * (1 - k);
  const dim = g.createLinearGradient(0, p.y, 0, p.y + p.h);
  dim.addColorStop(0, `${DARK}${(D.shade * 0.86).toFixed(3)})`);
  dim.addColorStop(1, `${DARK}${D.shade})`);
  g.fillStyle = dim;
  g.fillRect(p.x, y, p.w, p.h * k);
  const glow = g.createRadialGradient(p.x + (p.split - p.x) / 2, p.y + p.h * 0.62, 0, p.x + (p.split - p.x) / 2, p.y + p.h * 0.62, p.h * 0.62);
  glow.addColorStop(0, css(INK, 0.13 * k));
  glow.addColorStop(1, css(INK, 0));
  g.fillStyle = glow;
  g.fillRect(p.x, y, p.split - p.x, p.h * k);
  if (u >= 1) return;
  const edge = g.createLinearGradient(0, y, 0, y + H * 0.05);
  edge.addColorStop(0, css(WHITE, 0.85 * (1 - u * 0.5)));
  edge.addColorStop(0.12, css(INK, 0.6 * (1 - u * 0.5)));
  edge.addColorStop(1, css(INK, 0));
  g.fillStyle = edge;
  g.fillRect(p.x, y, p.w, Math.min(H * 0.05, p.h * k));
}

/** The frame: corners flown in and struck home, rails shot between them, and every rune there is on the rim, those the owner knows alight in their own colours. */
export function frame(g: CanvasRenderingContext2D, brush: RuneBrush, p: Pane, clock: HoloClock, from: P2, known: readonly RuneId[], H: number, time: number): void {
  g.lineCap = 'square';
  g.lineJoin = 'miter';
  const cs = corners(p);
  const rail = clock.u('rail');
  if (rail > 0) {
    const k = easeOut(rail) / 2;
    const inset = H * 0.007;
    const run = (a: P2, b: P2): void => {
      g.beginPath();
      for (const [q, r] of [[a, b], [b, a]] as const) {
        g.moveTo(q.x, q.y);
        g.lineTo(q.x + (r.x - q.x) * k, q.y + (r.y - q.y) * k);
      }
      g.stroke();
    };
    for (let i = 0; i < 4; i++) {
      const [a, b] = [cs[i] as P2, cs[(i + 1) % 4] as P2];
      light(g, () => run(a, b), 1.6, 0.8);
      const into = (c: P2): P2 => ({ x: c.x + (c.x === p.x ? inset : -inset), y: c.y + (c.y === p.y ? inset : -inset) });
      g.lineWidth = 1;
      g.strokeStyle = css(INK, 0.3);
      run(into(a), into(b));
    }
    g.lineWidth = 1;
    g.strokeStyle = css(INK, 0.4);
    run({ x: p.split, y: p.y + inset * 2 }, { x: p.split, y: p.y + p.h - inset * 2 });
    // Where the two halves of a rail meet, they spark white.
    if (rail < 1) for (let i = 0; i < 4; i++) {
      const [a, b] = [cs[i] as P2, cs[(i + 1) % 4] as P2];
      for (const [q, r] of [[a, b], [b, a]] as const) brush.dot(g, q.x + (r.x - q.x) * k, q.y + (r.y - q.y) * k, H * 0.018, WHITE, 0.9);
    }
  }
  const order = CONTENT.runeOrder;
  order.forEach((id, i) => {
    const u = clock.u('rune', i);
    if (u <= 0) return;
    const f = flight(u, from, rimSpot(p, i, order.length), D.flight.bow.rune, H);
    const own = known.includes(id);
    const c = own ? legible(runeColour(id)) : INK;
    const size = H * 0.0155 * f.size;
    const a = Math.min(1, u * 3);
    g.fillStyle = `${DARK}${(0.85 * a).toFixed(3)})`;
    g.beginPath();
    g.arc(f.x, f.y, size * 0.95, 0, TAU);
    g.fill();
    const breathe = own ? 0.22 + 0.12 * Math.sin(time * 1.6 + i * 0.9) : 0;
    if (f.light > 0 || own) brush.dot(g, f.x, f.y, size * (1.6 + 1.4 * f.light), c, Math.max(breathe, 0.7 * f.light) * a);
    g.save();
    g.translate(f.x, f.y);
    brush.cuts(g, CONTENT.runes[id]?.glyph ?? '', size, [[own ? 2.2 : 1.4, css(c, (own ? 1 : 0.42 + 0.5 * f.light) * a)], ...(f.light > 0.05 ? [[1.2, css(WHITE, f.light)] as const] : [])]);
    g.restore();
  });
  cs.forEach((c, i) => {
    const u = clock.u('corner', i);
    if (u <= 0) return;
    const f = flight(u, from, c, D.flight.bow.corner, H);
    const [sx, sy] = [c.x === p.x ? 1 : -1, c.y === p.y ? 1 : -1];
    const arm = H * 0.045;
    // It tumbles once on the way and lands square.
    const w = Math.min(1, u / D.flight.arrive);
    const lay = (at: { x: number; y: number; size: number }, a: number): void => {
      g.save();
      g.translate(at.x, at.y);
      g.rotate((1 - w) ** 1.5 * Math.PI * sx);
      g.scale(at.size * sx, at.size * sy);
      light(g, () => {
        g.beginPath();
        g.moveTo(0, arm);
        g.lineTo(0, 0);
        g.lineTo(arm, 0);
        // The top right one holds the seal that shuts it instead.
        if (i < 3) {
          g.moveTo(arm * 0.3, arm * 0.62);
          g.lineTo(arm * 0.3, arm * 0.3);
          g.lineTo(arm * 0.62, arm * 0.3);
        }
        g.stroke();
      }, 3, a);
      g.fillStyle = css(WHITE, (0.35 + 0.65 * f.light) * a);
      g.rotate(Math.PI / 4);
      g.fillRect(-arm * 0.1, -arm * 0.1, arm * 0.2, arm * 0.2);
      g.restore();
    };
    if (u < D.flight.arrive) for (let j = 2; j > 0; j--) if (u > j * 0.06) lay(flight(u - j * 0.06, from, c, D.flight.bow.corner, H), 0.22 / j);
    lay(f, 1);
    if (f.light > 0) brush.dot(g, f.x, f.y, H * (0.03 + 0.05 * f.light), INK, 0.8 * f.light);
  });
}

/** The magic circle under the figure's feet, lying flat and turning with it. */
export function footing(g: CanvasRenderingContext2D, brush: RuneBrush, u: number, x: number, y: number, r: number, turned: number, H: number, time: number): void {
  if (u <= 0) return;
  const k = easeOut(u);
  const l = demoCircle([], CONTENT.runeOrder, null, 0, turned, time, 0);
  l.ring = { x: 0, y: 0, r: (r / H) * k, k: Math.min(1, u * 1.5), spin: turned + (1 - k) * 4 };
  l.pulse = Math.max(0, 1 - Math.abs(u - 0.8) * 5);
  g.save();
  g.translate(x, y);
  g.scale(1, 0.26);
  brush.circle(g, l, H);
  g.restore();
}
