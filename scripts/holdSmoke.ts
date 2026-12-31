// Checks what is held with F: it turns with the view, the hands are on its very edges, one hand does for a small thing; items are solid in hand and bag; what lies about sends up wisps
import { CONTENT, itemDef } from '../src/content';
import { shapeId } from '../src/content/shapes';
import { tileCode } from '../src/content/tiles';
import { emptyInput, shapeByte, type Entity, type InputSnapshot } from '../src/types';
import { HeldLoad } from '../src/render/handPlace';
import { itemSolid, solidPicture } from '../src/render/entities/itemSolid';
import { SpriteRenderer } from '../src/render/entities/spriteRenderer';
import { project } from '../src/render/raycaster/camera';
import { emitThings, type MoteSink } from '../src/render/vfx/thingEmitters';
import { arena, check, failures, nextSeq, spawner, world } from './smokeKit';

const turned = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

for (const raised of [false, true]) {
  const where = raised ? 'on a 3D floor' : 'on the ground';
  const { sim, me } = world();
  arena(sim, me);
  if (raised) {
    const z0 = Math.floor(me.z) + 3;
    const [cx, cy] = [Math.floor(me.pos.x), Math.floor(me.pos.y)];
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) sim.state.volume.set(cx + i, cy + j, z0, shapeByte(shapeId('cube'), 0), tileCode('stoneFloor'));
    me.z = me.prevZ = z0 + 1;
  }
  for (const [id, item, one] of [['crate', null, false], ['looseItem', 'log', false], ['looseItem', 'coin', true]] as const) {
    const name = item ?? id;
    let yaw = 0;
    const step = (n: number, o: Partial<InputSnapshot> = {}): void => {
      for (let i = 0; i < n; i++) {
        sim.enqueue({ type: 'input', playerId: 'local', input: { ...emptyInput(nextSeq(), yaw), ...(i ? {} : o) } });
        sim.step();
      }
    };
    step(12);
    const it: Entity = spawner(sim).spawn(id, me.pos.x + 1.2, me.pos.y, { z: me.z + 0.05, prevZ: me.z + 0.05, angle: 0.5, ...(item ? { item: { id: item, count: 1 } } : {}) });
    step(6);

    const motes = { near: 0, all: 0 };
    const none = (): void => {};
    const sink: MoteSink = { one: (_d, x, y, _z, _vx, _vy, vz) => { motes.all++; if (vz > 0.2 && Math.hypot(x - it.pos.x, y - it.pos.y) < 0.3) motes.near++; }, glint: none, spellTrail: none, spellGather: none, spellGlow: none };
    const wisps = (): number => {
      motes.near = 0;
      for (let i = 0; i < 120; i++) emitThings(sink, sim.state, me.pos.x, me.pos.y, 1 / 60);
      return motes.near;
    };
    const lying = wisps();

    step(1, { grab: true, pitch: -0.55 });
    step(20);
    const held = me.actor?.holding === it.id;
    check(`${where}: wisps rise from a ${name} ${item ? 'lying about, none once it is in the hands' : 'never: it is no small thing to look for'}`, held && (item ? lying > 8 && wisps() === 0 : lying === 0), `${lying}`);

    const before = turned(it.angle - me.angle);
    yaw = 1.5;
    step(8);
    const after = turned(it.angle - me.angle);
    const ahead = turned(Math.atan2(it.pos.y - me.pos.y, it.pos.x - me.pos.x) - me.angle);
    check(`${where}: a ${name} held turns with whoever holds it`, Math.abs(turned(me.angle - 1.5)) < 0.05 && Math.abs(turned(after - before)) < 0.05 && Math.abs(ahead) < 0.15, `${before.toFixed(2)} ${after.toFixed(2)} ${ahead.toFixed(2)}`);

    // Between two steps of the world the view alone turns on: the thing goes with it all the same.
    const sr = new SpriteRenderer();
    const load = new HeldLoad();
    const seen = (cam: number) => {
      const p = project({ x: me.pos.x, y: me.pos.y, z: me.z + 1.6, yaw: cam, pitch: 0 }, 320, 180);
      let b;
      for (let i = 0; i < 12; i++) {
        load.step(sim.state, me, p, () => 1, 1 / 15, sr.stillOf(it.id));
        b = sr.collect(p, sim.state, sim.tiles, me.id, () => 1, 1 + i / 15, new Map(), null, load.at).find((q) => load.at && Math.hypot(q.x - load.at.x, q.y - load.at.y) < 0.05);
      }
      const { at, view } = load;
      if (!at || !view) return null;
      const side = (q: { x: number; y: number }): number => (q.x - p.cam.x) * p.RX + (q.y - p.cam.y) * p.RY;
      return { b: !!b, yaw: turned(at.yaw - cam), mid: side(at), l: side(view.left), r: side(view.right), one: view.one, item: view.item, near: (at.x - p.cam.x) * p.FX + (at.y - p.cam.y) * p.FY };
    };
    const [u, v] = [seen(1.5), seen(1.9)];
    check(`${where}: and in your own view with every frame, not a step behind (${name})`, !!u && !!v && u.b === !one && v.b === !one && Math.abs(turned(u.yaw - v.yaw)) < 0.01 && Math.abs(u.mid - v.mid) < 0.02 && Math.abs(u.near - v.near) < 0.02, JSON.stringify([u, v]));
    sim.state.entities.delete(it.id);
    if (me.actor) me.actor.holding = null;
    if (!v) continue;
    const wide = v.r - v.l;
    if (one) check(`${where}: a ${name} lies in the left hand alone, drawn with it`, v.one && v.item === item && v.mid < -0.05, v.mid.toFixed(2));
    else check(`${where}: both hands are on the sides of a ${name}, as far apart as it is wide`, !v.one && Math.abs((v.l + v.r) / 2 - v.mid) < wide * 0.2 && wide > (item ? 0.6 : 0.5), `${wide.toFixed(2)} m`);
  }
}

{
  const flat: string[] = [];
  for (const id of Object.keys(CONTENT.items)) {
    const s = itemSolid(id, itemDef(CONTENT, id));
    if (!s || s.n < 12) flat.push(id);
  }
  check('Every item has a solid shape for the hand and the bag', flat.length === 0, flat.slice(0, 8).join(' '));
  const pics = [0, 0.8, 1.6].map((t) => solidPicture('bread', 40, t, -0.5));
  const filled = pics.map((q) => q.reduce((n, c) => n + (c >>> 24 ? 1 : 0), 0));
  const differ = pics[0]!.reduce((n, c, i) => n + (c !== pics[1]![i] ? 1 : 0), 0);
  check('A thing in the bag shows another side of itself as it turns', filled.every((n) => n > 150) && differ > 100, `${filled.join(' ')}; ${differ} pixels differ`);
}

if (failures()) throw new Error(`${failures()} hold check(s) failed`);
console.log('all hold checks passed');
