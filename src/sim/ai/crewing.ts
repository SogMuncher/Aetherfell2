// Ships' crews at their posts: while all is calm a crew member boards their ship by its rope ladder, keeps their post aboard (finding the way round the hatch and up the stairs), and sleeps in a hammock after dark
import type { CraftDef, Creature, CrewPostDef, DeckWalk, Entity, SimContext } from '../../types';
import { isDark, thingDef } from '../../content';
import { drive } from './gait';

/** Modes a crew member's own brain may be in and still be left to keep their post (any other is a fight, a flight, a fire). */
const CALM = new Set(['idle', 'wander', 'graze', 'goto']);
/** Metres a second up a rope ladder. */
const CLIMB = 2.4;
/** How far behind a fitting (against the way it faces) its keeper stands. */
const STAND = 0.8;
/** How near its spot by the fitting counts as there (a bulwark or the fitting itself may keep a body a little off it). */
const ARRIVE = 0.55;
/** Seconds between finding the way again (a walkway point, or straight there). */
const REPLAN = 0.5;

type P3 = readonly [number, number, number];

/** Craft metres to the world, and back. */
function toWorld(s: Entity, cd: CraftDef, x: number, y: number): { x: number; y: number } {
  const c = Math.cos(s.angle);
  const n = Math.sin(s.angle);
  const dx = x - cd.pivot[0];
  const dy = y - cd.pivot[1];
  return { x: s.pos.x + dx * c - dy * n, y: s.pos.y + dx * n + dy * c };
}
function toLocal(s: Entity, cd: CraftDef, x: number, y: number): [number, number] {
  const c = Math.cos(s.angle);
  const n = Math.sin(s.angle);
  const dx = x - s.pos.x;
  const dy = y - s.pos.y;
  return [cd.pivot[0] + dx * c + dy * n, cd.pivot[1] - dx * n + dy * c];
}

/** Each walkway's shortest distances between its points (worked out once per kind of ship). */
const apart = new WeakMap<DeckWalk, number[][]>();
function distances(w: DeckWalk): number[][] {
  let d = apart.get(w);
  if (d) return d;
  const n = w.points.length;
  d = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)));
  for (const [a, b] of w.links) {
    const [pa, pb] = [w.points[a], w.points[b]];
    d[a][b] = d[b][a] = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
  }
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (d[i][k] + d[k][j] < d[i][j]) d[i][j] = d[i][k] + d[k][j];
  apart.set(w, d);
  return d;
}

/** Is there deck all along from a to b (no hatch, no edge, no step) with nothing in the way of a body a little either side? */
function clear(ctx: SimContext, s: Entity, cd: CraftDef, a: P3, b: P3): boolean {
  if (Math.abs(a[2] - b[2]) > 0.4) return false;
  const vol = ctx.state.volume;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.ceil(len / 0.25));
  const [sx, sy] = len > 0 ? [(-(b[1] - a[1]) / len) * 0.25, ((b[0] - a[0]) / len) * 0.25] : [0, 0];
  const z = s.z + a[2];
  for (let i = 1; i <= n; i++) {
    const x = a[0] + ((b[0] - a[0]) * i) / n;
    const y = a[1] + ((b[1] - a[1]) * i) / n;
    for (const k of [0, -1, 1]) {
      const p = toWorld(s, cd, x + sx * k, y + sy * k);
      if (Math.abs(vol.floorOn(s.id, p.x, p.y, z + 0.4) - z) > 0.3 || vol.solidBetween(p.x, p.y, z + 0.1, z + 1.7)) return false;
    }
  }
  return true;
}

