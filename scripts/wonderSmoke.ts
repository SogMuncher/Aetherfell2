// Headless checks: the distant wonders are found, look from afar as they are up close, can be climbed, and their hearts turn the land wherever they are carried.
import { CONTENT } from '../src/content';
import { tileCode } from '../src/content/tiles';
import { SharedLogTracker, applySharedLog } from '../src/net/messages';
import { Simulation, createState } from '../src/sim';
import { heartPull, heartWarmth } from '../src/sim/hearts';
import { farBlocks, fillTile } from '../src/sim/massFill';
import { MASS_TILE, type Ledge, type MassPlan, massPlan, onLedge } from '../src/sim/massPlan';
import { serialize } from '../src/sim/persistence/persistence';
import { FAR_FORM_STRIDE } from '../src/render/gpu/gpuFarForms';
import { type Outline, outlineOf } from '../src/render/gpu/gpuWonderShade';
import { shapeId } from '../src/content/shapes';
import { type RareSpot, raresIn } from '../src/sim/world/rareSites';
import { massSeed } from '../src/sim/world/siteMass';
import { landOf } from '../src/sim/world/terrain';
import { reply } from '../src/sim/social/answers';
import type { Entity, Heart, InputSnapshot, PlaceBook, SimContext } from '../src/types';
import { emptyInput, shapeByte } from '../src/types';
import { check, failures, find, run, visit, world } from './siteKit';
import { spawner } from './smokeKit';

declare const process: { exit(code: number): never };
const probe = (seed: number) => (x: number, y: number): number => landOf(seed).rawGround(x, y, 3);
const near = (seed: number, far: number): RareSpot[] => raresIn(seed, -far, -far, far, far, probe(seed)).sort((a, b) => Math.hypot(a.cx, a.cy) - Math.hypot(b.cx, b.cy));

// Where they are: some way off, in every world, one of each shape somewhere about.
{
  const seeds = [1, 2, 3, 77, 4242, 99999];
  const all = seeds.map((s) => near(s, 9000));
  const first = all.map((l) => Math.hypot(l[0]?.cx ?? 1e9, l[0]?.cy ?? 1e9));
  check('every world has a wonder within a day or two on foot, and none on the doorstep', first.every((d) => d > 1000 && d < 8000), first.map((d) => (d / 1000).toFixed(1)).join(' '));
  const kinds = new Set(all.flat().map((s) => s.kind));
  check('all three stand somewhere', kinds.size === 3, [...kinds].join());
  check('the same world has them in the same places', JSON.stringify(near(77, 9000)) === JSON.stringify(all[3]));
}

const planOf = (kind: string, seed: number, s: { cx: number; cy: number }): MassPlan => {
  const def = CONTENT.structures[kind];
  if (!def?.mass) throw new Error(kind);
  return massPlan(def.name, def.mass, massSeed(seed, s.cx, s.cy));
};

// What is seen from afar is what is there: the far blocks hold the cells, and nothing but.
for (const kind of ['lampTower', 'titan']) {
  const def = CONTENT.structures[kind]?.mass;
  if (!def) continue;
  const plan = planOf(kind, 5, { cx: 0, cy: 0 });
  const g = def.grain;
  const far = new Set<string>();
  for (const b of [...drain(farBlocks(plan, def))]) for (let x = b.x; x < b.x + b.w; x += g) for (let y = b.y; y < b.y + b.d; y += g) for (let z = b.z; z < b.z + b.h; z += g) far.add(`${x},${y},${z}`);
  let [blocks, held, high, top] = [0, 0, 0, -1e9];
  for (const [tx, ty] of plan.tiles) {
    const c = fillTile(plan, tx, ty);
    const seen = new Set<string>();
    for (let i = 0; i < c.shape.length; i++) {
      if (!c.mat[i]) continue;
      const z = plan.z0 + Math.floor(i / (MASS_TILE * MASS_TILE));
      top = Math.max(top, z);
      const x = tx * MASS_TILE + (i % MASS_TILE);
      const y = ty * MASS_TILE + (Math.floor(i / MASS_TILE) % MASS_TILE);
      const at = (v: number, o: number): number => o + Math.floor((v - o) / g) * g;
      seen.add(`${at(x, 0)},${at(y, 0)},${at(z, 0)}`);
    }
    for (const k of seen) blocks++, (held += far.has(k) ? 1 : 0);
  }
  for (const k of far) high = Math.max(high, Number(k.split(',')[2]));
  check(`from afar the ${kind} is as tall as it is up close, and every far block of it is one that stands there`, Math.abs(high - top) <= g * 2 && held >= far.size * 0.97, `far top ${high}, real top ${top}, ${held} of ${far.size} far blocks met in ${blocks}`);
}
// The shadow it throws is its own outline: a tree's is widest in its crown, and thin once its leaves are gone.
{
  const def = CONTENT.structures.greatTree?.mass;
  const blocks = def ? drain(farBlocks(planOf('greatTree', 5, { cx: 0, cy: 0 }), def)) : [];
  const forms = new Float32Array(blocks.length * FAR_FORM_STRIDE);
  blocks.forEach((b, i) => forms.set([b.x, b.y, b.w, b.d, b.z, b.h, b.h, b.live ? 2.75 : 2.5], i * FAR_FORM_STRIDE));
  const [full, bare] = [outlineOf(forms, false), outlineOf(forms, true)];
  const wide = (o: Outline | null, k: number): number => (o?.bands[k * 4 + 2] ?? 0) * (o?.bands[k * 4 + 3] ?? 0);
  check('its long shadow has a crown on a trunk, and is bare once its heart is gone', wide(full, 5) > wide(full, 2) * 2 && wide(bare, 6) < wide(full, 6) * 0.7, `trunk ${wide(full, 2).toFixed(0)} m, crown ${wide(full, 5).toFixed(0)} m; ${wide(full, 6).toFixed(0)} -> ${wide(bare, 6).toFixed(0)}`);
}
function drain<T>(g: Generator<void, T>): T {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}

