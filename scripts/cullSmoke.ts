// checks that culled sprites never pop: things out of view still cast, things at the end of their range dither out
import { artPaintBudget } from '../src/render/entities/assembler';
import { SPRITE_CULL, SpriteRenderer } from '../src/render/entities/spriteRenderer';
import { project, type Camera } from '../src/render/raycaster/camera';
import { tileCode } from '../src/content/tiles';
import { spawner, world } from './smokeKit';

let failed = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

// Culling never pops a shadow: a tree or creature behind the eye still casts (not drawn), one at the edge of its range dithers out.
{
  const { sim, me } = world();
  const { spawn } = spawner(sim);
  const x = Math.floor(me.pos.x);
  const y = Math.floor(me.pos.y);
  sim.tiles.setKind(x - 12, y, tileCode('oak') as 0);
  sim.tiles.setKind(x + 12, y, tileCode('oak') as 0);
  const behind = spawn('wolf', me.pos.x - 8, me.pos.y + 3, {});
  const away = spawn('wolf', me.pos.x - (SPRITE_CULL.shadowReach + 10), me.pos.y, {});
  const edge = spawn('wolf', me.pos.x + 150, me.pos.y, {});
  for (const w of [behind, away, edge]) if (w.ai) w.ai.think = 1e9;
  const cam = { x: me.pos.x, y: me.pos.y, z: me.z + 1.6, yaw: 0, pitch: 0 } as Camera;
  artPaintBudget(-1);
  const bb = new SpriteRenderer().collect(project(cam, 320, 200), sim.state, sim.tiles, me.id, () => 1, 0, new Map());
  const at = (px: number, py: number) => bb.find((b) => Math.abs(b.x - px) < 0.5 && Math.abs(b.y - py) < 0.5);
  const back = at(x - 12 + 0.5, y + 0.5);
  const front = at(x + 12 + 0.5, y + 0.5);
  const wolf = at(behind.pos.x, behind.pos.y);
  check('a tree behind the eye is not drawn but still casts its shadow', back?.fade === 0 && back.shade === 1 && front?.fade === 1, `behind ${back?.fade}/${back?.shade}, ahead ${front?.fade}`);
  check('a creature behind the eye still casts its shadow; one past the shadow reach is dropped', wolf?.fade === 0 && wolf.shade === 1 && !at(away.pos.x, away.pos.y));
  const far = at(edge.pos.x, edge.pos.y);
  check('a creature near the end of its range dithers out instead of stopping dead', far !== undefined && far.fade > 0 && far.fade < 1, `fade ${far?.fade.toFixed(2)}`);
  check('shadow-only billboards come after every drawn one (a full cap drops them first)', bb.every((b, i) => b.fade > 0 || bb.slice(i).every((c) => c.fade === 0)));
}

if (failed) throw new Error(`${failed} cull check(s) failed`);
console.log('all cull checks passed');
