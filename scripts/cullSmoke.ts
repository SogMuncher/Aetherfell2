// checks that culled sprites never pop: what leaves the view dissolves with its shadow, then is gone; far things dither out
import { artPaintBudget } from '../src/render/entities/assembler';
import { SpriteRenderer } from '../src/render/entities/spriteRenderer';
import { CULL_FADE } from '../src/render/entities/cullFade';
import { project, type Camera } from '../src/render/raycaster/camera';
import { tileCode } from '../src/content/tiles';
import { spawner, world } from './smokeKit';

let failed = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

{
  const { sim, me } = world();
  const { spawn } = spawner(sim);
  const x = Math.floor(me.pos.x);
  const y = Math.floor(me.pos.y);
  sim.tiles.setKind(x + 12, y, tileCode('oak') as 0);
  sim.tiles.setKind(x + 12, y + 6, tileCode('oak') as 0);
  const wolf = spawn('wolf', me.pos.x + 8, me.pos.y - 3, {});
  const edge = spawn('wolf', me.pos.x + 150, me.pos.y, {});
  for (const w of [wolf, edge]) if (w.ai) w.ai.think = 1e9;
  const sr = new SpriteRenderer();
  const frame = (yaw: number, time: number) => {
    artPaintBudget(-1);
    const cam = { x: me.pos.x, y: me.pos.y, z: me.z + 1.6, yaw, pitch: 0 } as Camera;
    return sr.collect(project(cam, 320, 200), sim.state, sim.tiles, me.id, () => 1, time, new Map());
  };
  const at = (bb: ReturnType<typeof frame>, px: number, py: number) => bb.find((b) => Math.abs(b.x - px) < 0.5 && Math.abs(b.y - py) < 0.5);
  const tree = { x: x + 12.5, y: y + 0.5 };
  const seen = frame(0, 1);
  check('a tree and a wolf ahead are drawn whole', at(seen, tree.x, tree.y)?.fade === 1 && at(seen, wolf.pos.x, wolf.pos.y)?.shade === 1);
  const far = at(seen, edge.pos.x, edge.pos.y);
  check('a creature near the end of its range dithers out instead of stopping dead', far !== undefined && far.fade > 0 && far.fade < 1, `fade ${far?.fade.toFixed(2)}`);
  sim.tiles.setWet(x + 13, y, 1);
  const wet = frame(0, 1.005);
  check('a tile changing nearby (rain) leaves no fading copies of the trees still in view', wet.filter((b) => Math.abs(b.x - tree.x) < 0.5 && Math.abs(b.y - tree.y) < 0.5).length === 1);
  // Turned round: what was ahead is culled and dissolves over the fade, picture and shadow together.
  frame(Math.PI, 1.01);
  sim.tiles.setKind(x + 12, y + 6, tileCode('grass') as 0);
  const mid = frame(Math.PI, 1.01 + CULL_FADE.time / 2);
  const t = at(mid, tree.x, tree.y);
  const w = at(mid, wolf.pos.x, wolf.pos.y);
  check('a tree just turned away from fades out with its shadow, not at once', t !== undefined && t.fade > 0.3 && t.fade < 0.7 && t.shade === t.fade, `fade ${t?.fade.toFixed(2)}, shade ${t?.shade.toFixed(2)}`);
  check('a creature just turned away from fades out with its shadow', w !== undefined && w.shade > 0.3 && w.shade < 0.7);
  check('a felled tree crumbles instead of fading out', !at(mid, x + 12.5, y + 6.5));
  const after = frame(Math.PI, 1.02 + CULL_FADE.time);
  check('once faded, nothing out of view is kept (culling costs nothing)', !at(after, tree.x, tree.y) && !at(after, wolf.pos.x, wolf.pos.y), `${after.length} billboards`);
  const back = frame(0, 2);
  check('turned back, it is drawn whole again', at(back, tree.x, tree.y)?.fade === 1 && back.filter((b) => Math.abs(b.x - tree.x) < 0.5 && Math.abs(b.y - tree.y) < 0.5).length === 1);
}

if (failed) throw new Error(`${failed} cull check(s) failed`);
console.log('all cull checks passed');
