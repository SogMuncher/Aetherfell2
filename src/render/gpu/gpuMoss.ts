// Glowing moss and fungus underground: drawn as light on the tiles that carry it (TileInfo.moss), pulsing in rings out from every footstep.
import { GLOW_MOSS } from '../../content/glowMoss';
import { TILES } from '../../content/tiles';
import type { SimEvent, SimState } from '../../types';
import { loc } from './glUtil';

const M = GLOW_MOSS;
const N = M.rings;
const f = (x: number): string => x.toFixed(3);
const v3 = (c: readonly number[]): string => `vec3(${c.map(f).join(', ')})`;

/** How much glowing moss a tile code carries (0..1), on its floor and its wall alike. */
export const tileMoss = (code: number): number => Math.min(1, Math.max(0, TILES[code]?.moss ?? 0));

/**
 * GLSL (after SURFACE_SHADER): `mossOn(mat, wall, p, dist, albedo)` darkens `albedo` under the clumps of tile `mat` at
 * world point p and returns the light they give; bind with `MossRings.bind`.
 */
export const MOSS_SHADER = `
uniform vec4 uMossRing[${N}]; uniform float uMossNow;
vec3 mossOn(int mat, bool wall, vec3 p, float dist, inout vec3 albedo){
  float amt = surfMossOf(mat); if (amt <= 0.0) return vec3(0.0);
  vec2 q = wall ? vec2(p.x + p.y, p.z) : p.xy;
  float c = surfNoise(q / ${f(M.clump)}, 11) * 0.7 + surfNoise(q * ${f(1.9 / M.clump)}, 12) * 0.3;
  float clump = smoothstep(1.0 - amt * 0.8, 1.06 - amt * 0.8, c * 0.85 + surfNoise(q / 0.35, 17) * 0.15); // ragged edges
  if (clump <= 0.0) return vec3(0.0);
  albedo = mix(albedo, ${v3(M.under)}, clump * ${f(M.cover)});
  float sharp = 1.0 - smoothstep(${f(M.speckFade[0])}, ${f(M.speckFade[1])}, dist);
  float speck = mix(0.6, 0.3 + 0.7 * surfRand(ivec3(ivec2(floor(q * 16.0)), 13)).x, sharp); // moss: many tiny points
  vec2 cell = floor(q / 0.6); vec3 r = surfRand(ivec3(ivec2(cell), 14));
  if (r.x < ${f(M.caps)}) { // a fungus cap, drawn in whole texels like everything else
    float d = length(floor(q * 16.0) / 16.0 + 1.0 / 32.0 - (cell + 0.2 + 0.6 * r.yz) * 0.6);
    speck += ${f(M.capGlow)} * (1.0 - smoothstep(${f(M.capSize * 0.35)}, ${f(M.capSize * 0.5)}, d));
  }
  float region = step(0.62, surfNoise(q / 6.0, 15));
  vec3 col = mix(${v3(M.colours[0])}, ${v3(M.colours[1])}, region);
  float wave = 0.0;
  for (int i = 0; i < ${N}; i++){
    vec4 rg = uMossRing[i]; float age = uMossNow - rg.w; if (age < 0.0 || age > ${f(M.ring.life)}) continue;
    float d = length(p - rg.xyz), k = (d - age * ${f(M.ring.speed)}) / ${f(M.ring.width)};
    wave += (exp(-k * k) * (1.0 - age / ${f(M.ring.life)}) * (1.0 - smoothstep(${f(M.ring.reach * 0.6)}, ${f(M.ring.reach)}, d)) * ${f(M.ring.power)}
      + exp(-d * d / ${f(M.glowAt * M.glowAt)} - age * ${f(M.afterRate)}));
  }
  float rest = ${f(M.rest)} * (1.0 + ${f(M.breathe)} * sin(uMossNow * ${f(M.breatheRate)} + c * 9.0));
  return col * clump * speck * (rest + wave);
}`;

/** The rings in flight: each a footstep's spot and when it fell (time on the renderer's clock). */
export class MossRings {
  private readonly rings = new Float32Array(N * 4).fill(-1e9);
  private next = 0;

  /** A ring from (x, y, z) at `time` (`power` footsteps bright: a landing is more). */
  add(x: number, y: number, z: number, time: number, power = 1): void {
    for (let i = 0; i < power; i++) this.rings.set([x, y, z, time - i * 0.04], (this.next++ % N) * 4);
  }

  /** Steps and landings send rings out from the feet of whoever made them, at the height they stand (a 3D floor too). */
  onEvent(e: SimEvent, state: SimState, time: number): void {
    if (e.type !== 'footstep' && e.type !== 'land') return;
    const b = state.entities.get(e.entity);
    if (!b) return;
    this.add(e.type === 'footstep' ? e.x : b.pos.x, e.type === 'footstep' ? e.y : b.pos.y, b.z, time, e.type === 'land' ? M.land : 1);
  }

  /** The rings now (read-only copy for checks): x, y, z, time for each. */
  get list(): Float32Array {
    return this.rings;
  }

  bind(gl: WebGL2RenderingContext, p: WebGLProgram, now: number): void {
    gl.uniform4fv(loc(gl, p, 'uMossRing'), this.rings);
    gl.uniform1f(loc(gl, p, 'uMossNow'), now);
  }
}
