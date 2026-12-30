// EYES IN THE DARK: what shines in a beast's eyes by torchlight sits on the eyes painted in its picture, in every pose and from every side, and goes with them each frame
import { CONTENT, isDark } from '../src/content';
import { ArtBank, artPaintBudget, artVariants, assemble, poseFrames } from '../src/render/entities/assembler';
import { eyesAt } from '../src/render/entities/eyeSpots';
import { codeRegion } from '../src/render/spriteInk';
import { emitThings, type MoteSink } from '../src/render/vfx/thingEmitters';
import type { ArtDef } from '../src/types';
import { check, spawner, world } from './smokeKit';

artPaintBudget(1e9);
const cam = { x: 0, y: 0, z: 1.6 };
const beasts = Object.entries(CONTENT.things).filter(([, d]) => d.eyes);
check('some beasts have eyes that shine', beasts.length >= 4);
for (const [id, d] of beasts) {
  const def = CONTENT.art[d.sprite ?? ''] as ArtDef;
  const reg = Object.keys(def.colors).indexOf('eye') + 1;
  let [facing, blind, off, away] = [0, 0, 0, 0];
  for (let v = 0; v < Math.min(3, artVariants(def)); v++) {
    const bank = new ArtBank(assemble(d.sprite ?? '', def, v), 1);
    for (const pose of ['idle', 'walk', 'crouch', 'thrust']) for (const dir of [1, 2, 3, 6]) for (let f = 0; f < poseFrames(def, pose); f += 3) {
      const s = bank.sprite(pose, f, dir);
      const at = { x: 6, y: 5, z: 0.3, sprite: s, scale: 1.2 };
      const eyes = eyesAt(at, reg, cam);
      if (dir === 6) {
        away += eyes.length;
        continue;
      }
      facing++;
      if (!eyes.length) blind++;
      // Back onto the picture, along the line it is seen by.
      const dist = Math.hypot(at.x, at.y);
      for (const [x, y, z] of eyes) {
        const t = (dist * dist) / (x * at.x + y * at.y);
        const across = (y * t * at.x - x * t * at.y) / dist;
        const up = cam.z + (z - cam.z) * t - at.z;
        const [px, py] = [(across / (s.worldW * 1.2) + 0.5) * s.w, s.h * (1 - (up / 1.2 + (s.foot ?? 0)) / s.worldH)];
        let near = 9;
        s.code?.forEach((c, i) => { if (c && codeRegion(c) === reg) near = Math.min(near, Math.hypot((i % s.w) + 0.5 - px, Math.floor(i / s.w) + 0.5 - py)); });
        if (near > 1) off++;
      }
    }
  }
  check(`a ${id}'s eyes shine where they are painted, and not from behind`, blind <= facing * 0.05 && off === 0 && away <= 3, `${facing} pictures, ${blind} without eyes, ${off} off them, ${away} seen from behind`);
}
// In the world: lit by a torch they shine at just those places, once a frame; by day, or with no flame about, not at all.
const { sim, me } = world();
const { spawn } = spawner(sim);
const wolf = spawn('wolf', me.pos.x + 5, me.pos.y, {});
wolf.angle = Math.PI;
const spots = [[1, 2, 3], [4, 5, 6]] as const;
const shines = (hour: number, torch: boolean): number => {
  sim.state.weather.time = hour / 24;
  me.actor!.weapon = torch ? 'torch' : null;
  let n = 0;
  const none = (): void => {};
  const sink: MoteSink = { one: none, spellTrail: none, spellGather: none, spellGlow: none, glint: (_d, x) => { if (spots.some((s) => s[0] === x)) n++; } };
  emitThings(sink, sim.state, me.pos.x, me.pos.y, 1 / 60, (e) => (e.id === wolf.id ? spots : []));
  return n;
};
check('they shine by torchlight at night, on both eyes, every frame', isDark(CONTENT, sim.state.realm, { ...sim.state.weather, time: 0 }) && shines(0, true) === 2);
check('  ... and not without a flame, nor by day', shines(0, false) === 0 && shines(12, true) === 0);
