// Water stirred by anything: one rule turns a body's mass, size and velocity into a splash event (falls, wading, blows).
import type { ReadonlyTiles, SimContext } from '../types';

/** The open water surface here (not ice, not dry land), or null. */
export function openWater(tiles: ReadonlyTiles, x: number, y: number): number | null {
  const lvl = tiles.waterLevel(x, y);
  if (tiles.ground(x, y) >= lvl) return null;
  const info = tiles.info(x, y);
  return info.level && !info.liquid ? null : lvl;
}

/**
 * A splash at the surface `z`: its force is the energy (½·mass·speed²) against `rules.splash.full`, square-rooted so
 * small things still show. Ripples, spray and sound read force, size and velocity alike, whatever made it.
 */
export function splash(ctx: SimContext, x: number, y: number, z: number, mass: number, r: number, vx: number, vy: number, vz: number): void {
  const energy = 0.5 * mass * (vx * vx + vy * vy + vz * vz);
  const force = Math.min(1, Math.sqrt(energy / ctx.content.rules.splash.full));
  if (force < 0.02) return;
  ctx.emit({ type: 'splash', x, y, z, force, r, vx, vy, vz });
}
