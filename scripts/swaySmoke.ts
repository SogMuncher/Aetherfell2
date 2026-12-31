// SWAY: plants bend with the wind by their tile's `sway`, grass ground rolls with bands by its surface's `wave`; boughs and leaves hang by how they grew, and give way to blows and bodies
import { TILES } from '../src/content/tiles';
import { SURFACES } from '../src/content/surfaces';
import { CONTENT } from '../src/content';
import { assemble } from '../src/render/entities/assembler';
import { POINT_BYTES } from '../src/render/entities/bodyPoints';
import { makePoints } from '../src/render/entities/paintJob';
import { PropRocks } from '../src/render/entities/propRocks';
import { GIVE, SWAY } from '../src/content/sway';
import { SURFACE_FOG } from '../src/content/surfaceFog';
import { shovesOf } from '../src/render/gpu/gpuGive';
import { farWind, LEAN_VERTEX, packFlip, SWAY_VERTEX, WindSway } from '../src/render/gpu/gpuSway';
import type { Gusts } from '../src/render/vfx/moteGusts';
import type { NearBody } from '../src/render/vfx/wakes';
import type { ReadonlyTiles, SimState } from '../src/types';
import { check, failures } from './smokeKit';

const pics = Object.values(TILES).filter((t) => t.shape === 'billboard' && t.sprite);
const leafy = pics.filter((t) => (t.leafy ?? 0) >= 0.3);
check('every leafy picture (trees, bushes, ferns, reeds, flowers) bends in the wind', leafy.length > 5 && leafy.every((t) => (t.sway ?? 0) > 0), leafy.filter((t) => !t.sway).map((t) => t.id).join(','));
check('  ... and stones never do', pics.filter((t) => t.material === 'stone').every((t) => !t.sway));
const small = TILES[Object.values(TILES).find((t) => t.id === 'fern')?.code ?? 0];
const big = TILES[Object.values(TILES).find((t) => t.id === 'oak')?.code ?? 0];
check('  ... a fern bends further for its height than an oak', (small?.sway ?? 0) > (big?.sway ?? 0) * 2, `${small?.sway} vs ${big?.sway}`);
const both = [true, false].flatMap((flip) => [0, 0.03, 0.15].map((s) => ({ flip, s, v: packFlip(flip, s) })));
check('a billboard keeps its flip and its sway in one number', both.every(({ flip, s, v }) => v < 0 === flip && Math.abs(Math.abs(v) - 1 - s) < 1e-9));
check('grass, brush and sedge ground roll with wind bands, stone and road never', ['grass', 'brush', 'sedge'].every((k) => (SURFACES[k]?.wave ?? 0) > 0) && ['stone', 'road', 'cobble', 'sand'].every((k) => !SURFACES[k]?.wave));
const w = new WindSway();
w.update({ x: 0, y: 0 }, 10);
w.update({ x: 0, y: 0 }, 11);
check('in still air plants lean nowhere and grass shows no bands', Math.hypot(w.lean[0] ?? 0, w.lean[1] ?? 0) === 0 && w.wave[2] === 0 && w.wave[3] === 0);
for (let t = 0; t <= 60; t++) w.update({ x: 0, y: 12 }, 12 + t / 60);
check('in a gale they lean downwind all the way and the bands roll on with it', Math.abs((w.lean[1] ?? 0) - 1) < 1e-6 && Math.abs(w.lean[0] ?? 0) < 1e-6 && w.wave[2] === 1 && (w.wave[3] ?? 0) > 5, `lean ${w.lean[0]},${w.lean[1]} run ${w.wave[3]}`);
const winds = Array.from({ length: 60 }, (_, i) => farWind(w, i * 5, (i * 37) % 90, 6)[1]);
check('  ... past the air field too every plant leans downwind, harder where a gust of the grass rolls over it', Math.min(...winds) > 0 && Math.max(...winds) > Math.min(...winds) * 1.8, `${Math.min(...winds).toFixed(2)}..${Math.max(...winds).toFixed(2)}`);
// The fog's field moves in steps of 2 m, so it may end that much nearer the eye on one side; what bends a plant is taken from up to `wide` round it
check('  ... and near the eye by the fog\'s own moving air, asked for only where that field holds', SWAY.near[1] + Math.max(...SWAY.springs.wide) <= SURFACE_FOG.span / 2 - 1.9 && SWAY.near[1] < GIVE.span / 2 && SWAY_VERTEX.includes(LEAN_VERTEX));
const run = w.wave[3] ?? 0;
for (let t = 1; t <= 60; t++) w.update({ x: 0, y: 3 }, 13 + t / 60);
check('  ... a breeze bends them less and rolls the bands slower', (w.lean[1] ?? 0) > 0.1 && (w.lean[1] ?? 0) < 0.5 && (w.wave[3] ?? 0) - run < 2, `lean ${w.lean[1]}, run +${((w.wave[3] ?? 0) - run).toFixed(2)}`);

