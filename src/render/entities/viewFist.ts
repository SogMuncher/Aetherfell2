// Your hands and forearms painted straight into the first-person view: a fist from behind or wrapped round what it holds, on a lit forearm in your sleeve or arm gear
import type { Surface } from '../vfx/glow';
import type { ArmLook, ArmSpan } from './viewArm';
import { AMB, ARM, armAt, BACK, BAR, DIF, GRIP, LX, LY, LZ, textured, type Lump } from './viewFistLook';

/** One hand to paint: its middle and size (px from middle to knuckles), side (-1 left, 1 right), its arm behind it and the light on it. */
export interface HandShot {
  x: number;
  y: number;
  size: number;
  side: number;
  /** Wrapped round something held, seen from beside it: the held thing's way on screen (unit, past the thumb). Null: the back of the fist. */
  grip: { x: number; y: number } | null;
  /** A bar through the fist (a glider's brake), packed colour. */
  bar?: number;
  r: number;
  g: number;
  b: number;
  arm: readonly ArmSpan[];
  arms: number;
}


/** `h` on a grid `g` times coarser. */
function scaled(h: HandShot, g: number): HandShot {
  for (let i = 0; i < h.arms; i++) {
    const a = h.arm[i] as ArmSpan;
    const o = cells[i] ?? (cells[i] = { ...a });
    o.x0 = a.x0 / g;
    o.y0 = a.y0 / g;
    o.r0 = a.r0 / g;
    o.x1 = a.x1 / g;
    o.y1 = a.y1 / g;
    o.r1 = a.r1 / g;
    o.t0 = a.t0;
    o.t1 = a.t1;
  }
  return { ...h, x: h.x / g, y: h.y / g, size: h.size / g, arm: cells };
}
const cells: ArmSpan[] = [];

let col = new Uint32Array(0);
let ids = new Uint8Array(0);
let row = new Uint32Array(0);

const ch = (c: number, s: number): number => (c >>> s) & 255;

/**
 * Paints hand `h` and its arm into the view in your own colours (`look`): lit from the upper left like every picture,
 * banded into a few shades, edged dark where it meets the scene and where parts lie over each other.
 * `cuff`: how much of the forearm shows bare skin below a plain sleeve.
 */
