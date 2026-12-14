// The map (M): a knee-high miniature of the land round you, built of blocks like a table-top model, glowing like a projection.
import type { MiniMapDef } from '../types';

/** Read by render/miniMap.ts and render/gpu/gpuMiniMap.ts. Its marks take the map colours of content/hud.ts. */
export const MINI_MAP: MiniMapDef = {
  radius: 2.4,
  height: 0.5,
  reach: 1600,
  block: 32,
  relief: { land: 3, trees: 3, houses: 5 },
  up: 0.5,
  down: 0.22,
  tier: 0.5,
  overWorld: true,
  steps: 200,
  look: {
    glow: 0.18,
    nightGlow: 0.55,
    sunShade: 0.75,
    sides: 0.72,
    soil: [96, 72, 52],
    soilDepth: 3,
    patch: 0.07,
    leaves: 0.78,
    water: { glint: 0.35, speed: 0.6 },
    line: [255, 178, 84],
    lineWidth: 0.07,
    lineGlow: 0.35,
    rim: [255, 160, 60],
    rimGlow: 1.6,
    rimWidth: 1.2,
    scan: { density: 22, speed: 0.08, glow: 0.07 },
    sweep: { seconds: 7, width: 0.06, glow: 0.6 },
    opacity: 0.94,
  },
  marks: { beam: 0.018, beamHeight: 0.55, beamGlow: 1.4, pulse: 1.6, you: 0.07, places: 32, names: 10 },
  open: { seconds: 1.3, band: 0.7, wire: 0.45, overshoot: 0.35, lift: 1 },
  close: { seconds: 0.7 },
};
