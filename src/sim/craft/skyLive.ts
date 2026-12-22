// The sky way of a travelling group: near a player its ship and crew are built where its record is, flown along its journey for real, and folded back into the record once nobody is near
import type { CraftDef, Entity, Group, GroupWay, SimContext, Vec2 } from '../../types';
import { thingDef } from '../../content';
import { buildCraft } from './craftBuild';
import { aboard } from './craftMotion';
import { crewShip } from './crewBuild';
import { groundUnder } from './flying';
import { wrecked } from './craftWreck';

import { arrive, finish, groupAt, legTicks, lose, waitsForFare } from '../groupClock';
import { dealAt, endDeals, gather, goodsOf, handOut } from '../groupGoods';

/** The highest ground (or roof) round a spot, about a ship's length across: what a ship built there must clear. */
function groundAround(ctx: SimContext, p: Vec2): number {
  let g = -Infinity;
  for (const [dx, dy] of [[0, 0], [15, 0], [-15, 0], [0, 15], [0, -15]] as const) {
    g = Math.max(g, ctx.tiles.ground(p.x + dx, p.y + dy), ctx.state.volume.worldTop(p.x + dx, p.y + dy));
  }
  return g;
}

/** Metres round a landing spot that must be loaded before it is judged (about a house across). */
const SPARE = 24;
/** Metres from a set-down ship to a place's square its hands still walk into. */
const INTO = 260;
/** Metres round the hull kept clear of roofs and slopes: a ship settles within a few metres of its spot. */
const ROOM = 1;
/** Trees or rocks a ship may set down over, at most. */
const FEW = 8;

/**
 * Open ground near a spot to set a ship of `cd` down on, lying to `yaw`: the spot itself or the nearest of rings round it
 * where nothing stands under the hull (every metre: no roof or wall; at most a few trees or rocks, which its deck rides
 * over) and the ground is near level; the fewest trees found if no spot is clear of them. Ground not yet loaded round it
 * is not judged: the spot is kept as it is.
 */
export function clearSpot(ctx: SimContext, cd: CraftDef, p: Vec2, yaw: number): Vec2 {
  const { tiles, state } = ctx;
  const k = Math.max(cd.size[0], cd.size[1]) / 2 + SPARE;
  const known = (x: number, y: number): boolean => tiles.loaded(x - k, y - k) && tiles.loaded(x + k, y - k) && tiles.loaded(x - k, y + k) && tiles.loaded(x + k, y + k) && tiles.loaded(x, y - k) && tiles.loaded(x, y + k) && tiles.loaded(x - k, y) && tiles.loaded(x + k, y);
  const [x0, y0] = cd.low ?? [0, 0];
  // Trees and rocks under the hull it may set down over a few of (its deck rides above them); never a roof or a slope.
  const trees = (x: number, y: number): number => {
    const at = { pos: { x, y }, angle: yaw };
    let lo = Infinity;
    let hi = -Infinity;
    let n = 0;
    // The hull's box seen from above with room to settle a little off the spot, on the whole metres its own ground is read at (craftSystem groundUnder).
    for (let i = x0 - ROOM; i <= cd.size[0] + ROOM; i += 1) {
      for (let j = y0 - ROOM; j <= cd.size[1] + ROOM; j += 1) {
        const q = aboard(at, cd, i, j);
        if (tiles.blocked(q.x, q.y) && ++n > FEW) return Infinity;
        const g = tiles.ground(q.x, q.y);
        lo = Math.min(lo, g);
        hi = Math.max(hi, g, state.volume.worldTop(q.x, q.y));
        if (hi - lo >= 2) return Infinity;
      }
    }
    return n;
  };
  if (!known(p.x, p.y) || trees(p.x, p.y) === 0) return { x: p.x, y: p.y };
  // The nearest spot with nothing under it; failing that, the one with fewest trees.
  let best: Vec2 = { x: p.x, y: p.y };
  let fewest = trees(p.x, p.y);
  for (let r = 15; r <= 150; r += 15) {
    const n = Math.round(r / 7.5);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = p.x + Math.cos(a) * r;
      const y = p.y + Math.sin(a) * r;
      if (!known(x, y)) continue;
      const t = trees(x, y);
      if (t === 0) return { x, y };
      if (t < fewest) [best, fewest] = [{ x, y }, t];
    }
  }
  return best;
}

