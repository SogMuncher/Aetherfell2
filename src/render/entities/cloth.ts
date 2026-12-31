// Cloth hung on a body (ArtPart.cloth: a cape): a net of points with weight, dragged by the air, kept off the body and all it wears, let run through the moves before a picture so it lags, swings and settles
import type { ArtPart } from '../../types';
import type { Joint, Solid } from './artGrow';
import type { M3, Xform } from './bodyMath';
import { at } from './footing';

type V = [number, number, number];
/** One hung cloth of a built body: its panels (indices of solids, row by row) and where its points lie at rest. */
interface Hung {
  joint: number;
  rows: number;
  cols: number;
  panels: number[];
  net: V[];
  off: number;
}
type Body = { solids: readonly Solid[]; joints: readonly Joint[] };
/** One moment of what the body does under it: its solids, where each joint is, the air past it (m/s, body space), and how long it lasts (s). */
export interface Moment {
  solids: readonly Solid[];
  joint(j: number): Xform;
  air: V;
  time: number;
  /** Round its cycle (0..1): flutter keeps time with it, so a loop closes. */
  turn: number;
}

/** `drag`: how hard air takes cloth (1/s); `calm`: speed kept a step; `flutter`: share the air gusts by; `thick`: half a panel's thickness (m); `lap`: how far panels overlap; `give`: how near two points a row apart may fold. */
const CLOTH = { step: 1 / 60, fall: 9.8, drag: 2.4, calm: 0.965, flutter: 0.4, rounds: 7, thick: 0.009, lap: 1.14, give: 0.75, floor: 0.02, settle: 45 } as const;
/** Spots of a panel held off the body: its middle as it moves, its quarters too as it is painted. */
const MIDDLE = [[0.5, 0.5]] as const;
const SPOTS = [[0.5, 0.5], [0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]] as const;
const HEAD = new Set(['head']);

