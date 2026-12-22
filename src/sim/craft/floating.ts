// Boats: how a hull rides on the water, is driven by oars and sail, touches bottom, ships water and goes down
import type { CraftDef, Entity, FloatDef, SimContext } from '../../types';
import { bagOf, swellAt, swellHeight, swellShare, swellWaves, waterCurrent } from '../../types';
import { stackWeight, thingDef } from '../../content';
import { aboard } from './craftMotion';
import { crash, liftLeft, lostBelow, stormOn } from './craftWreck';
import { driveOf, sailStep } from './sail';

const cur = { x: 0, y: 0, rush: 0, drop: 0 };
/** Ticks between weighings of what is aboard. */
const WEIGH = 20;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** How deep the keel sits with what is aboard and the water in it. */
export function sits(e: Entity, f: FloatDef): number {
  const dry = f.draught + (f.rim - f.draught) * Math.min(1, (e.craft?.load ?? 0) / f.bears);
  return dry + (f.rim + 0.05 - dry) * (e.craft?.flood ?? 0);
}

/** Everything aboard, in kilograms: folk and loose goods with what they carry, and what is stowed in the fittings. */
function weigh(ctx: SimContext, e: Entity, cd: CraftDef): number {
  let kg = 0;
  for (const o of ctx.query.near(e.pos.x, e.pos.y, Math.hypot(cd.size[0], cd.size[1]))) {
    if (o.dead || (o.aboard !== e.id && o.ride?.craft !== e.id)) continue;
    kg += stackWeight(bagOf(o)) + stackWeight(o.stored ?? []) + (o.ride ? 0 : thingDef(ctx.content, o.def).body.mass);
  }
  return kg;
}

interface Touch {
  /** The highest bottom under the hull, and whether something it cannot ride over (a pier, a wall, ice) is in the way. */
  g: number;
  hard: boolean;
  ice: boolean;
  x: number;
  y: number;
}

/** What the hull would touch, were it at (x, y) turned to `yaw` with its keel at `z`: read every metre round its edge. */
function touch(ctx: SimContext, cd: CraftDef, f: FloatDef, x: number, y: number, yaw: number, z: number): Touch {
  const { tiles, state } = ctx;
  const at = { pos: { x, y }, angle: yaw };
  const [x0, y0, x1, y1] = f.keel;
  const nx = Math.ceil(x1 - x0);
  const ny = Math.ceil(y1 - y0);
  const t: Touch = { g: -Infinity, hard: false, ice: false, x, y };
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= ny; j += i === 0 || i === nx ? 1 : ny) {
      const p = aboard(at, cd, x0 + ((x1 - x0) * i) / nx, y0 + ((y1 - y0) * j) / ny);
      const info = tiles.info(p.x, p.y);
      const ice = info.level && !info.liquid;
      const g = ice ? tiles.waterLevel(p.x, p.y) : tiles.ground(p.x, p.y);
      const hard = ice || tiles.blocked(p.x, p.y) || state.volume.rawSolid(p.x, p.y, z + 0.2, z + cd.size[2]);
      if ((hard && !t.hard) || (g > t.g && !t.hard)) {
        t.x = p.x;
        t.y = p.y;
      }
      t.hard ||= hard;
      t.ice ||= ice;
      t.g = Math.max(t.g, g);
    }
  }
  return t;
}

/** Tells everyone aboard. */
export function tellAboard(ctx: SimContext, e: Entity, text: string): void {
  for (const id of Object.values(ctx.state.players)) if (ctx.state.entities.get(id)?.aboard === e.id) ctx.emit({ type: 'notice', player: id, text });
}

/**
 * One tick of a boat's speed, turn and rise. It moves with the water it is in; oars and canvas push it along its keel,
 * the keel holds it from sliding sideways, and its rudder bites the harder the faster it goes. It rests on whatever
 * bottom it reaches, stops against what it cannot ride over, and fills through its holes and over its sides.
 */
