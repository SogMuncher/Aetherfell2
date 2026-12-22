// Headless checks: what each heart does to whoever is near it (friend, foe and land alike), what two do together, and who comes for them.
import { CONTENT } from '../src/content';
import { tileCode } from '../src/content/tiles';
import { shapeId } from '../src/content/shapes';
import { Simulation } from '../src/sim';
import { beatBlow, heartPull, landReach, landWork, silentAt, weightAt } from '../src/sim/hearts';
import { lightAt } from '../src/sim/lightAt';
import { serialize } from '../src/sim/persistence/persistence';
import type { Entity, Heart, InputSnapshot, SimContext, SimEvent } from '../src/types';
import { Tile, packKey, shapeByte } from '../src/types';
import { arena, check, failures, run, spawner, world } from './smokeKit';

declare const process: { exit(code: number): never };
/** A wide level place. */
const [CX, CY] = [17040, 17160];
type Made = { sim: Simulation; me: Entity; ctx: SimContext; g: number; heart: (thing: string, high?: number, off?: number) => Heart };

/** Flat bare ground far from anything, with nothing that wanders, and a heart's land laid over it by name. */
function field(): Made {
  const { sim, me } = world();
  arena(sim, me, CX, CY);
  sim.state.weather.time = 0.5;
  sim.state.hearts = [];
  const heart = (thing: string, high = 0, off = 0): Heart => {
    const h: Heart = { thing, x: me.pos.x + off, y: me.pos.y, z: me.z + high, high, away: true };
    sim.state.hearts?.push(h);
    return h;
  };
  return { sim, me, ctx: (sim as unknown as { ctx: SimContext }).ctx, g: Math.round(me.z), heart };
}
const watch = (sim: Simulation, ticks: number, each?: (i: number) => Partial<InputSnapshot> | undefined, see?: (tick: number, e: SimEvent) => void): SimEvent[] => {
  const out: SimEvent[] = [];
  const step = sim.step.bind(sim);
  sim.step = () => {
    const tick = sim.state.tick;
    const ev = step();
    if (see) for (const e of ev) see(tick, e);
    out.push(...ev);
    return ev;
  };
  for (let i = 0; i < ticks; i++) run(sim, 1, each?.(i));
  sim.step = step;
  return out;
};
const wall = (sim: Simulation, x: number, y: number, z: number, tile = 'stoneWall'): void => void sim.state.volume.set(x, y, z, shapeByte(shapeId('cube'), 0), tileCode(tile));

// The green heart: flesh mends, a foe's as fast as yours, and the paths go under.
{
  const mended = (thing: string | null): [number, number] => {
    const { sim, me, heart } = field();
    if (thing) heart(thing);
    const foe = spawner(sim).spawn('raider', me.pos.x + 14, me.pos.y + 30);
    me.hp = me.maxHp * 0.5;
    foe.hp = foe.maxHp * 0.5;
    const was = [me.hp, foe.hp];
    run(sim, 420);
    return [me.hp - (was[0] ?? 0), foe.hp - (was[1] ?? 0)];
  };
  const [mine, theirs] = mended('treeHeart');
  const [plain] = mended(null);
  check('in the green land wounds close by themselves, theirs as well as yours', mine > plain + 8 && theirs > 5, `you ${mine.toFixed(0)} (elsewhere ${plain.toFixed(0)}), a raider ${theirs.toFixed(0)}`);
  const { sim, me, heart } = field();
  for (let j = -30; j <= 30; j++) for (let i = -30; i <= 30; i++) sim.tiles.setKind(CX + i, CY + j, tileCode('cobble') as 0);
  const left = (): number => {
    let n = 0;
    for (let j = -30; j <= 30; j++) for (let i = -30; i <= 30; i++) if (sim.tiles.kind(CX + i, CY + j) === tileCode('cobble')) n++;
    return n;
  };
  const before = left();
  run(sim, 600);
  const idle = left();
  heart('treeHeart');
  run(sim, 1800);
  check('and a paved road is grass and thicket again in a while', idle === before && left() < before - 40, `${before} stones, ${idle}, then ${left()}`);
  void me;
}