// How loosely each pixel of a grown thing hangs comes from how it grew, never from its row
const loose = [...new Set(pics.filter((t) => t.sway).map((t) => t.sprite ?? ''))].map((id) => {
  const form = CONTENT.art[id];
  if (!form) throw new Error(`no form ${id}`);
  const p = makePoints({ asm: assemble(id, form, 0) });
  const [foot, tips, leaf, boughs] = [[0, 0], [0, 0], [0, 0], new Set<number>()] as [number[], number[], number[], Set<number>];
  let most = 0;
  for (let i = 0; i < p.n; i++) {
    const at = i * POINT_BYTES;
    const up = (p.at[1] + (p.data[at + 1] as number) * p.cell) / p.top;
    const k = (p.data[at + 20] as number) / 255;
    if (k > 0.05) boughs.add(p.data[at + 21] as number);
    most = Math.max(most, k);
    const into = i >= p.wood ? leaf : up < 0.12 ? foot : up > 0.6 ? tips : null;
    if (into) (into[0] = (into[0] ?? 0) + k), (into[1] = (into[1] ?? 0) + 1);
  }
  const mean = (a: number[]): number => (a[1] ? (a[0] as number) / a[1] : NaN);
  return { id, foot: mean(foot), tips: mean(tips), leaf: mean(leaf), most, boughs: boughs.size };
});
const why = (bad: typeof loose): string => bad.map((l) => l.id).join(',');
const stiff = loose.filter((l) => l.foot > 0.2);
check('every plant that bends stands on a stiff foot', stiff.length === 0, why(stiff));
const limp = loose.filter((l) => l.most < 0.4 || l.boughs < 2 || l.tips < l.foot * 2 || l.leaf < l.foot * 2);
check('  ... and its boughs, tips and leaves hang looser, several boughs each in its own time', limp.length === 0, why(limp));

// A blow makes the whole tree shudder away from it and settle; a stone does not
const rocks = new PropRocks();
const state = { entities: new Map([[1, { pos: { x: 9, y: 10.5 } }]]) } as unknown as SimState;
const blow = (id: string, x: number): void => rocks.onEvent({ type: 'strike', source: 1, x, y: 10.5, z: 1, tile: TILES[Object.values(TILES).find((t) => t.id === id)?.code ?? 0]?.code ?? 0, material: 'wood', weapon: 'cut', power: 1, recoil: false }, state, 5);
blow('oak', 9.95);
blow('boulder', 11.95);
const first = rocks.plant(10.5, 10.5, 5.1)?.x ?? 0;
check('a blow throws the tree it lands on away from whoever swung, and it comes to rest', first > 0.001 && rocks.plant(10.5, 10.5, 60) === null && rocks.plant(12.5, 10.5, 5.1) === null, `${first}`);

// What shoves plants aside: whoever walks among them low down, a gust where it blows, nobody flying over
const out = new Float32Array(48 * 8);
const gusts: Gusts = { data: new Float32Array(8), count: 0 };
const flat = { ground: () => 2 } as unknown as ReadonlyTiles;
const near = (z: number, x = 10): NearBody => ({ id: 1, x, y: 10, z, vx: 0, vy: 0, radius: 0.35 });
const walks = shovesOf(gusts, [near(2)], flat, 0, 0, out);
check('someone wading through pushes what is low aside, and what is high less', walks === 1 && (out[3] as number) > (out[4] as number) && (out[7] as number) > 0, out.slice(0, 8).join(' '));
check('  ... someone flying over, or far off, pushes nothing', shovesOf(gusts, [near(2, 90)], flat, 0, 0, out) === 0 && (shovesOf(gusts, [near(12)], flat, 0, 0, out) === 0 || out[3] === 0));
if (failures()) throw new Error(`${failures()} sway check(s) failed`);
console.log('all sway checks passed');