/** Where its helmsman is taking it now: its leg's end, or where it waits (held or set down there). */
function setCourse(ctx: SimContext, f: Group, ship: Entity): void {
  const v = ctx.content.journeys[f.journey];
  if (!ship.craft) return;
  ship.craft.course = f.stage === 'out' ? { x: f.to.x, y: f.to.y, land: !!v?.land, ...(f.high ? { high: f.high } : {}) } : v?.land ? { x: f.to.x, y: f.to.y, land: true } : { x: ship.pos.x, y: ship.pos.y, land: false };
}

/** Its crew, and how many are back aboard. */
function handsOf(ctx: SimContext, ship: Entity): Entity[] {
  const out: Entity[] = [];
  for (const o of ctx.state.entities.values()) if (o.crew?.craft === ship.id && !o.dead) out.push(o);
  return out;
}

/** Set down there: the journey's `ashore` posts go ashore, toward the place (`on`); or everyone is called back aboard. */
function shore(ctx: SimContext, f: Group, ship: Entity, on: boolean): void {
  const v = ctx.content.journeys[f.journey];
  const l = on && v?.to === 'place' && f.target !== undefined ? ctx.state.locations[f.target] : undefined;
  const a = l ? Math.atan2(l.pos.y - ship.pos.y, l.pos.x - ship.pos.x) : ship.angle;
  const hands = handsOf(ctx, ship);
  // Come to trade: those who go ashore deal with the place's sellers nearest its square; called back, the deals are off.
  const goers = hands.filter((o) => on && !!v?.land && !!o.crew && !!v.ashore?.includes(o.crew.post));
  if (!on) endDeals(hands);
  else if (l && !v?.storms && !goers.some((o) => o.ai?.deal)) dealAt(ctx, f, goers, l.id, l.landmarks?.['square'] ?? l.pos);
  for (const o of hands) {
    const c = o.crew;
    if (!c) continue;
    // A new way to walk: the walkway point it was keeping is no use now.
    if (!on || !v?.land || !v.ashore?.includes(c.post)) {
      if (c.ashore) c.via = null;
      delete c.ashore;
      continue;
    }
    if (!c.ashore) c.via = null;
    // Raiders set down: their hands ashore fall on the place till the stay is up, then make back for the ship.
    if (v.storms && l && o.ai && o.ai.raid?.until !== f.end) {
      o.ai.raid = { until: f.end, off: { x: ship.pos.x, y: ship.pos.y } };
      o.ai.home = { ...(l.landmarks?.['square'] ?? l.pos) };
    }
    const k = (o.id % 7) - 3;
    // Bound for a place close by: into it, about its square (their business there); else a little way off the ship.
    const into = l && !v.storms ? (l.landmarks?.['square'] ?? l.pos) : undefined;
    if (into && Math.hypot(into.x - ship.pos.x, into.y - ship.pos.y) < INTO) {
      const r = 3 + (o.id % 3) * 2;
      c.ashore = { x: into.x + Math.cos(o.id * 2.4) * r, y: into.y + Math.sin(o.id * 2.4) * r };
      continue;
    }
    c.ashore = { x: ship.pos.x + Math.cos(a) * 16 + Math.cos(a + Math.PI / 2) * k * 2.5, y: ship.pos.y + Math.sin(a) * 16 + Math.sin(a + Math.PI / 2) * k * 2.5 };
  }
}

