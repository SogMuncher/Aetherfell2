// How plants and grass move in the wind and when something pushes them: rules shared by every swaying tile picture and every grassy ground surface
/**
 * `full`: wind (m/s) that bends a plant its whole `sway` (a tile's share of its height at the top). `still`: share of that
 * kept as a slow breathing in still air; `flutter`: an uneven shiver on top, as a share of the wind's strength.
 * `beat`: sway rate (Hz) of a plant `tall` m and over, and of the smallest ones. Round the eye plants are springs in the surface fog's own
 * moving air (gpuGive.ts): `springs`, one for what is under `high` m and one for what is taller: how fast they swing (Hz), how soon that settles
 * (1: at once), how wide a patch of air bends them (m), and `most`: how far past a full wind's lean a gust takes them. `near`: that
 * holds up to this far (m), and past the second number the wind's own rolling gusts stand in. `wave`: bands of laid-over blades
 * gust patches of laid-over blades rolling downwind over grass (a surface's `wave`), about `length` m across
 * (`across` < 1 stretches them crosswind), moving at `speed` x the wind, lighter by up to `gain`. Near the eye the blades
 * follow the surface fog's air instead: fully laid over where it moves at `air` m/s (fog field speed, half the wind's).
 */
export const SWAY = {
  full: 12,
  still: 0.12,
  flutter: 0.25,
  tall: 8,
  beat: [0.3, 1.1] as const,
  springs: { hz: [0.9, 0.38] as const, calm: [0.22, 0.28] as const, wide: [0.35, 1.1] as const, most: 1.3 },
  high: 2.5,
  near: [10.5, 13],
  wave: { length: 7, across: 0.65, speed: 0.6, gain: 0.16, air: 4 },
};

/**
 * Inside a near plant every bough and leaf moves by how loosely it hangs (`Solid.limb`), on top of the whole one's lean.
 * `swing`: how far a limp tip swings in a full wind, as a share of how far the plant's top leans, all of it from `tall` m up, each bough in the air where it hangs. `quick`: boughs swing this much faster
 * than the trunk. `leaf`: how far (its own widths) a leaf trembles: in still air, and more in a full wind, at `beat` Hz.
 * `whip`: how far past the trunk a limp tip goes when the whole plant is struck. `least`: under this many pixels of the screen it keeps still.
 */
export const LIMBS = { swing: 1.1, tall: 4, quick: 1.7, leaf: [0.12, 0.5], beat: 1.9, whip: 0.9, least: 0.4 } as const;

/**
 * What gives way when something pushes through: a square of `span` m round you, `cells` across, kept twice, for what stands `under` this
 * height (m) over the ground and for what stands above. In each, plants are springs: `hz` how fast they come back, `calm` how soon they
 * settle (a second), `push`: how hard moving air (vfx/fogStirs.ts gusts, m/s) shoves them, `most` how far they give (m).
 * `body`: how hard a body holds them off itself, and how far past its own edge (m). `dips`: how much of that they go down by. `rest`: seconds it runs on after the last push.
 */
export const GIVE = {
  span: 32,
  cells: 128,
  under: [1.2, 2.4],
  hz: [1.6, 0.75],
  calm: [3.6, 1.8],
  push: [11, 5],
  most: [0.42, 0.6],
  body: [34, 0.4],
  dips: 0.35,
  rest: 5,
} as const;
