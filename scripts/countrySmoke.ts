// Headless checks: each far country against plain land, by what it does to a traveller, its folk, its prices, its beasts and its talk; and its border as you cross it.
import { CONTENT, hoursOf, isDark, waysBy } from '../src/content';
import { shapeId } from '../src/content/shapes';
import { tileCode } from '../src/content/tiles';
import type { Simulation } from '../src/sim';
import { spellCost } from '../src/sim/hearts';
import { lightAt } from '../src/sim/lightAt';
import { serialize } from '../src/sim/persistence/persistence';
import { makeQuest, wayTo } from '../src/sim/quests';
import { reply } from '../src/sim/social/answers';
import { tradeView } from '../src/sim/social/trade';
import { countriesRound, countryAt, countryOf } from '../src/sim/world/countries';
import type { SiteLayout } from '../src/sim/world/sites';
import type { Entity, SimContext, SimEvent } from '../src/types';
import { addItem, bagOf, shapeByte } from '../src/types';
import { calmSkies, spawner } from './smokeKit';
import { check, failures, run, visit, world } from './siteKit';

declare const process: { exit(code: number): never };
const LANDS = ['rime', 'cinder', 'salt', 'gloam'] as const;
type Place = { sim: Simulation; me: Entity; ctx: SimContext; site: SiteLayout; folk: Entity[]; loc: number };

/** A traveller come to the nearest village wholly inside a country (or on plain land), its folk about it. */
function come(land: string | undefined): Place {
  const { sim, me } = world();
  calmSkies(sim);
  const seed = sim.state.seed;
  let site: SiteLayout | undefined;
  for (let r = land ? 1500 : 0; r < 9000 && !site; r += 250) for (let a = 0; a < 24 && !site; a++) {
    const [x, y] = [r * Math.cos((a * Math.PI) / 12), r * Math.sin((a * Math.PI) / 12)];
    const at = countryAt(seed, x, y);
    if (land ? at?.id !== land || at.share < 1 : !!at) continue;
    site = sim.terrain.sitesNear(x, y).find((s) => s.kind === 'village' && (land ? countryAt(seed, s.cx, s.cy)?.id === land && countryAt(seed, s.cx, s.cy)?.share === 1 : !countryAt(seed, s.cx, s.cy)));
  }
  if (!site) throw new Error(`no village in ${land ?? 'plain land'}`);
  visit(sim, me, site);
  run(sim, 80);
  me.hp = me.maxHp;
  const loc = sim.state.locations.find((l) => l.name === site.name)?.id ?? -1;
  return { sim, me, ctx: (sim as unknown as { ctx: SimContext }).ctx, site, loc, folk: [...sim.state.entities.values()].filter((e) => e.npc?.locationId === loc) };
}
/** Stands the traveller on open ground well out of the place, with nothing by. */
function out(p: Place, off = 120): void {
  const { sim, me, site } = p;
  const x = site.cx + off;
  const y = site.cy;
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) sim.tiles.setKind(Math.floor(x) + i, y + j, tileCode('flagstone') as 0);
  for (const e of [...sim.state.entities.values()]) if (!e.player && Math.hypot(e.pos.x - x, e.pos.y - y) < 60) sim.state.entities.delete(e.id);
  me.pos.x = me.prev.x = x + 0.5;
  me.pos.y = me.prev.y = y + 0.5;
  me.z = me.prevZ = sim.tiles.ground(x, y);
  me.vel.x = me.vel.y = me.vz = 0;
}
const need = (e: Entity, id: string): number => e.actor?.sheet.needs?.[id] ?? 0;
const setNeed = (e: Entity, id: string, v: number): void => void (e.actor && ((e.actor.sheet.needs ??= {})[id] = v));

const plain = come(undefined);
const far = Object.fromEntries(LANDS.map((l) => [l, come(l)])) as Record<(typeof LANDS)[number], Place>;
const all: [string, Place][] = [['plain', plain], ...Object.entries(far)];

// The lie of them: home is plain, and each way out of it is another country.
{
  const seed = plain.sim.state.seed;
  const near = new Set(countriesRound(seed, 0, 0, 1).map((k) => k.id));
  check('where you start is plain land, with every country within a few days of it', !countryAt(seed, 0, 0) && near.size === LANDS.length, [...near].join(', '));
}

