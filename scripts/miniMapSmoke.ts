// The map's miniature, headless: it opens and closes over its data's times, rises to knee height, stays where it was opened, and marks places and friends.
import { CONTENT } from '../src/content';
import { MiniMap, miniBase, miniEase, miniFront } from '../src/render/miniMap';
import type { Location } from '../src/types';
import { check, failures, world } from './smokeKit';

const d = CONTENT.miniMap;
const { sim, me } = world();
const x = me.pos.x;
const y = me.pos.y;
const mini = new MiniMap();
let px = x;
const play = (seconds: number): ReturnType<MiniMap['step']> => {
  let f: ReturnType<MiniMap['step']> = null;
  for (let t = 0; t < seconds; t += 1 / 60) f = mini.step(1 / 60, sim.state, me, px, y, me.z, me.z);
  return f;
};

check('closed, the miniature draws nothing', mini.step(1 / 60, sim.state, me, x, y, me.z, me.z) === null);
check('the opening eases in and settles at 1', miniEase(0) === 0 && miniEase(1) === 1 && miniEase(0.5) > 0.5);
mini.open = true;
const half = play(d.open.seconds / 2);
check('halfway open, the land has only grown part of the way out', !!half && half.front > 0 && half.front < d.radius + d.open.band, half ? `${half.front.toFixed(2)} m` : 'none');
const full = play(d.open.seconds);
check('fully open, all the land stands', !!full && full.shown === 1 && full.front === miniFront(1, d));
check('fully open, the base sits at knee height', !!full && Math.abs(full.base - (me.z + d.height)) < 1e-6, full ? `${(full.base - me.z).toFixed(2)} m over your feet` : '');
check('while opening, the base starts at your feet', Math.abs(miniBase(me.z, 0, d) - (me.z + d.height * (1 - d.open.lift))) < 1e-6);
{
  // A crowd of made-up places round you, some found, a few past the rim, and a friend far off.
  const base = sim.state.locations[0];
  const kind = (base?.kind ?? 'village') as Location['kind'];
  const made: Location[] = Array.from({ length: d.marks.places + 12 }, (_, i) => {
    const k = i < d.marks.places + 6 ? 40 + i * 30 : d.reach + 200 + i;
    return { id: 9000 + i, kind, name: `Place ${i}`, pos: { x: x + k * Math.cos(i), y: y + k * Math.sin(i) }, radius: 20, discovered: i % 2 === 0, populated: false };
  });
  sim.enqueue({ type: 'join', playerId: 'friend', name: 'Friend' });
  sim.step();
  const fid = sim.state.players['friend'];
  const friend = fid !== undefined ? sim.state.entities.get(fid) : undefined;
  if (friend) {
    friend.pos.x = x + d.reach * 3;
    friend.pos.y = y;
  }
  const crowd = { ...sim.state, locations: made };
  const f = mini.step(1 / 60, crowd, me, x, y, me.z, me.z);
  const places = f ? f.marks.filter((m) => m.kind !== 2) : [];
  const pal = f?.marks.find((m) => m.kind === 2);
  check('the nearest places in reach are marked, up to the limit', places.length === d.marks.places && places.every((m) => Math.hypot(m.x - x, m.y - y) <= d.reach), `${places.length} marked`);
  check('only found places get names, no more than the limit', places.filter((m) => m.name).length === Math.min(d.marks.names, Math.ceil(d.marks.places / 2)) && places.every((m) => !m.name || m.kind === 0));
  check('a friend past the rim stands on the rim, toward them', !!pal && Math.abs(Math.hypot(pal.x - x, pal.y - y) - d.reach * 0.96) < 1e-6 && pal.x > x && pal.name === 'Friend', pal ? `${Math.hypot(pal.x - x, pal.y - y).toFixed(0)} m out` : 'no friend mark');
}
{
  // It stays where it was opened while you walk round it, and folds away once you walk off.
  const at = mini.step(1 / 60, sim.state, me, x + 2, y - 1.5, me.z + 0.3, me.z + 0.3);
  check('walking round it, it stays where it was opened', !!at && at.x === x && at.y === y && !!full && at.base === full.base);
  const gone = mini.step(1 / 60, sim.state, me, x + d.leave + 1, y, me.z, me.z);
  check('walking off, it folds away and says so', mini.folded && !mini.open && !!gone && gone.shown < 1);
  mini.folded = false;
  for (let t = 0; t < d.close.seconds + 0.1; t += 1 / 60) mini.step(1 / 60, sim.state, me, x, y, me.z, me.z);
  mini.open = true;
  const fresh = mini.step(1 / 60, sim.state, me, x + 30, y, me.z, me.z);
  check('opened again elsewhere, it stands at the new spot', !!fresh && fresh.x === x + 30 && !mini.folded);
  px = x + 30;
  play(d.open.seconds + 0.1);
}
{
  // The real sky hangs over it: clouds from the world's own layers (storm cores rain), under a standing eye; none under rock.
  const drawn = CONTENT.sky.layers.filter((l) => l.height >= d.sky.from && l.height <= d.sky.to);
  check('the sky over it shows real cloud layers, rain clouds among them', drawn.length >= 2 && drawn.some((l) => l.rain), drawn.map((l) => l.name).join(','));
  check('its clouds hang under a standing eye (1.5 m)', d.height + d.up + d.sky.gap + d.sky.depth < 1.5);
  const open = mini.step(1 / 60, sim.state, me, px, y, me.z, me.z)?.sky;
  const was = sim.state.realm;
  const under = Object.keys(CONTENT.realms).find((k) => !CONTENT.realms[k]?.sky);
  if (under) sim.state.realm = under;
  const below = mini.step(1 / 60, sim.state, me, px, y, me.z, me.z);
  sim.state.realm = was;
  check('over the world it has a sky, under the land none', open === true && !!under && !!below && !below.sky);
  mini.open = true;
  play(d.open.seconds + 0.1);
}
mini.open = false;
const sinking = play(d.close.seconds / 2);
check('closing, it sinks back before it goes', !!sinking && sinking.shown < 1 && sinking.shown > 0);
check('closed again, nothing is drawn', play(d.close.seconds) === null);

console.log(failures() === 0 ? 'miniMapSmoke: all passed' : `miniMapSmoke: ${failures()} failed`);
if (failures() > 0) (globalThis as unknown as { process: { exit: (n: number) => void } }).process.exit(1);