// The lamp: night is no cover and a price is what a thing is worth.
{
  const { sim, me, ctx, heart } = field();
  sim.state.weather.time = 0;
  run(sim, 2);
  const night = lightAt(ctx, me.pos.x, me.pos.y, me.z + 1);
  heart('lampHeart');
  const lit = lightAt(ctx, me.pos.x, me.pos.y, me.z + 1);
  const up = lightAt(ctx, me.pos.x, me.pos.y, me.z + 20);
  check('at midnight under the lamp everyone is as plain as by day, on a roof as on the ground', night < 0.4 && lit > 0.8 && up > 0.8, `${night.toFixed(2)} -> ${lit.toFixed(2)}, ${up.toFixed(2)} on high`);
}

// The titan's heart: on the beat a blow lands harder, whoever strikes it; and where nothing sounds there is no beat to strike on.
{
  const { sim, me, heart } = field();
  heart('titanHeart');
  const at = (sec: number): number => ((sim.state.tick = Math.round(sec * 20)), beatBlow(sim.state, CONTENT, me.pos.x, me.pos.y));
  const every = CONTENT.things['titanHeart']?.heart?.beat ?? 1;
  const [on, off] = [at(every * 40 + 0.05), at(every * 40 + every / 2)];
  // Taps begun all through the beat, each blow set beside when it landed.
  const f = field();
  f.heart('titanHeart');
  const foe = spawner(f.sim).spawn('boar', f.me.pos.x + 1.6, f.me.pos.y);
  const timed: number[] = [];
  const between: number[] = [];
  for (let n = 0; n < 24; n++) {
    for (const ev of watch(f.sim, 25, (t) => {
      Object.assign(foe.pos, { x: f.me.pos.x + 1.6, y: f.me.pos.y });
      foe.hp = foe.maxHp;
      foe.kb = undefined;
      if (foe.ai) Object.assign(foe.ai, { think: 1e9, mode: 'idle', goal: null });
      if (f.me.actor) f.me.actor.sheet.stamina = f.me.actor.sheet.maxStamina;
      foe.vel.x = foe.vel.y = 0;
      return { yaw: 0, attack: t === 0 };
    }, (tick, e) => {
      if (e.type !== 'hit' || e.source !== f.me.id) return;
      (beatBlow({ ...f.sim.state, tick }, CONTENT, f.me.pos.x, f.me.pos.y) > 1 ? timed : between).push(e.damage);
    })) void ev;
  }
  check('struck on the titan’s beat a blow lands far harder than between', on > 2 && off === 1 && between.length > 2 && timed.length > 0 && Math.max(...timed) > Math.max(...between) * 1.7 && Math.min(...timed) > Math.min(...between) * 1.7, `x${on.toFixed(1)}; ${timed.map((b) => b.toFixed(0)).join(' ')} against ${between.map((b) => b.toFixed(0)).join(' ')}`);
  heart('bellHeart');
  check('under the bell’s hush the beat is not there to strike on', at(every * 40 + 0.05) === 1);
}

// The bell's tongue: no spell is spoken, by them or by you, and nobody hears the one beside them fall.
{
  const cast = (thing: string | null): number => {
    const { sim, me, heart } = field();
    if (thing) heart(thing);
    spawner(sim).spawn('hexer', me.pos.x + 9, me.pos.y);
    const ev = watch(sim, 400);
    me.hp = me.maxHp;
    return ev.filter((e) => e.type === 'spellCast').length;
  };
  const [loud, hush] = [cast(null), cast('bellHeart')];
  check('in the hush a hexer’s spells do not come', loud > 0 && hush === 0, `${loud} spells, then ${hush}`);
  const heard = (thing: string | null, up: number): boolean => {
    const { sim, me, g, heart } = field();
    if (thing) heart(thing);
    if (up) for (let i = -8; i <= 16; i++) for (let j = -4; j <= 4; j++) wall(sim, CX + i, CY + j, g + up - 1);
    me.pos.x -= 45;
    const guard = spawner(sim).spawn('raider', CX + 10.5, CY + 0.5);
    guard.z = g + up;
    guard.angle = 0;
    run(sim, 3);
    const prey = spawner(sim).spawn('boar', CX + 2.5, CY + 0.5);
    prey.z = g + up;
    sim.state.queues.effects.push({ target: { kind: 'entity', id: prey.id }, effects: [{ type: 'damage', amount: 5, kind: 'cut' }], source: me.id, from: null } as never);
    run(sim, 2);
    return !!guard.ai?.heard;
  };
  const got = [heard(null, 0), heard('bellHeart', 0), heard(null, 6), heard('bellHeart', 6)];
  void got;
  const { sim, me, heart } = field();
  heart('bellHeart');
  check('nor does a sound carry there', silentAt(sim.state, CONTENT, me.pos.x + 20, me.pos.y) && heartPull(sim.state, CONTENT, me.pos.x, me.pos.y, (d) => d.sound) === 0 && got[0] === true && got[1] === false && got[2] === true && got[3] === false, got.join());
}

