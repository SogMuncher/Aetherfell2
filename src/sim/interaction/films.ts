// Films on stuff (wet, blood) dry or soak away, and on open water the current carries the ones that lie on it downstream, spreading thin.
import type { Current, SimContext } from '../../types';
import { GROUND_Z, TICK_RATE, packKey, unpackSpot, waterCurrent } from '../../types';
import { airChill, isNight, rainAt } from '../../content';
import { FILMS } from '../../content/matterStates';

const cur: Current = { x: 0, y: 0, rush: 0, drop: 0 };
const NEXT = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export function settleFilms(ctx: SimContext): void {
  const { state, matter, tiles, content } = ctx;
  const rule = content.rules.films;
  if (state.tick % rule.every !== 0) return;
  const secs = rule.every / TICK_RATE;
  // Moves are gathered first and applied after, so a film never rides more than one step a pass.
  const moves: { s: (typeof FILMS)[number]; x: number; y: number; v: number }[] = [];
  const night = isNight(content.rules.day, state.weather.time) ? 1 : 0;
  for (const key of matter.damp()) {
    const { x, y, z } = unpackSpot(key);
    const water = z === GROUND_Z && !!matter.info(x, y, z)?.liquid;
    for (const s of FILMS) {
      const v = matter.get(s, x, y, z);
      if (v <= 0) continue;
      const look = content.matterStates[s];
      if (look.melts) {
        // Snow on water is gone at once; on land it melts only as fast as the air above freezing warms it.
        const warmth = water ? 1 : Math.min(1, (content.sky.snow.melt - airChill(tiles.heat(x, y), night)) * 10);
        if (warmth <= 0) continue;
        const m = Math.min(v, Math.max(1, Math.round(look.melts.rate * secs * warmth)));
        matter.set(s, x, y, z, v - m);
        if (!water) matter.set(look.melts.into, x, y, z, Math.min(255, matter.get(look.melts.into, x, y, z) + m));
        continue;
      }
      const rained = look.rain && rainAt(content.sky, state.weather, x, y) > 0.2 && matter.exposed(x, y, z);
      let left = v - (rained ? 0 : (look.dries ?? 0) * secs * (water ? rule.thin : 1));
      if (water && look.stain && left > 0) {
        waterCurrent(tiles, content.rules.current, x + 0.5, y + 0.5, cur);
        const sx = Math.min(rule.most, Math.abs(cur.x) * secs * rule.carry);
        const sy = Math.min(rule.most, Math.abs(cur.y) * secs * rule.carry);
        const share = [sx * (cur.x > 0 ? 1 : 0), sx * (cur.x < 0 ? 1 : 0), sy * (cur.y > 0 ? 1 : 0), sy * (cur.y < 0 ? 1 : 0)];
        const open = NEXT.map(([dx, dy]) => !!matter.info(x + dx, y + dy, GROUND_Z)?.liquid);
        const all = share.reduce((t, v, n) => t + (open[n] ? v + rule.spread : 0), 0);
        // Never more than most of it leaves in one step, whatever the current and the spreading ask.
        const base = left * Math.min(1, (rule.most * 2) / Math.max(1e-6, all));
        NEXT.forEach(([dx, dy], n) => {
          if (!open[n]) return;
          const m = Math.round(base * ((share[n] ?? 0) + rule.spread));
          if (m <= 0) return;
          moves.push({ s, x: x + dx, y: y + dy, v: m });
          left -= m;
        });
      }
      matter.set(s, x, y, z, Math.max(0, Math.floor(left)));
      if (left <= 0 && z === GROUND_Z && !FILMS.some((f) => matter.get(f, x, y, z) > 0)) state.damp.delete(packKey(x, y));
    }
  }
  for (const m of moves) matter.set(m.s, m.x, m.y, GROUND_Z, Math.min(255, matter.get(m.s, m.x, m.y, GROUND_Z) + m.v));
}
