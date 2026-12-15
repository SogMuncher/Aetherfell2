// A sky company's choices: the voyage its needs call for, where that takes it, and how being there turns out far from anyone
import type { Content, Fleet, SimContext, SimState, Vec2, VoyageDef } from '../../types';
import { thingDef, ticksPerHour } from '../../content';
import { makeRng } from '../rng';

/** A company's own dice for one moment: the same rolls on every computer and after a load, never the shared stream. */
export const dice = (state: SimState, f: Pick<Fleet, 'id'>, salt: number): ReturnType<typeof makeRng> =>
  makeRng({ rng: (state.seed ^ Math.imul(f.id + 1, 0x9e3779b1) ^ Math.imul(salt | 0, 0x85ebca6b)) | 0 });

/** Where a company far from anyone is now: along its leg by the clock (waiting there: at its end). */
export function unitAt(f: Fleet, tick: number): Vec2 {
  if (f.stage === 'there' || f.end <= f.start) return { x: f.to.x, y: f.to.y };
  const k = Math.max(0, Math.min(1, (tick - f.start) / (f.end - f.start)));
  return { x: f.from.x + (f.to.x - f.from.x) * k, y: f.from.y + (f.to.y - f.from.y) * k };
}

/** Ticks a company takes to fly from a to b far off (its ship's full speed times `skies.pace`). */
export function legTicks(ctx: SimContext, f: Fleet, a: Vec2, b: Vec2): number {
  const { content } = ctx;
  const ship = content.crews[f.crew]?.ship;
  const speed = (ship ? thingDef(content, ship).craft?.thrust.speed : undefined) ?? 6;
  return Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (speed * content.rules.skies.pace) / ctx.dt));
}

const hours = (c: Content, span: readonly [number, number], r: ReturnType<typeof makeRng>): number => Math.round(r.range(span[0], span[1]) * ticksPerHour(c));

/** How much a voyage would ease this company's needs now. */
const worth = (f: Fleet, v: VoyageDef): number => Object.entries(v.eases).reduce((s, [k, w]) => s + (f.needs[k] ?? 0) * w, 0);

interface Leg {
  id: string;
  to: Vec2;
  target?: number;
}

/** Where a voyage takes a company standing at `at`: a known place (not the one it is at), home, or its prey's next stop. */
function whereTo(ctx: SimContext, f: Fleet, id: string, v: VoyageDef, at: Vec2, r: ReturnType<typeof makeRng>): Leg | null {
  const { state } = ctx;
  // Home already: nowhere to go (it rests where it is, below).
  if (v.to === 'home') return Math.hypot(f.home.x - at.x, f.home.y - at.y) > 100 ? { id, to: { ...f.home } } : null;
  if (v.to === 'prey') {
    // The nearest company it hunts that is still about: met where that one is bound.
    let best: Fleet | null = null;
    let bd = Infinity;
    for (const o of state.skies?.fleets ?? []) {
      if (o === f || o.lost || !v.prey?.includes(o.crew)) continue;
      const d = Math.hypot(o.to.x - at.x, o.to.y - at.y);
      if (d < bd) [best, bd] = [o, d];
    }
    return best ? { id, to: { ...best.to }, target: best.id } : null;
  }
  // One of the three nearest known places of its kinds, not the one it is at.
  const near = state.locations
    .filter((l) => v.sites?.includes(l.kind) && Math.hypot(l.pos.x - at.x, l.pos.y - at.y) > l.radius * v.off + 60)
    .sort((a, b) => Math.hypot(a.pos.x - at.x, a.pos.y - at.y) - Math.hypot(b.pos.x - at.x, b.pos.y - at.y))
    .slice(0, 3);
  if (!near.length) return null;
  const l = r.pick(near);
  // At its edge, on the side it comes from.
  const a = Math.atan2(at.y - l.pos.y, at.x - l.pos.x) + r.range(-0.4, 0.4);
  return { id, to: { x: l.pos.x + Math.cos(a) * l.radius * v.off, y: l.pos.y + Math.sin(a) * l.radius * v.off }, target: l.id };
}

/** The voyage (of its crew's list) that eases its needs most and has somewhere to go, from `at`; none: it rests where it is. */
export function choose(ctx: SimContext, f: Fleet, at: Vec2): Leg {
  const { content, state } = ctx;
  const r = dice(state, f, state.tick);
  let best: Leg | null = null;
  let score = -1;
  for (const id of content.crews[f.crew]?.voyages ?? []) {
    const v = content.voyages[id];
    if (!v) continue;
    const s = worth(f, v) + r.next() * 0.05;
    if (s <= score) continue;
    const leg = whereTo(ctx, f, id, v, at, r);
    if (leg) [best, score] = [leg, s];
  }
  return best ?? { id: 'home', to: { ...at } };
}

