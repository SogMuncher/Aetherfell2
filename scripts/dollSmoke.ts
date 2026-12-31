// THE PAPERDOLL'S HOLOGRAM: it comes out of its owner's chest frame first, then the pane, the body part by part and the words in order, soon enough to use; shut, all of it goes home, and it can be turned round midway without a jump
import { CONTENT, thingDef } from '../src/content';
import { HOLO } from '../src/content/holoDoll';
import { project } from '../src/render/raycaster/camera';
import { ArtSprites } from '../src/render/entities/artSprites';
import { flight, HoloClock, moved } from '../src/render/ui/holoClock';
import { cutParts, HoloFigure } from '../src/render/ui/holoFigure';
import { chestAt } from '../src/render/ui/paperdoll';
import { dollLines } from '../src/render/ui/paperdollStats';
import { paneOf, rimSpot } from '../src/render/vfx/holoFrame';
import type { HoloBeat } from '../src/types';
import { check, failures, spawner, world } from './smokeKit';

const { sim, me } = world();
const DT = 1 / 60;
const PARTS = 8;
const N = CONTENT.runeOrder.length;

/** Runs the clock till it rests: when each kind first left, first and last landed, and last came home. */
function run(c: HoloClock, secs: number): Map<string, number[]> {
  const at = new Map<string, number[]>();
  for (let t = 0; t < secs; t += DT) {
    c.step(DT);
    for (const b of c.beats as HoloBeat[]) at.set(`${b.kind} ${b.what}`, [...(at.get(`${b.kind} ${b.what}`) ?? []), t]);
  }
  return at;
}
const first = (m: Map<string, number[]>, k: string): number => m.get(k)?.[0] ?? NaN;
const last = (m: Map<string, number[]>, k: string): number => m.get(k)?.at(-1) ?? NaN;

const c = new HoloClock(N);
c.body(PARTS);
const up = run(c, 2);
const whole = c.pieces.every((p) => p.u === 1);
check('everything comes to rest in its place', whole);
check('the frame stands before the pane fills, and the pane before the body', last(up, 'corner land') < first(up, 'pane land') && last(up, 'rail land') < first(up, 'pane land') && first(up, 'pane land') < first(up, 'part land'));
check('the body comes one part after another', new Set(up.get('part land')).size === PARTS);
const word = (i: number, n: number, back: boolean): number => { let u = back ? 1 : 0; let t = 0; while ((back ? u > 0 : u < 1) && t < 4) u = moved(u, 'text', i, n, back, (t += DT), DT); return t; };
check('the words come last, letter after letter, in order', word(0, 400, false) > last(up, 'part leave') && word(100, 400, false) < word(399, 400, false));
check('it can be used within 1.2 s and read whole within 1.8 s, but takes long enough to be seen', last(up, 'part land') < 1.2 && last(up, 'part land') > 0.6 && word(399, 400, false) < 1.8, `${last(up, 'part land').toFixed(2)} s, ${word(399, 400, false).toFixed(2)} s`);

c.turn(true);
const down = run(c, 2);
check('shut, every piece goes home, quicker than it came', c.home && last(down, 'corner home') < 0.9 && word(0, 400, true) < 0.6, `${last(down, 'corner home').toFixed(2)} s`);
check('  ... the body before the pane, the frame last', last(down, 'part home') < last(down, 'pane home') + 0.05 && last(down, 'pane home') < last(down, 'corner home'));

// The flight: slow out of the chest, fast in, a little past, and still at the end.
const [from, to, H] = [{ x: 0, y: 500 }, { x: -600, y: -200 }, 900];
const path = Array.from({ length: 101 }, (_, i) => flight(i / 100, from, to, HOLO.flight.bow.part, H));
const step = (i: number): number => Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.y - path[i - 1]!.y);
const hit = Math.round(HOLO.flight.arrive * 100);
check('a piece starts in the chest and ends in its place', Math.hypot(path[0]!.x - from.x, path[0]!.y - from.y) < 1 && Math.hypot(path[100]!.x - to.x, path[100]!.y - to.y) < 1);
check('  ... gathering speed, striking home fast, then running a little past', step(2) < step(hit - 20) * 0.3 && step(hit - 1) > step(hit - 20) * 0.5 && Math.max(...path.slice(hit).map((p) => Math.hypot(p.x - to.x, p.y - to.y))) > 4);
check('  ... as light on the way and itself once there', path[40]!.light === 1 && path[100]!.light === 0);

