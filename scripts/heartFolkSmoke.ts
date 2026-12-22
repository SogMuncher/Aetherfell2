// Headless checks: what a wonder's heart does beyond the open land: under the rock, in families, and between the guilds of a town.
import { CONTENT, isYoung, ticksPerHour } from '../src/content';
import { Simulation } from '../src/sim';
import { keptWork, minds, rivalsOver } from '../src/sim/guilds';
import { heartWarmth, heartsAt, leanPull } from '../src/sim/hearts';
import { kinOf } from '../src/sim/kin';
import { serialize } from '../src/sim/persistence/persistence';
import { familyWords } from '../src/sim/social/familyTalk';
import { heartChoice, heartOptions } from '../src/sim/social/heartTalk';
import { regard } from '../src/sim/social/answers';
import { raidSystem } from '../src/sim/world/raids';
import { bagOf, countItem, type Entity, type SimContext, type SimEvent } from '../src/types';
import { check, failures, find, run, visit, world } from './siteKit';

declare const process: { exit(code: number): never };
type Made = { sim: Simulation; me: Entity; ctx: SimContext; id: number; folk: () => Entity[] };

/** A village with its people in it, and the traveller in its midst, where no harm comes to them. */
function village(): Made {
  const { sim, me } = world(4242);
  if (me.player) me.player.cheats = { ...(me.player.cheats ?? {}), god: true };
  const v = find(sim, 'village');
  if (v) visit(sim, me, v);
  const l = sim.state.locations.find((q) => q.name === v?.name);
  for (let t = 0; t < 1200 && l && !l.populated; t++) run(sim, 1);
  sim.state.hearts = [];
  const folk = (): Entity[] => [...sim.state.entities.values(), ...[...sim.state.asleep.values()].flat()].filter((e) => e.npc?.locationId === l?.id && !e.dead && e.site !== undefined);
  return { sim, me, ctx: (sim as unknown as { ctx: SimContext }).ctx, id: l?.id ?? -1, folk };
}
/** Runs a while, keeping what is said. */
function hear(sim: Simulation, ticks: number): SimEvent[] {
  const out: SimEvent[] = [];
  const step = sim.step.bind(sim);
  sim.step = () => {
    const ev = step();
    out.push(...ev);
    return ev;
  };
  run(sim, ticks);
  sim.step = step;
  return out;
}

