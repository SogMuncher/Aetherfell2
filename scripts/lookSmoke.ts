// Mouse and keys into looking, headless: up and down turn like sideways at any field of view, and bogus jumps are dropped.
import { LookFilter, lookUp, pitchScale } from '../src/input/look';
import { check } from './smokeKit';

{
  // Looking up and down: the camera's tilt for a pitch, as the GPU camera draws it (render/gpu/glUtil.ts camBasis).
  const tilt = (pitch: number, fov: number): number => Math.atan(pitch * pitchScale(fov));
  let worst = 0;
  for (const fov of [45, 60, 75, 90]) {
    for (let p = -0.98; p <= 0.98; p += 0.07) {
      const turned = tilt(lookUp(p, 0.002, fov), fov) - tilt(p, fov);
      if (tilt(p, fov) + 0.002 < Math.atan(pitchScale(fov))) worst = Math.max(worst, Math.abs(turned / 0.002 - 1));
    }
  }
  check('a step of the mouse up turns the view as far as a step sideways, at every field of view and height', worst < 1e-6, `${(worst * 100).toFixed(4)}% off`);
  check('looking stops at the top and bottom of its reach', Math.abs(lookUp(0.99, 1, 60) - 1) < 1e-9 && Math.abs(lookUp(-0.99, -1, 90) + 1) < 1e-9 && Math.abs(lookUp(0.3, 0, 75) - 0.3) < 1e-12);
  const f = new LookFilter(400);
  const moves = [[900, -300], [3, 1], [5, -2], [1200, 40], [8, 2], [120, 0], [260, 10], [380, 20], [520, 0], [610, 0]];
  const kept = moves.map(([x, y]) => f.accept(x!, y!));
  check('the leftover jump as the pointer is caught and a lone huge spike are dropped; a fast flick that builds up counts', kept.join() === 'false,true,true,false,true,true,true,true,true,true', kept.join());
}
{
  // A click quicker than a world step (pressed and let go between two snapshots) still swings, once.
  const on: Record<string, ((e: unknown) => void)[]> = {};
  const target = { addEventListener: (t: string, fn: (e: unknown) => void) => (on[t] ??= []).push(fn), requestPointerLock: () => undefined };
  const g = globalThis as Record<string, unknown>;
  g.window ??= target;
  g.document ??= { ...target, pointerLockElement: null };
  const { InputSystem } = await import('../src/input/input');
  const input = new InputSystem(target as unknown as HTMLElement);
  input.mouse.locked = true;
  const fire = (t: string, button: number): void => (on[t] ?? []).forEach((fn) => fn({ button }));
  fire('mousedown', 0);
  input.poll();
  fire('mouseup', 0);
  input.poll();
  const first = input.snapshot().attack;
  const second = input.snapshot().attack;
  fire('mousedown', 0);
  input.poll();
  const held = [input.snapshot().attack, input.snapshot().attack];
  check('a quick click between world steps still swings, once', first && !second, `${first}, ${second}`);
  check('holding the button still holds the swing', held[0] === true && held[1] === true);
  fire('mouseup', 0);
  fire('mousedown', 2);
  input.poll();
  fire('mouseup', 2);
  input.poll();
  check('a quick right click still raises the guard for a step', input.snapshot().block && !input.snapshot().block);
}
