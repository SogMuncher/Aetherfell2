// Glowing moss and fungus caps underground: their colours, clumps and caps, the slow glow and the rings of light each footstep sends out through them.
export const GLOW_MOSS = {
  /** The two glows (moss in one region, fungus in the next), as light added on top of the lit surface. */
  colours: [[0.22, 0.95, 0.72], [0.62, 0.42, 1.0]] as const,
  /** Metres across a clump; a tile's `moss` share decides how much of it is clumps. */
  clump: 1.4,
  /** How dark and green the stone goes under a clump (share of the way to `under`). */
  under: [0.1, 0.16, 0.1] as const,
  cover: 0.55,
  /** Fungus caps: one in `caps` of the 0.6 m spots inside a clump has one, `capSize` m across, this much brighter. */
  caps: 0.16,
  capSize: 0.2,
  capGlow: 2.6,
  /** The glow at rest, and how much it slowly breathes (share, per second as radians). */
  rest: 0.1,
  breathe: 0.35,
  breatheRate: 0.9,
  /** A footstep's ring: how fast (m/s) and wide (m) it runs, how long (s) and far (m) it goes, how bright it is. */
  ring: { speed: 3.2, width: 0.4, life: 2.4, reach: 7, power: 2 },
  /** Where the foot came down glows too, `glowAt` m round it, dying at `afterRate` per second. */
  glowAt: 0.9,
  afterRate: 1.6,
  /** Rings kept at once (the newest replace the oldest), and a landing's ring is this many footsteps bright. */
  rings: 16,
  land: 2,
  /** Past this far (m) the tiny speckles of the moss blur into their average. */
  speckFade: [10, 24] as const,
};