export function paintHand(vp: Surface, shot: HandShot, look: ArmLook, cuff: number, texels: number): void {
  // Painted on a coarser grid (`texels` from the middle to the knuckles), each cell a square of screen pixels, as pictures are.
  const g = Math.max(1, Math.floor(shot.size / texels));
  const h = g === 1 ? shot : scaled(shot, g);
  const W = Math.ceil(vp.width / g);
  const H = Math.ceil(vp.height / g);
  const s = h.size;
  // The box it can cover: the fist and every stretch of arm, cut to the view (one more pixel all round for the edge).
  let x0 = h.x - s * 1.7;
  let x1 = h.x + s * 1.7;
  let y0 = h.y - s * 1.7;
  let y1 = h.y + s * 1.7;
  for (let i = 0; i < h.arms; i++) {
    const a = h.arm[i] as ArmSpan;
    const r = Math.max(a.r0, a.r1);
    x0 = Math.min(x0, a.x0 - r, a.x1 - r);
    x1 = Math.max(x1, a.x0 + r, a.x1 + r);
    y0 = Math.min(y0, a.y0 - r, a.y1 - r);
    y1 = Math.max(y1, a.y0 + r, a.y1 + r);
  }
  const bx = Math.max(0, Math.floor(x0) - 1);
  const by = Math.max(0, Math.floor(y0) - 1);
  const bw = Math.min(W, Math.ceil(x1) + 2) - bx;
  const bh = Math.min(H, Math.ceil(y1) + 2) - by;
  if (bw <= 0 || bh <= 0) return;
  const n = bw * bh;
  if (col.length < n) {
    col = new Uint32Array(n * 2);
    ids = new Uint8Array(n * 2);
  }
  ids.fill(0, 0, n);
  if (row.length < bw) row = new Uint32Array(bw * 2);
  const put = (i: number, c: number, bright: number, glow: boolean): void => {
    let b = Math.round(Math.max(0.12, Math.min(1.45, bright)) * 9) / 9;
    if (glow) b = 1.3;
    // Shadows on skin and leather run warm, as light through them does.
    const warm = b < 0.75 ? 1 - (0.75 - b) * 0.25 : 1;
    const lr = glow ? 1 : h.r;
    const lg = glow ? 1 : h.g * warm;
    const lb = glow ? 1 : h.b * warm * warm;
    const r = Math.min(255, ch(c, 0) * b * lr);
    const g = Math.min(255, ch(c, 8) * b * lg);
    const bl = Math.min(255, ch(c, 16) * b * lb);
    col[i] = (0xff000000 | (bl << 16) | (g << 8) | r) >>> 0;
  };
  // --- The arm: each stretch a lit, tapering round limb.
  for (let k = 0; k < h.arms; k++) {
    const a = h.arm[k] as ArmSpan;
    const dx = a.x1 - a.x0;
    const dy = a.y1 - a.y0;
    const L2 = Math.max(1e-6, dx * dx + dy * dy);
    const L = Math.sqrt(L2);
    const qx = -dy / L;
    const qy = dx / L;
    const r = Math.max(a.r0, a.r1);
    const ax0 = Math.max(bx, Math.floor(Math.min(a.x0, a.x1) - r));
    const ax1 = Math.min(bx + bw - 1, Math.ceil(Math.max(a.x0, a.x1) + r));
    const ay0 = Math.max(by, Math.floor(Math.min(a.y0, a.y1) - r));
    const ay1 = Math.min(by + bh - 1, Math.ceil(Math.max(a.y0, a.y1) + r));
    // Each row only near where the limb's line crosses it (a steep limb would else walk its whole box).
    const steep = Math.abs(dy) > Math.abs(dx) * 0.25;
    const half = steep ? (r * L) / Math.abs(dy) + 1 : 0;
    for (let y = ay0; y <= ay1; y++) {
      let rx0 = ax0;
      let rx1 = ax1;
      if (steep) {
        const tc = Math.max(0, Math.min(1, (y + 0.5 - a.y0) / dy));
        const cx = a.x0 + dx * tc;
        rx0 = Math.max(ax0, Math.floor(cx - half - r));
        rx1 = Math.min(ax1, Math.ceil(cx + half + r));
      }
      for (let x = rx0; x <= rx1; x++) {
        const px = x + 0.5 - a.x0;
        const py = y + 0.5 - a.y0;
        const raw = (px * dx + py * dy) / L2;
        const t = raw < 0 ? 0 : raw > 1 ? 1 : raw;
        const rr = a.r0 + (a.r1 - a.r0) * t;
        const c = (px * qx + py * qy) / Math.max(0.5, rr);
        if (c * c >= 1) continue;
        // Round at its ends.
        if (raw !== t) {
          const ex = px - dx * t;
          const ey = py - dy * t;
          if (ex * ex + ey * ey > rr * rr) continue;
        }
        const i = (y - by) * bw + (x - bx);
        const nz = Math.sqrt(1 - c * c);
        const lam = Math.max(0, qx * c * LX + qy * c * LY + nz * LZ);
        const along = a.t0 + (a.t1 - a.t0) * t;
        const m = armAt(look, along, c, cuff);
        put(i, m.c, textured(m.tex, lam, Math.max(0, lam), along, c, x, y) * (0.82 + 0.18 * nz), m.tex === 'glow');
        ids[i] = ARM;
      }
    }
  }
  // --- The hand: lumps in its own axes, the wrist's way down the arm and the thumb's way across.
  const first = h.arms > 0 ? (h.arm[0] as ArmSpan) : null;
  let vx = first ? first.x1 - first.x0 : h.side * 0.35;
  let vy = first ? first.y1 - first.y0 : 1;
  let vl = Math.hypot(vx, vy) || 1;
  vx /= vl;
  vy /= vl;
  let tx: number;
  let ty: number;
  if (h.grip) {
    tx = h.grip.x;
    ty = h.grip.y;
    // The wrist lies square to what is held, on the side the arm comes from.
    const d = vx * tx + vy * ty;
    vx -= tx * d;
    vy -= ty * d;
    vl = Math.hypot(vx, vy);
    if (vl < 0.2) {
      vx = -ty;
      vy = tx;
      if (vy < 0) {
        vx = -vx;
        vy = -vy;
      }
      vl = 1;
    }
    vx /= vl;
    vy /= vl;
  } else {
    tx = -vy * h.side;
    ty = vx * h.side;
  }
  const lumps = h.grip ? GRIP : BACK;
  const hx0 = Math.max(bx, Math.floor(h.x - s * 1.6));
  const hx1 = Math.min(bx + bw - 1, Math.ceil(h.x + s * 1.6));
  const hy0 = Math.max(by, Math.floor(h.y - s * 1.6));
  const hy1 = Math.min(by + bh - 1, Math.ceil(h.y + s * 1.6));
  const piece = look.piece;
  const cover = piece ? look.overHand : 0;
  const nail = (((ch(look.skin, 0) + 255) >> 1) | (((ch(look.skin, 8) + 230) >> 1) << 8) | (((ch(look.skin, 16) + 220) >> 1) << 16) | 0xff000000) >>> 0;
  for (let y = hy0; y <= hy1; y++) {
    for (let x = hx0; x <= hx1; x++) {
      const ox = x + 0.5 - h.x;
      const oy = y + 0.5 - h.y;
      const u = (ox * tx + oy * ty) / s;
      const v = (ox * vx + oy * vy) / s;
      const i = (y - by) * bw + (x - bx);
      // A bar held: a short round rod through the fist, under the fingers.
      if (h.bar !== undefined && Math.abs(v + 0.4) < 0.2 && Math.abs(u) < 1.35) {
        const c = (v + 0.4) / 0.2;
        const nz = Math.sqrt(Math.max(0, 1 - c * c));
        put(i, h.bar, AMB + DIF * Math.max(0, vx * c * LX + vy * c * LY + nz * LZ), false);
        ids[i] = BAR;
      }
      for (let k = lumps.length - 1; k >= 0; k--) {
        const q = lumps[k] as Lump;
        let du = u - q.u;
        let dv = v - q.v;
        if (q.rs) {
          const a = du * q.rc - dv * q.rs;
          dv = du * q.rs + dv * q.rc;
          du = a;
        }
        const nu = du / q.ru;
        const nv = dv / q.rv;
        const au = nu < 0 ? -nu : nu;
        const av = nv < 0 ? -nv : nv;
        if (au > 1 || av > 1) continue;
        const u2 = au * au;
        const v2 = av * av;
        if ((q.p === 2 ? u2 + v2 : u2 * u2 + v2 * v2) > 1) continue;
        // A dome over the lump: its slope turned back onto the screen.
        const sx = (nu * tx + nv * vx) * 0.8;
        const sy = (nu * ty + nv * vy) * 0.8;
        const nz = Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy));
        const lam = Math.max(0, sx * LX + sy * LY + nz * LZ);
        const covered = q.back && cover > 0 && v > 0.95 - cover * 1.7;
        if (covered && piece) {
          put(i, piece.colour('shell'), textured(piece.surface, lam, lam, v * 0.35, u * 0.3, x, y) * q.tone, false);
        } else {
          // Fingertips curl away into shadow.
          const curl = h.grip && q.id >= 3 && q.id <= 6 && nv < -0.55 ? 0.82 : 1;
          put(i, q.nail ? nail : look.skin, textured('skin', lam, lam, 0, 0, x, y) * q.tone * curl, false);
        }
        ids[i] = q.id;
        break;
      }
    }
  }
  // --- Onto the view: a dark rim outside, a darker line along the edge of each part that lies over another.
  const px = vp.pixels;
  const VW = vp.width;
  const VH = vp.height;
  // Each row of cells: its colours worked out once, painted into the first screen row, then copied down the rest.
  for (let y = 0; y < bh; y++) {
    const yy = by + y;
    if (yy < 0 || yy >= H) continue;
    let any = false;
    for (let x = 0; x < bw; x++) {
      const i = y * bw + x;
      const id = ids[i] as number;
      const l = x > 0 ? (ids[i - 1] as number) : 0;
      const r = x < bw - 1 ? (ids[i + 1] as number) : 0;
      const u = y > 0 ? (ids[i - bw] as number) : 0;
      const d = y < bh - 1 ? (ids[i + bw] as number) : 0;
      let c = 0;
      if (id === 0) {
        if (l || r || u || d) {
          const k = col[l ? i - 1 : r ? i + 1 : u ? i - bw : i + bw] as number;
          c = (0xff000000 | (((ch(k, 16) * 0.28) | 0) << 16) | (((ch(k, 8) * 0.25) | 0) << 8) | ((ch(k, 0) * 0.25) | 0)) >>> 0;
        }
      } else {
        c = col[i] as number;
        if ((l && l < id) || (r && r < id) || (u && u < id) || (d && d < id)) c = (0xff000000 | (((ch(c, 16) * 0.66) | 0) << 16) | (((ch(c, 8) * 0.64) | 0) << 8) | ((ch(c, 0) * 0.66) | 0)) >>> 0;
      }
      row[x] = c;
      if (c) any = true;
    }
    if (!any) continue;
    const sy = yy * g;
    const ey = Math.min(VH, sy + g);
    const top = sy * VW;
    for (let x = 0; x < bw; x++) {
      const c = row[x] as number;
      if (!c) continue;
      const x0 = (bx + x) * g;
      const x1 = Math.min(VW, x0 + g);
      for (let o = top + x0; o < top + x1; o++) px[o] = c;
    }
    // The same row again below, run by run of painted cells (so whatever lies between shows through).
    for (let x = 0; x < bw; ) {
      if (!row[x]) {
        x++;
        continue;
      }
      let e = x;
      while (e < bw && row[e]) e++;
      const a = top + (bx + x) * g;
      const b = top + Math.min(VW, (bx + e) * g);
      for (let yr = sy + 1; yr < ey; yr++) px.copyWithin(a + (yr - sy) * VW, a, b);
      x = e;
    }
  }
}
