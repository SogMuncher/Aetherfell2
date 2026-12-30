// Judges how well a body's blows read from outside: films it in the real sim facing you, and measures the outline of each wind-up against its stance and the other wind-ups, and how smoothly the pictures follow on. Pass marks in BLOW_MARKS
import { CONTENT, dirAngle } from '../../src/content';
import { ArtSprites } from '../../src/render/entities/artSprites';
import { artPaintBudget } from '../../src/render/entities/assembler';
import { colourAt } from '../../src/render/vfx/crumble';
import type { ArtDef, SwingDir } from '../../src/types';
import { png } from '../shotPng';
import { run } from '../smokeKit';
import { flatWorld, stage } from './stage';

export const BLOW_MARKS = {
  /** Share of the outline (body and weapon) a held wind-up changes from the stance, and by which any two wind-ups differ. */
  loud: 0.3, apart: 0.25,
  /** A beast has no arms to tell its blows apart by: only that it is about to strike must show. */
  beast: 0.15,
  /** The same for a guard held up against each way of striking. */
  guard: 0.12,
  /** Different pictures shown a second while it moves, and the most of the outline that may change from one to the next (the cut itself apart). */
  rate: 6, jump: 0.45,
} as const;
/** The ways told apart; the diagonals lie between them. */
const WAYS: readonly SwingDir[] = ['overhead', 'thrust', 'left', 'right'];
const [W, H, FOOT] = [92, 76, 6];

type Phase = 'stance' | 'wind' | 'held' | 'cut' | 'after';
interface Shot { phase: Phase; px: Uint32Array; pic: unknown }
export interface BlowFilm { who: string; armed: boolean; blows: Record<string, Shot[]>; guards: Record<string, Uint32Array> }

const kept: { w?: ReturnType<typeof flatWorld> } = {};
/** `dir` = the side seen: 2 = face on (where the one it strikes at stands), 0 = from its side. `walk`: striking while it closes in. */
export function filmBlows(who: string, holds: string | undefined, dir = 2, ways: readonly SwingDir[] = WAYS): BlowFilm {
  artPaintBudget(1e9);
  kept.w ??= flatWorld();
  const { sim, me, who: e } = stage({ who, far: '3', ...(holds ? { holds } : {}) }, kept.w);
  const a = e.actor!;
  const id = CONTENT.things[who]?.sprite as string;
  const art = new ArtSprites();
  let time = 100;
  const spot = { ...e.pos };
  const keep = (): void => {
    Object.assign(e.pos, spot);
    e.vel.x = e.vel.y = 0;
    e.angle = Math.PI;
    a.sheet.stamina = 100;
    if (e.ai) Object.assign(e.ai, { think: 1e9, mode: 'spar', target: me.id });
    me.hp = me.maxHp;
    e.status = {};
  };
  const shoot = (ahead = 0): { px: Uint32Array; pic: unknown } => {
    const world = { tiles: sim.tiles, wind: { x: 0, y: 0 }, things: sim.state.entities, tick: sim.state.tick, ahead };
    const { sprite: s, colours } = art.pick(e, id, CONTENT.art[id] as ArtDef, { dir }, time, world);
    const px = new Uint32Array(W * H);
    const [x0, y0] = [Math.floor((W - s.w) / 2), H - FOOT - s.h + Math.round((s.foot ?? 0) * (s.h / Math.max(0.01, s.worldH)))];
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
      const c = colourAt(s, y * s.w + x, colours);
      if (c >= 0 && x + x0 >= 0 && x + x0 < W && y + y0 >= 0 && y + y0 < H) px[(y + y0) * W + x + x0] = (c | 0xff000000) >>> 0;
    }
    return { px, pic: s };
  };
  const blows: BlowFilm['blows'] = {};
  for (const way of ways) {
    const shots: Shot[] = [];
    let went: SwingDir = way;
    for (let k = 0; k < 14; k++) keep(), (a.wantGuard = false), run(sim, 1), (time += 0.05);
    keep();
    shots.push({ phase: 'stance', ...shoot() });
    a.wantSwing = dirAngle(way);
    a.wantCharge = CONTENT.rules.combat.charge.full + 4;
    for (let t = 0; t < 90; t++) {
      keep();
      run(sim, 1);
      const phase: Phase | undefined = a.charge ? (a.charge.t >= CONTENT.rules.combat.charge.full * 0.5 ? 'held' : 'wind') : a.swing ? (a.swing.t < a.swing.strikeAt ? 'cut' : 'after') : undefined;
      if (!phase) {
        if (t > 4) break;
        continue;
      }
      went = a.charge?.dir ?? went;
      for (let f = 0; f < 3; f++) shots.push({ phase, ...shoot((e.freeze ?? 0) > 0 ? 0 : f / 3) }), (time += 1 / 60);
    }
    shots.push({ phase: 'stance', ...shoot() });
    // A weapon not made for this way strikes the nearest way it is: that is judged once.
    if (!(went in blows)) blows[went] = shots;
  }
  const guards: BlowFilm['guards'] = {};
  if (holds) for (const way of [null, 'left', 'right', 'thrust'] as const) {
    for (let k = 0; k < 8; k++) {
      keep();
      a.wantGuard = true;
      a.wantGuardAngle = way === null ? null : dirAngle(way);
      run(sim, 1);
      time += 0.05;
    }
    guards[`${a.guard}`] = shoot().px;
  }
  a.wantGuard = false;
  sim.state.entities.delete(e.id);
  return { who, armed: !!holds, blows, guards };
}

