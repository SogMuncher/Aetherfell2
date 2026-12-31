// HOW BLOWS READ: from where the foe stands, each way of striking and guarding has an outline of its own on people, beasts gather before they spring, a body standing plants its feet to strike, and pictures fall between the world's steps
import { CONTENT, dirAngle } from '../src/content';
import { ArtSprites, moveFrame } from '../src/render/entities/artSprites';
import { MOVE_AT, artPaintBudget, assemble, poseSolids, solidBox } from '../src/render/entities/assembler';
import type { ArtDef, Entity } from '../src/types';
import { type BlowFilm, filmBlows, judgeBlows } from './sense/blowForm';
import { check, world } from './smokeKit';

const sword = filmBlows('raider', 'gear:sword:iron:common');
for (const f of [sword, filmBlows('wolf', undefined)]) {
  const v = judgeBlows(f);
  check(`a ${f.who}'s blows read from where its foe stands`, v.bad.length === 0, `${v.bad.join('; ')} | ${v.numbers}`);
}
// The same film spoiled: every way wound up like the chop, and every other picture dropped to the stance.
const chop = sword.blows.overhead ?? [];
const same: BlowFilm = { ...sword, blows: { overhead: chop, left: chop } };
check('blows all wound up alike are told on', judgeBlows(same).bad.some((b) => b.includes('look alike')));
const still: BlowFilm = { ...sword, blows: { overhead: chop.map((s) => ({ ...(chop[0] as (typeof chop)[number]), phase: s.phase })) } };
check('a blow that hardly shows is told on', judgeBlows(still).bad.length >= 2);

artPaintBudget(1e9);
const { sim, me } = world();
const a = me.actor!;
const art = new ArtSprites();
const id = CONTENT.things[me.def]?.sprite as string;
const see = (time: number, dir = 2) => art.pick(me, id, CONTENT.art[id] as ArtDef, { dir }, time, { tiles: sim.tiles, wind: { x: 0, y: 0 } }).sprite;
me.vel.x = me.vel.y = me.vz = 0;
a.onGround = true;
// A friend's raised guard shows on them, and on which side.
const open = see(1);
const guards = [null, 'left', 'right', 'thrust'].map((way) => {
  a.guard = way === null ? 'thrust' : way === 'thrust' ? 'overhead' : (way as 'left');
  return see(1);
});
a.guard = null;
check('a raised guard shows on a traveller, and which side it covers', new Set([open, ...guards]).size === 5);
// Closing in, the legs walk under the wind-up; as the blow goes, feet are set only if it stands: over moving ground they would slide.
const legs = (vx: number, act: object): Set<unknown> => {
  Object.assign(a, { charge: null, swing: null, ...act });
  const seen = new Set<unknown>();
  for (let k = 0; k < 20; k++) (me.vel.x = vx), seen.add(see(2 + k * 0.05));
  return seen;
};
const angle = dirAngle('left');
const charge = { dir: 'left', angle, t: 10, hold: 0, full: false };
const swing = { dir: 'left', angle, t: 8, strikeAt: 8, recover: 200, struck: true, power: 1 };
check('it walks on while winding up, plants its feet to strike standing, and its legs carry it on through a blow on the move', legs(1.4, { charge }).size > 2 && legs(0, { swing }).size > 0 && legs(0, { swing }).size === 1 && legs(1.4, { swing }).size > 2 && legs(5, { swing }).size > 2);
Object.assign(a, { charge: null, swing: null });
// Between two steps of the world a wind-up moves on.
const winding = { actor: { charge: { ...charge, t: 1 }, swing: null } } as unknown as Entity;
check('a wind-up moves on between two steps of the world', moveFrame(winding, undefined, 0, 0)?.[1] !== moveFrame(winding, undefined, 0, 0.9)?.[1]);
// Every blow of every body that has legs keeps a foot on the ground.
for (const who of ['raider', 'child', 'wolf', 'toad']) {
  const asm = assemble(who, CONTENT.art[who] as ArtDef, 0);
  const off = (['overhead', 'thrust', 'left', 'right'] as const).flatMap((m) => [MOVE_AT.wound, MOVE_AT.strike, MOVE_AT.follow].map((f) => solidBox(poseSolids(asm, m, f)).min[1])).filter((low) => Math.abs(low) > 0.03);
  check(`a ${who} striking neither hovers nor sinks`, off.length === 0);
}
