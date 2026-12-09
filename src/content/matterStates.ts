import { SHOWN_STATES, type ShownState, type StateLookDef } from '../types';

/**
 * How the states of stuff look on top of it (soot, wet, blood, oil, frost, red ice, fire). The stuff itself never changes: a frozen
 * roof is still a thatch roof with frost blended over it, and when the frost thaws it looks exactly as before. The
 * renderer reads this table and blends each state by how strong it is on that ground tile or 3D cell (0..255).
 * A new look for a state is a change here; the order of blending is SHOWN_STATES in types/matter.ts.
 */
export const MATTER_STATES: Readonly<Record<ShownState, StateLookDef>> = {
  // Scorch marks left by fire on whatever did not burn away.
  soot: { shade: [0.3, 0.3, 0.3] },
  // Puddles, splashes and rain: darker and a touch cooler; soaked ground ripples.
  wet: { shade: [0.72, 0.72, 0.75], rain: 1, shine: 0.7, ripple: 1, freezes: 'frost', dries: 6 },
  // Spilt blood: a dark red pool that shines and ripples while fresh and slowly soaks away; on water it clouds the water
  // red and the current carries it off.
  blood: { shade: [0.75, 0.5, 0.5], cover: { amount: 0.75, colour: '#5c0b0b' }, shine: 0.75, ripple: 0.8, slide: 0.1, freezes: 'bloodIce', dries: 1, stain: [1.25, 0.3, 0.28] },
  // Lamp oil: a brown film with a sheen.
  oil: { cover: { amount: 0.6, colour: '#43321e' }, glint: { share: 0.1, amount: 0.24 }, shine: 0.4 },
  // The wetness in it, frozen: a crust of ice over the stuff, glittering, slick underfoot, and shining like any ice
  // (frozen water too): a cover surface lies on top, so it shines with that surface's own shine whatever is under it.
  frost: { cover: { amount: 0.8, surface: 'ice' }, glint: { share: 0.04, amount: 0.3 }, slide: 0.3 },
  // Frozen blood: the same crust of ice, stained deep red; it thaws back into blood.
  bloodIce: { cover: { amount: 0.8, surface: 'ice' }, shade: [0.95, 0.3, 0.3], glint: { share: 0.04, amount: 0.25 }, slide: 0.3 },
  // Flames make what burns glow.
  fire: { glow: [1.4, 0.6, 0.15], smoke: 0.7, light: { r: 1.1, g: 0.55, b: 0.18, radius: 5, flicker: 0.4 } },
};

/** The states that are films which dry or soak away (they keep a spot on the damp list until gone). */
export const FILMS: readonly ShownState[] = SHOWN_STATES.filter((s) => MATTER_STATES[s].dries !== undefined);
