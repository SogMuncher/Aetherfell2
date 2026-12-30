// STILL TREES: a tree near you keeps its place and its shadow as you walk round it, melts from side to side with no jump, and far off is the plain card
import { CONTENT } from '../src/content';
import { tileCode, TILES } from '../src/content/tiles';
import type { ArtDef } from '../src/types';
import { TileBillboards, type TileBillboard } from '../src/render/raycaster/tileBillboards';
import { nextSide, STILL } from '../src/render/raycaster/stillness';
import { check, failures, world } from './smokeKit';

const { sim, me } = world();
const T = sim.tiles;
const X = Math.floor(me.pos.x) + 2;
const Y = Math.floor(me.pos.y);
for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) T.setKind(X + i, Y + j, tileCode('grass') as 0);
T.setKind(X, Y, tileCode('oak') as 0);
const flora = new TileBillboards();
flora.light.x = 0.8;
flora.light.y = 0.6;
/** The oak, as drawn for an eye `d` m off, `a` radians round it. */
const seen = (a: number, d: number): TileBillboard | null => {
  let got: TileBillboard | null = null;
  const ex = X + 0.5 - Math.cos(a) * d;
  const ey = Y + 0.5 - Math.sin(a) * d;
  flora.each(T, ex, ey, T.ground(X, Y) + 1.6, Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), null, (b) => {
    if (TILES[b.kind]?.name === 'oak' && Math.hypot(b.x - X - 0.5, b.y - Y - 0.5) < 1) got = b;
  });
  return got;
};
const turnBetween = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

const oak = seen(0, 7);
check('an oak is among the things that keep still', !!oak?.still && oak.still.deep === 1);
const sides = (CONTENT.art[TILES[tileCode('oak')]?.sprite ?? ''] as ArtDef | undefined)?.views ?? 8;
if (oak?.still) {
  // Once round first, so every side is painted (no stand-ins).
  for (let a = 0; a < Math.PI * 4; a += 0.05) seen(a, 7);
  const step = 0.01;
  const casts = new Set<unknown>();
  const at = seen(0, 7) ?? oak;
  let way = Math.atan2(oak.still.ry, oak.still.rx);
  let pic = at.sprite;
  let swung = 0;
  let turns = 0;
  let offSide = 0;
  for (let a = 0; a < Math.PI * 2; a += step) {
    const t = seen(a, 7);
    if (!t?.still) continue;
    const now = Math.atan2(t.still.ry, t.still.rx);
    if (t.sprite === pic) swung = Math.max(swung, turnBetween(now, way));
    else {
      turns++;
      offSide = Math.max(offSide, Math.abs(turnBetween(now, way) - (Math.PI * 2) / sides));
    }
    way = now;
    pic = t.sprite;
    casts.add(t.still.cast);
  }
  check('walking all the way round it, no picture of it ever swings', swung < 1e-6, `${swung.toFixed(6)} rad`);
  check('  ... it is seen from each of its sides, each standing at its own place', turns >= sides && offSide < 1e-6, `${turns} turns of ${sides}`);
  check('  ... and its shadow stays the one the sun sees', casts.size === 1 && !casts.has(null), `${casts.size} pictures`);
  const far = seen(0.3, STILL.far + 3);
  const eye = far?.still;
  check(`by ${STILL.far} m it is the plain card, square to the eye`, !!far && (!eye || eye.deep === 0));
}

// Passing from one side to the next: the two trade places at the half way line, and nothing jumps.
for (const d of [5, STILL.full + 2, STILL.near - 1]) {
  let jump = 0;
  let last: number[] | null = null;
  for (let turn = 2; turn <= 4; turn += 0.002) {
    const n = nextSide(turn, sides, d);
    const s = new Array<number>(sides).fill(0);
    s[Math.round(turn) % sides] = 1;
    s[n.side] = n.share;
    s[n.other] = n.otherShare;
    if (last) for (let i = 0; i < sides; i++) jump = Math.max(jump, Math.abs((s[i] ?? 0) - (last[i] ?? 0)));
    last = s;
  }
  check(`at ${d} m one side melts into the next with no jump`, jump < 0.02, `most ${jump.toFixed(3)} at a step`);
}
const fills = [2, 2.2, 2.5, 2.7, 3].map((t) => nextSide(t, sides, 5)).map((n) => n.share + n.otherShare);
check('close to, a crown is as full half way between two sides as square on', fills.every((f) => Math.abs(f - 1) < 0.02), fills.map((f) => f.toFixed(2)).join(' '));
if (failures()) throw new Error(`${failures()} still-tree check(s) failed`);
console.log('all still-tree checks passed');
