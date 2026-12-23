// Spell motes: the bloom of a bolt bursting, cones, novas, wards, the casting hand and a bolt's trail, all from the spell's blended look
import type { MoteLook, SpellLook, SpellPart } from '../../types';
import { SPELL_OPACITY } from '../../content/particles';
import { TAU } from './particleKinds';

/** Where spell motes go (the particle system) and its running clock in seconds. */
export interface SpellSink {
  mote(m: MoteLook, x: number, y: number, z: number, vx: number, vy: number, vz: number, sizeMul?: number, lifeMul?: number): void;
  readonly clock: number;
  /** How solid the motes added next are (set per spell part by `see`). */
  opacity: number;
}

function see(out: SpellSink, look: SpellLook, part: SpellPart): void {
  out.opacity = look.anchors?.includes(part) ? 1 : SPELL_OPACITY[part];
}

/** The hand's glint lasts at least this (s): a quick element's own motes are gone before the eye finds them. */
const HAND_SECS = 0.28;

/**
 * One mote, drawn as a dash of `streak` pixels laid back along its flight so wind, rays and shards
 * read as lines instead of loose flecks. The dash shortens for slow motes; its tail fades first.
 */
function emit(out: SpellSink, m: MoteLook, x: number, y: number, z: number, vx: number, vy: number, vz: number, sizeMul = 1, lifeMul = 1): void {
  out.mote(m, x, y, z, vx, vy, vz, sizeMul, lifeMul);
  const sp = Math.hypot(vx, vy, vz);
  const n = Math.round(m.streak * Math.min(1, sp / 6));
  if (n < 2) return;
  const gap = Math.max(0.08, m.size * sizeMul) / sp;
  for (let i = 1; i < n; i++) out.mote(m, x - vx * gap * i, y - vy * gap * i, z - vz * gap * i, vx, vy, vz, sizeMul, lifeMul * (1 - (i / n) * 0.5));
}

/**
 * Motes thrown out from a point. `upward` in the look decides the bloom: a fountain (flames,
 * splashes), a ball (frost shards) or a flat ring along the ground (dust, wind).
 */
function bloom(out: SpellSink, m: MoteLook, x: number, y: number, z: number, count: number, speed: number): void {
  const up = Math.max(-1, Math.min(1, m.upward));
  for (let i = 0; i < count; i++) {
    // Random direction on a sphere, then bent by `upward`.
    const a = Math.random() * TAU;
    let dz = Math.random() * 2 - 1;
    let h = Math.sqrt(1 - dz * dz);
    if (up > 0) {
      dz = dz * (1 - up) + up * (0.5 + Math.random() * 0.5);
      h *= 1 - up * 0.55;
    } else if (up < 0) {
      dz *= 1 + up;
      h = h * (1 + up) - up;
    }
    const s = speed * (0.35 + Math.random() * 0.65);
    emit(out, m, x, y, z, Math.cos(a) * h * s, Math.sin(a) * h * s, dz * s);
  }
}

/** Initial speed that carries a mote `dist` metres in `secs` against its own drag. */
function reach(m: MoteLook, dist: number, secs: number): number {
  const k = m.drag;
  if (k < 0.05) return dist / secs;
  return (dist * k) / (1 - Math.exp(-k * secs));
}

/**
 * An even ring of motes rolling out from a point to `radius`, all at one speed so it stays a crisp
 * ring instead of a smear. `zs` spreads it in height; `twist` spins it one way or the other.
 */
function ring(out: SpellSink, m: MoteLook, x: number, y: number, z: number, n: number, radius: number, secs: number, zs: number, twist: number, vz: number): void {
  const s = reach(m, radius, secs);
  const off = Math.random() * TAU;
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * TAU + (Math.random() - 0.5) * (TAU / n) * 0.5;
    const c = Math.cos(a);
    const d = Math.sin(a);
    const k = s * (0.96 + Math.random() * 0.08);
    emit(out, m, x + c * 0.3, y + d * 0.3, z + (Math.random() - 0.5) * zs, c * k - d * k * twist, d * k + c * k * twist, vz);
  }
}

/** Where a bolt bursts. Bigger bursts throw more motes further, and wide ones send a ring rolling along the ground. */
export function spellBurst(out: SpellSink, look: SpellLook, x: number, y: number, z: number, radius: number): void {
  const m = look.motes;
  see(out, look, 'burst');
  const scale = Math.min(2.5, 0.6 + radius * 0.4);
  bloom(out, m, x, y, z, Math.round(m.density * scale), m.spread * (0.6 + radius * 0.3));
  const w = look.wake;
  see(out, look, 'wake');
  if (w) {
    bloom(out, w, x, y, z, Math.round(w.density * scale * 0.7), w.spread * (0.6 + radius * 0.3));
    if (radius >= 1.4) ring(out, w, x, y, z + 0.1, Math.round(10 + radius * 8), radius, w.life * 0.7, 0.15, 0, Math.max(0, w.upward));
  }
  // A brief bright heart where it struck, and a few quick flecks flashing out of it.
  out.mote(m, x, y, z, 0, 0, 0, 2.6, 0.35);
  ring(out, m, x, y, z, Math.round(6 + radius * 4), radius * 0.8, m.life * 0.4, 0.4, 0, m.upward * 2);
}

