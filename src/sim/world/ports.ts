// Where a ship comes in at a place: the free berth of its harbour, or the nearest shore she can run up on, and the way between there and the open sea
import type { Landfall, Location, SimState, Vec2 } from '../../types';
import { CONTENT } from '../../content';
import { portOfSite } from './crossings';
import { type Moor, type Span } from './decks';
import { moorPost } from './moorings';
import { REGION_SIZE, siteFinished, siteInRegion, siteName, siteSpot, spotRadius } from './sites';
import { openSeaBy, openWater, seaLane } from './seaLanes';
import { landsBySeed } from './wayParts';

/** Off the pier's end by this much (m) lies the middle of a ship that has just come in. */
const OFF = 4;
/** A place this near the sea (m past its edge) can be landed at from a boat. */
const SHORE = 240;

/** The harbour berth of a place, on the sea; null: it has none. (Laying out a harbour is slow: once a place, see `survey`.) */
export function portOf(seed: number, l: Location): Landfall | null {
  const land = landsBySeed.get(seed);
  if (!land || !harboured(seed, l)) return null;
  const site = siteInRegion(seed, ...regionOf(l.pos), (x, y) => land.rawGround(x, y, 3));
  const h = site ? portOfSite(seed, site) : null;
  const s = h?.spans.find((q) => q.basin);
  const m = s?.moors?.find((q) => q.side === 0);
  const b = s?.basin?.boxes[1];
  return s && m && b && s.basin?.level === 0 ? berth(s, m, b) : null;
}

const regionOf = (p: Vec2): [number, number] => [Math.floor(p.x / REGION_SIZE), Math.floor(p.y / REGION_SIZE)];

/** A place of a kind that keeps a harbour, near enough to a sea (a city only once it is laid out: never before its own time). */
function harboured(seed: number, l: Location): boolean {
  const land = landsBySeed.get(seed);
  if (!land || !CONTENT.world.water.harbour.sites.includes(l.kind) || !openSeaBy(seed, l.pos, l.radius + 420)) return false;
  return CONTENT.sites[l.kind]?.layout.shape !== 'city' || siteFinished(seed, ...regionOf(l.pos), (x, y) => land.rawGround(x, y, 3));
}

/** Where a boat can be run up on the shore by a place; null: no sea near it. */
export function beachOf(seed: number, l: Location): Landfall | null {
  const land = landsBySeed.get(seed);
  const sea = land ? openSeaBy(seed, l.pos, l.radius + SHORE) : null;
  if (!land || !sea) return null;
  const d = Math.hypot(l.pos.x - sea.x, l.pos.y - sea.y);
  const [ux, uy] = [(l.pos.x - sea.x) / d, (l.pos.y - sea.y) / d];
  for (let k = 0; k < d - l.radius * 0.5; k += 2) {
    if (land.rawGround(sea.x + ux * k, sea.y + uy * k) < -0.9) continue;
    return { at: { x: sea.x + ux * k, y: sea.y + uy * k }, yaw: Math.atan2(uy, ux), out: [sea] };
  }
  return null;
}

/** Takes the next step of finding where the known places are come at from the sea: one place's shore, or (another look) its harbour's plan. */
export function survey(state: SimState): void {
  const l = state.locations.find((q) => q.falls?.pier === undefined);
  if (!l) return;
  if (l.falls) {
    l.falls = { ...l.falls, pier: portOf(state.seed, l) };
    return;
  }
  const beach = beachOf(state.seed, l);
  l.falls = { ...(beach ? { beach } : {}), ...(harboured(state.seed, l) ? {} : { pier: null }) };
}

function berth(s: Span, m: Moor, b: readonly [number, number, number, number]): Landfall {
  const post = moorPost(s, m);
  const yaw = post.angle + Math.PI;
  const [ux, uy] = [Math.cos(yaw), Math.sin(yaw)];
  const off = (d: number): Vec2 => ({ x: post.pos.x + ux * d, y: post.pos.y + uy * d });
  // The dredged way out runs straight on from the pier's end.
  const far = Math.max(40, s.axis === 'x' ? b[2] - b[0] : b[3] - b[1]);
  return { at: off(OFF), yaw: yaw + Math.PI / 2, out: far > 80 ? [off(40), off(far)] : [off(far)] };
}

/** The sea road between two spots, from berth, beach or open water to another (points between them); null: no sea joins them. */
export function seaRoad(state: SimState, a: Vec2, b: Vec2): Vec2[] | null {
  const [oa, ob] = [outOf(state, a), outOf(state, b)];
  const lane = seaLane(state.seed, oa[oa.length - 1] ?? a, ob[ob.length - 1] ?? b);
  if (!lane) return null;
  if (openWater(state.seed, a, b, -2)) return [];
  return [...oa, ...lane, ...[...ob].reverse()];
}

/** The way out to sea from a spot where ships lie (none: it is out there already). */
export function outOf(state: SimState, p: Vec2): Vec2[] {
  for (const l of state.locations) for (const f of [l.falls?.pier, l.falls?.beach]) if (f && Math.hypot(f.at.x - p.x, f.at.y - p.y) < 40) return f.out;
  return [];
}

/** Regions round a spot, nearest first, out to where coasters hear of other ports. */
const REACH = 15;
const RING: [number, number][] = [];
for (let i = -REACH; i <= REACH; i++) for (let j = -REACH; j <= REACH; j++) if (i * i + j * j <= REACH * REACH) RING.push([i, j]);
RING.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);

/**
 * Ports are known of from far off: seafarers talk. A few regions a look round the party, every place of the coast in
 * them joins the places the world knows (its name only; nothing of it is built till someone comes near).
 */
export function portTalk(): (state: SimState, at: Vec2, raw: (x: number, y: number) => number, few: number) => void {
  const swept = new Set<string>();
  let here = '';
  let next = 0;
  return (state, at, raw, few) => {
    const [rx, ry] = [Math.floor(at.x / REGION_SIZE), Math.floor(at.y / REGION_SIZE)];
    const key = `${state.seed}:${rx},${ry}`;
    if (key !== here) [here, next] = [key, 0];
    for (let n = few; n > 0 && next < RING.length; next++) {
      const [i, j] = RING[next] as [number, number];
      const k = `${rx + i},${ry + j}`;
      if (swept.has(k)) continue;
      swept.add(k);
      n--;
      const spot = siteSpot(state.seed, rx + i, ry + j, raw);
      if (!spot || !CONTENT.sites[spot.kind]?.shore) continue;
      if (state.locations.some((l) => Math.floor(l.pos.x / REGION_SIZE) === spot.rx && Math.floor(l.pos.y / REGION_SIZE) === spot.ry)) continue;
      state.locations.push({ id: state.locations.length, kind: spot.kind, name: siteName(state.seed, spot.rx, spot.ry, spot.kind), pos: { x: spot.cx, y: spot.cy }, radius: spotRadius(state.seed, spot), discovered: false, populated: false });
    }
  };
}
