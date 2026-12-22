import type { Entity, SimContext, SimSystem } from '../../types';
import { TICK_RATE } from '../../types';
import { hash3, nightFalls, overcastAt, rainAt, skyOver } from '../../content';
import { settleSnow } from './snowfall';

/**
 * Sun and moon, the wind, lightning, and auroras on clear nights. There is no weather state: the wind carries the air
 * mass and its clouds (content/skyWeather), wet air grows storm cells, and rain falls wherever one is thick enough
 * (`rainAt`), so a storm is seen rolling in from far off and the ground stays wet where it passed (`soakAt`). Lightning
 * strikes out of rain cores anywhere within sight of a player, so far storms flicker on the horizon.
 */
export const weatherSystem: SimSystem = (ctx: SimContext) => {
  const { state, rng } = ctx;
  const w = state.weather;
  const before = w.time;
  const day = ctx.content.rules.day;
  w.time += (state.cheats?.daySpeed ?? 1) / (day.minutes * 60 * TICK_RATE);
  if (w.time >= 1) {
    w.time -= 1;
    w.day++;
  }
  // Nightfall: will tonight have an aurora?
  if (nightFalls(day, before, w.time)) {
    const p = Object.values(state.players).map((id) => state.entities.get(id)).find((e): e is Entity => !!e);
    w.aurora = (!p || overcastAt(ctx.content.sky, w, p.pos.x, p.pos.y) < 0.6) && rng.chance(0.5) ? rng.range(0.4, 1) : 0;
  }

  if (--w.nextShift <= 0) {
    w.nextShift = Math.round(rng.range(300, 900) * TICK_RATE);
    // The wind turns: what it brings next is whatever air lies upwind.
    const a = rng.range(0, Math.PI * 2);
    const sp = rng.range(0.5, 11);
    w.windTarget = { x: Math.cos(a) * sp, y: Math.sin(a) * sp };
    ctx.emit({ type: 'weatherShift', wind: sp });
  }
  // The wind carries the clouds; everyone's sky is drawn from how far they have come.
  const drift = w.drift ?? { x: 0, y: 0 };
  drift.x += w.wind.x * ctx.dt;
  drift.y += w.wind.y * ctx.dt;
  w.drift = drift;
  const k = 0.0008;
  w.wind.x += (w.windTarget.x - w.wind.x) * k;
  w.wind.y += (w.windTarget.y - w.wind.y) * k;

  // Under rock (the underworld) the sky still turns overhead, but no rain or lightning reaches anyone.
  if (!skyOver(ctx.content, state.realm)) return;
  const players = Object.values(state.players).map((id) => state.entities.get(id)).filter((e): e is Entity => !!e);
  settleSnow(ctx, players);
  // A shower reaching a player: raining here now, not where this air was a few seconds ago (the wind brought it).
  if (state.tick % TICK_RATE === 0) {
    for (const p of players) {
      if (rainAt(ctx.content.sky, w, p.pos.x, p.pos.y, p.z) > 0.3 && rainAt(ctx.content.sky, w, p.pos.x - w.wind.x * 8, p.pos.y - w.wind.y * 8) < 0.15) ctx.emit({ type: 'rain', x: p.pos.x, y: p.pos.y });
    }
  }
  // Lightning: a few spots a second within sight of a player; a strong rain core there may strike. Picked by hashing the
  // tick (the same in every friend's game) rather than the sim's dice, so storms never shift anyone else's luck.
  const L = ctx.content.sky.lightning;
  const h = (k: number): number => hash3(state.tick, k, 77, state.seed);
  if (players.length && h(0) < L.tries / TICK_RATE) {
    const p = players[Math.floor(h(1) * players.length)] ?? players[0];
    if (p) {
      const a = h(2) * Math.PI * 2;
      const d = Math.sqrt(h(3)) * L.reach;
      const x = p.pos.x + Math.cos(a) * d;
      const y = p.pos.y + Math.sin(a) * d;
      const r = rainAt(ctx.content.sky, w, x, y);
      if (r > L.core && h(4) < L.odds * r) ctx.emit({ type: 'thunder', x, y });
    }
  }
  // Close bolts land: whatever stands where one comes down is burnt and jolted through the effects queue.
  const S = L.land;
  if (players.length && h(5) < S.tries / TICK_RATE) {
    const p = players[Math.floor(h(6) * players.length)] ?? players[0];
    if (p) {
      const a = h(7) * Math.PI * 2;
      const d = Math.sqrt(h(8)) * S.reach;
      const x = p.pos.x + Math.cos(a) * d;
      const y = p.pos.y + Math.sin(a) * d;
      const r = rainAt(ctx.content.sky, w, x, y);
      if (r > L.core && h(9) < L.odds * r) {
        ctx.emit({ type: 'thunder', x, y });
        state.queues.effects.push({ target: { kind: 'area', x, y, z: Math.max(ctx.tiles.ground(x, y), state.volume.topAt(x, y)), radius: S.radius }, effects: S.effects, source: null, from: { x, y } });
      }
    }
  }
};
