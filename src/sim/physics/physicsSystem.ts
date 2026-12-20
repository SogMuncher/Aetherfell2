// Moves everything: gravity, ground, ice and water (floating, carried by the current), collisions with sliding, bodies pushed apart.
import type { Entity, ReadonlyTiles, ReadonlyVolume, SimContext, SimSystem, ThingDef, TileInfo } from '../../types';
import { GROUND_Z, SHOWN_STATES } from '../../types';
import { thingDef } from '../../content';
import { impacts } from './impacts';
import { separateBodies } from './separate';
import { drift, stirWater } from '../splash';

export const MAX_STEP = 0.55;
/** Knockback left after each tick (it fades in about a third of a second). */
const KB_FADE = 0.8;
/** Furthest a far walker moves in one paced step (m): under a wall's thickness, so none is ever stepped through. */
const WALK_STEP = 0.5;
/** Water at least this deep (m) takes a fall from any height. */
const DIVE_DEPTH = 2;

function blockedAt(tiles: ReadonlyTiles, x: number, y: number, r: number): boolean {
  return tiles.blocked(x - r, y - r) || tiles.blocked(x + r, y - r) || tiles.blocked(x - r, y + r) || tiles.blocked(x + r, y + r);
}

/**
 * Top of whatever solid thing stands at this point (a tree, rock or wall), or -Infinity where
 * nothing blocks. Things with no height set block at any height.
 */
function solidTop(tiles: ReadonlyTiles, x: number, y: number): number {
  if (!tiles.blocked(x, y)) return -Infinity;
  const h = tiles.info(x, y).height;
  return h > 0 ? tiles.ground(x, y) + h : Infinity;
}

/** Highest solid top under a body's footprint. */
export function topAt(tiles: ReadonlyTiles, x: number, y: number, r: number): number {
  return Math.max(solidTop(tiles, x - r, y - r), solidTop(tiles, x + r, y - r), solidTop(tiles, x - r, y + r), solidTop(tiles, x + r, y + r));
}

/** Spots round a stuck walker it may be set on, nearest first: a quarter, a half and a whole of its radius, eight ways. */
const UNSTICK = [0.25, 0.5, 1].flatMap((k) => Array.from({ length: 8 }, (_, i) => ({ k, a: (i * Math.PI) / 4 })));

function unstick(tiles: ReadonlyTiles, vol: ReadonlyVolume, e: Entity, r: number, clear: number, height: number): void {
  for (const { k, a } of UNSTICK) {
    const x = e.pos.x + Math.cos(a) * r * k;
    const y = e.pos.y + Math.sin(a) * r * k;
    if (topAt(tiles, x, y, r) > clear || volumeBlocked(vol, x, y, r * 0.8, clear, e.z + height)) continue;
    e.pos.x = x;
    e.pos.y = y;
    return;
  }
}

/** A solid surface resting at water level (ice): you walk on it instead of wading. */
/** How much of its speed a thing resting here keeps each second: its material's slide, made slicker by states on it (frost). */
function slideAt(ctx: SimContext, x: number, y: number, z: number): number {
  const cell = ctx.matter.cellAt(x, y, z - 0.05);
  const sx = cell ? cell.x : Math.floor(x);
  const sy = cell ? cell.y : Math.floor(y);
  const sz = cell ? cell.z : GROUND_Z;
  let slide = ctx.matter.info(sx, sy, sz)?.slide ?? 0.02;
  for (const id of SHOWN_STATES) {
    const to = ctx.content.matterStates[id].slide;
    if (to === undefined) continue;
    const w = ctx.matter.get(id, sx, sy, sz) / 255;
    if (w > 0 && to > slide) slide += (to - slide) * w;
  }
  return slide;
}

function standsOnWater(info: TileInfo): boolean {
  return info.level && !info.liquid;
}

/** Ground you rest on here: terrain, ice, or the water surface (you wade and swim instead of sinking). */
function floorAt(tiles: ReadonlyTiles, e: Entity, d: ThingDef): number {
  const g = tiles.ground(e.pos.x, e.pos.y);
  // The surface of the water here: sea level, or the height of the river or lake (a bridge or ice rests on it too).
  const lvl = tiles.waterLevel(e.pos.x, e.pos.y);
  if (g >= lvl) return g;
  if (standsOnWater(tiles.info(e.pos.x, e.pos.y))) return lvl;
  // Bodies float with their head above water; small things bob on the surface.
  const float = d.actor ? -Math.min(1.1, d.body.height * 0.62) : -0.1;
  return Math.max(g, lvl + float);
}