// Under the rock: the same heart, whole where it stands and half of it through the rock, and what needs the sky stopped.
{
  const { sim, me } = world(4242);
  const [X, Y] = [3000, 3000];
  const S = sim.state;
  me.pos.x = X;
  me.pos.y = Y;
  me.z = me.prevZ = sim.tiles.ground(X, Y);
  run(sim, 5);
  S.hearts = [{ thing: 'treeHeart', x: X, y: Y, z: me.z, high: 0, away: true }, { thing: 'lampHeart', x: X, y: Y, z: me.z, high: 0, away: true }, { thing: 'kilnHeart', x: X, y: Y, z: me.z, high: 0, away: true }];
  const raids = (): number => leanPull(S, CONTENT, X, Y, (d) => d.raids);
  const above = { grow: leanPull(S, CONTENT, X, Y, (d) => d.grow), raids: raids(), warm: heartWarmth(S, CONTENT, X, Y) };
  S.queues.travel.push({ to: 'underworld', x: X, y: Y, by: me.id });
  run(sim, 2);
  let seen = 0;
  heartsAt(S, CONTENT, X, Y, (d) => (seen = Math.max(seen, d.seen ?? 0)));
  const below = { grow: leanPull(S, CONTENT, X, Y, (d) => d.grow), raids: raids(), warm: heartWarmth(S, CONTENT, X, Y) };
  check('a heart on the land reaches the halls under it, at half its strength, and no light of it does', S.realm === 'underworld' && below.grow > 1.5 && below.grow < above.grow && above.raids === 0 && below.raids > 0 && seen === 0, `growth x${above.grow.toFixed(1)} above, x${below.grow.toFixed(1)} below; raids x${above.raids.toFixed(1)} and x${below.raids.toFixed(1)}`);
  check('and a warm one warms the rock', below.warm > 0.1 && below.warm < above.warm, `${above.warm.toFixed(2)} above, ${below.warm.toFixed(2)} below`);
  // One set down in the halls is known to be there, and is whole there and half up on the land.
  S.hearts = [];
  const c = (sim as unknown as { ctx: SimContext }).ctx;
  const stone = c.spawn('kilnHeart', me.pos.x + 1, me.pos.y, { z: me.z, prevZ: me.z });
  const said = hear(sim, 40);
  const h = S.hearts?.find((o) => o.id === stone.id);
  check('one set down below is told of as it settles, and that the rock takes it up', h?.realm === 'underworld' && said.some((e) => e.type === 'notice' && e.text.includes('rock')), `${h?.realm}, ${said.filter((e) => e.type === 'notice').length} told`);
  const deep = heartWarmth(S, CONTENT, stone.pos.x, stone.pos.y);
  const pack = Simulation.fromSave(serialize(S));
  check('a save made below knows where it is', !!pack?.state.hearts?.some((o) => o.realm === 'underworld' && o.thing === 'kilnHeart'));
  S.queues.travel.push({ to: 'overworld', x: X, y: Y, by: me.id });
  run(sim, 25);
  const up = heartWarmth(S, CONTENT, stone.pos.x, stone.pos.y);
  check('up on the land it is still known, and warms the ground above it by half', S.realm === 'overworld' && !!S.hearts?.some((o) => o.realm === 'underworld' && !o.lost) && Math.abs(up - deep / 2) < 0.08, `${deep.toFixed(2)} by it, ${up.toFixed(2)} over it`);
}

// Families: years and cradles by what stands over them, and those born to it.
{
  const DAY = Math.round(ticksPerHour(CONTENT) * 24);
  const live = (thing: string | null, days: number): { born: number; aged: number; made: Made } => {
    const made = village();
    const { sim, folk, id } = made;
    const S = sim.state;
    const loc = S.locations[id];
    if (thing && loc) S.hearts = [{ thing, x: loc.pos.x, y: loc.pos.y, z: 0, high: 0, away: true }];
    const old = folk().find((e) => !isYoung(e) && !CONTENT.roles[e.npc?.role ?? '']?.old);
    const kept = (S.ledger?.books[id] ?? { kin: undefined }).kin;
    const k = old?.npc?.seat !== undefined && kept ? (kept[old.npc.seat] ??= {}) : undefined;
    if (k) k.until = S.tick + DAY * 400;
    const left = k?.until ?? 0;
    for (let d = 0; d < days; d++) {
      S.tick += DAY;
      S.weather.day++;
      // Bread on every table: what is counted is the heart's doing, not a bad winter's.
      for (const f of folk()) if (f.actor?.sheet.needs) f.actor.sheet.needs['hunger'] = 0;
      for (const s of S.entities.values()) if (s.site === id && s.stored) for (const g of s.stored) if (g.id === 'bread') g.count = Math.max(g.count, 200);
      S.tick += CONTENT.rules.places.every - (S.tick % CONTENT.rules.places.every) - 1;
      run(sim, 2);
    }
    const kin = Object.values(S.ledger?.books[id]?.kin ?? {});
    return { born: kin.filter((c) => c.under !== undefined || (c.born !== undefined && c.born > S.tick - DAY * days * 2.2)).length, aged: k?.until !== undefined ? (left - k.until) / DAY : 0, made };
  };
  const [green, dread] = [live('treeHeart', 9), live('titanHeart', 9)];
  check('under the green heart cradles fill, and under the dread one none do', green.born > dread.born, `${green.born} born, and ${dread.born}`);
  check('years run faster under the one and all but stop under the other', green.aged > 5 && dread.aged < -4, `${green.aged.toFixed(1)} days of a life gone over and above the nine, and ${(-dread.aged).toFixed(1)} given back`);
  const { sim, me, ctx, folk } = green.made;
  const S = sim.state;
  const theirs = folk().filter((e) => kinOf(S, CONTENT, e)?.under === 'treeHeart');
  const one = theirs.find((e) => S.entities.get(e.id) === e) ?? theirs[0];
  const plain = folk().find((e) => e.def === one?.def && !kinOf(S, CONTENT, e)?.under);
  check('a child born under it has something of it for life, and says so', !!one && familyWords(ctx, one).includes('green heart') && (one.actor?.sheet.stats.might ?? 0) > (plain?.actor?.sheet.stats.might ?? 5) - 0.01, `${theirs.length} of them; might ${one?.actor?.sheet.stats.might} against ${plain?.actor?.sheet.stats.might ?? '-'}`);
  // Somebody carries it off.
  const h = S.hearts?.[0];
  const loc = S.locations[green.made.id];
  if (h && loc && one) {
    h.told = { x: h.x, y: h.y, high: 0, at: S.tick - 1000 };
    h.unheard = { from: { x: h.x, y: h.y, high: 0 }, by: me.player?.name ?? '' };
    h.x += 4000;
    S.tick += 100 - (S.tick % 100);
    run(sim, 2);
    const cross = one.ai?.feels?.[me.id] ?? 0;
    h.unheard = { from: { x: h.x, y: h.y, high: 0 }, by: me.player?.name ?? '' };
    h.x -= 4000;
    S.tick += 100 - (S.tick % 100);
    run(sim, 2);
    check('those born to it turn on whoever took it, and let it go when it comes back', cross < 0 && (one.ai?.feels?.[me.id] ?? 0) >= 0, `${cross}, then ${one.ai?.feels?.[me.id] ?? 0}`);
  }
}