export function floatOn(ctx: SimContext, e: Entity, cd: CraftDef, f: FloatDef, get: (channel: string) => number, near: boolean): void {
  const { state, tiles, dt } = ctx;
  const c = e.craft;
  if (!c) return;
  if (!near || !tiles.loaded(e.pos.x, e.pos.y)) {
    c.vel.x = c.vel.y = c.vz = c.spin = 0;
    return;
  }
  if (c.load === undefined || (state.tick + e.id) % WEIGH === 0) c.load = weigh(ctx, e, cd);
  const sea = ctx.content.rules.sea;
  const wind = state.weather.wind;
  const storm = stormOn(ctx, e);
  const gust = 1 + (cd.storm?.push ?? 0) * storm;
  const lvl = tiles.waterLevel(e.pos.x, e.pos.y);
  const here = touch(ctx, cd, f, e.pos.x, e.pos.y, e.angle, e.z);
  const rest = here.g + cd.clearance;
  const wet = tiles.ground(e.pos.x, e.pos.y) < lvl && !here.ice;
  const share = wet ? swellShare(tiles, sea.swell, e.pos.x, e.pos.y) : 0;
  const down = (c.flood ?? 0) >= 1;

  // Up and down: with the swell, as deep as its weight presses it, never into the bottom.
  if (down || !wet) c.vz = e.z > rest + 0.02 ? -Math.min(down ? 0.6 : 3, (e.z - rest) / dt) : (rest - e.z) * 4;
  else {
    const waves = share > 0 ? swellWaves(sea.swell, wind, storm, state.tick * dt) : [];
    const half = (f.keel[2] - f.keel[0]) * 0.35;
    const [cx, cy] = [Math.cos(e.angle) * half, Math.sin(e.angle) * half];
    const heave = share * (swellAt(waves, e.pos.x, e.pos.y) + swellAt(waves, e.pos.x + cx, e.pos.y + cy) + swellAt(waves, e.pos.x - cx, e.pos.y - cy)) / 3;
    c.vz = clamp((Math.max(lvl + heave - sits(e, f), rest) - e.z) * 8, -3, 3);
  }

  const aground = e.z <= rest + 0.03;
  sailStep(ctx, e, cd, get, Math.hypot(wind.x, wind.y) * gust, down);
  if (!waterCurrent(tiles, ctx.content.rules.current, e.pos.x, e.pos.y, cur)) cur.x = cur.y = 0;
  const [cos, sin] = [Math.cos(e.angle), Math.sin(e.angle)];
  const along = (x: number, y: number): number => x * cos + y * sin;
  const across = (x: number, y: number): number => y * cos - x * sin;
  let u = along(c.vel.x - cur.x, c.vel.y - cur.y);
  let v = across(c.vel.x - cur.x, c.vel.y - cur.y);
  // The deeper it is pressed the more water it has to shove aside.
  const heavy = (1 - 0.5 * clamp((sits(e, f) - f.draught) / (f.rim - f.draught), 0, 1)) * (aground ? 0.25 : 1);
  const [ahead, side] = [along(wind.x, wind.y) * gust, across(wind.x, wind.y) * gust];
  const canvas = cd.sail && !down ? (c.sail?.share ?? 0) * cd.sail.power : 0;
  const want = down ? 0 : heavy * (get(cd.thrust.channel) * cd.thrust.speed + canvas * Math.hypot(ahead, side) * driveOf(sea.drive, ahead, side)) + ahead * f.wind;
  u += (want - u) * Math.min(1, (aground ? 3 : 1) * cd.thrust.accel * dt);
  v += (side * f.wind * (1 + 2 * canvas) - v) * Math.min(1, (aground ? 4 : 1) * f.grip * dt);
  const bite = f.still + (1 - f.still) * Math.min(1, Math.abs(u) / f.way);
  const turn = down ? 0 : get(cd.turn.channel) * cd.turn.rate * bite * (aground ? 0.3 : 1);
  c.spin += (turn - c.spin) * Math.min(1, 3 * dt);
  c.vel.x = u * cos - v * sin + (aground ? 0 : cur.x);
  c.vel.y = u * sin + v * cos + (aground ? 0 : cur.y);
  if (here.ice || (down && aground)) c.vel.x = c.vel.y = c.spin = 0;
  feelWay(ctx, e, cd, f, here, rest);
  if (!down) fill(ctx, e, cd, f, get, wet ? share * swellHeight(sea.swell, wind, storm) : 0, Math.abs(side) / (Math.hypot(ahead, side) || 1));
}

