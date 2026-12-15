// Travellers' hunger, tiredness and cold while the world's Traveller needs switch is on: they grow, ease and slow stamina and healing
import type { Entity, SimContext, SimSystem } from '../../types';
import { unpackKey, unpackSpot } from '../../types';
import { isNight, skyOver, ticksPerHour } from '../../content';
import { BREATH } from '../../content/particles';
import { heatAt } from './climate';

/**
 * One look a second (rules.travel.every), travellers only. Hunger and rest grow by their perDay in content/needs.ts,
 * the same as townsfolk's, and ease by the same food and beds (`sate`). Cold follows the land's chill where you stand:
 * the numbers the frost on the screen reads (content/screenFeel.ts), so frost showing and getting cold go together.
 * Each stage reached puts on its status; the statuses' rest and mend set how fast stamina comes back and how much
 * healing does (Sheet rested and mends, read by restStamina and the heal effect). Nothing here can hurt or kill.
 * Switched off, a traveller's needs and their statuses are cleared.
 */
export const travelSystem: SimSystem = (ctx) => {
  const { state, content } = ctx;
  const R = content.rules.travel;
  if (state.tick % R.every !== 0) return;
  const on = !!state.cheats?.needs;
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
      } else {
        const def = content.needs[need];
        if (def) n[need] = Math.min(1, v + (def.perDay * hours) / 24);
      }
      stage(ctx, e, need, n[need] ?? 0);
    }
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

/** Switched off: no needs, none of their statuses, nothing slowed. */
function clear(ctx: SimContext, e: Entity): void {
  const s = e.actor!.sheet;
  for (const list of Object.values(ctx.content.rules.travel.stages)) for (const st of list) delete e.status[st.status];
  delete s.needs;
  delete s.rested;
  delete s.mends;
}

/** How cold it is where `e` stands, 0..most: the land's chill under an open sky (colder at night, worse soaked),
 * cold on the body, less by a fire, none while warmed by a hot drink. */
function chillOn(ctx: SimContext, e: Entity): number {
  const { state, content } = ctx;
  const C = content.screenFeel.cold;
  const st = e.status;
  if ((st[C.warmStatus] ?? 0) > 0) return 0;
  const open = skyOver(content, state.realm) && state.volume.openSky(e.pos.x, e.pos.y, e.z + 1.8);
  const land = open ? Math.max(0, BREATH.cold + (isNight(content.rules.day, state.weather.time) ? BREATH.night : 0) - heatAt(state.seed, e.pos.x, e.pos.y, ctx.tiles.ground(e.pos.x, e.pos.y))) : 0;
  let c = ((land - C.start) / (C.full - C.start)) * ((st.wet ?? 0) > 0 ? C.wet : 1);
  for (const [id, v] of Object.entries(C.statuses)) if ((st[id] ?? 0) > 0) c = Math.max(c, v);
  if (c <= 0) return 0;
  let fire = 0;
  const r2 = C.reach * C.reach;
  const near = (x: number, y: number): void => {
    const dd = (x - e.pos.x) ** 2 + (y - e.pos.y) ** 2;
    if (dd < r2) fire += C.perFire * (1 - Math.sqrt(dd) / C.reach);
  };
  for (const k of state.burning) {
    const p = unpackKey(k);
    near(p.x, p.y);
  }
  for (const k of state.volume.burningCells) {
    const p = unpackSpot(k);
    near(p.x, p.y);
  }
  return Math.max(0, Math.min(C.most, c) * (1 - Math.min(1, fire)));
}