/** The next place to make for on the way from `me` to `to` (craft metres): straight there if the way is clear, else along the walkway, joining it at a point in plain reach and leaving it at one in plain reach of `to`. */
function nextStep(ctx: SimContext, s: Entity, cd: CraftDef, me: P3, to: P3): P3 {
  const w = cd.walk;
  if (!w || clear(ctx, s, cd, me, to)) return to;
  const d = distances(w);
  const span = (p: P3, q: P3): number => Math.hypot(p[0] - q[0], p[1] - q[1]);
  // Walkway points in plain reach of a spot (none clear: the nearest on its deck).
  const reach = (p: P3): number[] => {
    const deck = w.points.map((q, i) => (Math.abs(q[2] - p[2]) < 0.6 ? i : -1)).filter((i) => i >= 0);
    const ok = deck.filter((i) => span(p, w.points[i]) < 0.5 || clear(ctx, s, cd, p, w.points[i]));
    return ok.length ? ok : deck.sort((i, j) => span(p, w.points[i]) - span(p, w.points[j])).slice(0, 1);
  };
  const outs = reach(to);
  let best: P3 = to;
  let bd = Infinity;
  for (const i of reach(me)) {
    for (const j of outs) {
      const len = span(me, w.points[i]) + d[i][j] + span(w.points[j], to);
      if (len >= bd) continue;
      bd = len;
      if (span(me, w.points[i]) >= 0.5) best = w.points[i];
      else if (i === j) best = to;
      // Already at the point: on to the next one along the way.
      else best = w.points.find((_, k) => k !== i && Math.abs(d[i][k] + d[k][j] - d[i][j]) < 1e-6 && w.links.some(([a, b]) => (a === i && b === k) || (b === i && a === k))) ?? to;
    }
  }
  return best;
}

/** Where its keeper stands by each fitting (craft metres), found once: the first clear spot of deck round it, behind it first. */
const stands = new WeakMap<Entity, P3>();
function standBy(ctx: SimContext, s: Entity, cd: CraftDef, fit: Entity, z: number): P3 {
  const r = fit.ride;
  const had = stands.get(fit);
  if (had || !r) return had ?? [0, 0, z];
  const vol = ctx.state.volume;
  let at: P3 = [r.x - Math.cos(r.face) * STAND, r.y - Math.sin(r.face) * STAND, z];
  // Not on a deck at all (a figurehead out on the bow): the walkway point nearest it.
  const pts = cd.walk?.points ?? [];
  if (Math.abs(r.z - z) > 0.6 && pts.length) {
    at = pts.reduce((b, p) => (Math.hypot(p[0] - r.x, p[1] - r.y, p[2] - r.z) < Math.hypot(b[0] - r.x, b[1] - r.y, b[2] - r.z) ? p : b));
    stands.set(fit, at);
    return at;
  }
  for (let k = 0; k < 8; k++) {
    const a = r.face + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 4);
    const lx = r.x + Math.cos(a) * STAND;
    const ly = r.y + Math.sin(a) * STAND;
    const ok = [0, 0.3].every((m) => {
      const p = toWorld(s, cd, r.x + Math.cos(a) * (STAND + m), r.y + Math.sin(a) * (STAND + m));
      return Math.abs(vol.floorOn(s.id, p.x, p.y, s.z + z + 0.4) - s.z - z) < 0.3 && !vol.solidBetween(p.x, p.y, s.z + z + 0.3, s.z + z + 1.6);
    });
    if (ok) {
      at = [lx, ly, z];
      stands.set(fit, at);
      break;
    }
  }
  // None found (or the ship's decks not laid in the world yet): just behind it, and look again next time.
  return at;
}

/** Lets go of the station it kept (a fight, a fire, leaving its post). */
function release(ctx: SimContext, e: Entity): void {
  const f = e.crew?.fit !== undefined ? ctx.state.entities.get(e.crew.fit) : undefined;
  if (f?.control?.by === e.id) f.control.by = null;
}