/**
 * A gust or wave: a sheet of motes already spread through the near part of the cone, all racing
 * out to its far edge, so the whole cone fills at once and sweeps forward. It is a cone in height
 * too, widening with distance. The wake is lifted off the ground it swept.
 */
export function spellCone(out: SpellSink, look: SpellLook, x: number, y: number, z: number, angle: number, range: number, width: number): void {
  const m = look.motes;
  see(out, look, 'cone');
  const half = Math.acos(Math.max(-1, Math.min(1, width)));
  const tall = Math.min(0.35, Math.tan(Math.min(half, 1.2)) * 0.4);
  const n = Math.round(m.density * 1.4 * Math.min(2, range / 6));
  const t = m.life * 0.8;
  for (let i = 0; i < n; i++) {
    const a = angle + (Math.random() * 2 - 1) * half * (0.3 + Math.random() * 0.7);
    const r0 = 0.5 + Math.random() * range * 0.35;
    const s = reach(m, Math.max(0.5, range - r0) * (0.7 + Math.random() * 0.3), t);
    const dz = (Math.random() - 0.5) * 2 * tall;
    emit(out, m, x + Math.cos(a) * r0, y + Math.sin(a) * r0, z + dz * r0, Math.cos(a) * s, Math.sin(a) * s, dz * s + m.upward * 1.5);
  }
  const w = look.wake;
  see(out, look, 'wake');
  if (!w) return;
  const nw = Math.round(w.density * 1.5 * Math.min(2, range / 6));
  for (let i = 0; i < nw; i++) {
    const a = angle + (Math.random() * 2 - 1) * half;
    const d = 1 + Math.random() * range;
    const s = w.spread * (0.3 + Math.random() * 0.4);
    emit(out, w, x + Math.cos(a) * d, y + Math.sin(a) * d, z - 1.2 + Math.random() * 0.3, Math.cos(a) * s, Math.sin(a) * s, Math.max(0.1, w.upward) * (1 + Math.random() * 2), 1, 0.6 + (d / range) * 0.6);
  }
}

/**
 * A nova: a crisp ring at chest height rolling out to the edge with a slower echo inside it, a
 * shock ring of the wake along the ground, and a spout flung up from where the caster stands.
 */
export function spellNova(out: SpellSink, look: SpellLook, x: number, y: number, z: number, radius: number): void {
  const m = look.motes;
  see(out, look, 'nova');
  const n = Math.round(m.density * 1.6 + radius * 8);
  const twist = (look.seed - 0.5) * 0.5;
  ring(out, m, x, y, z + 0.9, n, radius, m.life * 0.7, 0.5, twist, m.upward);
  ring(out, m, x, y, z + 0.6, Math.round(n * 0.45), radius * 0.6, m.life * 0.8, 0.3, -twist, m.upward * 2);
  for (let i = Math.round(m.density * 0.3); i > 0; i--) {
    const a = Math.random() * TAU;
    const s = 0.5 + Math.random() * 1.5;
    emit(out, m, x, y, z + 0.4, Math.cos(a) * s, Math.sin(a) * s, 2 + Math.random() * 3 + Math.max(0, m.upward) * 3, 1, 0.8);
  }
  const w = look.wake;
  see(out, look, 'wake');
  if (!w) return;
  ring(out, w, x, y, z + 0.1, Math.round(w.density * 2 + radius * 6), radius * 1.05, w.life * 0.6, 0.1, 0, Math.max(0, w.upward));
}

/** A shimmer winding up around the caster in a helix and drawing in to the body. */
export function spellWard(out: SpellSink, look: SpellLook, x: number, y: number, z: number): void {
  const m = look.motes;
  see(out, look, 'ward');
  const n = Math.round(m.density * 1.4);
  const dir = look.seed < 0.5 ? -1 : 1;
  const turns = 2 + look.strands * 0.5;
  for (let i = 0; i < n; i++) {
    const f = i / n;
    const a = f * TAU * turns + (Math.random() - 0.5) * 0.3;
    const r = 0.95 - f * 0.35;
    const s = 1.4 + m.spread * 0.3;
    // Tangential plus a pull inwards: they wind around you as they close in.
    const vx = -Math.sin(a) * s * dir - Math.cos(a) * 0.9;
    const vy = Math.cos(a) * s * dir - Math.sin(a) * 0.9;
    emit(out, m, x + Math.cos(a) * r, y + Math.sin(a) * r, z + 0.1 + f * 1.8, vx, vy, 0.4 + Math.max(0, m.upward) * 0.8, 0.8, 0.7 + f * 0.4);
  }
  const w = look.wake;
  see(out, look, 'wake');
  if (w) ring(out, w, x, y, z + 0.1, Math.round(w.density * 1.5), 1.2, w.life * 0.6, 0.1, dir * 0.3, Math.max(0.2, w.upward));
}