const mid = new HoloClock(N);
mid.body(PARTS);
run(mid, 0.6);
const was = mid.pieces.map((p) => p.u);
mid.turn(true);
mid.step(DT);
check('turned round midway, nothing jumps', mid.pieces.every((p, i) => Math.abs(p.u - (was[i] as number)) < 0.2));
run(mid, 1);
check('  ... and all of it still gets home', mid.home);

for (const [w, h] of [[1200, 900], [1600, 900], [2100, 900]] as const) {
  const p = paneOf(w, h);
  check(`in a view ${w} by ${h} it keeps to the top left half, clear of the middle`, p.x > -w / 2 && p.x + p.w < 0 && p.y > -h / 2 && p.y + p.h < h * 0.08 && p.w > h * 0.45);
}
const pane = paneOf(1600, 900);
const spots = CONTENT.runeOrder.map((_, i) => rimSpot(pane, i, N));
check('every rune has a place of its own on the rim', spots.every((a, i) => spots.every((b, j) => i === j || Math.hypot(a.x - b.x, a.y - b.y) > 20)));

const mate = spawner(sim).spawn('villager', me.pos.x + 3, me.pos.y, { z: me.z, prevZ: me.z });
const cam = { x: me.pos.x, y: me.pos.y, z: me.z + 1.6, yaw: 0, pitch: 0 } as Parameters<typeof project>[0];
const own = chestAt(me, true, project(cam, 1600, 900), 1600, 900);
check('your own comes from under your eyes', own.x === 0 && own.y > 450);
check('  ... and from your chest itself when you look down at it', chestAt(me, true, project({ ...cam, pitch: -1.2 }, 1600, 900), 1600, 900).y < 300);
const his = chestAt(mate, false, project(cam, 1600, 900), 1600, 900);
check("a follower's comes from the follower's body", Math.abs(his.x) < 80 && his.y > 0 && his.y < 300, JSON.stringify(his));

const art = new ArtSprites(3, false, 8);
const body = thingDef(CONTENT, me.def).sprite ?? '';
const def = CONTENT.art[body];
if (def) {
  const { sprite } = art.pick(me, body, def, { dir: 2 }, 0);
  const { of, ids } = cutParts(sprite);
  check('the body comes apart into limbs, left and right, head and trunk', ids.length >= 6 && ids.filter((q) => q.region === 'legs').length === 2 && ids.filter((q) => q.region === 'arms').length === 2);
  check('  ... and no pixel of it is left behind', sprite.px.every((v, i) => !v || (of[i] ?? 0) > 0));
  const turned = art.pick(me, body, def, { dir: 2.125 }, 0).sprite;
  check('it turns by less than the world shows', turned !== sprite && turned !== art.pick(me, body, def, { dir: 2.5 }, 0).sprite);
}
/** Dragged `px` a frame for a while, held still for `still` ms, let go: how far it went by hand, and in the second after. */
const flicked = (px: number, still: number): { held: number; after: number } => {
  const f = new HoloFigure();
  f.hand.grab(0);
  let held = 0;
  for (let i = 1; i <= 10; i++) held += f.hand.pull(px, i * 16);
  f.hand.letGo(160 + still);
  let after = 0;
  for (let i = 0; i < 60; i++) {
    const was = f.side;
    f.turn(DT, false);
    after += ((f.side - was + 12) % 8) - 4;
  }
  return { held, after };
};
const [left, right, stayed] = [flicked(-5, 4), flicked(5, 4), flicked(-5, 200)];
// Side 2 faces you and 4 faces your left, so counting up is clockwise seen from above.
check('dragged left it turns clockwise, right the other way', left.held > 0 && right.held < 0);
check('  ... let go in motion it goes on the same way, a good part of a turn', left.after > 2 && right.after < -2, `${left.after} ${right.after}`);
check('  ... held still first it stays', Math.abs(stayed.after) < 0.01, `${stayed.after}`);
const said = dollLines(mate);
check("a follower's panel says what yours does", ['name', 'hp', 'protection', 'stat', 'load', 'skills'].every((k) => said.some((l) => l.key === k) && dollLines(me).some((l) => l.key === k)));

if (failures()) throw new Error(`${failures()} hologram check(s) failed`);
console.log('all hologram checks passed');
