// Crafts as data: each kind of airship as a plan (content/shipPlan.ts sweeps its cells), what it fits aboard, and how it flies
import type { CraftDef, Fitting } from '../types';
import { type Flight, type ShipFrame, type ShipPlan, shipCraft, shipFrame, shipSweeps } from './shipPlan';

const Q = Math.PI / 2;
/** A ship's lantern from its foot to the top of its hook (content/shipProps.ts), to hang it right under a beam. */
const LAMP_TALL = 0.62;

/** Thin air from 40 m over 180 m, and the ceiling, the same for every ship. */
const AIR = { base: 40, span: 180, speed: 1.5, calm: 0.75, top: 260 };

/** The helm on the stern deck with the throttle beside it, a windsock at the taffrail, the altitude lever on the main deck and the aether tank in the cabin. */
function stations(f: ShipFrame, fuel: number): Fitting[] {
  const p = f.plan;
  return [
    { thing: 'shipWheel', at: [p.aft - 2, f.yc, p.quarter], face: Math.PI },
    { thing: 'throttleLever', at: [p.aft - 1.7, f.yc - 1.6, p.quarter] },
    { thing: 'windsock', at: [0.9, f.yc + 2, p.quarter] },
    { thing: 'altitudeLever', at: [p.hatch - 2, f.yc - 1.5, p.main] },
    { thing: 'fuelTank', at: [1.8, f.yc, p.main], fill: fuel },
  ];
}

/** Lanterns: hung on the stays, on the stern rail, and by their hooks right under the beams of the hold and the cabin. */
function lamps(f: ShipFrame, stays: readonly number[]): Fitting[] {
  const p = f.plan;
  const onStay = (x: number, side: number): Fitting => ({ thing: 'shipLamp', at: [x + 0.25, f.edgeY(x, side) + 0.25 - side * 0.35, p.main + 1.6], face: side * Q });
  return [
    ...stays.map((x, i) => onStay(x, i % 2 ? 1 : -1)),
    ...([
      [0.25, f.yc - 2.5, p.quarter + 1],
      [0.25, f.yc + 2.5, p.quarter + 1],
      [p.hatch - 4.5, f.yc, p.main - 0.5 - LAMP_TALL],
      [p.hatch + 1, f.yc - 1, p.main - 0.5 - LAMP_TALL],
      [3.5, f.yc + 1.5, p.quarter - 0.5 - LAMP_TALL],
    ] as const).map(([x, y, z]): Fitting => ({ thing: 'shipLamp', at: [x, y, z], face: 0 })),
  ];
}

/** Goods in the hold, loose so they slide, tumble and can be knocked about: [kind, x, y from the keel line] on the hold floor (named twice: stacked). */
function goods(f: ShipFrame, rows: readonly (readonly [string, number, number])[]): Fitting[] {
  const seen = new Set<string>();
  return rows.map(([thing, x, y]) => {
    const key = `${x},${y}`;
    const z = f.plan.floor + (seen.has(key) ? 0.8 : 0);
    seen.add(key);
    return { thing, at: [x, f.yc + y, z], face: x * 1.7, loose: true };
  });
}

/** The party's own airship (a horn calls it): a sturdy all-rounder. */
export const AIRSHIP_PLAN: ShipPlan = {
  length: 22,
  beam: 4.5,
  floor: 1.5,
  main: 4.5,
  quarter: 7,
  aft: 6.5,
  bow: 10,
  rise: [4, 2],
  envelope: { x: 12, z: 18, rx: 14.5, ry: 7, rz: 6 },
  stays: [9, 13, 16],
  hatch: 12,
  ladder: 10.25,
  plank: 12,
  cathead: 19,
  bowsprit: 3.5,
  mats: { hull: 'hullPlank', trim: 'post', cloth: 'sailcloth' },
};

/** A trader's cog: broad and deep-holded, a fat striped envelope, slow and steady. */
export const COG_PLAN: ShipPlan = {
  length: 25,
  beam: 5.5,
  floor: 2,
  main: 5,
  quarter: 7.5,
  aft: 7,
  bow: 9,
  rise: [3.5, 2],
  envelope: { x: 13, z: 19.5, rx: 15.5, ry: 8, rz: 6.5 },
  stays: [9, 12.5, 16, 19],
  hatch: 12.5,
  ladder: 10.5,
  plank: 15,
  cathead: 21,
  bowsprit: 3,
  mats: { hull: 'hullPlank', trim: 'post', cloth: 'sailStripe' },
};