/** A puff at the caster's hand as the spell leaves it. */
export function spellHand(out: SpellSink, look: SpellLook, x: number, y: number, z: number, angle: number): void {
  const m = look.motes;
  see(out, look, 'hand');
  const hx = x + Math.cos(angle) * 0.55;
  const hy = y + Math.sin(angle) * 0.55;
  const n = Math.max(3, Math.round(m.density * 0.2));
  for (let i = 0; i < n; i++) {
    const a = angle + (Math.random() - 0.5) * 1.6;
    const s = 0.5 + Math.random() * 1.5;
    emit(out, m, hx, hy, z + 1.35, Math.cos(a) * s, Math.sin(a) * s, (Math.random() - 0.3) * 1.2, 0.6, Math.max(0.4, HAND_SECS / m.life));
  }
}

/**
 * A bolt in flight: a bright body, strands twisting around its path (count, speed and turn
 * direction come from the look and its seed), loose motes shed behind and the wake trailing.
 */
export function spellTrail(out: SpellSink, look: SpellLook, id: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, dt: number): void {
  const m = look.motes;
  see(out, look, 'body');
  // The body: a short-lived mote right on the bolt every frame.
  out.mote(m, x, y, z, 0, 0, 0, 2.2, 0.15);
  const sp = Math.hypot(vx, vy, vz) || 1;
  // A frame perpendicular to the flight path for the strands.
  const hl = Math.hypot(vx, vy) || 1;
  const sx = -vy / hl;
  const sy = vx / hl;
  const n = look.strands;
  see(out, look, 'strand');
  if (n > 0) {
    const turn = (look.seed < 0.5 ? -1 : 1) * (7 + look.seed * 8 + m.swirl * 4);
    const rad = 0.1 + m.size * 0.6;
    for (let k = 0; k < n; k++) {
      const ph = out.clock * turn + (k / n) * TAU + id * 0.7;
      const c = Math.cos(ph) * rad;
      const s = Math.sin(ph) * rad;
      out.mote(m, x + sx * c, y + sy * c, z + s, -vx * 0.05, -vy * 0.05, -vz * 0.05, 0.6, 0.45);
    }
  }
  see(out, look, 'shed');
  // Loose motes shed behind, more for dense looks and faster bolts.
  let shed = m.density * dt * (2 + sp * 0.08);
  while (shed > 0) {
    if (shed < 1 && Math.random() > shed) break;
    shed -= 1;
    const j = m.spread * 0.25;
    emit(out, m, x - vx * dt * Math.random(), y - vy * dt * Math.random(), z - vz * dt * Math.random(), -vx * 0.08 + (Math.random() - 0.5) * j, -vy * 0.08 + (Math.random() - 0.5) * j, (Math.random() - 0.5) * j, 0.8, 0.6);
  }
  const w = look.wake;
  see(out, look, 'wake');
  if (w && Math.random() < w.density * dt * 1.5) out.mote(w, x, y, z, -vx * 0.03, -vy * 0.03, 0, 0.6, 0.6);
}

/**
 * A beam: motes strung along the line from hand to target, kinked sideways by the look's jitter
 * (lightning forks into a jagged crack, fire stays a straight lance), flung out a little as it fades.
 */
export function spellBeam(out: SpellSink, look: SpellLook, x: number, y: number, z: number, tx: number, ty: number, tz: number): void {
  const m = look.motes;
  see(out, look, 'beam');
  const len = Math.hypot(tx - x, ty - y, tz - z);
  const n = Math.max(4, Math.round(len * 5));
  const kink = Math.min(0.5, m.jitter * 0.06 + 0.03);
  let ox = 0;
  let oy = 0;
  let oz = 0;
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    // A random walk sideways, pulled back to the line at both ends.
    ox = (ox + (Math.random() - 0.5) * kink) * (1 - f * f * 0.5);
    oy = (oy + (Math.random() - 0.5) * kink) * (1 - f * f * 0.5);
    oz = (oz + (Math.random() - 0.5) * kink) * (1 - f * f * 0.5);
    const s = m.spread * 0.15;
    out.mote(m, x + (tx - x) * f + ox, y + (ty - y) * f + oy, z + (tz - z) * f + oz, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.3) * s, 1.1, 0.5);
  }
  const w = look.wake;
  see(out, look, 'wake');
  if (w) for (let i = 0; i < n / 3; i++) {
    const f = Math.random();
    out.mote(w, x + (tx - x) * f, y + (ty - y) * f, z + (tz - z) * f, 0, 0, 0.2, 1, 0.8);
  }
}

/** A spell soaked into a body or a held weapon: a few motes rising off it each frame. */
export function spellGlow(out: SpellSink, look: SpellLook, x: number, y: number, z: number, radius: number, height: number, dt: number): void {
  const m = look.motes;
  see(out, look, 'glow');
  let k = m.density * dt * 0.6;
  while (k > 0) {
    if (k < 1 && Math.random() > k) break;
    k -= 1;
    const a = Math.random() * TAU;
    emit(out, m, x + Math.cos(a) * radius, y + Math.sin(a) * radius, z + Math.random() * height, Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.4 + Math.max(0, m.upward), 0.7, 0.7);
  }
}