/** Highest floor of the 3D layer under a body's footprint that it can reach (at or below its feet plus a step). */
function volumeFloor(vol: ReadonlyVolume, x: number, y: number, r: number, zMax: number): number {
  if (vol.bricks.size === 0) return -Infinity;
  return Math.max(vol.floorBelow(x, y, zMax), vol.floorBelow(x - r, y - r, zMax), vol.floorBelow(x + r, y - r, zMax), vol.floorBelow(x - r, y + r, zMax), vol.floorBelow(x + r, y + r, zMax));
}

/** Is a body at (x, y) with its feet at `z0` and head at `z1` inside something solid in the 3D layer? */
export function volumeBlocked(vol: ReadonlyVolume, x: number, y: number, r: number, z0: number, z1: number): boolean {
  if (vol.bricks.size === 0) return false;
  return vol.solidBetween(x - r, y - r, z0, z1) || vol.solidBetween(x + r, y - r, z0, z1) || vol.solidBetween(x - r, y + r, z0, z1) || vol.solidBetween(x + r, y + r, z0, z1);
}

/** Where the head would be after a step: a walker on rising ground is lifted with it (else it walks its head into a low roof). */
function headAt(tiles: ReadonlyTiles, e: Entity, d: ThingDef, x: number, y: number): number {
  return (e.actor && e.actor.onGround ? Math.max(e.z, tiles.ground(x, y)) : e.z) + d.body.height;
}

/** Floor under a body: the ground, the top of a tree, rock or wall, or a floor, stair or roof of the 3D layer. */
function floorUnder(tiles: ReadonlyTiles, vol: ReadonlyVolume, e: Entity, d: ThingDef): number {
  const base = floorAt(tiles, e, d);
  const top = topAt(tiles, e.pos.x, e.pos.y, d.body.radius);
  const ground = top > base && top <= e.z + MAX_STEP ? top : base;
  const up = volumeFloor(vol, e.pos.x, e.pos.y, d.body.radius * 0.8, e.z + MAX_STEP);
  return up > ground ? up : ground;
}

/**
 * Moves everything: gravity, ground, ice and water, tile collisions with sliding, steep-slope
 * blocking, pushing solid bodies apart, carried objects, and thrown things that hurt what they hit
 * or burst on impact.
 */
