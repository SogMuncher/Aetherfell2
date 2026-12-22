// Everyone's hunger, tiredness, cold and thirst as felt in the body: travellers' grow and ease here, and each stage reached puts on its status
import type { Entity, SimContext, SimSystem } from '../../types';
import { isNight, itemDef, rainAt, skyOver, ticksPerHour } from '../../content';
import { leanMost, leanPull } from '../hearts';
import { waterNear } from '../waterNear';
import { feltCold, landChill } from './feltCold';

/**
 * One look a second (rules.travel.every). Travellers' hunger and rest grow by their perDay in content/needs.ts, the
 * same as townsfolk's (sim/ecology/needs.ts), and ease by the same food and beds (`sate`). Cold follows the land's chill
 * where you stand: the numbers the frost on the screen reads (content/screenFeel.ts). For travellers and folk alike each
 * stage reached puts on its status: the statuses slow stamina and healing (Sheet rested and mends), and the worst hurt.
 * The world's Pause needs switch clears the statuses (and a traveller's needs) until it is off again.
 */
export const travelSystem: SimSystem = (ctx) => {
  const { state, content } = ctx;
  const R = content.rules.travel;
  if (state.tick % R.every !== 0) return;
  const on = !state.cheats?.noNeeds;
  const hours = R.every / ticksPerHour(content);
  for (const id of Object.values(state.players)) {
    const e = state.entities.get(id);
    const a = e?.actor;
    if (!e || !a || e.dead) continue;
    if (!on) {
      if (a.sheet.needs || a.sheet.rested !== undefined || a.sheet.mends !== undefined) clear(ctx, e);
      continue;
    }
    const n = (a.sheet.needs ??= {});
    for (const need of Object.keys(R.stages)) {
      const v = n[need] ?? 0;
      if (need === R.chill.need) {
        const aim = chillOn(ctx, e);
        n[need] = aim > v ? Math.min(aim, v + R.chill.rise * hours) : Math.max(aim, v - R.chill.fall * hours);
      } else if (need === R.dry.need) n[need] = Math.max(0, Math.min(1, v + drying(ctx, e) * hours));
      else {
        const def = content.needs[need];
        const faster = need === R.lean ? leanPull(state, content, e.pos.x, e.pos.y, (d) => d.hunger) : 1;
        if (def) n[need] = Math.min(1, v + (def.perDay * faster * hours) / 24);
      }
      stage(ctx, e, need, n[need] ?? 0);
    }
    ease(ctx, e);
  }
  // Folk's needs grow by the hour in sim/ecology/needs.ts; here they are felt the same way.
  for (const e of ctx.query.lively()) {
    const n = e.actor?.sheet.needs;
    if (e.player || !n || e.dead) continue;
    if (!on) {
      if (e.actor!.sheet.rested !== undefined || e.actor!.sheet.mends !== undefined) clear(ctx, e, true);
      continue;
    }
    for (const need of Object.keys(R.stages)) if (need in n) stage(ctx, e, need, n[need] ?? 0);
    ease(ctx, e);
  }
};

/** Puts on the highest stage this need has reached and takes off its others. */
function stage(ctx: SimContext, e: Entity, need: string, v: number): void {
  const list = ctx.content.rules.travel.stages[need] ?? [];
  let top = -1;
  list.forEach((s, i) => {
    if (v >= s.at) top = i;
  });
  list.forEach((s, i) => {
    if (i !== top) {
      delete e.status[s.status];
      return;
    }
    if (!((e.status[s.status] ?? 0) > 0)) ctx.emit({ type: 'statusOn', entity: e.id, status: s.status });
    // Lasts past the next look, which renews it while the need stays.
    e.status[s.status] = ctx.content.rules.travel.every * 3;
  });
}

/** Stamina back and healing done, from every status on the body that slows them. */
function ease(ctx: SimContext, e: Entity): void {
  const s = e.actor!.sheet;
  let rest = 1;
  let mend = 1;
  for (const [id, t] of Object.entries(e.status)) {
    const d = t > 0 ? ctx.content.statuses[id] : undefined;
    rest *= d?.rest ?? 1;
    mend *= d?.mend ?? 1;
  }
  if (rest === 1) delete s.rested;
  else s.rested = rest;
  if (mend === 1) delete s.mends;
  else s.mends = mend;
}

/** Paused: none of their statuses, nothing slowed, and a traveller has no needs (folk keep theirs). */
function clear(ctx: SimContext, e: Entity, keep = false): void {
  const s = e.actor!.sheet;
  for (const list of Object.values(ctx.content.rules.travel.stages)) for (const st of list) delete e.status[st.status];
  if (!keep) delete s.needs;
  delete s.rested;
  delete s.mends;
}

/** How cold it is where `e` stands, 0..most: the land's chill under an open sky (colder at night, worse soaked),
 * cold on the body, less by a fire and by what is worn, none while warmed by a hot drink. */
function chillOn(ctx: SimContext, e: Entity): number {
  const { state, content } = ctx;
  const open = skyOver(content, state.realm) && state.volume.openSky(e.pos.x, e.pos.y, e.z + 1.8);
  const night = isNight(content.rules.day, state.weather) ? 1 : 0;
  const kept = keptFrom(ctx, e, 'cold');
  const felt = feltCold(state, e, landChill(state, e.pos.x, e.pos.y, ctx.tiles.ground(e.pos.x, e.pos.y), open, night));
  // Clothes keep the air's cold off, not ice that is on the body already.
  return kept ? Math.max((1 - kept) * felt, feltCold(state, e, 0)) : felt;
}

/** How well what `e` wears keeps the land's cold or the sun off (below 0: it makes them worse). */
export function keptFrom(ctx: SimContext, e: Entity, what: 'cold' | 'sun'): number {
  const { cover } = ctx.content.rules.travel;
  let k = 0;
  for (const [region, id] of Object.entries(e.worn ?? {})) k += (cover[region] ?? 0) * ((id ? itemDef(ctx.content, id)?.armour?.keeps?.[what] : 0) ?? 0);
  return Math.min(0.9, k);
}

/** How fast `e` dries out where it stands, a game hour: under the bare sky of a drying land by day (metal bakes, pale cloth shades), or back again out of it. */
function drying(ctx: SimContext, e: Entity): number {
  const { state, content } = ctx;
  const D = content.rules.travel.dry;
  const [x, y] = [e.pos.x, e.pos.y];
  if (waterNear(ctx, e, 1)) return -D.water;
  const open = skyOver(content, state.realm) && state.volume.openSky(x, y, e.z + 1.8);
  if (open && rainAt(content.sky, state.weather, x, y, e.z) > 0.2) return -D.water;
  const sun = open && !isNight(content.rules.day, state.weather) ? leanMost(state, content, x, y, (d) => d.parch) : 0;
  return sun > 0.02 ? D.rise * sun * (1 - keptFrom(ctx, e, 'sun')) : -D.shade;
}
