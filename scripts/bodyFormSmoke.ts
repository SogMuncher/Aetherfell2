// HOW BODIES STAND AND WEAR: no foot slides through a blow or a stride, nothing comes through a cape or a hem in any armour or build, hats sit on heads, each kind of weapon is swung its own way at its own pace, and a cape flies on as its bearer stops
import { CONTENT, showBlow, wieldOf } from '../src/content';
import { ArtSprites } from '../src/render/entities/artSprites';
import { artPaintBudget, assemble, poseSolids } from '../src/render/entities/assembler';
import { dressed } from '../src/render/entities/gearArt';
import type { ArtDef } from '../src/types';
import { footSlide, judgeForm, walkers } from './sense/bodyForm';
import { check, world } from './smokeKit';

const wrong = walkers().map((id) => [id, judgeForm(id)] as const).filter(([, v]) => v.bad.length);
check('no body slides its feet, sits down in a blow, or lets a limb through its cape or hem', wrong.length === 0, wrong.map(([id, v]) => `${id}: ${v.bad.join(', ')}`).join(' | '));
const iron = { torso: 'gear:cuirass:iron:common', legs: 'gear:greaves:iron:common', arms: 'gear:bracers:iron:common' };
// The widest and the narrowest of builds, at the ends of height and weight a traveller can be made with.
const builds = [...CONTENT.rules.frame.builds].filter((b) => b.form).sort((x, y) => (y.form!.belly ?? 1) + (y.form!.shoulders ?? 1) - (x.form!.belly ?? 1) - (x.form!.shoulders ?? 1));
for (const [b, stretch] of [[builds[0]!, [1.3, 0.8, 1.3]], [builds[1]!, [1.3, 1.2, 1.3]], [builds.at(-1)!, [0.8, 1.2, 0.8]]] as const) {
  const v = judgeForm('player', iron, 'gear:hammer:iron:common', stretch, b.form);
  check(`${b.name}, ${stretch.join(' x ')}, in iron with a hammer in both hands: the same`, v.bad.length === 0, `${v.bad.join('; ')} | ${v.numbers}`);
}
// The judge tells on a foot that is dragged: the same walk over ground going by half as fast again.
const plain = assemble('player', CONTENT.art.player as ArtDef, 0);
check('a dragged foot is told on', footSlide(plain, 'walk', [0, 1, 2, 3, 4, 5, 6, 7], 0.24, true) > 0.05);

// Each weapon as it is made to be used, seen on the body: the way it goes, and how long it takes.
const def = CONTENT.things.player!;
const shown = (form: string): { dir: string; ticks: number; lands: number } => {
  const id = `gear:${form}:iron:common`;
  let [t, dir, lands] = [0, '', 0];
  for (let b = showBlow(CONTENT, def, id, 0); b; b = showBlow(CONTENT, def, id, ++t)) [dir, lands] = [(b.charge ?? b.swing)!.dir, b.swing?.strikeAt ?? 0];
  return { dir, ticks: t, lands };
};
const [sword, spear, hammer, dagger] = ['sword', 'spear', 'hammer', 'dagger'].map(shown) as [ReturnType<typeof shown>, ReturnType<typeof shown>, ReturnType<typeof shown>, ReturnType<typeof shown>];
check('a sword sweeps, a spear stabs, a hammer comes down overhead', sword.dir === 'right' && spear.dir === 'thrust' && hammer.dir === 'overhead');
check('a knife is quickest and a hammer slowest, cut and all', dagger.ticks < spear.ticks && spear.ticks < sword.ticks && sword.ticks < hammer.ticks && dagger.lands <= sword.lands && sword.lands < hammer.lands);
check('a thing never thought of falls in with its like', wieldOf(CONTENT, 'gear:halberd:iron:common').both !== undefined && wieldOf(CONTENT, null).best === 'right');
// Both hands are on the haft of what takes two.
const two = assemble('player', dressed('player', CONTENT.art.player as ArtDef, {}, 'gear:hammer:iron:common', null).def, 0);
const palm = two.solids.findIndex((s) => s.shape === 'ball' && s.size[0] < 0.05 && two.joints[two.joints[s.joint]!.parent]?.part.act === 'offFore');
const haft = two.solids.findIndex((s) => s.card);
const off = [4, 6, 8, 11].map((f) => {
  const set = poseSolids(two, 'overhead', f);
  const [h, c] = [set[palm]!, set[haft]!];
  const d = [0, 1, 2].map((k) => h.c[k]! - c.c[k]!);
  const along = [0, 1, 2].reduce((n, k) => n + d[k]! * c.a[k * 3 + 1]!, 0);
  return Math.hypot(...[0, 1, 2].map((k) => d[k]! - along * c.a[k * 3 + 1]!));
});
check('both hands stay on the haft of a war hammer', Math.max(...off) < 0.09, off.map((v) => v.toFixed(2)).join());

// Running, then stopped dead: the cape is seen to fly on and settle over the next moments.
artPaintBudget(1e9);
const { sim, me } = world();
const art = new ArtSprites();
me.player!.look = { shape: 0, tall: 1, wide: 1, colors: {}, features: ['cape'] };
me.actor!.onGround = true;
let time = 1;
const see = (v: number): unknown => ((me.vel.x = v), (me.vel.y = 0), (time += 1 / 20), art.pick(me, 'player', CONTENT.art.player as ArtDef, { dir: 6 }, time, { tiles: sim.tiles, wind: { x: 0, y: 0 } }).sprite);
for (let i = 0; i < 40; i++) see(5);
const after = Array.from({ length: 30 }, () => see(0));
check('a cape swings on after its bearer has stopped', new Set(after.slice(0, 14)).size > new Set(after.slice(16)).size || new Set(after).size > 4, `${new Set(after).size} pictures`);