/** A world standing by its nearest wonder of a kind, the wonder raised. */
function at(kind: string, seed: number): { sim: Simulation; me: Entity; s: RareSpot; h: Heart; heart: Entity; stand: (x: number, y: number, z?: number) => void; base: number } {
  const { sim, me } = world(seed);
  const s = near(seed, 9000).find((q) => q.kind === kind);
  if (!s) throw new Error(`no ${kind} in ${seed}`);
  const stand = (x: number, y: number, z = sim.tiles.ground(x, y)): void => {
    Object.assign(me.pos, { x, y });
    me.z = z;
    me.vel.x = me.vel.y = me.vz = 0;
  };
  for (let i = 0; i < 230; i++) stand(s.cx + 40, s.cy + 80), run(sim, 1);
  const h = sim.state.hearts?.find((q) => q.seat?.cx === s.cx && q.seat.cy === s.cy);
  const heart = sim.state.entities.get(h?.id ?? -1);
  if (!h || !heart) throw new Error(`${kind}: no heart`);
  return { sim, me, s, h, heart, stand, base: Math.ceil(sim.tiles.ground(s.cx, s.cy) - 0.05) };
}
const clear = (sim: Simulation, me: Entity): void => {
  for (const e of sim.state.entities.values()) if (e.actor && e !== me) sim.state.entities.delete(e.id);
};
const face = (me: Entity, x: number, y: number): number => Math.atan2(y - me.pos.y, x - me.pos.x);