/** Sets a company off on a voyage from `at`. */
export function setOff(ctx: SimContext, f: Fleet, leg: Leg, at: Vec2): void {
  f.voyage = leg.id;
  f.stage = 'out';
  f.from = { ...at };
  f.to = leg.to;
  f.start = ctx.state.tick;
  f.end = ctx.state.tick + legTicks(ctx, f, at, leg.to);
  if (leg.target === undefined) delete f.target;
  else f.target = leg.target;
  // Some legs are flown up in the clouds (raiders hide there; traders ride the calmer, faster air).
  const r = dice(ctx.state, f, f.start ^ 0x5c1d);
  const [lo, hi] = ctx.content.rules.skies.clouds;
  if (r.next() < (ctx.content.crews[f.crew]?.clouds ?? 0)) f.high = Math.round(lo + r.next() * (hi - lo));
  else delete f.high;
}

/** Arrived: it stays as long as the voyage's dice say. Far from anyone, one roll says how it went (it may be lost, or its prey). */
export function arrive(ctx: SimContext, f: Fleet, far: boolean): void {
  const { state, content } = ctx;
  const v = content.voyages[f.voyage];
  const r = dice(state, f, f.end);
  f.stage = 'there';
  f.start = state.tick;
  f.end = state.tick + (v ? hours(content, v.stay, r) : 0);
  if (v?.note && v.to === 'place' && f.target !== undefined) state.queues.places.push({ place: f.target, what: v.note, by: f.name });
  if (!far || !v) return;
  if (v.to === 'prey') {
    // The hunt: only a prey that is there too (far off as well) can be caught; it may be lost, else it is robbed.
    const prey = state.skies?.fleets.find((o) => o.id === f.target);
    if (!prey || prey.lost || prey.live !== undefined || Math.hypot(unitAt(prey, state.tick).x - f.to.x, unitAt(prey, state.tick).y - f.to.y) > 200) return;
    if (r.chance(v.risk)) lose(ctx, prey);
    else for (const [k, w] of Object.entries(v.robs ?? {})) if (k in prey.needs) prey.needs[k] = Math.min(1, (prey.needs[k] ?? 0) + w);
    return;
  }
  if (r.chance(v.risk)) lose(ctx, f);
}

/** Done there: the needs it came for are eased and it sets off on its next voyage. */
export function finish(ctx: SimContext, f: Fleet, at: Vec2): Leg {
  const v = ctx.content.voyages[f.voyage];
  if (v) for (const [k, w] of Object.entries(v.eases)) if (k in f.needs) f.needs[k] = Math.max(0, (f.needs[k] ?? 0) - w);
  const leg = choose(ctx, f, at);
  setOff(ctx, f, leg, at);
  return leg;
}

/** Gone (sunk, taken, its crew dead): a new company of its crew takes its place at its home after `skies.renew` hours. */
export function lose(ctx: SimContext, f: Fleet): void {
  f.lost = true;
  delete f.live;
  f.start = ctx.state.tick;
  f.end = ctx.state.tick + Math.round(ctx.content.rules.skies.renew * ticksPerHour(ctx.content));
}

/** A name of the crew's list no company about has now (all taken: any of them). */
function freeName(fleets: readonly Fleet[], names: readonly string[], r: ReturnType<typeof makeRng>): string | undefined {
  const free = names.filter((n) => !fleets.some((f) => !f.lost && f.name === n));
  return free.length ? r.pick(free) : names.length ? r.pick(names) : undefined;
}

/** A new company at `home`: a name, needs part grown, waiting there a while before its first voyage. */
export function newFleet(ctx: SimContext, id: number, crew: string, home: Vec2, others: readonly Fleet[]): Fleet {
  const { content, state } = ctx;
  const def = content.crews[crew];
  const r = dice(state, { id }, state.tick + 7);
  const needs: Record<string, number> = {};
  for (const k of Object.keys(def?.needs ?? {})) needs[k] = r.range(0, 0.6);
  const at = { x: home.x + r.range(-40, 40), y: home.y + r.range(-40, 40) };
  return {
    id,
    crew,
    name: freeName(others, def?.names ?? [], r) ?? crew,
    home: { ...home },
    needs,
    voyage: 'home',
    stage: 'there',
    from: at,
    to: at,
    start: state.tick,
    end: state.tick + Math.round(r.range(0.1, 1.5) * ticksPerHour(content)),
  };
}
