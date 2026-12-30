// What a spot is like for whatever grows or weathers there, pure of the seed: how old, how crowded, how hard, and which way the wind has always blown
import type { WildPlace } from '../../types';
import { CONTENT } from '../../content';
import { fbm } from './noise';
import type { Terrain } from './terrain';

const ramp = (a: number, b: number, v: number): number => Math.min(1, Math.max(0, (v - a) / (b - a)));

/** The spot (x, y), its ground `g` m high. Never read from live tiles: felling one tree must not change its neighbours, and everyone sees the same wood. */
export function wildPlaceAt(terrain: Terrain, x: number, y: number, g: number): WildPlace {
  const w = CONTENT.world.wild;
  const noise = (f: { salt: number; scale: number }): number => fbm(terrain.seed + f.salt, x / f.scale, y / f.scale, 2);
  const high = ramp(w.high[0], w.high[1], g);
  const dry = ramp(w.dry[0], w.dry[1], terrain.moisture(x, y));
  return {
    age: ramp(w.age.from, w.age.to, noise(w.age)),
    room: 1 - ramp(w.thick[0], w.thick[1], terrain.treeDensity(x, y, terrain.biomeAt(x, y, g))),
    hard: Math.max(high, dry),
    lee: noise(w.lee) * Math.PI * 4,
  };
}