// The titan: walk its spine to the heart, lift it, and the wonder dies as it goes.
{
  const { sim, me, s, h, heart, stand, base } = at('titan', 55);
  const { state } = sim;
  const plan = planOf('titan', 55, s);
  const stair = plan.prims.find((p) => p.k === 'ledge') as Ledge;
  const way: [number, number][] = [];
  for (let z = 86; z <= 99.5; z += 0.5) way.push(onLedge(stair, z).slice(0, 2) as [number, number]);
  way.push([0, -13], [0, -1.6]);
  const [fx, fy] = way[0] ?? [0, 0];
  clear(sim, me);
  stand(s.cx + fx, s.cy + fy, base + 86.2);
  let k = 1;
  for (let i = 0; i < 1500 && k < way.length; i++) {
    const [x, y] = way[k] ?? [0, 0];
    if (Math.hypot(s.cx + x - me.pos.x, s.cy + y - me.pos.y) < 1) k++;
    else run(sim, 1, () => ({ yaw: face(me, s.cx + x, s.cy + y), forward: 1 }));
    clear(sim, me);
  }
  check('the stair up the titan’s spine leads to its heart', k === way.length && Math.abs(me.z - heart.z) < 1, `${k}/${way.length}, ${(me.z - base).toFixed(1)} m up`);
  const cold = heartWarmth(state, CONTENT, s.cx + 900, s.cy);
  check('its land is cold and empty for a kilometre and more', cold < -0.25 && heartPull(state, CONTENT, s.cx + 900, s.cy, (d) => d.herds?.['wild']) < 0.3, `${cold.toFixed(2)}`);
  const sinew = (): number => count(sim, s.cx, s.cy, base + 80, base + 116, 'oldSinew');
  const before = sinew();
  const lines = state.journal.length;
  run(sim, 1, () => ({ yaw: face(me, heart.pos.x, heart.pos.y), pitch: -0.4, grab: true } as Partial<InputSnapshot>));
  run(sim, 3);
  check('the heart comes up in both hands', heart.heldBy === me.id, `held by ${heart.heldBy}`);
  for (let i = 0; i < 90; i++) stand(s.cx + 60, s.cy + 90), run(sim, 1);
  check('carried off, it is told of, and the sinew that held it is gone', state.journal.length > lines && before > 40 && sinew() === 0 && !!h.bare, `${before} cells -> ${sinew()}; ${state.journal.at(-1)?.text}`);
  check('its cold goes with it, and reaches only a little way from the ground', heartWarmth(state, CONTENT, s.cx + 900, s.cy) === 0 && heartWarmth(state, CONTENT, me.pos.x + 20, me.pos.y) < -0.25);
  // Raised on a tower of stone it holds the land again: on the 3D cells as on the ground.
  const [tx, ty] = [Math.floor(me.pos.x) + 6, Math.floor(me.pos.y)];
  const g = Math.floor(sim.tiles.ground(tx, ty));
  for (let z = 0; z < 24; z++) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) state.volume.set(tx + i, ty + j, g + z, shapeByte(shapeId('cube'), 0), tileCode('stoneWall'));
  if (me.actor) me.actor.holding = null;
  heart.heldBy = null;
  Object.assign(heart.pos, { x: tx + 0.5, y: ty + 0.5 });
  heart.z = g + 24;
  heart.vz = 0;
  for (let i = 0; i < 30; i++) stand(s.cx + 60, s.cy + 90), run(sim, 1);
  const reach = heartWarmth(state, CONTENT, tx + 400, ty);
  check('set on a tower it reaches further than on the ground', reach < -0.1 && h.high > 20, `${h.high.toFixed(0)} m up, ${reach.toFixed(2)} at 400 m`);
  // Saved, and shared with a friend.
  const back = Simulation.fromSave(serialize(state));
  check('the save knows where the heart is', JSON.stringify(back?.state.hearts) === JSON.stringify(state.hearts));
  // A save writes only the parts of the 3D layer that changed since the last: what changed must be in the next one.
  sim.state.volume.set(tx, ty, g + 40, shapeByte(shapeId('cube'), 0), tileCode('stone'));
  const next = Simulation.fromSave(serialize(state));
  check('a second save holds what changed since the first', next?.state.volume.worldTop(tx + 0.5, ty + 0.5) === g + 41, `${next?.state.volume.worldTop(tx + 0.5, ty + 0.5)} of ${g + 41}`);
  const friend = createState(55);
  const log = new SharedLogTracker().next(state);
  if (log) applySharedLog(friend, log);
  const theirs = friend.hearts?.find((q) => q.seat?.cx === s.cx);
  check('a friend’s world is told', !!theirs?.away && Math.abs(theirs.x - h.x) <= 2 && Math.abs(heartWarmth(friend, CONTENT, tx + 400, ty) - reach) < 0.03);
}

/** Cells of a tile round a middle, between two heights. */
function count(sim: Simulation, cx: number, cy: number, z0: number, z1: number, tile: string, r = 24): number {
  const v = sim.state.volume;
  const code = tileCode(tile);
  let n = 0;
  for (let z = z0; z < z1; z++) for (let y = cy - r; y < cy + r; y++) for (let x = cx - r; x < cx + r; x++) if (v.shapeAt(x, y, z) && v.matAt(x, y, z) === code) n++;
  return n;
}

/** How many of each kind have gathered, after a while standing here from a field with nothing on it. */
function about(sim: Simulation, me: Entity, stay: () => void, ticks: number): Record<string, number> {
  clear(sim, me);
  for (let i = 0; i < ticks; i++) stay(), run(sim, 1), (me.hp = me.maxHp);
  const seen: Record<string, number> = {};
  for (const e of sim.state.entities.values()) if (e.actor && e !== me && e.site === undefined) seen[e.def] = (seen[e.def] ?? 0) + 1;
  return seen;
}