/** Share of two outlines laid foot on foot that is not in both. */
export function outlineChange(a: Uint32Array, b: Uint32Array): number {
  let [both, either] = [0, 0];
  for (let i = 0; i < a.length; i++) {
    if (a[i] || b[i]) either++;
    if (a[i] && b[i]) both++;
  }
  return either ? 1 - both / either : 0;
}

export function judgeBlows(f: BlowFilm): { numbers: string; bad: string[] } {
  const bad: string[] = [];
  const M = BLOW_MARKS;
  const ways = Object.keys(f.blows);
  const shots = (w: string): Shot[] => f.blows[w] ?? [];
  const held = (w: string): Uint32Array => (shots(w).filter((s) => s.phase === 'held').at(-1) ?? shots(w)[0]!).px;
  const loud = ways.map((w) => outlineChange(shots(w)[0]!.px, held(w)));
  const pairs = ways.flatMap((w, i) => ways.slice(i + 1).map((o): [string, number] => [`${w}/${o}`, outlineChange(held(w), held(o))]));
  const [pair, apart] = pairs.sort((x, y) => x[1] - y[1])[0] ?? ['', 1];
  const arms = f.armed;
  const rates: number[] = [];
  let [jump, at] = [0, ''];
  for (const w of ways) {
    const moving = shots(w).filter((s) => s.phase !== 'held' && s.phase !== 'stance');
    let n = 0;
    moving.forEach((s, i) => {
      const was = moving[i - 1];
      if (!was || was.pic === s.pic) return;
      n++;
      const d = outlineChange(was.px, s.px);
      if (s.phase !== 'cut' && was.phase !== 'cut' && d > jump) [jump, at] = [d, `${w} ${was.phase}>${s.phase}`];
    });
    rates.push(n / (moving.length / 60));
  }
  const rate = Math.min(...rates);
  const least = Math.min(...loud);
  if (least < (arms ? M.loud : M.beast)) bad.push(`wind-up ${ways[loud.indexOf(least)]} hardly shows`);
  if (arms && apart < M.apart) bad.push(`wind-ups look alike (${pair})`);
  if (rate < M.rate) bad.push('few pictures');
  if (jump > M.jump) bad.push('jumps');
  const g = Object.entries(f.guards);
  const gs = g.flatMap(([w, p], i) => [[`${w}/stance`, outlineChange(p, shots(ways[0]!)[0]!.px)] as const, ...g.slice(i + 1).map(([o, q]) => [`${w}/${o}`, outlineChange(p, q)] as const)]).sort((x, y) => x[1] - y[1]);
  if (gs[0] && gs[0][1] < M.guard) bad.push(`guards look alike (${gs[0][0]})`);
  const pc = (v: number): string => `${Math.round(v * 100)}%`;
  return { bad, numbers: `wind-ups change the outline ${ways.map((w, i) => `${w} ${pc(loud[i] ?? 0)}`).join(', ')}; nearest two ${pair} ${pc(apart)}; ${rate.toFixed(0)} pictures a second, biggest step ${pc(jump)} (${at})${gs[0] ? `; guards ${gs[0][0]} ${pc(gs[0][1])}` : ''}` };
}

/** A row for each blow: its stance, then its pictures in order; the last row its guards. */
export function blowSheet(f: BlowFilm, scale = 2): Uint8Array {
  const rows = Object.values(f.blows).map((shots) => {
    const uniq = shots.filter((s, i) => i === 0 || s.pic !== shots[i - 1]?.pic);
    const firstHeld = uniq.findIndex((s) => s.phase === 'held');
    return uniq.filter((s, i) => s.phase !== 'held' || i < firstHeld + 2);
  }).map((r) => r.map((s) => s.px));
  if (Object.keys(f.guards).length) rows.push(Object.values(f.guards));
  const cols = Math.max(...rows.map((r) => r.length));
  const out = new Uint32Array(W * cols * H * rows.length);
  rows.forEach((r, j) => r.forEach((px, i) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[(j * H + y) * W * cols + i * W + x] = px[y * W + x] || (x === 0 || y === 0 ? 0xff505050 : y >= H - FOOT ? 0xff6f8f78 : 0xffb0b8b0);
  }));
  return png(W * cols, H * rows.length, out, scale);
}
