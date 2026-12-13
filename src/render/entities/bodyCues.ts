// What a body is doing that its picture shows (swimming, gliding, climbing, in the air, casting, working), read from its own state so every player sees it on every body, and the body state (content/postures.ts) that plays it
import type { BodyCue, Entity, PostureDef, ReadonlyTiles } from '../../types';
import { CONTENT, swimming } from '../../content';
import type { Assembled } from './assembler';
import { airKey } from './posing';

/** The world round a body, as far as its picture cares. */
export interface CueWorld {
  tiles: ReadonlyTiles;
  wind: { x: number; y: number };
}

/** Seconds off the ground before a body shows it is in the air (a step down a stair is not a jump). */
const AIR_AFTER = 0.12;

const cues = new Set<BodyCue>();
/** Its cues now (the set is reused: read it at once). */
export function bodyCues(e: Entity, world: CueWorld | undefined, offGround: number): ReadonlySet<BodyCue> {
  cues.clear();
  const a = e.actor;
  if (Math.hypot(e.vel.x, e.vel.y) > 0.3) cues.add('moving');
  if (e.player?.gliding) cues.add('gliding');
  if (e.player?.climbing) cues.add('climbing');
  if (a?.sheet.channel) cues.add('casting');
  if (a?.working) cues.add('working');
  if (world && swimming(world.tiles, e.pos.x, e.pos.y, e.z)) cues.add('swimming');
  else if (a && !a.onGround && !a.aloft && offGround >= AIR_AFTER) cues.add('airborne');
  return cues;
}

const roleSets = new WeakMap<Assembled, Set<string>>();
let rows: [string, PostureDef][] | undefined;
/** The first body state this body can show (it carries every role the state turns) whose cues all hold: laid over (`over`) or not. */
export function postureFor(asm: Assembled, now: ReadonlySet<BodyCue>, over: boolean): string | undefined {
  let has = roleSets.get(asm);
  if (!has) roleSets.set(asm, (has = new Set(asm.joints.map((j) => j.part.act ?? ''))));
  rows ??= Object.entries(CONTENT.postures);
  for (const [id, p] of rows) {
    if (!!p.over !== over || !p.when.every((c) => now.has(c))) continue;
    if (Object.keys(p.roles).every((r) => has.has(r))) return id;
  }
  return undefined;
}

/** Where round its cycle a body state is (frame, wrapped), from what drives it: time, metres walked or climbed, or vertical speed. */
export function postureFrame(p: PostureDef, e: Entity, time: number, walked: number, climbed: number, seed: number): number {
  let f: number;
  if (p.drive === 'rise') f = Math.round(Math.min(1, Math.max(0, (p.pace - e.vz) / (2 * p.pace))) * (p.frames - 1));
  else f = Math.floor(((p.drive === 'ground' ? walked : p.drive === 'height' ? climbed : time) / p.pace + seed) * p.frames);
  return ((f % p.frames) + p.frames) % p.frames;
}

/** The air past a body facing `facing` (radians), as a picture key: the wind less its own motion; in water only its motion. */
export function airFor(e: Entity, world: CueWorld | undefined, now: ReadonlySet<BodyCue>, facing: number): number {
  if (!world) return 0;
  const still = now.has('swimming');
  const ax = (still ? 0 : world.wind.x) - e.vel.x;
  const ay = (still ? 0 : world.wind.y) - e.vel.y;
  const c = Math.cos(facing);
  const s = Math.sin(facing);
  return airKey(ax * c + ay * s, -ax * s + ay * c);
}
