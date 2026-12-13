// How your own view moves in first person: the shake and flinch of blows taken, landed and caught, and of hard landings.
import type { ViewFeelDef } from '../types';

/** Read by render/cameraJolt.ts. Kept small: the held item (content/viewmodel.ts) carries most of a blow's feel. */
export const VIEW_FEEL: ViewFeelDef = {
  shake: { hz: 15, attack: 30, decay: 1.5, curve: 1.5, yaw: 0.03, pitch: 0.026, roll: 0.04 },
  jolt: { hurt: 0.03, hurtCap: 0.7, blocked: 0.16, blow: 0.18, blowPower: 0.3, kill: 0.12, parried: 0.3, strike: 0.08, strikePower: 0.2, recoil: 0.3, land: 0.07, landFrom: 9, charged: 0.14 },
  flinch: { perDamage: 0.005, cap: 0.09, roll: 0.5, recoil: 0.03, stiff: 90, damp: 12 },
};
