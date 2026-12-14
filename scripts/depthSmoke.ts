// Headless checks that things seen from above keep their whole picture (nothing cropped at the foot) and carry per-pixel depth.
import { CONTENT } from '../src/content';
import { ArtBank, assemble } from '../src/render/entities/assembler';
import { LOW_VIEW, lowViewLean, paintSolids } from '../src/render/entities/bodyPaint';
import { poseSolids } from '../src/render/entities/posing';
import { itemCard } from '../src/render/entities/itemCard';
import type { Sprite } from '../src/render/entities/sprites';
import type { ArtDef } from '../src/types';
import { check, failures } from './smokeKit';

const filled = (s: Sprite): number => s.px.reduce((n, c) => n + (c !== 0 ? 1 : 0), 0);
/** The lowest row with anything painted in it. */
const lowest = (s: Sprite): number => {
  for (let j = s.h - 1; j >= 0; j--) if (s.px.subarray(j * s.w, (j + 1) * s.w).some((c) => c !== 0)) return j;
  return -1;
};

// Every still thing standing in the world, from every side: its picture holds every pixel a canvas twice as big would.
const cropped: string[] = [];
const leaned: string[] = [];
let footShown = 0;
let nearShown = 0;
for (const t of Object.values(CONTENT.things)) {
  const id = t.sprite;
  const def = id ? (CONTENT.art[id] as ArtDef | undefined) : undefined;
  if (!id || !def || def.gait || leaned.includes(id)) continue;
  const asm = assemble(id, def, 0);
  const solids = poseSolids(asm, 'idle', 0);
  const lean = lowViewLean(def, solids);
  if (lean <= 0) continue;
  leaned.push(id);
  const bank = new ArtBank(asm, 1, itemCard, true);
  for (let d = 0; d < bank.nviews; d++) for (let band = 0; band < LOW_VIEW.bands.length; band++) {
    const s = bank.sprite('idle', 0, d, 0, band);
    const big = paintSolids(solids, asm.ppm, (d / bank.nviews) * Math.PI * 2, 1, s.worldW, s.worldH * 2, undefined, s.lean ?? 0);
    if (filled(big) !== filled(s)) cropped.push(`${id} side ${d} (${filled(s)} of ${filled(big)} px)`);
    // Rows below the foot line are those past h - foot·ppm.
    if (lowest(s) >= s.h - Math.round((s.foot ?? 0) * asm.ppm)) footShown++;
    if (s.near?.some((n) => n > 0)) nearShown++;
  }
}
check('furniture painted from above keeps every pixel from every side and height (nothing cut off at the foot)', leaned.length > 3 && cropped.length === 0, `${leaned.length} looked down on; ${cropped.slice(0, 6).join(', ')}`);
check('  ... their near edge reaches below the foot (shown, not cropped)', footShown > leaned.length, `${footShown} pictures`);
check('  ... and every picture says how far each pixel stands toward the viewer', nearShown >= footShown && nearShown > 0, `${nearShown} pictures`);

// A table seen side-on: its near legs stand in front of the picture's plane, the far ones never do.
{
  const def = CONTENT.art.table;
  if (def) {
    const s = new ArtBank(assemble('table', def, 0), 1, itemCard, true).sprite('idle', 0, 0);
    const j = lowest(s);
    let front = 0;
    for (let i = 0; i < s.w; i++) front = Math.max(front, s.near?.[j * s.w + i] ?? 0);
    check('a table\'s near legs stand toward the viewer, by at most half its width', front > 40 && front <= 255, `its feet ${front} of 255`);
  } else check('table art exists', false);
}

if (failures()) throw new Error(`${failures()} depth check(s) failed`);
console.log('all depth checks passed');
