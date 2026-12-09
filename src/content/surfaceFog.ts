// Surface fog: the thin sheet of fog over the ground, where it lies and what stirs it (one row per source).
import type { SurfaceFogDef } from '../types';

export const SURFACE_FOG: SurfaceFogDef = {
  cell: 0.5,
  lift: 0.07,
  colour: [196, 200, 206],
  thick: 1.1,
  grazing: 6,
  solve: 16,
  swirl: 2.2,
  settle: 0.9,
  gather: 0.12,
  thin: 0.35,
  wisp: 2.4,
  wispy: 0.85,
  from: { water: 0.7, damp: 0.35, live: 4, day: 0.5 },
  stirs: [
    { from: 'bodies', push: 1.1, radius: 2.2 },
    { from: 'wind', push: 0.5, radius: 0 },
    { from: 'swing', push: 5, radius: 1.1, ahead: 1.1, last: 0.25 },
    { from: 'hit', push: 3, radius: 0.9, burst: true, last: 0.2 },
    { from: 'spellCast', push: 4, radius: 1.4, ahead: 1.2, last: 0.35 },
    { from: 'spellBurst', push: 9, radius: 3.5, burst: true, last: 0.5, clear: 0.6 },
    { from: 'spellBeam', push: 6, radius: 1.5, last: 0.4, clear: 0.3 },
    { from: 'impact', push: 4, radius: 1.4, burst: true, last: 0.3 },
    { from: 'land', push: 3, radius: 1.2, burst: true, last: 0.3 },
    { from: 'ignited', push: 2, radius: 1.5, burst: true, last: 1, clear: 0.8 },
    { from: 'splash', push: 3, radius: 1.5, burst: true, last: 0.3 },
  ],
};
