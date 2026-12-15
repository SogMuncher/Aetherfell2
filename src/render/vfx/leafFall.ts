// Leaves off trees and bushes into the one particle system: a shower from the crown when one is struck, and a slow fall in the wind
import type { ReadonlyTiles, SimEvent, Vec2 } from '../../types';
import { CONTENT } from '../../content';
import { LEAVES as L } from '../../content/leaves';
import type { KindMote } from './particleKinds';

type Sink = { spawn(p: KindMote): void };

function leaf(out: Sink, colour: number, x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
  const l = 1 + (Math.random() * 2 - 1) * L.shade;
  out.spawn({
    kind: 'leaf', x, y, z, vx, vy, vz, life: L.life[0] + Math.random() * (L.life[1] - L.life[0]), size: L.size,
    r: ((colour >> 16) & 255) * l, g: ((colour >> 8) & 255) * l, b: (colour & 255) * l, glow: false,
  });
}

/** A point in the crown of the tree standing on tile (tx, ty). */
function inCrown(out: Sink, colour: number, tiles: ReadonlyTiles, tx: number, ty: number, h: number, push: number, from: { x: number; y: number }): void {
  const a = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random()) * h * L.wide;
  const x = tx + 0.5 + Math.cos(a) * r;
  const y = ty + 0.5 + Math.sin(a) * r;
  const z = tiles.ground(tx + 0.5, ty + 0.5) + h * (L.crown + Math.random() * (1 - L.crown));
  const dx = x - from.x;
  const dy = y - from.y;
  const d = Math.hypot(dx, dy) || 1;
  leaf(out, colour, x, y, z, (dx / d) * push * Math.random(), (dy / d) * push * Math.random(), -Math.random() * push * 0.5);
}

/** A blow on a leafy tile shakes leaves out of its crown, away from where it was struck. */
export function shakeLeaves(out: Sink, e: Extract<SimEvent, { type: 'strike' }>, tiles: ReadonlyTiles): void {
  const t = CONTENT.tiles[e.tile];
  if (t?.leaf === undefined || t.height <= 0) return;
  const tx = Math.floor(e.x);
  const ty = Math.floor(e.y);
  const n = Math.round(L.struck * (0.5 + e.power));
  for (let i = 0; i < n; i++) inCrown(out, t.leaf, tiles, tx, ty, t.height, 0.6 + e.power, e);
}

/** Now and then a leaf comes loose from a tree or bush near the eye, more in a strong wind. */
export function dropLeaves(out: Sink, tiles: ReadonlyTiles, wind: Vec2, camX: number, camY: number, dt: number): void {
  const looks = Math.floor(L.looks * dt + Math.random());
  const k = L.still + (L.windy - L.still) * Math.min(1, Math.hypot(wind.x, wind.y) / L.full);
  for (let i = 0; i < looks; i++) {
    const tx = Math.floor(camX + (Math.random() * 2 - 1) * L.reach);
    const ty = Math.floor(camY + (Math.random() * 2 - 1) * L.reach);
    const t = tiles.info(tx, ty);
    if (t.leaf === undefined || t.height <= 0 || Math.random() > k * (t.leafy ?? 1)) continue;
    inCrown(out, t.leaf, tiles, tx, ty, t.height, 0.2, { x: tx + 0.5, y: ty + 0.5 });
  }
}