/** Builds a company's ship and crew where its record is now, the helmsman at the wheel, bound where its journey takes it. */
function materialize(ctx: SimContext, f: Group): Entity | null {
  const { content, state } = ctx;
  const crew = content.groups[f.kind]?.ship;
  const cd = crew ? thingDef(content, crew.thing).craft : undefined;
  if (!crew || !cd) return null;
  const v = content.journeys[f.journey];
  // Set down there: on open ground near its spot, not on a roof or a tree.
  const unit = groupAt(f, state.tick);
  const yaw = f.stage === 'out' ? Math.atan2(f.to.y - unit.y, f.to.x - unit.x) : (f.id * 2.399) % (Math.PI * 2);
  const at = f.stage === 'there' && v?.land ? clearSpot(ctx, cd, unit, yaw) : unit;
  if (f.stage === 'there') f.to = { ...at };
  // Set down on open ground (near level, so a little over the ground where its pivot is); else aloft, clear of all round,
  // coming down once the ground there can be judged (keepLive).
  const landed = f.stage === 'there' && !!v?.land && ctx.tiles.loaded(at.x, at.y);
  const z = landed ? ctx.tiles.ground(at.x, at.y) + cd.clearance + 2.5 : Math.max(groundAround(ctx, at) + (cd.flight?.called.cruise ?? 0), f.stage === 'out' ? (f.high ?? 0) : 0);
  // Built with its pivot at the unit's spot: the hull reaches back and to the sides from there.
  const ship = buildCraft(ctx, crew.thing, at.x, at.y, z, yaw);
  if (!ship) return null;
  const hands = crewShip(ctx, ship, f.kind);
  // Its goods are carried by those who go ashore with them (any hand if none of its posts does).
  const goers = hands.filter((h) => h.crew && v?.ashore?.includes(h.crew.post));
  handOut(f, goers.length ? goers : hands);
  for (const o of state.entities.values()) {
    if (o.ride?.craft !== ship.id || !o.control) continue;
    const st = thingDef(content, o.def).station;
    // Aether for the voyage, and the helmsman already has the wheel (far from a player the crew does not walk to it).
    if (st?.channel === cd.flight?.fuel) o.control.v = Math.max(o.control.v, 1500);
    const helm = hands.find((h) => h.crew && content.crewPosts[h.crew.post]?.works);
    if (st?.works && helm) o.control.by = helm.id;
  }
  f.live = [ship.id];
  setCourse(ctx, f, ship);
  if (f.stage === 'there') shore(ctx, f, ship, true);
  return ship;
}

/** The ship, its fittings, crew and anything aboard or held by them leave the world: the company is a unit again. */
export function fold(ctx: SimContext, f: Group, ship: Entity): void {
  const { state } = ctx;
  const gone = new Set<number>([ship.id]);
  for (const o of state.entities.values()) {
    if (o.ride?.craft === ship.id || o.tether?.craft === ship.id || o.crew?.craft === ship.id || (o.aboard === ship.id && !o.player)) gone.add(o.id);
  }
  for (const o of state.entities.values()) if (o.heldBy !== null && gone.has(o.heldBy)) gone.add(o.id);
  gather(ctx, f, handsOf(ctx, ship));
  for (const id of gone) state.entities.delete(id);
  state.volume.dropFrame(ship.id);
  // Its leg goes on from here, by the clock.
  const at = { x: ship.pos.x, y: ship.pos.y };
  if (f.stage === 'out') {
    f.from = at;
    f.start = state.tick;
    f.end = state.tick + legTicks(ctx, f, at, f.to);
  } else f.to = at;
  delete f.live;
}

/**
 * One look at a company whose ship is about: lost if the ship is gone or nobody of its crew is left (the ship stays,
 * free for the taking); its journey moved on as the ship arrives and its stay runs out; folded once nobody is near.
 * Returns false once it is a unit again (or lost).
 */
