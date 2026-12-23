// FOLEY: nothing a traveller sees done is silent: spells at work, things thrown past, plants picked, guards, saddles, beds, doors, pots on the boil, on the ground and up on a floor.
import { check, failures, world } from './siteKit';
import { audio, engine, hear } from './soundKit';
import { CONTENT, handTaken, spellFor } from '../src/content';
import { TILES } from '../src/content/tiles';
import { AirSounds } from '../src/audio/airSounds';
import { bodySounds } from '../src/audio/bodySounds';
import { door } from '../src/audio/doorSounds';
import { MagicSounds } from '../src/audio/magicSounds';
import { PoseSounds } from '../src/audio/poseSounds';
import { ThingSounds } from '../src/audio/thingSounds';
import { STANDING_SOUNDS } from '../src/audio/standingSounds';
import { worldSounds } from '../src/audio/worldSounds';
import type { AudioEngine } from '../src/audio/engine';
import type { Entity, SimContext, SimEvent, TileInfo } from '../src/types';

const { sim, me } = world(4242);
const ctx = (sim as unknown as { ctx: SimContext }).ctx;
audio.tiles = sim.tiles;
audio.listener = { x: me.pos.x, y: me.pos.y, angle: me.angle, z: me.z };
for (const o of [...sim.state.entities.values()]) if (o !== me) sim.state.entities.delete(o.id);
const put = (def: string, up = 0, o: Partial<Entity> = {}): Entity => ctx.spawn(def, me.pos.x + 2, me.pos.y, { z: me.z + up, prevZ: me.z + up, ...o });
const FOR = 2;
/** Everything heard over a couple of seconds of these listening. */
const over = (part: { update(a: typeof audio, s: typeof sim.state, me: Entity, dt: number): void }): number => hear(() => {
  for (let t = 0; t < FOR * 30; t++) {
    engine.now += 1 / 30;
    part.update(audio, sim.state, me, 1 / 30);
  }
}).length;
const at = { x: me.pos.x + 2, y: me.pos.y, z: me.z + 1 };
const hears = (ev: SimEvent): ReturnType<typeof hear> => hear(() => bodySounds(audio, ev, sim.state, me.id) || worldSounds(audio, ev, sim.state, me.id));

const form = Object.entries(CONTENT.runes).find(([, r]) => r.form)?.[0] ?? '';
const spells = Object.entries(CONTENT.runes).filter(([, r]) => r.essence).map(([id]) => `${id}+${form}`).filter((id) => spellFor(CONTENT, id));
for (const mode of ['fly', 'zone', 'rest', 'sprite'] as const) {
  const mute = spells.filter((spell) => {
    const b = put('bolt', 1, { projectile: { owner: me.id, spell, life: 99, mode } });
    const n = over(new MagicSounds());
    sim.state.entities.delete(b.id);
    return n === 0;
  });
  check(`every spell is heard while it is at work (${mode})`, spells.length > 4 && mute.length === 0, mute.join(' '));
}
check('nothing at work is silence', over(new MagicSounds()) === 0);

const crate = put('crate', 1);
check('a crate at rest is silent', over(new AirSounds()) === 0);
crate.vel = { x: 14, y: 0 };
check('thrown past, it is heard to go by', over(new AirSounds()) > 0);
sim.state.entities.delete(crate.id);

const poses = new PoseSounds();
const folk = put('villager');
over(poses);
const turns = (what: string, fn: () => void): void => {
  fn();
  check(`${what} is heard once, then still`, over(poses) > 0 && over(poses) === 0);
};
const act = folk.actor;
if (act) {
  turns('a guard brought up', () => { act.guard = 'left'; });
  turns('someone crouching', () => { act.crouch = true; });
  turns('someone lying down', () => { if (folk.ai) folk.ai.asleep = { bed: null, since: 0, hour: 0 }; });
  turns('a load taken up', () => { act.holding = put('barrel').id; });
}
sim.state.entities.delete(folk.id);

const kindOf = (is: (t: TileInfo) => boolean): number => Number(Object.entries(TILES).find(([, t]) => is(t))?.[0] ?? -1);
const plant = kindOf((t) => handTaken(t));
const tree = kindOf((t) => t.material === 'wood' && t.solid && t.durability !== undefined);
const loudest = (ev: SimEvent): number => Math.max(0, ...hears(ev).map((s) => s.level));
const picked: SimEvent = { type: 'tileBroken', ...at, tile: plant, by: me.id };
check('a plant picked is a small sound, not a crash', plant >= 0 && loudest(picked) > 0 && loudest(picked) < loudest({ type: 'tileBroken', ...at, tile: tree, by: me.id }) * 0.7);
check('a bucket flung splashes', hears({ type: 'poured', ...at }).length > 8);
check('hunger is the belly\'s to tell, not a spell\'s', hears({ type: 'statusOn', entity: me.id, status: 'hungry' }).length === 0);
check('a wound opening is heard', hears({ type: 'statusOn', entity: me.id, status: 'bleeding' }).length > 0);
for (const how of ['turn', 'lift', 'part'] as const) check(`a door that goes by '${how}' sounds`, hear(() => door(audio, engine as unknown as AudioEngine, 0, { type: 'doorToggled', x: at.x, y: at.y, open: false, how, secs: 1 })).length > 4);

const named = Object.entries(CONTENT.things).filter(([, d]) => d.sounds);
check('every standing sound named by a thing exists, and none is unused', named.every(([, d]) => !!STANDING_SOUNDS[d.sounds ?? '']) && Object.keys(STANDING_SOUNDS).every((k) => named.some(([, d]) => d.sounds === k)));
for (const up of [0, 6]) {
  const pot = put('cauldron', up);
  audio.listener.z = me.z = me.prevZ = pot.z;
  check(`a cauldron bubbles ${up ? 'on an upper floor' : 'on the ground'}`, over(new ThingSounds()) > 3);
  sim.state.entities.delete(pot.id);
}
const quiet = Object.entries(CONTENT.postures).filter(([, p]) => p.stance && p.beat && !p.beat.sound && !p.beat.voice && p.stance !== 'eat');
check('every deed with a beat has its sound', quiet.length === 0, quiet.map(([k]) => k).join(' '));
if (failures() > 0) throw new Error(`${failures()} failed`);