/** The fitting it is to keep now: its current one while that still suits, else the first free one (a roamer picks any free one). */
function choose(ctx: SimContext, e: Creature, s: Entity, post: CrewPostDef, rest: string, night: boolean): Entity | undefined {
  const c = e.crew;
  if (!c) return undefined;
  const want = night && !post.night ? [rest] : post.at;
  const now = c.fit !== undefined ? ctx.state.entities.get(c.fit) : undefined;
  const tick = ctx.state.tick;
  if (now && !now.dead && now.ride?.craft === s.id && want.includes(now.def) && (c.next === undefined || tick < c.next)) return now;
  release(ctx, e);
  const cd = thingDef(ctx.content, s.def).craft;
  const all = cd ? ctx.query.near(s.pos.x, s.pos.y, Math.hypot(cd.size[0], cd.size[1])) : [];
  const taken = new Set(all.filter((o) => o !== e && o.crew?.craft === s.id && o.crew.fit !== undefined).map((o) => o.crew?.fit));
  const free = all.filter((o) => o.ride?.craft === s.id && want.includes(o.def) && !taken.has(o.id) && o.id !== now?.id);
  const pick = post.roam && !(night && !post.night) ? free[ctx.rng.int(Math.max(1, free.length))] : free.sort((a, b) => want.indexOf(a.def) - want.indexOf(b.def) || a.id - b.id)[0];
  c.fit = pick?.id ?? now?.id;
  c.next = post.roam ? tick + Math.round((post.roam * (0.7 + ctx.rng.next() * 0.6)) / ctx.dt) : undefined;
  c.via = null;
  return pick ?? now;
}

/** Off its ship: walk to the foot of its rope ladder and climb aboard (once the ship is low enough for the ladder to reach the ground). */
function board(ctx: SimContext, e: Creature, s: Entity, cd: CraftDef, speed: number): boolean {
  const c = e.crew;
  if (!c) return false;
  const ladder = ctx.query.near(s.pos.x, s.pos.y, Math.hypot(cd.size[0], cd.size[1])).find((o) => o.tether?.craft === s.id && thingDef(ctx.content, o.def).links);
  const top = ladder?.tether?.top;
  if (!ladder || !top) return false;
  const dx = ladder.pos.x - e.pos.x;
  const dy = ladder.pos.y - e.pos.y;
  if (c.climb) {
    // Hand over hand up the ladder, held to it; at the top, over the rail onto the deck.
    if (e.z >= top.z - 0.3) {
      c.climb = false;
      const [lx, ly] = toLocal(s, cd, top.x, top.y);
      const on = toWorld(s, cd, lx, ly + 1.2);
      e.vel.x = (on.x - e.pos.x) * 3;
      e.vel.y = (on.y - e.pos.y) * 3;
      e.vz = Math.max(e.vz, 2);
      return true;
    }
    e.vel.x = (top.x - e.pos.x) * 3;
    e.vel.y = (top.y - e.pos.y) * 3;
    e.vz = CLIMB;
    return true;
  }
  const d = Math.hypot(dx, dy);
  if (d > 0.45) {
    drive(ctx, e, (dx / d) * speed, (dy / d) * speed);
    e.angle = Math.atan2(dy, dx);
    return true;
  }
  drive(ctx, e, 0, 0);
  // At the foot: up, if the ladder hangs down to here.
  if (ladder.z <= e.z + 1.2 && e.actor.onGround) c.climb = true;
  return true;
}

/** Modes that close on a foe on foot. */
const CLOSING = new Set(['chase', 'attack', 'spar']);

/** A foe it cannot get at from its ship aloft (on the ground below, or aboard another ship): it keeps its post rather than run off the deck. */
function outOfReach(ctx: SimContext, e: Creature, s: Entity): boolean {
  if (e.aboard !== s.id || !CLOSING.has(e.ai.mode)) return false;
  const foe = e.ai.target != null ? ctx.state.entities.get(e.ai.target) : undefined;
  return !!foe && foe.aboard !== s.id && s.z - ctx.tiles.ground(s.pos.x, s.pos.y) > 2;
}

/**
 * One tick of a crew member while all is calm (their brain chose nothing pressing): true when this kept them busy, so
 * the rest of their brain's steering is skipped. A fight, a fire or a fall is left to their brain as for anyone.
 */