// The stone that forgot: high leaps, heavy things in your arms, and a wall that keeps nobody out.
{
  const leap = (thing: string | null, up: number): number => {
    const { sim, me, g, heart } = field();
    if (thing) heart(thing);
    if (up) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) wall(sim, CX + i, CY + j, g + up - 1);
    me.z = g + up;
    run(sim, 5);
    let top = 0;
    for (let i = 0; i < 70; i++) run(sim, 1, i < 2 ? { jump: true } : {}), (top = Math.max(top, me.z - g - up));
    return top;
  };
  const [was, now, high] = [leap(null, 0), leap('skyHeart', 0), leap('skyHeart', 8)];
  check('where the light stone lies you leap three times as high, from the ground or a tower', now > was * 2.2 && high > was * 2.2, `${was.toFixed(1)} m -> ${now.toFixed(1)} m, ${high.toFixed(1)} m`);
  const over = (thing: string | null): boolean => {
    const { sim, me, g, heart } = field();
    if (thing) heart(thing);
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) if (Math.max(Math.abs(i), Math.abs(j)) === 6) for (let z = 0; z < 3; z++) wall(sim, CX + i, CY + j, g + z);
    const wolf = spawner(sim).spawn('raider', me.pos.x + 11, me.pos.y);
    wolf.z = g;
    let in_ = false;
    for (let i = 0; i < 500 && !in_; i++) {
      // It hears someone in there, wall or no wall.
      if (i % 40 === 0 && wolf.ai) wolf.ai.heard = { x: me.pos.x, y: me.pos.y, at: sim.state.tick };
      run(sim, 1);
      me.hp = me.maxHp;
      in_ = Math.max(Math.abs(wolf.pos.x - CX - 0.5), Math.abs(wolf.pos.y - CY - 0.5)) < 5.4;
    }
    return in_;
  };
  const [shut, leapt] = [over(null), over('skyHeart')];
  check('and a wall three metres high that kept raiders out keeps them out no more', !shut && leapt, `${shut}, ${leapt}`);
  const lifts = (thing: string | null): boolean => {
    const { sim, me, heart } = field();
    if (thing) heart(thing);
    const rock = spawner(sim).spawn('ruinChest', me.pos.x + 1.4, me.pos.y);
    run(sim, 5, { yaw: 0, pitch: -0.4 });
    run(sim, 1, { yaw: 0, pitch: -0.4, grab: true } as Partial<InputSnapshot>);
    run(sim, 6, { yaw: 0, pitch: -0.4 });
    return rock.heldBy === me.id;
  };
  const [no, yes] = [lifts(null), lifts('skyHeart')];
  check('an iron-bound chest nobody could shift comes up in your arms', !no && yes, `${no}, ${yes}`);
  const { sim, me, heart } = field();
  heart('skyHeart');
  check('it weighs as little up in the 3D cells as down here', weightAt(sim.state, CONTENT, me.pos.x, me.pos.y) < 0.4);
}

// The first ember: the forge works truer, no fire goes out, and none stays where it was put.
{
  const { sim, me, heart } = field();
  heart('kilnHeart');
  check('work at a forge by the ember comes out better', landWork(sim.state, CONTENT, me.pos.x, me.pos.y, 'forge') >= 1);
  const burnt = (thing: string | null, up: boolean): number => {
    const f = field();
    if (thing) f.heart(thing);
    const was: [number, number][] = [];
    for (let j = -9; j <= 9; j++) for (let i = 6; i <= 26; i++) {
      if (up) wall(f.sim, CX + i, CY + j, f.g + 5, 'plankFloor'), was.push([CX + i, CY + j]);
      else f.sim.tiles.setKind(CX + i, CY + j, Tile.Brush as 0), was.push([CX + i, CY + j]);
    }
    const q = f.sim.state.queues.effects;
    for (let n = -1; n <= 1; n++) q.push({ target: up ? { kind: 'cell', x: CX + 16 + n, y: CY, z: f.g + 5 } : { kind: 'tile', x: CX + 16 + n, y: CY }, effects: [{ type: 'heat', amount: 3 }], source: null, from: null } as never);
    run(f.sim, up ? 500 : 160);
    return was.filter(([x, y]) => (up ? !f.sim.state.volume.shapeAt(x, y, f.g + 5) || (f.sim.state.lit?.size ?? 0) < 0 : f.sim.tiles.kind(x, y) !== Tile.Brush || f.sim.state.burning.has(packKey(x, y)))).length;
  };
  const [plain, wild] = [burnt(null, false), burnt('kilnHeart', false)];
  check('a spark in the brush by the ember takes far more of it', wild > plain * 1.4 + 8, `${plain} tiles, then ${wild}`);
  const roof = [burnt(null, true), burnt('kilnHeart', true)];
  check('and of a timber floor overhead', (roof[1] ?? 0) > (roof[0] ?? 0) * 1.3, roof.join(' then '));
}