/** Lets it make only the moves that keep it off the bottom and out of piers and ice: all of its move, or without its turn, or its turn alone. Met fast, what stops it staves its planks in. */
function feelWay(ctx: SimContext, e: Entity, cd: CraftDef, f: FloatDef, here: Touch, rest: number): void {
  const c = e.craft;
  if (!c) return;
  const { dt } = ctx;
  const speed = Math.hypot(c.vel.x, c.vel.y);
  if (speed < 0.01 && Math.abs(c.spin) < 0.002) return;
  const keel = Math.max(e.z, rest) + 0.04;
  let met: Touch | null = null;
  const free = (move: number, spin: number): boolean => {
    const t = touch(ctx, cd, f, e.pos.x + c.vel.x * dt * move, e.pos.y + c.vel.y * dt * move, e.angle + c.spin * dt * spin, e.z);
    const ok = (!t.hard || (here.hard && speed < 0.6)) && t.g + cd.clearance <= keel;
    if (!ok) met ??= t;
    return ok;
  };
  if (free(1, 1)) return;
  if (free(1, 0)) {
    c.spin = 0;
    return;
  }
  const hit = met as Touch | null;
  if (hit) crash(ctx, e, cd, speed, hit.x, hit.y, e.z + 0.3);
  c.vel.x = c.vel.y = 0;
  if (!free(0, 1)) c.spin = 0;
}

/** Water coming in through what is gone of its planks and over its sides (worst with the waves on its beam), and going out again by the bailer. */
function fill(ctx: SimContext, e: Entity, cd: CraftDef, f: FloatDef, get: (channel: string) => number, waves: number, beam: number): void {
  const c = e.craft;
  if (!c) return;
  const { dt, state } = ctx;
  liftLeft(ctx, e, cd);
  const was = c.flood ?? 0;
  const over = waves * (0.45 + 0.75 * beam) - (f.rim - sits(e, f));
  const slop = Math.max(0, over) * 0.06;
  if (slop > 0 && (state.tick + e.id) % 12 === 0) {
    const p = aboard(e, cd, f.keel[0] + ((state.tick * 7) % 10) * 0.1 * (f.keel[2] - f.keel[0]), beam > 0.5 ? f.keel[1] : cd.pivot[1]);
    ctx.emit({ type: 'splash', x: p.x, y: p.y, z: e.z + f.rim, force: Math.min(1, 0.4 + over), r: 0.8, vx: 0, vy: 0, vz: -2 });
  }
  const now = clamp(was + (lostBelow(e) * f.leak + slop - Math.max(0, get(f.bail.channel)) * f.bail.rate) * dt, 0, 1);
  c.flood = now;
  if (was < 0.08 && now >= 0.08) tellAboard(ctx, e, lostBelow(e) > 0 ? 'Water is coming in through the planks.' : 'The sea is coming over the side.');
  else if (was < 0.55 && now >= 0.55) tellAboard(ctx, e, 'She is half full and settling. Bail, or lighten her.');
  else if (was < 1 && now >= 1) goDown(ctx, e);
}

/** Full to the rim she goes down, and what was stowed aboard comes up to the surface behind her. */
function goDown(ctx: SimContext, e: Entity): void {
  tellAboard(ctx, e, 'She fills and goes down under you.');
  for (const o of ctx.state.entities.values()) {
    if (o.ride?.craft !== e.id || !o.stored?.length) continue;
    ctx.dropItems(o.pos.x, o.pos.y, o.z + 1, o.stored, e.site);
    o.stored = [];
  }
  ctx.emit({ type: 'splash', x: e.pos.x, y: e.pos.y, z: e.z + 1, force: 1, r: 2.5, vx: 0, vy: 0, vz: -4 });
}