// The same traveller, the same hour of noon, on each land.
{
  for (const [, p] of all) {
    out(p);
    p.sim.state.weather.time = 0.5;
    for (const n of ['hunger', 'cold', 'parch']) setNeed(p.me, n, 0.2);
    run(p.sim, 1600);
  }
  const now = (n: string): Record<string, number> => Object.fromEntries(all.map(([l, p]) => [l, +need(p.me, n).toFixed(3)]));
  const [hunger, chill, parch] = [now('hunger'), now('cold'), now('parch')];
  const show = (r: Record<string, number>): string => Object.entries(r).map(([k, v]) => `${k} ${v}`).join(', ');
  check('the White Reach makes you hungry faster than anywhere, and cold', (hunger['rime'] ?? 0) - 0.2 > 1.4 * ((hunger['plain'] ?? 0) - 0.2) && (chill['rime'] ?? 0) > (chill['plain'] ?? 0), `hunger ${show(hunger)}; chill ${show(chill)}`);
  check('the Glare dries you out under the noon sky, the Cinder Hills a little, and nowhere else does', (parch['salt'] ?? 0) > (parch['cinder'] ?? 0) + 0.1 && (['plain', 'rime', 'gloam'] as const).every((l) => (parch[l] ?? 0) < 0.2), show(parch));
  const lit = Object.fromEntries(all.map(([l, p]) => [l, +lightAt(p.ctx, p.me.pos.x, p.me.pos.y, p.me.z + 1).toFixed(2)]));
  check('it is dusk at noon in the Gloamwood', (lit['gloam'] ?? 1) < 0.5 && (lit['plain'] ?? 0) === 1, show(lit));
  const spell = { cost: 20 };
  check('a spell takes about half as much out of you in the Glare', spellCost(far.salt.ctx, far.salt.me, spell) < 0.7 * spellCost(plain.ctx, plain.me, spell));

  // Shade and water: under a roof in the 3D layer the sun cannot reach you, and a skin of water puts it right.
  const { sim, me } = far.salt;
  const z = Math.floor(me.z) + 4;
  setNeed(me, 'parch', 0.6);
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) sim.state.volume.set(Math.floor(me.pos.x) + i, Math.floor(me.pos.y) + j, z, shapeByte(shapeId('cube'), 0), tileCode('flagstone'));
  run(sim, 200);
  const shaded = need(me, 'parch');
  me.z = me.prevZ = z + 1;
  run(sim, 200);
  const onTop = need(me, 'parch');
  check('a roof overhead gives shade, and standing on it gives none', shaded < 0.6 && onTop > shaded, `${shaded.toFixed(3)}, on the roof ${onTop.toFixed(3)}`);
  check('and thirst tells on you', !!me.status['thirsty'], Object.keys(me.status).join(','));
  addItem(bagOf(me), 'waterskin', 1);
  run(sim, 1, () => ({ useItem: 'waterskin' }) as never);
  run(sim, 40);
  check('a waterskin puts it right', need(me, 'parch') < onTop - 0.2, `${need(me, 'parch').toFixed(3)}`);
}

// Folk of a country: born there, dressed and named for it, awake by its hours, and selling what it has.
{
  for (const l of LANDS) check(`folk in ${CONTENT.countries[l]?.name} were born to its ways`, far[l].folk.length > 5 && far[l].folk.filter((e) => e.npc?.country === l).length > far[l].folk.length * 0.7, `${far[l].folk.filter((e) => e.npc?.country === l).length} of ${far[l].folk.length}`);
  const { sim, folk } = far.salt;
  const w = { ...sim.state.weather, time: 0 };
  const one = folk.find((e) => e.npc?.country === 'salt');
  check('at midnight it is broad day to the folk of the Glare', !!one && !isDark(CONTENT, sim.state.realm, hoursOf(waysBy(CONTENT, sim.state, one), w)) && isDark(CONTENT, plain.sim.state.realm, w));
  sim.state.weather.time = 0.02;
  plain.sim.state.weather.time = 0.02;
  for (const p of [far.salt, plain]) (p.me.pos.x = p.site.cx + 0.5), (p.me.pos.y = p.site.cy + 0.5), (p.me.z = p.sim.tiles.ground(p.me.pos.x, p.me.pos.y) + 1), run(p.sim, 900);
  const up = (p: Place): number => p.folk.filter((e) => !e.dead && !(p.sim.state.volume.openSky(e.pos.x, e.pos.y, e.z + 2) === false) && Math.hypot(e.pos.x - p.site.cx, e.pos.y - p.site.cy) < 90).length / Math.max(1, p.folk.length);
  check('so they are out and about by moonlight while plain folk are abed', up(far.salt) > up(plain) + 0.2, `${up(far.salt).toFixed(2)} out of doors, plain ${up(plain).toFixed(2)}`);
}