const mid = (...p: readonly V[]): V => [0, 1, 2].map((k) => p.reduce((s, q) => s + q[k]!, 0) / p.length) as V;
const minus = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: V): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V): V => {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** The panel stretched between four points of the net: its middle, axes and half sizes. */
function panel(a: V, b: V, c: V, d: V): Pick<Solid, 'c' | 'a' | 'size'> {
  const up = minus(mid(a, b), mid(c, d));
  const wide = minus(mid(a, c), mid(b, d));
  const y = unit(up);
  const x = unit(cross(y, unit(wide)));
  const z = cross(x, y);
  const turn: M3 = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
  return { c: mid(a, b, c, d), a: turn, size: [CLOTH.thick, (length(up) / 2) * CLOTH.lap, (length(wide) / 2) * CLOTH.lap] };
}

/** The panels of cloth part `p` as it is cut, hanging straight: what artGrow builds it from. */
export function clothPanels(p: ArtPart): (Pick<Solid, 'c' | 'a' | 'size'> & { row: number; col: number })[] {
  const k = p.cloth;
  if (!k) return [];
  const net = (r: number, c: number): V => {
    const h = k.hem[c]!;
    // Cut round at the corners.
    const edge = Math.abs((c / (k.hem.length - 1)) * 2 - 1);
    return [h[0], h[1] - (k.drop * (1 - 0.2 * edge * edge) * r) / k.rows, h[2] * (1 + ((k.flare - 1) * r) / k.rows)];
  };
  const out: ReturnType<typeof clothPanels> = [];
  for (let row = 0; row < k.rows; row++) for (let col = 0; col < k.hem.length - 1; col++) out.push({ ...panel(net(row, col), net(row, col + 1), net(row + 1, col), net(row + 1, col + 1)), row, col });
  return out;
}

const hung = new WeakMap<object, Hung[]>();
/** The cloths of a built body, their nets read back off the panels, so they are stretched as the body was. */
export function clothsOf(asm: Body): Hung[] {
  const had = hung.get(asm);
  if (had) return had;
  const by = new Map<number, number[]>();
  asm.solids.forEach((s, i) => s.cloth && by.set(s.joint, [...(by.get(s.joint) ?? []), i]));
  const out = [...by].map(([joint, panels]): Hung => {
    const k = asm.joints[joint]!.part.cloth!;
    const [rows, cols] = [k.rows, k.hem.length];
    const sum: V[] = Array.from({ length: (rows + 1) * cols }, () => [0, 0, 0]);
    const n = new Array<number>(sum.length).fill(0);
    for (const i of panels) {
      const s = asm.solids[i]!;
      const [row, col] = s.cloth!;
      for (const [r, c, u, w] of [[0, 0, 1, 1], [0, 1, 1, -1], [1, 0, -1, 1], [1, 1, -1, -1]] as const) {
        const q = (row + r) * cols + col + c;
        const [h, wd] = [(u * s.size[1]) / CLOTH.lap, (w * s.size[2]) / CLOTH.lap];
        for (let a = 0; a < 3; a++) sum[q]![a]! += s.c[a]! + s.a[a * 3 + 1]! * h + s.a[a * 3 + 2]! * wd;
        n[q]!++;
      }
    }
    return { joint, rows, cols, panels, net: sum.map((v, i) => [v[0] / n[i]!, v[1] / n[i]!, v[2] / n[i]!]), off: k.off };
  });
  hung.set(asm, out);
  return out;
}

/** What cloth is kept off: everything solid but the head and what lies on the cloth itself. */
const bodies = new WeakMap<object, number[]>();
function bodyOf(asm: Body): number[] {
  let had = bodies.get(asm);
  if (had) return had;
  const onHead = (j: number): boolean => {
    for (let i = j; i >= 0; i = asm.joints[i]!.parent) if (HEAD.has(asm.joints[i]!.part.act ?? '')) return true;
    return false;
  };
  had = asm.solids.flatMap((s, i) => (s.cloth || s.card || Math.max(...s.size) < 0.03 || onHead(s.joint) || asm.joints[s.joint]?.part.over === 'torso' ? [] : [i]));
  bodies.set(asm, had);
  return had;
}

/** The nearest spot `off` metres from the skin of solid `s` to a point within that of it (null: it is clear). */
function clearOf(p: V, s: Solid, off: number): V | null {
  const [dx, dy, dz] = [p[0] - s.c[0], p[1] - s.c[1], p[2] - s.c[2]];
  const a = s.a;
  let x = a[0]! * dx + a[3]! * dy + a[6]! * dz;
  let y = a[1]! * dx + a[4]! * dy + a[7]! * dz;
  let z = a[2]! * dx + a[5]! * dy + a[8]! * dz;
  const [sx, sy, sz] = s.size;
  const most = s.curve?.most ?? 1;
  if (Math.abs(y) >= sy + off || Math.abs(x) > sx * most + off || Math.abs(z) > sz * most + off) return null;
  if (s.shape === 'ball') {
    const r = Math.hypot(x / (sx + off), y / (sy + off), z / (sz + off));
    if (r >= 0.9999) return null;
    const k = 1 / Math.max(r, 1e-3);
    [x, y, z] = [x * k, y * k, z * k];
  } else if (s.shape === 'box') {
    if (sx + off - Math.abs(x) < sz + off - Math.abs(z)) x = (x < 0 ? -1 : 1) * (sx + off + 1e-4);
    else z = (z < 0 ? -1 : 1) * (sz + off + 1e-4);
  } else {
    const v = Math.max(-1, Math.min(1, y / sy));
    const c = s.curve ? Math.sqrt(Math.max(0, s.curve.k[0] + v * (s.curve.k[1] + v * s.curve.k[2]))) : 1;
    const r = Math.hypot(x / (sx * c + off), z / (sz * c + off));
    if (r >= 0.9999) return null;
    if (r < 1e-3) x = -(sx * c + off);
    else [x, z] = [x / r, z / r];
  }
  return [s.c[0] + a[0]! * x + a[1]! * y + a[2]! * z, s.c[1] + a[3]! * x + a[4]! * y + a[5]! * z, s.c[2] + a[6]! * x + a[7]! * y + a[8]! * z];
}
/** Moves point `p` out of solid `s`, never to the wrong side of it: where the nearest way out leads through the body, it goes out at the back (`rear`). */
function pushOut(p: V, s: Solid, off: number, rear: V): void {
  const to = clearOf(p, s, off);
  if (!to) return;
  if ((to[0] - p[0]) * rear[0] + (to[1] - p[1]) * rear[1] + (to[2] - p[2]) * rear[2] >= -0.002) return void ([p[0], p[1], p[2]] = to);
  for (let k = 0; k < 16 && clearOf(p, s, off); k++) for (let a = 0; a < 3; a++) p[a]! += rear[a]! * 0.025;
}

/** Runs cloth `h` through `moments` (having hung still in the first), and gives its points at the end of each. */
export function runCloth(asm: Body, h: Hung, moments: readonly Moment[]): V[][] {
  const { rows, cols, net } = h;
  const n = net.length;
  const first = moments[0]!;
  const put = (m: Moment, i: number): V => at(m.joint(h.joint), net[i]!);
  const p = net.map((_, i) => put(first, i));
  const was = p.map((q): V => [...q]);
  const ties: [number, number, number, boolean][] = [];
  const tie = (a: number, b: number, fold = false): void => void ties.push([a, b, length(minus(net[a]!, net[b]!)) * (fold ? CLOTH.give : 1), fold]);
  for (let r = 0; r <= rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (c + 1 < cols) tie(i, i + 1);
    if (r < rows) tie(i, i + cols);
    if (r < rows && c + 1 < cols) tie(i, i + cols + 1), tie(i + 1, i + cols);
    if (r + 2 <= rows) tie(i, i + 2 * cols, true);
    if (c + 2 < cols) tie(i, i + 2, true);
  }
  const own = bodyOf(asm);
  let pins = Array.from({ length: cols }, (_, i) => put(first, i));
  /** Points and the middles of the panels between them, all held off the body. */
  const clear = (near: readonly Solid[], rear: V, fine = false): void => {
    for (let i = cols; i < n; i++) {
      for (const s of near) pushOut(p[i]!, s, h.off, rear);
      if (p[i]![1] < CLOTH.floor) p[i]![1] = CLOTH.floor;
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c + 1 < cols; c++) {
      const i = r * cols + c;
      const four = [p[i]!, p[i + 1]!, p[i + cols]!, p[i + cols + 1]!];
      for (const [u, v] of fine ? SPOTS : MIDDLE) {
        const share = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
        const at0 = [0, 1, 2].map((a) => four.reduce((n, q, k) => n + q[a]! * share[k]!, 0)) as V;
        const to: V = [...at0];
        for (const s of near) pushOut(to, s, h.off * 0.8, rear);
        const by = minus(to, at0);
        if (!by[0] && !by[1] && !by[2]) continue;
        const free = share.map((w, k) => (r > 0 || k > 1 ? w : 0));
        const most = free.reduce((n, w) => n + w * w, 0);
        four.forEach((q, k) => by.forEach((d, a) => (q[a]! += (d * free[k]!) / most)));
      }
    }
  };
  const step = (m: Moment, to: V[], k: number, last = false): void => {
    const near = own.map((i) => m.solids[i]!);
    const a0 = m.joint(h.joint).a;
    const rear: V = [-a0[0]!, -a0[3]!, -a0[6]!];
    for (let i = 0; i < n; i++) {
      const q = p[i]!;
      const w = was[i]!;
      if (i < cols) {
        for (let a = 0; a < 3; a++) q[a] = pins[i]![a]! + (to[i]![a]! - pins[i]![a]!) * k;
        for (const s of near) pushOut(q, s, h.off, rear);
        continue;
      }
      const r = Math.floor(i / cols) / rows;
      const gust = 1 + CLOTH.flutter * Math.sin((m.turn - r * 0.8 + ((i % cols) / cols) * 0.35) * Math.PI * 2);
      for (let a = 0; a < 3; a++) {
        const v = (q[a]! - w[a]!) * CLOTH.calm;
        w[a] = q[a]!;
        q[a]! += v + (m.air[a]! * gust - v / CLOTH.step) * CLOTH.drag * CLOTH.step * CLOTH.step - (a === 1 ? CLOTH.fall * CLOTH.step * CLOTH.step : 0);
      }
    }
    for (let j = 0; j < CLOTH.rounds; j++) {
      for (const [a, b, l, fold] of ties) {
        const [s, t] = [p[a]!, p[b]!];
        const d = Math.hypot(t[0] - s[0], t[1] - s[1], t[2] - s[2]) || 1e-6;
        if (fold && d >= l) continue;
        const [fa, fb] = [a < cols ? 0 : 1, b < cols ? 0 : 1];
        if (!fa && !fb) continue;
        const g = ((d - l) / d / (fa + fb)) * (fold ? 0.4 : 1);
        for (let k = 0; k < 3; k++) {
          const e = (t[k]! - s[k]!) * g;
          s[k]! += e * fa;
          t[k]! -= e * fb;
        }
      }
      if (j % 3 === 0) clear(near, rear);
    }
    if (last) for (let j = 0; j < 8; j++) clear(near, rear, true);
  };
  for (let i = 0; i < CLOTH.settle; i++) step(first, pins, 1);
  return moments.map((m) => {
    const to = Array.from({ length: cols }, (_, i) => put(m, i));
    const steps = Math.max(2, Math.min(9, Math.round(m.time / CLOTH.step)));
    for (let k = 1; k <= steps; k++) step(m, to, k / steps, k === steps);
    pins = to;
    return p.map((q): V => [...q]);
  });
}

/** Lays cloth `h`'s panels between its points in a posed set of solids. */
export function drape(h: Hung, asm: Body, pts: readonly V[], out: Solid[]): void {
  for (const i of h.panels) {
    const [row, col] = asm.solids[i]!.cloth!;
    const q = row * h.cols + col;
    out[i] = { ...out[i]!, ...panel(pts[q]!, pts[q + 1]!, pts[q + h.cols]!, pts[q + h.cols + 1]!) };
  }
}
/** How far from the middle (m) its cloths can ever reach. */
export const clothReach = (asm: Body): number => clothsOf(asm).reduce((most, h) => Math.max(most, ...h.net.slice(0, h.cols).map((v, c) => Math.hypot(v[0], v[2]) + 0.85 * length(minus(v, h.net[h.rows * h.cols + c]!)))), 0);
