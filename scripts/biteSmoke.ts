// SWING BITE: a swing keeps the edge in line with the hand (no wrist roll), a blow bites by what it met (blood, dust, sparks), and the trail drags its smear
import { CONTENT, thingDef } from '../src/content';
import { arcFor, lockBlade, lockTo, type BladeLock } from '../src/render/entities/viewArc';
import { arcAt } from '../src/render/entities/viewPose';
import { ViewBite } from '../src/render/entities/viewBite';
import { ViewSwingFx } from '../src/render/entities/viewSwingFx';
import type { Surface } from '../src/render/vfx/glow';
import { check, failures, spawner, world } from './smokeKit';

const vm = CONTENT.viewmodel;
const deg = (a: readonly number[], b: readonly number[]): number => {
  const d = (a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!) / (Math.hypot(a[0]!, a[1]!, a[2]!) * Math.hypot(b[0]!, b[1]!, b[2]!));
  return (Math.acos(Math.max(-1, Math.min(1, d))) * 180) / Math.PI;
};

// From the end of the wind-up to the end of every swing the blade keeps its angle to the forearm the hand holds: hand and blade turn as one.
let worst = 0;
for (let k = 0; k < 8; k++) {
  const arc = arcFor(vm, (k / 8) * Math.PI * 2);
  if (!arc) continue;
  const lock: BladeLock = { k: 0, n: [0, 1, 0], s: 1, sweep: 0, p: [0, 0, 0], roll: 0, d: [0, 0, 1], f: [0, 0, -1] };
  lockTo(vm, arc, lock, 1, 1e9, 1);
  const w = { x: 0, y: 0, z: 0, k: 0 };
  let at0 = -1;
  for (let s = 0; s <= 2.001; s += 0.1) {
    const p = arcAt(arc, s);
    lockBlade(vm, p, lock, w);
    const a = deg([p.dx, p.dy, p.dz], [w.x, w.y, w.z]);
    if (at0 < 0) at0 = a;
    worst = Math.max(worst, Math.abs(a - at0));
  }
}
check('through the whole swing the blade keeps its angle to the forearm (no wrist roll or bend)', worst < 4, `${worst.toFixed(1)} deg`);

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
