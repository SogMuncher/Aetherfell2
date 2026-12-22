// Tying boats up: a mooring post draws the nearest boat in to lie alongside the pier and holds her there; used again it lets her go
import type { CraftDef, Entity, SimContext } from '../../types';
import { thingDef } from '../../content';
import { aboard, berthAt } from '../hullRoom';

/** How fast she is drawn in, and how soon a post that has gone lets go (a player this near sees it is gone). */
const DRAW = 0.9;
const NEAR = 120;
const turnTo = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Metres from a spot to the hull seen from above (0: over it). */
function offHull(e: Entity, cd: CraftDef, x: number, y: number): number {
  const k = cd.float?.keel ?? [0, 0, cd.size[0], cd.size[1]];
  const [c, s] = [Math.cos(e.angle), Math.sin(e.angle)];
  const u = cd.pivot[0] + (x - e.pos.x) * c + (y - e.pos.y) * s;
  const v = cd.pivot[1] - (x - e.pos.x) * s + (y - e.pos.y) * c;
  return Math.hypot(Math.max(k[0] - u, 0, u - k[2]), Math.max(k[1] - v, 0, v - k[3]));
}

/** Someone at a mooring post: the boat tied there is let go, else the nearest one that reaches it is tied up. */
export function useMooring(ctx: SimContext, pl: Entity, post: Entity): void {
  const { content } = ctx;
  const tell = (text: string): void => ctx.emit({ type: 'notice', player: pl.id, text });
  const reach = thingDef(content, post.def).moors?.reach ?? 0;
  let best: Entity | undefined;
  let far = reach;
  for (const e of ctx.query.lively()) {
    const cd = e.craft && !e.dead ? thingDef(content, e.def).craft : undefined;
    if (!cd?.float || !e.craft) continue;
    if (e.craft.moor?.post === post.id) {
      castOff(ctx, pl, e, post);
      return;
    }
    const d = e.craft.moor ? Infinity : offHull(e, cd, post.pos.x, post.pos.y);
    if (d < far) [best, far] = [e, d];
  }
  const cd = best ? thingDef(content, best.def).craft : undefined;
  if (!best?.craft || !cd) return tell('No boat lies near enough to tie up here.');
  const at = berthAt(ctx, post, best.angle, cd, best.z, best.pos);
  if (!at) return tell('She would touch bottom, or something is in the way: there is no berth for her here.');
  best.craft.moor = { post: post.id, ...at };
  ctx.emit({ type: 'station', entity: pl.id, station: post.id, act: 'moor' });
}

/** The rope is let go. A boat that is some place's own is theirs no longer: whoever sees it done knows it for theft. */
function castOff(ctx: SimContext, pl: Entity, e: Entity, post: Entity): void {
  delete e.craft?.moor;
  delete post.tether;
  ctx.emit({ type: 'station', entity: pl.id, station: post.id, act: 'castOff' });
  const worth = thingDef(ctx.content, e.def).worth ?? 0;
  ctx.emit({ type: 'castOff', entity: pl.id, craft: e.id, ...(e.site !== undefined ? { place: e.site } : {}), worth, x: post.pos.x, y: post.pos.y, z: post.z });
  if (pl.player) delete e.site;
}

/** Keeps the rope between post and boat for all to see; false once the post is gone (broken, burnt), and with it the hold. */
export function holdMoored(ctx: SimContext, e: Entity, cd: CraftDef): boolean {
  const m = e.craft?.moor;
  if (!m) return false;
  const post = ctx.state.entities.get(m.post);
  if (!post || post.dead) {
    // A place asleep has its posts put away: only one gone from under a player's eyes is gone.
    if (!Object.values(ctx.state.players).some((id) => Math.hypot((ctx.state.entities.get(id)?.pos.x ?? Infinity) - e.pos.x, (ctx.state.entities.get(id)?.pos.y ?? Infinity) - e.pos.y) < NEAR)) return true;
    if (e.craft) delete e.craft.moor;
    return false;
  }
  const f = cd.float;
  if (!f) return true;
  // Made fast to her side by the post.
  const [c, s] = [Math.cos(e.angle), Math.sin(e.angle)];
  const u = cd.pivot[0] + (post.pos.x - e.pos.x) * c + (post.pos.y - e.pos.y) * s;
  const v = -(post.pos.x - e.pos.x) * s + (post.pos.y - e.pos.y) * c;
  const at = aboard(e, cd, Math.max(f.keel[0] + 1, Math.min(f.keel[2] - 1, u + 1.2)), v > 0 ? f.keel[3] - 0.1 : f.keel[1] + 0.1);
  post.tether = { x: at.x, y: at.y, z: e.z + Math.min(f.rim, 2.5), len: 12 };
  return true;
}

/** Drawn gently in to where she lies and turned to lie true; come to rest there, the bottom under her is noted. */
export function warp(e: Entity, dt: number, g: number): void {
  const c = e.craft;
  const m = c?.moor;
  if (!c || !m) return;
  const [dx, dy, da] = [m.x - e.pos.x, m.y - e.pos.y, turnTo(m.yaw - e.angle)];
  const d = Math.hypot(dx, dy);
  const v = Math.min(DRAW, d * 1.2, d / dt);
  c.vel.x = d > 0.001 ? (dx / d) * v : 0;
  c.vel.y = d > 0.001 ? (dy / d) * v : 0;
  c.spin = Math.max(-0.35, Math.min(0.35, da * 1.2));
  if (m.g === undefined && d < 0.04 && Math.abs(da) < 0.01) m.g = g;
}
