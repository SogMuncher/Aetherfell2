/**
 * Live ground cells for the GPU terrain's finest levels: the tile code (so a tile that burns out, floods or gets built on changes look at once)
 * and every matter state per cell (gpuStates layout). Refreshed every few frames; uploads only when something changed.
 */
import { CHUNK_SIZE } from '../../types';
import type { Chunk, ReadonlyTiles } from '../../types';
import { SHOWN_STATES } from '../../types';
import { MATTER_STATES } from '../../content/matterStates';
import { clearStates, packStates, STATE_LAYERS } from './gpuStates';

export interface StateLevel {
  ox: number;
  oy: number;
  cs: number;
  st: Uint8Array;
  stTex: WebGLTexture;
  stDirty: boolean;
  code: Uint8Array;
  codeTex: WebGLTexture;
  /** The chunks (and their versions) the last refresh read, so an unchanged ground is not read again. */
  seen?: { ox: number; oy: number; chunks: (Chunk | undefined)[]; vers: number[]; roofs: number; white: boolean };
}

/** True when the chunks under the level are the same ones, unchanged, as at the last refresh (and notes them). */
function unchanged(tiles: ReadonlyTiles, l: StateLevel, V: number, white: boolean, roofs: boolean): boolean {
  const c0x = Math.floor(Math.floor(l.ox) / CHUNK_SIZE);
  const c0y = Math.floor(Math.floor(l.oy) / CHUNK_SIZE);
  const c1x = Math.floor(Math.floor(l.ox + (V - 1) * l.cs) / CHUNK_SIZE);
  const c1y = Math.floor(Math.floor(l.oy + (V - 1) * l.cs) / CHUNK_SIZE);
  const seen = l.seen ?? (l.seen = { ox: NaN, oy: NaN, chunks: [], vers: [], roofs: -1, white: false });
  let same = seen.ox === l.ox && seen.oy === l.oy && seen.white === white;
  if (white && roofs && seen.roofs !== tiles.roofs()) same = false;
  if (!same) (seen.white = white), (seen.roofs = tiles.roofs());
  seen.ox = l.ox;
  seen.oy = l.oy;
  let k = 0;
  for (let cy = c0y; cy <= c1y; cy++) {
    for (let cx = c0x; cx <= c1x; cx++, k++) {
      const ch = tiles.peekChunk(cx, cy);
      const v = ch ? ch.version : -1;
      if (seen.chunks[k] !== ch || seen.vers[k] !== v) {
        same = false;
        seen.chunks[k] = ch;
        seen.vers[k] = v;
      }
    }
  }
  if (seen.chunks.length !== k) {
    seen.chunks.length = k;
    seen.vers.length = k;
    same = false;
  }
  return same;
}

const BARED = SHOWN_STATES.findIndex((s) => MATTER_STATES[s].bares);

/** Reads the loaded chunks under a level's cells and uploads them (nothing is sent while the ground is clean and stays clean). Says whether a tile kind
 * changed. While the season's snow may lie (`white`), ground under a roof reads as cleared of it; new roofs are looked for when `roofs`. */
export function refreshGroundState(gl: WebGL2RenderingContext, tiles: ReadonlyTiles, l: StateLevel, V: number, white: boolean, roofs: boolean): boolean {
  if (unchanged(tiles, l, V, white, roofs)) return false;
  let any = false;
  let codeChanged = false;
  for (let j = 0; j < V; j++) {
    for (let i = 0; i < V; i++) {
      const x = Math.floor(l.ox + i * l.cs);
      const y = Math.floor(l.oy + j * l.cs);
      const ch = tiles.peekChunk(Math.floor(x / CHUNK_SIZE), Math.floor(y / CHUNK_SIZE));
      const t = j * V + i;
      if (!ch) {
        clearStates(l.st, t, V * V);
        continue;
      }
      const q = (y - ch.cy * CHUNK_SIZE) * CHUNK_SIZE + (x - ch.cx * CHUNK_SIZE);
      const kind = ch.kind[q] ?? 255;
      if (l.code[j * V + i] !== kind) {
        l.code[j * V + i] = kind;
        codeChanged = true;
      }
      if (packStates(ch, q, l.st, t, V * V)) any = true;
      if (white && tiles.sheltered(x + 0.5, y + 0.5)) (l.st[((BARED >> 2) * V * V + t) * 4 + (BARED & 3)] = 255), (any = true);
    }
  }
  if (codeChanged) {
    gl.bindTexture(gl.TEXTURE_2D, l.codeTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, V, V, gl.RED_INTEGER, gl.UNSIGNED_BYTE, l.code);
  }
  if (!any && !l.stDirty) return codeChanged;
  l.stDirty = any;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, l.stTex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, V, V, STATE_LAYERS, gl.RGBA, gl.UNSIGNED_BYTE, l.st);
  return codeChanged;
}