export const physicsSystem: SimSystem = (ctx: SimContext) => {
  const { state, tiles, content } = ctx;
  const vol = state.volume;
  const rest = Math.max(1, content.rules.lod.rest);
  // Lively things, and resting ones whose turn it is (lod.rest): a city's thousands of props cost nothing in between.
  for (const list of [ctx.query.lively(), ctx.query.resting()]) for (const e of list) {
    // Bodies far from every player sleep: their ground may not even be loaded, and asking for it would regrow it every tick.
    // Fittings bolted to a craft are set in place by the craft's motion (craftMotion.ts): nothing here moves them.
    if (e.dead || (e.ride && !e.actor && e.heldBy === null)) continue;
    // At rest (a still thing, or folk standing on their feet): looked at once every `lod.rest` ticks (times the pace
    // further off), so a lost floor still drops it.
    if (e.heldBy === null && (still(e) || standing(e)) && e.thrownBy === null && (state.tick + e.id) % (rest * ctx.every(e.pos.x, e.pos.y)) !== 0) continue;
    if (!ctx.awake(e.pos.x, e.pos.y)) continue;
    // Folk walking on the ground far off move every few ticks, that many ticks at once (never so far a step skips a wall).
    const pace = e.actor && !e.player && !e.kb && e.actor.onGround && e.vz === 0 ? walkPace(ctx, e) : 1;
    if ((state.tick + e.id) % pace !== 0) continue;
    const dt = ctx.dt * pace;
    const d = thingDef(content, e.def);
    if (e.heldBy !== null) {
      const h = state.entities.get(e.heldBy);
      if (!h || h.dead) {
        e.heldBy = null;
      } else {
        const hr = thingDef(content, h.def).body.radius;
        const tx = h.pos.x + Math.cos(h.angle) * (hr + d.body.radius + 0.35);
        const ty = h.pos.y + Math.sin(h.angle) * (hr + d.body.radius + 0.35);
        if (!blockedAt(tiles, tx, ty, d.body.radius * 0.8)) {
          e.pos.x = tx;
          e.pos.y = ty;
        }
        e.z = h.z + 0.9;
        e.vz = 0;
        e.vel.x = h.vel.x;
        e.vel.y = h.vel.y;
        continue;
      }
    }
    if (d.body.ghost || e.player?.cheats?.noclip) {
      // Light things (and noclip cheaters) drift freely; their own systems decide when they land.
      e.pos.x += e.vel.x * dt;
      e.pos.y += e.vel.y * dt;
      e.z += e.vz * dt;
      continue;
    }
    // Hitstop: held in mid-air for a moment, knockback and all.
    if ((e.freeze ?? 0) > 0) continue;
    if (d.body.anchored && e.vel.x === 0 && e.vel.y === 0 && e.vz === 0) continue;

    // Who threw it, as it was before this tick (landing can end the throw).
    const thrower = e.thrownBy;
    const speed0 = Math.hypot(e.vel.x, e.vel.y, e.vz);
    let struck = false;

    // A walker caught inside something of the 3D layer (raised round them, or put down inside a floor) climbs out on top.
    if (e.actor && volumeBlocked(vol, e.pos.x, e.pos.y, d.body.radius * 0.5, e.z + (e.actor.aloft ? 0.05 : MAX_STEP), e.z + d.body.height * 0.9)) {
      e.z = e.prevZ = vol.standAt(e.pos.x, e.pos.y, e.z, d.body.height);
      e.vz = 0;
    }
    const floor0 = floorUnder(tiles, vol, e, d);
    const onGround0 = e.z <= floor0 + 0.05;
    const r = d.body.radius;
    // Solid things only block below their top; walkers and gliders can step up a little onto them (a flyer in the air steps on nothing).
    const clear = e.z + (e.actor && !e.actor.aloft ? MAX_STEP : 0.05);
    // Aboard a craft, the land's trees and rocks under the hull do not stand in the way on its deck.
    const land = e.aboard != null ? Infinity : clear;
    // Horizontal movement with sliding along walls.
    // Knockback rides on top of the body's own velocity.
    // So does the current of running water (things it carries keep its speed in their own).
    const flow = drift(ctx, e, d, dt);
    const kx = (e.kb?.x ?? 0) + flow.x;
    const ky = (e.kb?.y ?? 0) + flow.y;
    // A walker with its middle clear but its edge inside a wall of the ground (set down or shoved there) would stand stuck
    // for good, every step still touching that wall: it is set just clear of it, to the nearest spot round it that is free.
    if (e.actor && topAt(tiles, e.pos.x, e.pos.y, r) > land && !(solidTop(tiles, e.pos.x, e.pos.y) > clear)) unstick(tiles, vol, e, r, clear, d.body.height);
    const nx = e.pos.x + (e.vel.x + kx) * dt;
    if (!(topAt(tiles, nx, e.pos.y, r) > land) && !volumeBlocked(vol, nx, e.pos.y, r * 0.8, clear, headAt(tiles, e, d, nx, e.pos.y)) && !(onGround0 && e.actor && tiles.ground(nx, e.pos.y) - floor0 > MAX_STEP)) {
      e.pos.x = nx;
    } else {
      struck = bounce(ctx, e, d, 'x') || struck;
    }
    const ny = e.pos.y + (e.vel.y + ky) * dt;
    if (!(topAt(tiles, e.pos.x, ny, r) > land) && !volumeBlocked(vol, e.pos.x, ny, r * 0.8, clear, headAt(tiles, e, d, e.pos.x, ny)) && !(onGround0 && e.actor && tiles.ground(e.pos.x, ny) - floor0 > MAX_STEP)) {
      e.pos.y = ny;
    } else {
      struck = bounce(ctx, e, d, 'y') || struck;
    }

    // Knockback fades against the ground; a body flung into the air keeps it until it lands.
    if (e.kb && onGround0) {
      e.kb.x *= KB_FADE;
      e.kb.y *= KB_FADE;
      if (Math.abs(e.kb.x) + Math.abs(e.kb.y) < 0.2) delete e.kb;
    }

    // Vertical. Gliders sink slowly; the player system sets their fall speed.
    const floor = floorUnder(tiles, vol, e, d);
    // Gliders, climbers (on a chain), flying creatures and flyers (a debug cheat) steer their own climb and fall.
    if (!e.player?.gliding && !e.player?.climbing && !e.crew?.climb && !e.crew?.down && !e.player?.cheats?.fly && !e.actor?.aloft) e.vz -= ctx.content.rules.gravity * dt;
    const z0 = e.z;
    e.z += e.vz * dt;
    stirWater(ctx, e, d, z0);
    if (e.vz > 0 && vol.bricks.size > 0) {
      // Heads bump on ceilings, rafters and the undersides of floors above.
      const rr = r * 0.8;
      const from = e.z + 0.3;
      const roof = Math.min(vol.ceilingAbove(e.pos.x, e.pos.y, from), vol.ceilingAbove(e.pos.x - rr, e.pos.y - rr, from), vol.ceilingAbove(e.pos.x + rr, e.pos.y - rr, from), vol.ceilingAbove(e.pos.x - rr, e.pos.y + rr, from), vol.ceilingAbove(e.pos.x + rr, e.pos.y + rr, from));
      if (e.z + d.body.height > roof) {
        e.z = roof - d.body.height - 0.01;
        e.vz = 0;
      }
    }
    if (e.z <= floor) {
      if (e.vz < -7) {
        ctx.emit({ type: 'land', entity: e.id, speed: -e.vz });
        if (!e.actor && d.body.mass >= 1) ctx.emit({ type: 'impact', entity: e.id, x: e.pos.x, y: e.pos.y, z: e.z + d.body.height * 0.5, strength: Math.min(1, (-e.vz * d.body.mass) / 300) });
        if (e.actor && e.vz < -14 && !plunge(tiles, e, floor)) hurt(ctx, e.id, e.id, Math.round((-e.vz - 14) * 4), 'fall');
      }
      if (e.vz < -3 && e.thrownBy !== null) struck = true;
      e.z = floor;
      e.vz = 0;
      if (!e.actor) {
        // Things slide a long way on slick ground (ice, frost); afloat, the water's drag (drift) slows them instead.
        const f = flow.wet ? 1 : Math.pow(slideAt(ctx, e.pos.x, e.pos.y, e.z), dt);
        e.vel.x *= f;
        e.vel.y *= f;
        if (Math.abs(e.vel.x) + Math.abs(e.vel.y) < 0.05) {
          e.vel.x = 0;
          e.vel.y = 0;
          e.thrownBy = null;
        }
      }
    }
    if (e.actor) e.actor.onGround = e.z <= floor + 0.05;

    struck = impacts(ctx, e, d, struck, speed0, thrower);
  }

  separateBodies(ctx);
};

