import { clock, tape, advance, bufs, used } from './tape';
import { world, spawner, makeRng } from 'REPO/scripts/smokeKit';
import { find, visit, run } from 'REPO/scripts/siteKit';
import { flatten } from 'REPO/scripts/matterKit';
import { tileCode } from 'REPO/src/content/tiles';
import { GameAudio } from 'REPO/src/audio/gameAudio';
import { Emitters } from 'REPO/src/audio/emitters';
import { AudioEngine } from 'REPO/src/audio/engine';
import type { SimEvent } from 'REPO/src/types';
import { writeFileSync } from 'node:fs';
const rng = makeRng(77); Math.random = rng.next ? () => rng.next() : (rng as any);
const KIND = process.env.KIND ?? 'city', SECS = Number(process.env.SECS ?? 30);
// --- counting
const E = Emitters.prototype as any, G = AudioEngine.prototype as any;
interface Tk { label: string; score: number; t: number; prio: number; twin?: boolean }
const info = new WeakMap<object, Tk>();
const C: Record<string, number> = {}; const add = (k: string, n = 1) => { C[k] = (C[k] ?? 0) + n; };
const by: Record<string, Record<string, number>> = {}; const addBy = (g: string, k: string) => { (by[g] ??= {})[k] = (by[g][k] ?? 0) + 1; };
const label = () => { const s = (new Error().stack ?? '').split('\n').slice(3, 14).map((l) => l.match(/at (?:new )?([\w$.]+)/)?.[1] ?? '').filter((n) => n && !/take|spatial|\.at$|pin|admit|tone|burst|_?GameAudio\.(update|onEvent)/.test(n)); return s.slice(0, 2).join('<'); };
const cuts: { left: number; len: number; score: number; label: string; by: string }[] = [];
const take = E.take; let cur = '';
E.take = function (p: any) { cur = label(); add('asked'); addBy('asked', cur); const g = take.call(this, p); if (g) { const u = this.uses.get(g); info.set(u, { label: cur, score: u.score, t: clock.t, prio: p.prio }); if (u.twin) info.set(u.twin, { label: cur + '*', score: u.twin.score, t: clock.t, prio: p.prio, twin: true }); } else addBy('refused', cur); return g; };
const free = E.free;
E.free = function (s: any, now: number) { const o = s.use; if (o && o.until > now) { const i = info.get(o); cuts.push({ left: o.until - now, len: o.until - (i?.t ?? 0), score: o.score, label: i?.label ?? '?', by: cur }); } return free.call(this, s, now); };
const admit = G.admit;
G.admit = function (d: any, end: number) { const ok = admit.call(this, d, end); add(ok ? 'parts' : 'partsRefused'); const u = this.emitters.uses.get(d); if (u && u.slot.use !== u) add('partsIntoRobbedChannel'); if (!ok) { const i = u && info.get(u); addBy('partsRefused', i?.label ?? 'loose'); if (i) (i as any).cutParts = true; } return ok; };
// --- world
const { sim, me } = world(); me.hp = me.maxHp = 1e9;
const { spawn } = spawner(sim);
const fight = (cx: number, cy: number, n: number) => {
  const mk = (t: string, i: number, dx: number) => { const x = cx + dx, y = cy + (i - n / 2) * 1.4, z = sim.tiles.ground(x, y); const e = spawn(t, x, y, { z, prevZ: z }); e.hp = e.maxHp = e.maxHp * 4; return e; };
  const A = Array.from({ length: n }, (_, i) => mk('guard', i, -4)), B = Array.from({ length: n }, (_, i) => mk('raider', i, 4));
  for (const e of A) for (const f of B) { if (e.ai) e.ai.feels = { ...(e.ai.feels ?? {}), [f.id]: -1 }; if (f.ai) f.ai.feels = { ...(f.ai.feels ?? {}), [e.id]: -1 }; }
};
if (KIND.startsWith('city')) {
  const c = find(sim, 'megacity'); if (!c) throw new Error('none'); visit(sim, me, c);
  const loc = () => sim.state.locations.find((l: any) => l.name === c.name) as any;
  for (let q = 0, k = 0; q < 5 && k < 20 * 240; k++) { run(sim, 1); q = loc()?.populated && loc()?.patch === undefined ? q + 1 : 0; }
  sim.state.time = Math.floor(sim.state.time);
  const folk = [...sim.state.entities.values()].filter((e) => e.ai && !e.dead && !e.player);
  const near = (e: any) => folk.filter((f) => Math.hypot(f.pos.x - e.pos.x, f.pos.y - e.pos.y, f.z - e.z) < 18).length;
  let best = folk[0], n = 0; for (const e of folk) { const k = near(e); if (k > n) { n = k; best = e; } }
  me.pos.x = me.prev.x = best.pos.x + 0.7; me.pos.y = me.prev.y = best.pos.y; me.z = me.prevZ = best.z;
  console.log(`megacity: ${folk.length} people, ${n} within 18 m`);
  run(sim, 40);
} else { flatten(sim, me.pos.x, me.pos.y, 60, tileCode('grass')); }
if (KIND !== 'city') fight(me.pos.x + 7, me.pos.y, Number(process.env.N ?? 8));
// --- play
const a = new GameAudio(); a.start(); a.setWorldHeard(true); if (process.env.PART === 'sfx') a.music = null;
const quiet = process.env.PART === 'music';
const e = a.e!; let live = 0, peakLive = 0, peakCh = 0, sumCh = 0, sumLive = 0, fr = 0; const hist: number[] = [];
const cons = console.warn; console.warn = (...x) => cons(...x.map((y) => (y instanceof Error ? y.stack?.slice(0, 300) : y)));
for (let k = 0; k < SECS * 20; k++) {
  const ev = (sim.step() as SimEvent[] | undefined) ?? []; if (!quiet) for (const x of ev) a.onEvent(x, sim.state, me.id);
  me.angle += 0.01;
  for (let f = 0; f < 3; f++) { if (quiet) (a.music as any).update(e.now, 1 / 60, { state: sim.state, tiles: sim.tiles, me }); else a.update(sim.state, sim.tiles, sim.matter, me, 1 / 60); advance(1 / 60); live = e.live; peakLive = Math.max(peakLive, live); const b = e.emitters.busy(); peakCh = Math.max(peakCh, b); sumCh += b; sumLive += live; fr++; }
}
const m = SECS / 60; const clearCuts = cuts.filter((c) => c.left > 0.1);
console.log(KIND, `music ${!!a.music} | asked ${(C.asked / m).toFixed(0)}/min refused ${((e.emitters.dropped) / m).toFixed(0)}/min | robbed ${(cuts.length / m).toFixed(0)}/min, with >0.1 s left ${(clearCuts.length / m).toFixed(0)}/min | parts ${(C.parts / m).toFixed(0)}/min refused ${((C.partsRefused ?? 0) / m).toFixed(0)}/min into robbed ${((C.partsIntoRobbedChannel ?? 0) / m).toFixed(0)}/min | channels avg ${(sumCh / fr).toFixed(0)} peak ${peakCh}, sources avg ${(sumLive / fr).toFixed(0)} peak ${peakLive}`);
const top = (o: Record<string, number> = {}) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 9).map(([k, v]) => `${k} ${v}`).join(', ');
console.log(' asked:', top(by.asked)); console.log(' refused:', top(by.refused)); console.log(' parts refused:', top(by.partsRefused));
const cb: Record<string, number> = {}; for (const c of clearCuts) cb[c.label] = (cb[c.label] ?? 0) + 1; console.log(' robbed:', top(cb));
if (process.env.TAPE) { const out: any[] = []; const chunks: Buffer[] = []; let off = 0;
  for (const id of used) { const b = bufs.get(id)!; const ch: number[] = []; for (const d of b.d) { ch.push(off); chunks.push(Buffer.from(d.buffer, d.byteOffset, d.byteLength)); off += d.byteLength; } out.push([id, b.n, b.r, ch]); }
  writeFileSync(process.env.TAPE + '.bin', Buffer.concat(chunks)); writeFileSync(process.env.TAPE, JSON.stringify({ secs: SECS, bufs: out, ops: tape })); console.log('buffers MB', (off / 1e6).toFixed(0)); console.log('tape', tape.length); }