function keepLive(ctx: SimContext, f: Group, players: readonly Entity[]): boolean {
  const { state, content } = ctx;
  const ship = f.live?.[0] === undefined ? undefined : state.entities.get(f.live[0]);
  if (!ship?.craft || ship.dead) {
    lose(ctx, f);
    return false;
  }
  const hands = handsOf(ctx, ship);
  if (!hands.length) {
    delete ship.craft.course;
    lose(ctx, f);
    return false;
  }
  // Wrecked: the ship stays where it came down with whatever is aboard, and its hands are their own folk now, their goods still on them.
  const wcd = thingDef(content, ship.def).craft;
  if (wcd && wrecked(ctx, ship, wcd)) {
    for (const h of hands) {
      delete h.crew;
      if (h.ai) h.ai.home = { x: h.pos.x, y: h.pos.y };
    }
    delete ship.craft.course;
    lose(ctx, f);
    return false;
  }
  const R = content.rules.groups.ship;
  const reach = content.rules.groups.ways[content.groups[f.kind]?.way ?? '']?.fold ?? 0;
  const v = content.journeys[f.journey];
  const p = ship.pos;
  if (f.stage === 'out') {
    // Hunting: it follows its prey's ship or unit.
    const prey = v?.to === 'prey' ? state.groups?.list.find((o) => o.id === f.target && !o.lost) : undefined;
    if (prey) {
      const ps = prey.live?.[0] !== undefined ? state.entities.get(prey.live[0]) : undefined;
      f.to = ps ? { x: ps.pos.x, y: ps.pos.y } : groupAt(prey, state.tick);
      setCourse(ctx, f, ship);
    }
    // Coming in to land: its spot moved to open ground once in sight of it (a clear spot is its own).
    const cd = thingDef(content, ship.def).craft;
    if (cd && v?.land && !prey && Math.hypot(f.to.x - p.x, f.to.y - p.y) < 100) {
      const c = clearSpot(ctx, cd, f.to, Math.atan2(f.to.y - p.y, f.to.x - p.x));
      if (c.x !== f.to.x || c.y !== f.to.y) {
        f.to = c;
        setCourse(ctx, f, ship);
      }
    }
    const slow = Math.hypot(ship.craft.vel.x, ship.craft.vel.y) < 1.5;
    if (Math.hypot(f.to.x - p.x, f.to.y - p.y) < R.near && (slow || !v?.land)) {
      arrive(ctx, f, false);
      // Setting down: on the open spot it chose; else it holds where it is.
      if (!v?.land) f.to = { x: p.x, y: p.y };
      setCourse(ctx, f, ship);
      shore(ctx, f, ship, true);
    }
  } else if (state.tick < f.end) {
    // Set down, it keeps to open ground: come to rest high on a roof or wall (one raised since its spot was chosen, or turned onto), it moves off.
    const cd = thingDef(content, ship.def).craft;
    const perched = !!cd && ship.z - ctx.tiles.ground(p.x, p.y) > cd.clearance + 3 && Math.hypot(f.to.x - p.x, f.to.y - p.y) < R.near && Math.abs(ship.craft.vz) < 0.2 && ship.z <= groundUnder(ctx, cd, p.x, p.y, ship.angle) + cd.clearance + 0.5;
    if (cd && v?.land && perched) {
      const c = clearSpot(ctx, cd, p, ship.angle);
      if ((c.x !== p.x || c.y !== p.y) && (c.x !== f.to.x || c.y !== f.to.y)) {
        f.to = c;
        ship.craft.course = { x: c.x, y: c.y, land: true };
        shore(ctx, f, ship, true);
      }
    }
  } else if (!waitsForFare(ctx, f, { x: p.x, y: p.y })) {
    // Time to go: everyone back aboard first; whoever is still ashore a while later is left behind.
    shore(ctx, f, ship, false);
    const out = hands.filter((o) => o.aboard !== ship.id);
    if (!out.length || state.tick >= f.end + Math.round(R.recall / ctx.dt)) {
      for (const o of out) delete o.crew;
      finish(ctx, f, { x: p.x, y: p.y }, goodsOf(ctx, f, hands));
      setCourse(ctx, f, ship);
    }
  }
  const near = players.some((o) => o.aboard === ship.id || (o.player?.station != null && state.entities.get(o.player.station)?.ride?.craft === ship.id) || Math.hypot(o.pos.x - p.x, o.pos.y - p.y) < reach);
  if (near) return true;
  fold(ctx, f, ship);
  return false;
}

/** Ships and their crews, for the travelling groups of the sky. */
export const skyWay: GroupWay = { make: (ctx, g) => !!materialize(ctx, g), keep: keepLive };
