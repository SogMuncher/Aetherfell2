// SWING BITE: the follow-through keeps the edge in line with the hand (no wrist roll), a blow bites by what it met (blood, dust, sparks), and the trail drags its smear
import { CONTENT, thingDef } from '../src/content';
import { arcFor } from '../src/render/entities/viewArc';
import { arcAt, heldWay, swingOut } from '../src/render/entities/viewPose';
import { elbowOf } from '../src/render/entities/viewArm';
import { ViewBite } from '../src/render/entities/viewBite';
import { ViewSwingFx } from '../src/render/entities/viewSwingFx';
import type { Surface } from '../src/render/vfx/glow';
import { check, failures, spawner, world } from './smokeKit';

const vm = CONTENT.viewmodel;
const mo = vm.motion;
const deg = (a: readonly number[], b: readonly number[]): number => {
  const d = (a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!) / (Math.hypot(a[0]!, a[1]!, a[2]!) * Math.hypot(b[0]!, b[1]!, b[2]!));
  return (Math.acos(Math.max(-1, Math.min(1, d))) * 180) / Math.PI;
};

// Through the second half of every cut the blade keeps its angle to the forearm the hand holds: hand and blade turn as one.
let worst = 0;
for (let k = 0; k < 8; k++) {
  const arc = arcFor(vm, (k / 8) * Math.PI * 2);
  if (!arc) continue;
  const h = arcAt(arc, 1);
  const E = elbowOf(h, 1, vm.hands.arm);
  const l = Math.hypot(E.x - h.x, E.y - h.y, E.z - h.z) || 1;
  const fore = [(E.x - h.x) / l, (E.y - h.y) / l, (E.z - h.z) / l];
  const at0 = deg([h.dx, h.dy, h.dz], fore);
  const w = { x: 0, y: 0, z: 0, k: 0 };
  for (let f = 0.35; f <= 1.001; f += 0.13) {
    const p = swingOut(arc, f, mo.whip, mo.edge, mo.settle, mo.turn);
    heldWay(arc, f, mo.edge, mo.settle, mo.turn, fore, w);
    worst = Math.max(worst, Math.abs(deg([p.dx, p.dy, p.dz], [w.x, w.y, w.z]) - at0));
  }
}
check('after the hit the blade keeps its angle to the hand through the follow-through (no wrist roll)', worst < 4, `${worst.toFixed(1)} deg`);

// What a blow meets decides how it bites: blood off what bleeds, dust off soft things, sparks and a harder ring off stone.
const { sim, me } = world();
const { spawn } = spawner(sim);
const deer = spawn('deer', me.pos.x + 1, me.pos.y, {});
const st = sim.state;
const b = new ViewBite();
const flesh = b.onEvent({ type: 'hit', target: deer.id, source: me.id, damage: 10, blocked: false, parried: false, x: 0, y: 0, z: 0, dir: 'left', killed: false }, st, me.id);
check('a blow on something that bleeds drags blood', !!thingDef(CONTENT, deer.def).bleeds && !!flesh && flesh.smear > 0 && flesh.colour === vm.bite.flesh.colour && flesh.drops > 0);
const strike = (material: string) => b.onEvent({ type: 'strike', source: me.id, x: 0, y: 0, z: 0, tile: 0, material, weapon: 'cut', power: 1, recoil: false }, st, me.id);
const wood = strike('wood');
const stone = strike('stone');
check('a blow on wood drags its own dust', !!wood && wood.smear > 0 && wood.colour === CONTENT.materials.wood?.debris?.colour);
check('a blow on stone throws sparks, rings harder and bites in less', !!stone && !!wood && stone.sparks > 0 && stone.ring > wood.ring && stone.sink < wood.sink && stone.smear < wood.smear);
const caught = b.onEvent({ type: 'hit', target: deer.id, source: me.id, damage: 0, blocked: true, parried: false, x: 0, y: 0, z: 0, dir: 'left', killed: false }, st, me.id);
check('a blow caught on a guard rings off it, dragging nothing', !!caught && caught.smear === 0 && caught.sparks > 0);

// The trail laid down after a bloody blow is painted in blood, and fades back to the usual sweep.
b.onEvent({ type: 'hit', target: deer.id, source: me.id, damage: 10, blocked: false, parried: false, x: 0, y: 0, z: 0, dir: 'left', killed: false }, st, me.id);
const vp: Surface = { width: 160, height: 120, pixels: new Uint32Array(160 * 120), clear: true };
const fx = new ViewSwingFx();
fx.release(vm);
for (let i = 0; i < 8; i++) {
  b.step(0.016, false);
  fx.push({ x: 20 + i * 15, y: 60 }, { x: 20 + i * 15, y: 100 }, i * 0.016, vm, b.smear());
}
fx.under(vp, 1, { tint: undefined, brand: undefined, flame: null }, vm, b.colour());
let red = 0;
for (const px of vp.pixels) if (px >>> 24 > 0 && (px & 255) > ((px >> 8) & 255) * 1.6 && (px & 255) > 30) red++;
check('the trail after a bloody blow is smeared with blood', red > 20, `${red} red pixels`);
for (let i = 0; i < 60; i++) b.step(0.016, false);
check('the smear fades out after its time', b.smear() === 0);

if (failures()) throw new Error(`${failures()} swing bite check(s) failed`);
console.log("all swing bite checks passed");
