// What a leaning land does about the party, of itself: flesh knits, wild things creep over bare ground, and lightning falls where warm and cold lands cross.
import type { Entity, Lean, SimContext } from '../../types';
import { TICK_RATE } from '../../types';
import { thingDef } from '../../content';
import { bolt } from '../bolt';
import { heartDef, heartHold, leanMost, leanPull, landReach, realmShare } from '../hearts';
import { makeRng } from '../rng';

/** Ticks between looks at the wild growth and the storm, and seconds between flesh knitting a little. */
const LOOK = 10;
const KNIT = 5;

/** Rolls its own dice, so a heart or a country about never shifts the luck of anything else in the world. */
export function heartWork(ctx: SimContext, players: readonly Entity[]): void {
  const { state, content } = ctx;
  const live = state.hearts?.filter((h) => !h.lost) ?? [];
  if (state.tick % LOOK !== 0) return;
  const leans = (of: (d: Lean) => number | undefined, least: number): boolean => players.some((p) => leanPull(state, content, p.pos.x, p.pos.y, (d) => 1 + (of(d) ?? 0)) > 1 + least);
  const defs = live.map((h) => heartDef(content, h));
  const r = makeRng({ rng: (state.seed ^ Math.imul(state.tick + 1, 0x85ebca6b) ^ 0x3c1f) | 0 });
  if (state.tick % (KNIT * TICK_RATE) === 0 && (defs.some((d) => d?.mend) || leans((d) => d.mend, 0))) knit(ctx);
  for (const p of players) creep(ctx, p, r);
  if (content.realms[state.realm]?.sky !== false && defs.some((d) => (d?.warm ?? 0) > 0) && defs.some((d) => (d?.warm ?? 0) < 0)) for (const p of players) storm(ctx, p, r);
}

/** Everything with blood in it mends, whoever's side it is on. */
function knit(ctx: SimContext): void {
  for (const e of ctx.query.lively()) {
    if (!e.actor || e.dead || e.hp >= e.maxHp || (e.player?.downed ?? 0) > 0) continue;
    const k = leanMost(ctx.state, ctx.content, e.pos.x, e.pos.y, (d) => d.mend);
    if (k > 0) e.hp = Math.min(e.maxHp, e.hp + (k * e.maxHp * KNIT) / 60);
  }
}

/** Wild things take the open ground: grass over paths, ferns over grass, thicket over ferns, and trees where there is room. */
function creep(ctx: SimContext, p: Entity, r: ReturnType<typeof makeRng>): void {
  const { state, content, tiles } = ctx;
  const C = content.rules.hearts.creep;
  const tries = (C.tries * (leanPull(state, content, p.pos.x, p.pos.y, (d) => d.grow) - 1) * LOOK) / TICK_RATE;
  for (let n = Math.floor(tries) + (r.chance(tries % 1) ? 1 : 0); n > 0; n--) {
    const a = r.range(0, Math.PI * 2);
    const d = Math.sqrt(r.range(0, 1)) * C.reach;
    const x = Math.floor(p.pos.x + Math.cos(a) * d) + 0.5;
    const y = Math.floor(p.pos.y + Math.sin(a) * d) + 0.5;
    const wild = tiles.info(x, y).wild;
    if (!wild || !r.chance(wild.chance) || state.volume.topAt(x, y) > tiles.ground(x, y) + 0.5) continue;
    const to = content.realms[state.realm]?.sky === false ? (wild.dark ?? wild.into) : wild.into;
    const into = content.tiles[to];
    if (ctx.query.near(x, y, C.clear).length) continue;
    // Nothing solid grows shut a gap: a trunk needs open ground all round it.
    if (into?.solid && around(x, y).some(([i, j]) => tiles.blocked(i, j) || state.volume.topAt(i, j) > tiles.ground(i, j) + 0.5 || !!tiles.info(i, j).made)) continue;
    tiles.setKind(x, y, to);
  }
}

const around = (x: number, y: number): readonly (readonly [number, number])[] => [-2, -1, 0, 1, 2].flatMap((i) => [-2, -1, 0, 1, 2].map((j) => [x + i, y + j] as const));

/** How hard the land of a warm heart and that of a cold one press on each other here (0..1). */
function crossing(ctx: SimContext, x: number, y: number): number {
  let [warm, cold] = [0, 0];
  for (const h of ctx.state.hearts ?? []) {
    const def = h.lost ? undefined : heartDef(ctx.content, h);
    if (!def?.warm) continue;
    const hold = realmShare(ctx.state, ctx.content, h) * heartHold(landReach(ctx.content, def, h), Math.hypot(h.x - x, h.y - y));
    if (def.warm > 0) warm = Math.max(warm, hold);
    else cold = Math.max(cold, hold);
  }
  return Math.min(warm, cold);
}

/** Out of any sky, a bolt comes down on the highest thing about: a mast, a tower, a tree, or whoever stands on the roof. */
function storm(ctx: SimContext, p: Entity, r: ReturnType<typeof makeRng>): void {
  const S = ctx.content.rules.hearts.storm;
  const a = r.range(0, Math.PI * 2);
  const d = Math.sqrt(r.range(0, 1)) * S.reach;
  const at = { x: p.pos.x + Math.cos(a) * d, y: p.pos.y + Math.sin(a) * d };
  const k = crossing(ctx, at.x, at.y);
  if (k < S.least || !r.chance((k * S.bolts * LOOK) / (60 * TICK_RATE))) return;
  let top = -Infinity;
  const take = (x: number, y: number, z: number): void => void (z > top && ((top = z), (at.x = x), (at.y = y)));
  const [mx, my] = [at.x, at.y];
  for (let i = -S.seek; i <= S.seek; i++) {
    for (let j = -S.seek; j <= S.seek; j++) {
      const [x, y] = [Math.floor(mx) + i + 0.5, Math.floor(my) + j + 0.5];
      take(x, y, Math.max(ctx.tiles.ground(x, y) + (ctx.tiles.info(x, y).height ?? 0), ctx.state.volume.topAt(x, y)));
    }
  }
  for (const o of ctx.query.near(mx, my, S.seek)) if (!o.dead) take(o.pos.x, o.pos.y, o.z + thingDef(ctx.content, o.def).body.height);
  bolt(ctx, at.x, at.y);
}