/** Landing in water deep enough to take the fall (not on ice, not on a floor over it): a dive, not a crash. */
function plunge(tiles: ReadonlyTiles, e: Entity, floor: number): boolean {
  const lvl = tiles.waterLevel(e.pos.x, e.pos.y);
  return floor < lvl && lvl - tiles.ground(e.pos.x, e.pos.y) >= DIVE_DEPTH && !standsOnWater(tiles.info(e.pos.x, e.pos.y));
}

function hurt(ctx: SimContext, target: number, source: number, amount: number, kind: 'blunt' | 'fall'): void {
  if (amount <= 0) return;
  ctx.state.queues.effects.push({ target: { kind: 'entity', id: target }, effects: [{ type: 'damage', amount, kind }], source, from: null });
}

/** Returns true when the bump was hard enough to count as a strike. */
function bounce(ctx: SimContext, e: Entity, d: ThingDef, axis: 'x' | 'y'): boolean {
  const v = axis === 'x' ? e.vel.x : e.vel.y;
  let hard = false;
  if (!e.actor && Math.abs(v) > 6) {
    hard = true;
    ctx.emit({ type: 'impact', entity: e.id, x: e.pos.x, y: e.pos.y, z: e.z + d.body.height * 0.5, strength: Math.min(1, (Math.abs(v) * d.body.mass) / 250) });
    if (d.health && d.carry) hurt(ctx, e.id, e.thrownBy ?? e.id, Math.round(Math.abs(v) * 3), 'blunt');
  }
  if (!e.actor && Math.abs(v) > 3 && e.thrownBy !== null) hard = true;
  if (e.actor && e.kb) {
    // A body thrown into a wall (knockback, not its own walking) slams: a thud and blunt harm by speed and weight.
    const k = axis === 'x' ? e.kb.x : e.kb.y;
    const sl = ctx.content.rules.combat.slam;
    const over = Math.abs(k) - sl.speed;
    if (over > 0) {
      hard = true;
      ctx.emit({ type: 'impact', entity: e.id, x: e.pos.x, y: e.pos.y, z: e.z + d.body.height * 0.5, strength: Math.min(1, Math.abs(k) / sl.strength) });
      hurt(ctx, e.id, e.actor.lastAttacker ?? e.id, Math.round(over * sl.harm * (d.body.mass / 70)), 'blunt');
    }
    if (axis === 'x') e.kb.x = 0;
    else e.kb.y = 0;
  }
  if (axis === 'x') e.vel.x = e.actor ? 0 : -e.vel.x * 0.3;
  else e.vel.y = e.actor ? 0 : -e.vel.y * 0.3;
  return hard;
}

/** Ticks a far walker's move takes at once: the pace there, halved until one move stays under WALK_STEP. */
function walkPace(ctx: SimContext, e: Entity): number {
  const v = Math.hypot(e.vel.x, e.vel.y) * ctx.dt;
  let k = ctx.every(e.pos.x, e.pos.y);
  while (k > 1 && v * k > WALK_STEP) k >>= 1;
  return k;
}

/** Still, and not a creature: two such things never push each other, so only moving bodies look for neighbours. */
export function still(e: Entity): boolean {
  return !e.actor && e.vel.x === 0 && e.vel.y === 0 && e.vz === 0 && !e.kb;
}

/** Folk (not a player) standing on the ground, not moving: their brain sets a speed before they step again. */
function standing(e: Entity): boolean {
  return !!e.actor && !e.player && e.actor.onGround && !e.actor.aloft && e.vel.x === 0 && e.vel.y === 0 && e.vz === 0 && !e.kb;
}