/** A sky raider's sloop: narrow, low and tarred black under a blood-red envelope, quick to turn and climb. */
export const SLOOP_PLAN: ShipPlan = {
  length: 17,
  beam: 3.5,
  floor: 1.5,
  main: 4,
  quarter: 6.5,
  aft: 5,
  bow: 8,
  rise: [3, 1.5],
  envelope: { x: 9, z: 15, rx: 11.5, ry: 5.5, rz: 4.5 },
  stays: [7, 10.5, 13],
  hatch: 9,
  ladder: 7.75,
  plank: 10.5,
  cathead: null,
  bowsprit: 4,
  mats: { hull: 'hullTar', trim: 'post', cloth: 'sailRed' },
};

/** An adventuring company's skiff: light and handy, a weathered blue envelope, room for a band and its gear. */
export const SKIFF_PLAN: ShipPlan = {
  length: 19,
  beam: 4,
  floor: 1.5,
  main: 4.5,
  quarter: 7,
  aft: 5.5,
  bow: 9,
  rise: [3.5, 2],
  envelope: { x: 10, z: 16.5, rx: 12.5, ry: 6, rz: 5 },
  stays: [8, 11, 14],
  hatch: 10,
  ladder: 8.75,
  plank: 11,
  cathead: 16,
  bowsprit: 3,
  mats: { hull: 'hullPlank', trim: 'post', cloth: 'sailBlue' },
};

const fly = (speed: number, accel: number, turn: number, climb: number, sink: number, wind: number): Flight => ({
  thrust: { channel: 'throttle', speed, accel },
  turn: { channel: 'helm', rate: turn },
  climb: { channel: 'lift', rate: climb },
  weigh: 'weigh',
  fuel: 'fuel',
  sink,
  wind,
  still: 4,
  air: AIR,
  clearance: 0.3,
  called: { cruise: 30, near: 16 },
});

export const AIRSHIP: CraftDef = shipCraft(AIRSHIP_PLAN, fly(9, 0.5, 0.35, 4, 0.8, 0.7), (f) => [
  // It comes with ten minutes of aether, enough to answer the first call and fly a while.
  ...stations(f, 600),
  ...goods(f, [['crate', 8.6, -2.05], ['crate', 8.6, -2.05], ['barrel', 7.5, -1.85], ['crate', 11.4, -2.05], ['barrel', 12.4, -1.85], ['crate', 9.2, 2.05], ['crate', 10.4, 2.05], ['barrel', 8, 1.95]]),
  ...lamps(f, [9, 16]),
]);

export const SKY_COG: CraftDef = shipCraft(COG_PLAN, fly(6, 0.35, 0.22, 3, 0.7, 0.8), (f) => [
  ...stations(f, 1500),
  ...goods(f, [
    ['crate', 8, -3], ['crate', 8, -3], ['crate', 9.2, -3], ['barrel', 10.4, -2.8], ['crate', 13.2, -3], ['crate', 13.2, -3], ['barrel', 14.4, -2.8],
    ['crate', 8, 3], ['crate', 9.2, 3], ['crate', 9.2, 3], ['barrel', 10.4, 2.8], ['crate', 16.5, 2.4], ['barrel', 17.6, 2], ['crate', 16.5, -2.4],
  ]),
  ...lamps(f, [9, 16, 19]),
]);

export const SKY_SLOOP: CraftDef = shipCraft(SLOOP_PLAN, fly(13, 0.7, 0.5, 5, 1, 0.6), (f) => [
  ...stations(f, 1200),
  ...goods(f, [['crate', 6.8, -1.6], ['barrel', 7.8, 1.5], ['barrel', 11.5, -1.4]]),
  ...lamps(f, [7, 13]),
]);

export const SKY_SKIFF: CraftDef = shipCraft(SKIFF_PLAN, fly(10, 0.55, 0.4, 4.5, 0.8, 0.65), (f) => [
  ...stations(f, 1200),
  ...goods(f, [['crate', 6.8, -1.9], ['barrel', 7.8, 1.8], ['crate', 12.4, -1.9], ['crate', 12.4, 1.9]]),
  ...lamps(f, [8, 14]),
]);

/** Each kind's plan, by the thing that flies it (the tightness check and the far pictures read them). */
export const SHIP_PLANS: Record<string, ShipPlan> = { airship: AIRSHIP_PLAN, skyCog: COG_PLAN, skySloop: SLOOP_PLAN, skySkiff: SKIFF_PLAN };

/** The airship's sweeps, for the tightness check. */
export const { hull: HULL_SWEEP, envelope: ENVELOPE_SWEEP } = shipSweeps(shipFrame(AIRSHIP_PLAN));
