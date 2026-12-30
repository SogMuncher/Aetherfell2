// WILD SHAPES: what grows or weathers on its own takes its shape from its place, so no two woods are alike, and the same world grows the same ones for everybody
import { CONTENT } from '../src/content';
import { TILES } from '../src/content/tiles';
import type { ArtDef, WildPlace } from '../src/types';
import { assemble } from '../src/render/entities/assembler';
import { solidBox } from '../src/render/entities/posing';
import { builtOf, POINT_BYTES } from '../src/render/entities/bodyPoints';
import { habitOf, STAND, wildVariant, wildYaw } from '../src/render/entities/wildHabit';
import { FLORA_RANGE } from '../src/render/raycaster/tileBillboards';
import { check, failures, world } from './smokeKit';

const { sim } = world();
const T = sim.tiles;

/** How tall and how wide (m) the mean of 40 of form `id` is where the place is `at`. */
function mean(id: string, at: Partial<WildPlace>): { tall: number; wide: number; off: number } {
  const form = CONTENT.art[id] as ArtDef;
  const sum = { tall: 0, wide: 0, off: 0 };
  for (let i = 0; i < 40; i++) {
    const v = wildVariant(form, i * 131, i * 57, { age: 0.5, room: 0.5, hard: 0.5, lee: 0, ...at });
    const { min: lo, max: hi } = solidBox(assemble(id, form, v).solids);
    sum.tall += hi[1] / 40;
    sum.wide += (hi[2] - lo[2]) / 40;
    sum.off += (hi[0] + lo[0]) / 80;
  }
  return sum;
}
const m = (v: number): string => `${v.toFixed(1)} m`;

for (const id of ['oak', 'pine', 'birch']) {
  const [old, young] = [mean(id, { age: 1 }), mean(id, { age: 0 })];
  const [free, shut] = [mean(id, { room: 1 }), mean(id, { room: 0 })];
  const swept = mean(id, { hard: 1 });
  check(`${id}: an old one is bigger than a young one`, old.tall * old.wide > young.tall * young.wide * 1.2, `${m(old.tall)} by ${m(old.wide)}, ${m(young.tall)} by ${m(young.wide)}`);
  check('  ... one in the open is broad, one in a thick wood is drawn up slim', free.wide / free.tall > (shut.wide / shut.tall) * 1.2, `${m(free.tall)} by ${m(free.wide)}, ${m(shut.tall)} by ${m(shut.wide)}`);
  check('  ... and on hard windy ground it is low and lies over to one side', swept.tall < mean(id, {}).tall && swept.off > 0.15, `${m(swept.tall)}, ${m(swept.off)} over`);
}
const form = CONTENT.art['oak'] as ArtDef;
for (const id of ['oak', 'pine', 'birch', 'willow', 'deadTree']) {
  const def = CONTENT.art[id] as ArtDef;
  let holes = 0;
  for (let i = 0; i < 18; i++) {
    const { data, n, cell, at } = builtOf(assemble(id, def, i * 7 + (i % 9) * STAND.seeds), 12);
    const rows = new Set<number>();
    for (let k = 0; k < n; k++) rows.add(data[k * POINT_BYTES + 1] ?? 0);
    const foot = Math.ceil(-at[1] / cell);
    for (let y = foot; y < foot + 1.6 / cell; y++) if (!rows.has(y)) holes++;
  }
  check(`${id}: however slim, its trunk is whole from its foot to over your head`, holes === 0, `${holes} rows missing in 18`);
}
const windy = wildVariant(form, 5, 5, { age: 0.5, room: 0.5, hard: 1, lee: 2 });
for (const id of ['oak', 'birch', 'willow']) {
  const def = CONTENT.art[id] as ArtDef;
  let [low, crowded, most] = [9, 0, 0];
  for (let habit = 0; habit < 27; habit++) {
    const v = habit * STAND.seeds + habit * 37;
    const { data, n, cell, at } = builtOf(assemble(id, def, v), 12);
    most = Math.max(most, n);
    if (habitOf(v).room < 0) crowded = Math.max(crowded, n);
    for (let k = 0; k < n; k++) if ((data[k * POINT_BYTES + 11] ?? 0) & 1) low = Math.min(low, (data[k * POINT_BYTES + 1] ?? 0) * cell + at[1]);
  }
  check(`${id}: wherever it grows, its leaves end above the grass`, low > 0.15, `lowest ${m(low)}`);
  check('  ... and it is few enough pixels to draw a wood of, fewest where they crowd', crowded < 12000 && most < 20000, `${crowded} crowded, ${most} at most`);
}
check('what the wind has swept lies to its lee', [0, 0.5, 1].every((any) => Math.abs(wildYaw(windy, any, 2) - 2) <= STAND.lee + 1e-9));

// A walk through the world: what stands within sight, and what the whole land holds.
const all = new Map<string, Set<number>>();
const near: Set<string>[] = [];
let things = 0;
const spread = { age: [0, 0, 0], room: [0, 0, 0], hard: [0, 0, 0] };
for (const [x0, y0] of [[666, 438], [640, 470], [900, 500], [300, 900], [1200, 1200], [500, 200]] as const) {
  const here = new Set<string>();
  for (let y = y0 - FLORA_RANGE; y < y0 + FLORA_RANGE; y++) for (let x = x0 - FLORA_RANGE; x < x0 + FLORA_RANGE; x++) {
    const id = TILES[T.kind(x, y)]?.sprite ?? '';
    const def = CONTENT.art[id];
    if (!def?.wild) continue;
    const at = T.wild(x + 0.5, y + 0.5);
    for (const k of ['age', 'room', 'hard'] as const) spread[k][at[k] < STAND.steps[0] ? 0 : at[k] > STAND.steps[1] ? 2 : 1]!++;
    const v = wildVariant(def, x, y, at);
    things++;
    here.add(`${id}|${v}`);
    all.set(id, (all.get(id) ?? new Set()).add(v));
  }
  near.push(here);
}
const total = [...all.values()].reduce((n, s) => n + s.size, 0);
check('six stretches of land hold hundreds of different shapes', total > 400, `${total} of ${things} things: ${[...all].map(([id, s]) => `${id} ${s.size}`).join(', ')}`);
check('  ... and what is round you at once stays few enough to hold', near.every((s) => s.size < 600), near.map((s) => s.size).join(', '));
check('  ... with young and old, thick and open, soft and hard ground all found', Object.values(spread).every((v) => v.every((n) => n > things * 0.03)), JSON.stringify(spread));
const twice = world().sim.tiles;
let same = true;
for (let i = 0; i < 300; i++) same &&= JSON.stringify(T.wild(600 + i, 500)) === JSON.stringify(twice.wild(600 + i, 500));
check('the same world grows the same shapes for everybody', same);
failures();