// The tree: its land grows and gathers; without its heart it is bare, and with it again, green. The same field by the
// titan's heart, high up, stands empty.
{
  const { sim, me, s, h, heart, stand, base } = at('greatTree', 99);
  const { state } = sim;
  const [fx, fy] = [s.cx + 420, s.cy + 60];
  const wild = (r: Record<string, number>): number => ['deer', 'hare', 'boar', 'fox', 'wolf', 'bear', 'horse', 'ibex'].reduce((n, k) => n + (r[k] ?? 0), 0);
  const field = (): void => stand(fx, fy);
  const leaves = (): number => count(sim, s.cx, s.cy, base + 215, base + 250, 'greatLeaves', 30);
  const full = leaves();
  const warm = heartWarmth(state, CONTENT, fx, fy);
  heart.heldBy = null;
  const away = (): void => {
    Object.assign(heart.pos, { x: fx + 3, y: fy });
    heart.z = sim.tiles.ground(fx + 3, fy);
  };
  away();
  for (let i = 0; i < 700 && !h.bare; i++) stand(s.cx + 80, s.cy + 90), run(sim, 1);
  check('the tree drops every leaf when its heart is taken', full > 2000 && leaves() === 0 && !!h.bare, `${full} -> ${leaves()}`);
  Object.assign(heart.pos, { x: s.cx + 1, y: s.cy + 3 });
  heart.z = base + 204.1;
  heart.vz = 0;
  for (let i = 0; i < 900 && (h.bare || h.away); i++) stand(s.cx + 80, s.cy + 90), run(sim, 1);
  check('set back in its hollow, it puts them out again', !h.away && !h.bare && leaves() === full, `${leaves()} of ${full}`);
  const green = about(sim, me, field, 1200);
  // The other heart, as high, over the same field.
  h.away = true;
  h.lost = true;
  state.entities.delete(heart.id);
  state.hearts?.push({ thing: 'titanHeart', x: s.cx, y: s.cy, z: base + 100, high: 100, away: true });
  const bare = about(sim, me, field, 1200);
  check('beasts gather in the tree’s land, and keep out of the beating heart’s', wild(green) >= 4 && wild(bare) * 3 < wild(green), `${JSON.stringify(green)} against ${JSON.stringify(bare)}`);
  check('the tree’s land is warm: snow and ice give way', warm > 0.2, warm.toFixed(2));
}

// The lamp: no sleep and no raiders in its light; when it goes, the blind hunters come up into the hills.
{
  const { sim, me, s, h, heart, stand } = at('lampTower', 1);
  const { state } = sim;
  const [fx, fy] = [s.cx + 500, s.cy];
  const field = (): void => stand(fx, fy);
  field();
  clear(sim, me);
  run(sim, 20);
  clear(sim, me);
  const said: string[] = [];
  sim.enqueue({ type: 'input', playerId: 'local', input: { ...emptyInput(0, 0), rest: true } as InputSnapshot });
  for (const ev of sim.step()) if (ev.type === 'notice') said.push(ev.text);
  check('nobody sleeps in the lamp’s light', !me.player?.rest && said.some((t) => t.includes('light')), said.join(' | '));
  check('no raider comes into it', heartPull(state, CONTENT, fx, fy, (d) => d.raids) === 0);
  state.weather.time = 0.02;
  const lit = about(sim, me, field, 900);
  Object.assign(heart.pos, { x: s.cx + 3000, y: s.cy });
  h.away = true;
  h.x = s.cx + 3000;
  h.high = 0;
  state.entities.delete(heart.id);
  state.weather.time = 0.02;
  const dark = about(sim, me, field, 1800);
  check('with the lamp gone the blind hunters walk the hills by night', !lit['paleHunter'] && (dark['paleHunter'] ?? 0) > 0, `${JSON.stringify(lit)} then ${JSON.stringify(dark)}`);
}

// Carried to a village and set on a roof there, it changes what the folk think of whoever brought it.
{
  const { sim, me } = world(4242);
  const v = find(sim, 'village');
  if (!v) throw new Error('no village');
  visit(sim, me, v);
  run(sim, 40);
  const place = sim.state.locations.find((l) => l.pos.x === v.cx && l.pos.y === v.cy);
  // Its folk point the way to the wonder on their skyline, by name.
  const far = sim.state.locations.filter((l) => CONTENT.sites[l.kind]?.rare).map((l) => l.name);
  const folk = [...sim.state.entities.values()].filter((e) => e.npc?.locationId === place?.id && !e.dead).slice(0, 4);
  for (const f of folk) for (let i = 0; i < 8; i++) reply((sim as unknown as { ctx: SimContext }).ctx, f, me, { label: '', action: 'rumour' }, 0.02 + i * 0.12);
  const heard = sim.state.journal.find((j) => j.text.startsWith('Rumour') && far.some((n) => j.text.includes(n)));
  check('villagers tell of the wonder on their skyline, and which way it lies', !!heard && / lies (north|south|east|west)/.test(heard.text), heard?.text ?? `${far.join(', ')}: ${sim.state.journal.length} lines`);
  const book = (): PlaceBook | undefined => sim.state.ledger?.books[place?.id ?? -1];
  const was = book()?.standing['Tester'] ?? 0;
  spawner(sim).spawn('lampHeart', me.pos.x + 1.5, me.pos.y);
  run(sim, 40);
  const now = book();
  check('a village remembers who set the lamp over it, and thinks the more of them', (now?.standing['Tester'] ?? 0) > was + 0.1 && !!now?.log.some((e) => e.what === 'lampSet'), JSON.stringify(now?.log.at(-1)));
}

process.exit(failures() ? 1 : 0);
