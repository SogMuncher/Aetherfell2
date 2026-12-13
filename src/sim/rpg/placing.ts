// Building by hand: cells of the 3D layer laid where you look, ground paved, kits raised, and homes claimed by a bed or hearth you set down
import type { Entity, RecipeDef, SimContext } from '../../types';
import { shapeByte } from '../../types';
import { facingRot, kitSite, kitSize, thingDef } from '../../content';
import { climbs, shapeId } from '../../content/shapes';
import { tileCode } from '../../content/tiles';
import { raiseFacing } from '../raise';

type Spot = { x: number; y: number; z: number };

/** The empty cell in front of what your gaze meets (or where it ends), settled down its column until something holds it, like a laid brick. */
function aimCell(ctx: SimContext, e: Entity): Spot {
  const c = gazeCell(ctx, e);
  const ground = Math.floor(ctx.tiles.ground(c.x + 0.5, c.y + 0.5));
  while (c.z > ground && !held(ctx, c, 1) && !ctx.matter.solid(c.x, c.y, c.z - 1)) c.z--;
  return c;
}

function held(ctx: SimContext, c: Spot, tall: number): boolean {
  if (c.z <= Math.floor(ctx.tiles.ground(c.x + 0.5, c.y + 0.5))) return true;
  return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, -1], [0, 0, tall]].some(([i, j, k]) => ctx.matter.solid(c.x + (i ?? 0), c.y + (j ?? 0), c.z + (k ?? 0)));
}

function gazeCell(ctx: SimContext, e: Entity): Spot {
  const pitch = (e.player?.input.pitch ?? 0) * 0.9;
  const eye = e.z + thingDef(ctx.content, e.def).body.height * 0.85;
  const dx = Math.cos(e.angle) * Math.cos(pitch);
  const dy = Math.sin(e.angle) * Math.cos(pitch);
  const dz = Math.sin(pitch);
  const at = (s: number): Spot => ({ x: Math.floor(e.pos.x + dx * s), y: Math.floor(e.pos.y + dy * s), z: Math.floor(eye + dz * s) });
  let last = at(0.6);
  for (let s = 0.6; s <= ctx.content.rules.crafting.placeReach; s += 0.2) {
    const c = at(s);
    if (ctx.matter.solid(c.x, c.y, c.z) || eye + dz * s < ctx.tiles.ground(c.x + 0.5, c.y + 0.5)) return last;
    last = c;
  }
  // Nothing met: an arm's length ahead.
  return at(1.5);
}

/** Free (no cell, no body, above the ground) and held up by the ground or a cell beside it. */
function placeProblem(ctx: SimContext, c: Spot, tall: number): string | null {
  const ground = Math.floor(ctx.tiles.ground(c.x + 0.5, c.y + 0.5));
  if (c.z < ground) return 'The ground is in the way.';
  for (let k = 0; k < tall; k++) if (ctx.matter.solid(c.x, c.y, c.z + k)) return 'Something is already there.';
  const inside = ctx.query.near(c.x + 0.5, c.y + 0.5, 1.2).some((o) => {
    const b = thingDef(ctx.content, o.def).body;
    return !o.dead && b.solid && Math.abs(o.pos.x - c.x - 0.5) < 0.5 + b.radius && Math.abs(o.pos.y - c.y - 0.5) < 0.5 + b.radius && o.z < c.z + tall && o.z + b.height > c.z;
  });
  if (inside) return 'Someone is standing there.';
  return held(ctx, c, tall) ? null : 'Nothing would hold it up there.';
}

/** The ground tile paving is laid on: a step and a bit ahead. */
const paveSpot = (e: Entity): { x: number; y: number } => ({ x: Math.floor(e.pos.x + Math.cos(e.angle) * 1.2), y: Math.floor(e.pos.y + Math.sin(e.angle) * 1.2) });

/** Paving goes on bare open ground: not up on a floor, not over water, a tree, a rock or what is already laid there. */
function paveProblem(ctx: SimContext, e: Entity, tile: string): string | null {
  const { x, y } = paveSpot(e);
  const ground = ctx.tiles.ground(x + 0.5, y + 0.5);
  if (e.z > ctx.tiles.ground(e.pos.x, e.pos.y) + 0.5) return 'Paving is laid on the open ground.';
  const info = ctx.tiles.info(x, y);
  if (info.liquid) return 'You cannot pave water.';
  if (ctx.tiles.blocked(x + 0.5, y + 0.5) || info.shape === 'billboard') return `Clear the ${info.name} first.`;
  if (ctx.tiles.kind(x, y) === tileCode(tile)) return 'It is paved there already.';
  if (ctx.matter.solid(x, y, Math.floor(ground))) return 'Something is built there.';
  return null;
}