export function crewStep(ctx: SimContext, e: Creature, base: number): boolean {
  const c = e.crew;
  if (!c) return false;
  const s = ctx.state.entities.get(c.craft);
  const cd = s?.craft && !s.dead ? thingDef(ctx.content, s.def).craft : undefined;
  if (!s || !cd) {
    release(ctx, e);
    delete e.crew;
    return false;
  }
  if (!CALM.has(e.ai.mode) && !c.climb && !outOfReach(ctx, e, s)) {
    release(ctx, e);
    return false;
  }
  const speed = base * 0.55;
  if (e.aboard !== s.id) return board(ctx, e, s, cd, speed);
  const post = ctx.content.crewPosts[c.post];
  const crewDef = Object.values(ctx.content.crews).find((k) => k.ship === s.def);
  if (!post) return false;
  const night = isDark(ctx.content, ctx.state.realm, ctx.state.weather.time);
  const fit = choose(ctx, e, s, post, crewDef?.rest ?? 'hammock', night);
  const r = fit?.ride;
  if (!fit || !r) {
    drive(ctx, e, 0, 0);
    return true;
  }
  // Which deck a height is on: the nearest walkway height (the hold floor, the main deck, the stern deck).
  const deck = (z: number): number => (cd.walk?.points ?? []).reduce((b, p) => (Math.abs(p[2] - z) < Math.abs(b - z) ? p[2] : b), Infinity);
  const to = standBy(ctx, s, cd, fit, deck(r.z));
  const [mx, my] = toLocal(s, cd, e.pos.x, e.pos.y);
  const me: P3 = [mx, my, deck(e.z - s.z)];
  // A walkway point is kept until reached (half way down a stair the nearest point is back up it); the last leg straight to the post is looked at again now and then.
  const every = Math.round(REPLAN / ctx.dt);
  if (!c.via || (c.via[0] === to[0] && c.via[1] === to[1] && ctx.state.tick % every === e.id % every)) c.via = nextStep(ctx, s, cd, me, to);
  const via = c.via;
  const goal = toWorld(s, cd, via[0], via[1]);
  const dx = goal.x - e.pos.x;
  const dy = goal.y - e.pos.y;
  const d = Math.hypot(dx, dy);
  const end = via[0] === to[0] && via[1] === to[1];
  if (d > (end ? ARRIVE : 0.45)) {
    drive(ctx, e, (dx / d) * speed, (dy / d) * speed);
    e.angle = Math.atan2(dy, dx);
    return true;
  }
  if (!end) {
    c.via = null;
    return true;
  }
  // At the post: take the station (unless a player has it), and face the work, or out over the side.
  drive(ctx, e, 0, 0);
  const at = toWorld(s, cd, r.x, r.y);
  if (post.works && fit.control && (fit.control.by === null || !ctx.state.entities.get(fit.control.by)?.player)) fit.control.by = e.id;
  e.angle = post.lookout ? s.angle + (r.y < cd.pivot[1] ? -Math.PI / 2 : Math.PI / 2) : Math.atan2(at.y - e.pos.y, at.x - e.pos.x);
  return true;
}

/** Whether a crew member stands at their post now (by the spot their fitting is kept from, on its deck). */
export function atPost(ctx: SimContext, e: Entity): boolean {
  const c = e.crew;
  const s = c ? ctx.state.entities.get(c.craft) : undefined;
  const fit = c?.fit !== undefined ? ctx.state.entities.get(c.fit) : undefined;
  const cd = s ? thingDef(ctx.content, s.def).craft : undefined;
  const at = fit && cd ? stands.get(fit) : undefined;
  if (!s || !cd || !at || e.aboard !== s.id) return false;
  const w = toWorld(s, cd, at[0], at[1]);
  return Math.hypot(e.pos.x - w.x, e.pos.y - w.y) < ARRIVE + 0.25 && Math.abs(e.z - s.z - at[2]) < 0.4;
}