// Guilds: one wants it, others cannot abide it, and a traveller stands in between.
{
  for (const t of ['treeHeart', 'lampHeart', 'titanHeart', 'skyHeart', 'kilnHeart']) {
    const wants = Object.keys(CONTENT.guilds).filter((g) => minds(CONTENT, g, t));
    check(`the ${t} is wanted by one guild and another cannot abide it`, wants.length >= 1 && rivalsOver(CONTENT, { thing: t }).some((g) => !wants.includes(g)), `${wants.join(', ')} / ${rivalsOver(CONTENT, { thing: t }).join(', ')}`);
  }
  const { sim, me, ctx, id, folk } = village();
  const S = sim.state;
  const loc = S.locations[id];
  if (!loc) throw new Error('no village');
  me.pos = { x: loc.pos.x, y: loc.pos.y + 2 };
  me.z = me.prevZ = sim.tiles.ground(me.pos.x, me.pos.y);
  const grown = folk().filter((e) => !isYoung(e) && S.entities.get(e.id) === e && e.npc);
  const [smith, healer, guard] = [grown[0], grown[1], grown[2]];
  if (!smith?.npc || !healer?.npc || !guard?.npc) throw new Error('nobody');
  smith.npc.role = 'smith';
  healer.npc.role = 'healer';
  guard.npc.role = 'guard';
  const stone = ctx.spawn('kilnHeart', me.pos.x + 1.5, me.pos.y, { z: me.z, prevZ: me.z });
  run(sim, 30);
  smith.pos = { x: me.pos.x + 3, y: me.pos.y };
  const coin = CONTENT.rules.currency;
  const before = { silver: countItem(bagOf(me), coin), smith: regard(ctx, smith, me), healer: regard(ctx, healer, me), work: keptWork(S, CONTENT, id, 'smith') };
  if (me.player) me.player.guilds = { healers: 10 };
  const beforeHeal = regard(ctx, healer, me);
  const give = heartOptions(ctx, smith, me)[0];
  check('a smith beside it is asked to take it in, a healer is not', !!give && give.label.includes('Hall') && !heartOptions(ctx, healer, me).length, give?.label);
  const thanks = heartChoice(ctx, smith, me, give?.arg);
  run(sim, 12);
  const h = S.hearts?.find((o) => o.id === stone.id);
  check('they pay, take you in, and it is theirs', h?.keeper?.guild === 'crafters' && stone.site === id && countItem(bagOf(me), coin) > before.silver + 100 && me.player?.guilds?.['crafters'] !== undefined, thanks);
  check('their people do more and like you for it; the healers think less of you, and you lose by it with them', keptWork(S, CONTENT, id, 'smith') > 1.2 && keptWork(S, CONTENT, id, 'healer') < 0.8 && regard(ctx, smith, me) > before.smith && regard(ctx, healer, me) < beforeHeal && (me.player?.guilds?.['healers'] ?? 0) < 10, `smith ${before.smith.toFixed(2)} to ${regard(ctx, smith, me).toFixed(2)}, healer ${beforeHeal.toFixed(2)} to ${regard(ctx, healer, me).toFixed(2)}`);
  check('the village tells of it', !!S.ledger?.books[id]?.log.some((e) => e.what === 'heartWorked'));
  const ask = heartOptions(ctx, healer, me)[0];
  check('a healer will say, if asked, what it would be worth to them gone', !!ask && heartChoice(ctx, healer, me, ask.arg).includes('silver'), ask && heartChoice(ctx, healer, me, ask.arg));
  // A rival's silver sends hired hands for it, into the town itself.
  const chance = CONTENT.raids.find((r) => r.kept);
  const words: string[] = [];
  if (chance) {
    const real = ctx.emit;
    ctx.emit = (e) => {
      if (e.type === 'journal') words.push(e.text);
      real(e);
    };
    // Bands with other business in the village are not what is looked for.
    loc.populated = false;
    (S.cheats ??= {} as never).daySpeed = 4000;
    for (let t = 0; t < 40 && !words.some((w) => w.includes('paid')); t++) {
      S.tick += 40 - (S.tick % 40);
      raidSystem(ctx);
    }
    delete (S.cheats as { daySpeed?: number }).daySpeed;
    ctx.emit = real;
    loc.populated = true;
  }
  const hired = [...S.entities.values()].filter((e) => e.ai?.raid?.heart === stone.id);
  check('and they send paid hands for it, right into the village', hired.length >= 3 && words.some((w) => w.includes('House of Healing') || w.includes('Watch')), `${hired.length}: ${words.at(-1) ?? ''}`);
  for (const e of hired) S.entities.delete(e.id);
  // Taken back in plain sight, then out of the village.
  guard.pos = { x: stone.pos.x + 4, y: stone.pos.y + 1 };
  guard.angle = Math.atan2(-1, -4);
  S.weather.time = 0.5;
  me.pos = { x: stone.pos.x - 1.4, y: stone.pos.y };
  const standing = me.player?.guilds?.['crafters'] ?? 0;
  if (me.actor) me.actor.holding = stone.id;
  stone.heldBy = me.id;
  run(sim, 30);
  const owed = S.ledger?.books[id]?.wanted?.['Tester'] ?? 0;
  check('laying hands on it is theft, and the guild will not forget', owed > 0 && (me.player?.guilds?.['crafters'] ?? -1) < standing, `${owed} silver owed; ${standing} points, now ${me.player?.guilds?.['crafters'] ?? 'out'}`);
  me.pos = { x: loc.pos.x + loc.radius + 60, y: loc.pos.y };
  me.z = me.prevZ = sim.tiles.ground(me.pos.x, me.pos.y);
  run(sim, 40);
  check('carried out of the place, it is theirs no more', !h?.keeper && h?.lifted?.by === 'Tester' && stone.site === undefined);
  const silver = countItem(bagOf(me), coin);
  const done = heartOptions(ctx, healer, me).find((o) => o.arg?.startsWith('done'));
  const paid = heartChoice(ctx, healer, me, done?.arg);
  check('and the healers settle up, once', countItem(bagOf(me), coin) > silver && !heartOptions(ctx, healer, me).some((o) => o.arg?.startsWith('done')), paid);
}

process.exit(failures() ? 1 : 0);