/** A kit's building needs its ground and a step round it clear of water, stone and walls (plants are cleared; up on a floor the ground below is no matter), and nothing built or standing where it goes. */
function kitProblem(ctx: SimContext, e: Entity, structure: string): string | null {
  const def = ctx.content.structures[structure];
  if (!def) return null;
  const b = kitSite(def, e, ctx.content.rules.crafting.kitDistance);
  const up = e.z > ctx.tiles.ground(e.pos.x, e.pos.y) + 0.5;
  for (let x = b.x0 - 1; x <= b.x1 + 1; x++) {
    for (let y = b.y0 - 1; y <= b.y1 + 1; y++) {
      const info = ctx.tiles.info(x, y);
      const plant = info.shape === 'billboard' && info.material !== 'stone';
      if (!up && info.liquid) return 'It cannot stand in water.';
      if (!up && !plant && ctx.tiles.blocked(x + 0.5, y + 0.5)) return `The ${info.name} is in the way.`;
      if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue;
      const base = Math.floor(up ? e.z : ctx.tiles.ground(x + 0.5, y + 0.5));
      for (let k = 0; k < 4; k++) if (ctx.matter.solid(x, y, base + k)) return 'Something is built there already.';
    }
  }
  const inside = ctx.query.near((b.x0 + b.x1 + 1) / 2, (b.y0 + b.y1 + 1) / 2, Math.hypot(b.x1 - b.x0 + 1, b.y1 - b.y0 + 1) / 2 + 1).some((o) => {
    const r = thingDef(ctx.content, o.def).body.radius;
    return !o.dead && thingDef(ctx.content, o.def).body.solid && o.pos.x > b.x0 - r && o.pos.x < b.x1 + 1 + r && o.pos.y > b.y0 - r && o.pos.y < b.y1 + 1 + r;
  });
  return inside ? 'Someone is standing where it would go.' : null;
}

/** Why the made cell, paving or building cannot go where you are looking, or null. */
export function buildProblem(ctx: SimContext, e: Entity, r: RecipeDef): string | null {
  const m = r.makes;
  if (m.structure) return kitProblem(ctx, e, m.structure);
  if (!m.tile) return null;
  if (m.ground) return paveProblem(ctx, e, m.tile);
  return placeProblem(ctx, aimCell(ctx, e), m.tall ?? 1);
}

/** Lays the recipe's cell, paving or building; things it sets down that claim a home do so. */
export function build(ctx: SimContext, e: Entity, r: RecipeDef): void {
  const m = r.makes;
  if (m.structure) {
    const def = ctx.content.structures[m.structure];
    if (def) raiseFacing(ctx, def, e, ctx.content.rules.crafting.kitDistance, (o) => claimHome(ctx, e, o), kitSize(def));
    return;
  }
  if (!m.tile) return;
  if (m.ground) {
    const at = paveSpot(e);
    ctx.tiles.setKind(at.x, at.y, tileCode(m.tile));
    return;
  }
  const c = aimCell(ctx, e);
  const id = shapeId(m.shape ?? 'cube');
  // Walls and panels face you; stairs and ramps climb away from you.
  const shape = shapeByte(id, facingRot(e) + (climbs(id) ? 1 : 0));
  for (let k = 0; k < (m.tall ?? 1); k++) ctx.state.volume.set(c.x, c.y, c.z + k, shape, tileCode(m.tile));
}

/** A bed or hearth set down by a traveller makes a home for their party there, unless they already have one close by. */
export function claimHome(ctx: SimContext, e: Entity, o: Entity): void {
  const radius = thingDef(ctx.content, o.def).claims;
  if (!radius || !e.player) return;
  const { state, content } = ctx;
  const owners = Object.keys(state.players);
  const homes = (state.homes ??= []);
  if (homes.some((h) => h.realm === state.realm && Math.hypot(h.x - o.pos.x, h.y - o.pos.y) < h.radius && h.owners.some((w) => owners.includes(w)))) return;
  const guarded = state.locations.some((l) => content.sites[l.kind]?.layout.shape === 'city' && Math.hypot(l.pos.x - o.pos.x, l.pos.y - o.pos.y) < l.radius);
  homes.push({ realm: state.realm, x: o.pos.x, y: o.pos.y, z: o.z, radius, owners, guarded });
  ctx.emit({ type: 'notice', player: e.id, text: guarded ? 'This is your home now. The town watch will keep an eye on it.' : 'This is your home now. Out here, nobody guards it but you.' });
}

/** Taking from a store inside a guarded home that is not yours is theft, and the town's people may see it. */
export function noteTheft(ctx: SimContext, e: Entity, store: Entity): void {
  const id = Object.entries(ctx.state.players).find(([, v]) => v === e.id)?.[0];
  const home = ctx.state.homes?.find((h) => h.guarded && h.realm === ctx.state.realm && Math.hypot(h.x - store.pos.x, h.y - store.pos.y) < h.radius);
  const owner = home?.owners[0];
  if (!home || owner === undefined || (id !== undefined && home.owners.includes(id))) return;
  ctx.emit({ type: 'stole', entity: e.id, owner, x: store.pos.x, y: store.pos.y });
}