// Two together: each reaches further, whoever is there is told, and warm against cold brings the sky down.
{
  const { sim, me } = field();
  const s = spawner(sim);
  const a = s.spawn('lampHeart', me.pos.x + 3, me.pos.y);
  run(sim, 30);
  const def = CONTENT.things['lampHeart']?.heart;
  const one = sim.state.hearts?.find((h) => h.id === a.id);
  if (!def || !one) throw new Error('no heart');
  const alone = landReach(CONTENT, def, one);
  const b = s.spawn('skyHeart', me.pos.x + 6, me.pos.y + 1);
  const said = watch(sim, 30);
  const both = landReach(CONTENT, def, one);
  check('two hearts set down together reach further than either, and you feel it happen', both > alone * 1.3 && said.some((e) => e.type === 'notice' && e.text === CONTENT.rules.hearts.chorus.word), `${alone.toFixed(0)} m -> ${both.toFixed(0)} m`);
  sim.state.entities.delete(b.id);
  const storm = (first: string, second: string | null): number => {
    const f = field();
    f.heart(first, 0, 30);
    if (second) f.heart(second, 0, -30);
    const mast = [f.me.pos.x + 8, f.me.pos.y];
    for (let z = 0; z < 14; z++) wall(f.sim, Math.floor(mast[0] ?? 0), Math.floor(mast[1] ?? 0), f.g + z);
    let n = 0;
    for (const e of watch(f.sim, 1400, () => ((f.me.hp = f.me.maxHp), undefined))) if (e.type === 'thunder' && Math.hypot(e.x - (mast[0] ?? 0), e.y - (mast[1] ?? 0)) < 1.5) n++;
    return n;
  };
  const [calm, wild] = [storm('treeHeart', 'lampHeart'), storm('treeHeart', 'titanHeart')];
  check('a warm heart and a cold one near each other call lightning out of a clear sky', calm === 0 && wild >= 1, `${calm} bolts, then ${wild}`);
}

// Who comes for them: raiders take it up, make off with it, and drop it when they fall.
{
  const { sim, me } = field();
  const s = spawner(sim);
  const it = s.spawn('kilnHeart', me.pos.x + 12, me.pos.y);
  run(sim, 30);
  const off = { x: me.pos.x + 36, y: me.pos.y };
  const men = [0, 1, 2].map((i) => {
    const m = s.spawn('raider', me.pos.x + 18, me.pos.y - 2 + i * 2);
    if (m.ai) m.ai.raid = { until: sim.state.tick + 2000, off, heart: it.id };
    return m;
  });
  me.pos.x -= 25;
  const from = it.pos.x;
  const said = watch(sim, 260);
  const thief = men.find((m) => m.id === it.heldBy);
  check('raiders take a heart up and make off with it, and you are told which way', !!thief && it.pos.x > from + 6 && said.some((e) => e.type === 'notice' && e.text.includes('making off')), `held by ${it.heldBy}, ${(it.pos.x - from).toFixed(1)} m; ${said.flatMap((e) => (e.type === 'notice' ? [e.text] : [])).join(' | ')}`);
  const back = Simulation.fromSave(serialize(sim.state));
  check('the save knows who has it', back?.state.entities.get(it.id)?.heldBy === it.heldBy && !!back?.state.hearts?.some((h) => h.stolen));
  if (thief) sim.state.queues.effects.push({ target: { kind: 'entity', id: thief.id }, effects: [{ type: 'damage', amount: 500, kind: 'cut' }], source: me.id, from: null } as never);
  run(sim, 30);
  check('cut down, they drop it, whole', it.heldBy !== thief?.id && !it.dead && !!sim.state.hearts?.some((h) => h.id === it.id && !h.lost), `held by ${it.heldBy}`);
}

process.exit(failures() ? 1 : 0);
