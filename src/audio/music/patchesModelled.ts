// Plucked, hammered and struck voices played from physically modelled notes (models.ts): strings, bars, bells and skins.
import { type ModelId, playModel } from './models';
import type { Patch } from './synth';

/** Harder playing is brighter as well as louder, as on any real string or bar. */
const touch = (vel: number, bright: number | undefined): number => vel * 0.55 + (bright ?? 0.5) * 0.45;

const modelled = (id: ModelId, peak: number): Patch => (s, out, n) =>
  playModel(s, out, id, n.t, n.freq, n.dur, n.vel * peak, touch(n.vel, n.bright));

export const harp = modelled('harp', 0.2);
export const lute = modelled('lute', 0.15);
export const lyre = modelled('lyre', 0.14);
export const dulcimer = modelled('dulcimer', 0.1);
export const pluckBass = modelled('pluckBass', 0.3);
export const pizzicato = modelled('pizzicato', 0.17);
export const psaltery = modelled('psaltery', 0.1);
export const theorbo = modelled('theorbo', 0.2);
export const cimbalom = modelled('cimbalom', 0.1);
export const marimba = modelled('marimba', 0.22);
export const celesta = modelled('celesta', 0.12);
export const musicBox = modelled('musicBox', 0.1);
export const bell = modelled('bell', 0.13);
export const handbell = modelled('handbell', 0.12);
export const tubularBell = modelled('tubularBell', 0.13);

// Skins are played at middle C unless a layer names a pitch; these scale that to each drum's own size.
const C4 = 261.63;

/** Bodhran: a frame drum's deep, damped thud, tighter on soft strokes. */
export const bodhran: Patch = (s, out, n) =>
  playModel(s, out, 'bodhran', n.t, (n.freq / C4) * (n.vel > 0.7 ? 92 : 118), 0.12, n.vel * 0.35, touch(n.vel, n.bright));

/** Darbuka: strong beats are the low open doum, the rest the sharp rim tek. */
export const darbuka: Patch = (s, out, n) =>
  n.vel > 0.7
    ? playModel(s, out, 'darbuka', n.t, (n.freq / C4) * 140, 0.3, n.vel * 0.3, touch(n.vel, n.bright))
    : playModel(s, out, 'darbuka', n.t, (n.freq / C4) * 520, 0.08, n.vel * 0.22, 0.9);

/** Oud: fretless, so now and then a note slides in from below. */
export const oud: Patch = (s, out, n) =>
  playModel(s, out, 'oud', n.t, n.freq, n.dur, n.vel * 0.17, touch(n.vel, n.bright), Math.random() < 0.3 ? 1 : 0);