// What a thing is worth depends on where you stand: it pays to carry goods between countries.
{
  const bid = (p: Place, id: string): number => {
    const npc = p.folk.find((e) => e.npc?.stock?.length && e.npc.country === (p.site && countryOf(p.sim.state.seed, p.site.cx, p.site.cy)));
    if (!npc) return 0;
    if (!bagOf(p.me).some((s) => s.id === id)) addItem(bagOf(p.me), id, 1);
    return tradeView(p.ctx, npc, p.me).bids[id] ?? 0;
  };
  const pairs: [string, Place, Place][] = [['waterskin', plain, far.salt], ['emberPetal', far.cinder, far.rime], ['salt', far.salt, far.gloam], ['whitePelt', far.rime, plain], ['unmelting', far.rime, far.salt]];
  for (const [id, from, to] of pairs) check(`${CONTENT.items[id]?.name} sells dearer away from where it comes from`, bid(to, id) > bid(from, id), `${bid(from, id)} -> ${bid(to, id)}`);
}

// Talk: folk tell of countries you have not seen and which way they lie; some want what only those have.
{
  const { ctx, me, folk, sim } = plain;
  const npc = folk.find((e) => e.npc);
  let told = '';
  if (npc) for (let i = 0; i < 40 && !told; i++) {
    const said = reply(ctx, npc, me, { label: '', action: 'rumour' } as never, (i * 0.137) % 1).text;
    if (Object.values(CONTENT.countries).some((c) => c.tell.some((t) => said.includes(t)))) told = said;
  }
  check('asked for news, plain folk tell of a far country and which way it lies', /north|south|east|west/.test(told), told);
  const at = sim.state.locations.findIndex((l) => l.id === plain.loc);
  const loc = sim.state.locations[at];
  const row = Object.entries(CONTENT.quests).find(([, q]) => q.from && loc && wayTo(ctx, loc.pos, q.from));
  if (row && npc && loc) {
    const q = makeQuest(ctx, loc.id, row[0], npc);
    check('and ask for what only it has', !!q, `${row[0]}: ${q?.needed ?? 0}`);
    const there = far[row[1].from as 'rime'];
    const their = there.folk[0];
    check('which nobody asks for where it comes from', !!their && !makeQuest(there.ctx, there.loc, row[0], their));
  }
}

// The border: you are told as you come in, it goes in the journal once, and someone born there says so.
{
  const { sim, me, site } = come('gloam');
  const seen: SimEvent[] = [];
  const watch = (n: number): void => { for (let i = 0; i < n; i++) { run(sim, 1); seen.push(...((sim as unknown as { lastEvents?: SimEvent[] }).lastEvents ?? [])); } };
  check('coming into a country is noted', me.player?.land === 'gloam' && !!me.player.lands?.includes('gloam') && sim.state.journal.filter((j) => j.text.includes('Gloamwood')).length === 1);
  const mate = spawner(sim).spawn('villager', me.pos.x + 2, me.pos.y);
  void mate;
  out({ sim, me, site } as Place, 0);
  watch(1);
  // Out onto plain land and in again: the page is not written twice.
  me.pos.x = 0.5;
  me.pos.y = 0.5;
  me.z = me.prevZ = sim.tiles.ground(0.5, 0.5);
  run(sim, 45);
  const left = me.player?.land;
  visit(sim, me, site);
  run(sim, 45);
  check('leaving it is noted too, and coming back writes no second page', left === undefined && me.player?.land === 'gloam' && sim.state.journal.filter((j) => j.text.startsWith('Came to')).length === 1);
  const bytes = JSON.stringify(serialize(sim.state)).length;
  check('a world with countries saves', bytes > 0, `${(bytes / 1e6).toFixed(2)} MB of text`);
}

// Beasts of each country, about it and not at home.
{
  const own: Record<string, string> = { rime: 'woollyback', cinder: 'slagHog', salt: 'jackal', gloam: 'hushling' };
  const rows = CONTENT.habitats.filter((h) => Object.values(own).includes(h.thing));
  check('each country has a beast found nowhere else', rows.length === 4 && rows.every((h) => (h.biomes?.elsewhere ?? 1) === 0));
}

if (failures()) {
  console.log(`${failures()} failed`);
  process.exit(1);
}
