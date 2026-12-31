// What plants near you give way to and how the air bends them, worked out on the graphics card: a small field of springs shoved by everything that moves, casts, swings or blows up; a frond asks it only how far it is bent where it stands
import { GIVE, SWAY } from '../../content/sway';
import { SURFACE_FOG } from '../../content/surfaceFog';
import type { ReadonlyTiles } from '../../types';
import type { Gusts } from '../vfx/moteGusts';
import { GUST_STRIDE } from '../vfx/moteGusts';
import type { NearBody } from '../vfx/wakes';
import { compile, loc, makeTexture } from './glUtil';
import type { GpuSurfaceFog } from './gpuSurfaceFog';

const f = (x: number): string => x.toFixed(4);
const v2 = (a: readonly [number, number]): string => `vec2(${f(a[0])}, ${f(a[1])})`;
const N = GIVE.cells;
const CELL = GIVE.span / N;
/** Shoves a frame at most, and numbers each: x, y, reach, how much of it is felt low and high, shove x, y (m/s²) and outward. */
const MOST = 48;
const EACH = 8;
/** Longest step a spring is safe with (s), and how many a frame. */
const STEP = 1 / 40;
const STEPS = 3;
/** A body as tall as this shoves what is low; one that flies higher, what is high. */
const TALL = 1.7;

/** Vertex GLSL: `givesAt(p, up)`: how far (m) what hangs loose at `p` (from the eye), `up` m over its foot, is pushed aside. */
export const GIVE_VERTEX = `
uniform sampler2D uGive; uniform vec3 uGiveW; // the eye from the field's corner (m), z: 0 while nothing is pushed
vec3 givesAt(vec3 p, float up){
  if (uGiveW.z <= 0.0) return vec3(0.0);
  vec2 q = (p.xy + uGiveW.xy) / ${f(GIVE.span)}, e = min(q, 1.0 - q); float rim = clamp(min(e.x, e.y) * 8.0, 0.0, 1.0);
  if (rim <= 0.0) return vec3(0.0);
  q.x *= 0.5;
  vec2 d = mix(textureLod(uGive, q, 0.0).xy, textureLod(uGive, q + vec2(0.5, 0.0), 0.0).xy, smoothstep(${f(GIVE.under[0])}, ${f(GIVE.under[1])}, up)) * rim;
  return vec3(d, -${f(GIVE.dips)} * length(d));
}`;

const FULL = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
// xy: bent (m), zw: how fast. The left half is what stands low, the right what stands high.
const SPRING = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uWas; uniform ivec2 uShift; uniform float uDt; out vec4 o;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); int high = c.x / ${N};
  ivec2 q = ivec2(c.x - high * ${N}, c.y) + uShift;
  if (any(lessThan(q, ivec2(0))) || any(greaterThanEqual(q, ivec2(${N})))) { o = vec4(0.0); return; }
  vec4 s = texelFetch(uWas, q + ivec2(high * ${N}, 0), 0);
  float w = ${v2(GIVE.hz)}[high] * 6.2832, most = ${v2(GIVE.most)}[high];
  s.zw = (s.zw - s.xy * (w * w * uDt)) * exp(-${v2(GIVE.calm)}[high] * uDt);
  s.xy += s.zw * uDt;
  float far = length(s.xy);
  if (far > most) { s.xy *= most / far; s.zw *= 0.5; }
  o = s;
}`;
/** How fast the fog's air moves in a wind that bends a plant all its `sway` (m/s). */
const FULL_AIR = SWAY.full * (SURFACE_FOG.stirs.find((s) => s.from === 'wind')?.push ?? 1);
// How the fog's moving air bends what stands in it, as a share of a full wind's bend (xy) and how fast (zw): halves as above.
const LEAN = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uWas, uAir; uniform vec4 uAirW; uniform vec2 uCorner; uniform ivec2 uShift; uniform float uDt; uniform int uSteps; out vec4 o;
vec2 airAt(vec2 p){ return textureLod(uAir, clamp((p - uAirW.xy) / ${f(SURFACE_FOG.span)}, 0.01, 0.99), 0.0).xy; }
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); int high = c.x / ${N}; c.x -= high * ${N};
  vec2 p = uCorner + (vec2(c) + 0.5) * ${f(CELL)}, to = airAt(p); float r = ${v2(SWAY.springs.wide)}[high];
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; to += airAt(p + vec2(cos(a), sin(a)) * r * ((i & 1) == 0 ? 1.0 : 0.5)); }
  to /= ${f(9 * FULL_AIR)};
  float hard = length(to); if (hard > ${f(SWAY.springs.most)}) to *= ${f(SWAY.springs.most)} / hard;
  ivec2 q = c + uShift;
  if (any(lessThan(q, ivec2(0))) || any(greaterThanEqual(q, ivec2(${N})))) { o = vec4(to, 0.0, 0.0); return; }
  vec4 s = texelFetch(uWas, q + ivec2(high * ${N}, 0), 0);
  float w = ${v2(SWAY.springs.hz)}[high] * 6.2832, calm = exp(-2.0 * ${v2(SWAY.springs.calm)}[high] * w * uDt);
  for (int i = 0; i < uSteps; i++) { s.zw = (s.zw + (to - s.xy) * (w * w * uDt)) * calm; s.xy += s.zw * uDt; }
  o = s;
}`;
const SHOVE_VS = `#version 300 es
precision highp float; precision highp int;
uniform vec4 uShove[${MOST * 2}]; uniform float uDt; out vec2 vAt; flat out vec4 fBy;
void main(){
  int k = gl_InstanceID >> 1, high = gl_InstanceID & 1; vec4 a = uShove[k * 2], b = uShove[k * 2 + 1];
  float felt = high == 1 ? b.x : a.w;
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0, p = (a.xy + c * a.z) / ${f(GIVE.span)};
  // What reaches past its own half is cut at the edge in the fragments.
  vAt = c; fBy = vec4(b.yzw * felt * uDt, float(high));
  gl_Position = felt > 0.0 ? vec4(p.x + float(high) - 1.0, p.y * 2.0 - 1.0, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const SHOVE_FS = `#version 300 es
precision highp float;
in vec2 vAt; flat in vec4 fBy; out vec4 o;
void main(){
  float r = length(vAt), k = 1.0 - r * r;
  if (k <= 0.0 || (gl_FragCoord.x >= ${f(N)}) != (fBy.w > 0.5)) discard;
  o = vec4(0.0, 0.0, (fBy.xy * k + fBy.z * vAt / max(r, 0.15)) * k);
}`;

/** This frame's shoves into `out` (`EACH` numbers each), from what stirs the air and from the bodies themselves; how many. */
export function shovesOf(gusts: Gusts, bodies: readonly NearBody[], tiles: ReadonlyTiles, x0: number, y0: number, out: Float32Array): number {
  let n = 0;
  const put = (x: number, y: number, r: number, low: number, high: number, px: number, py: number, away: number): void => {
    if (n >= MOST || (low <= 0 && high <= 0) || x + r < x0 || y + r < y0 || x - r > x0 + GIVE.span || y - r > y0 + GIVE.span) return;
    out.set([x - x0, y - y0, r, low, high, px, py, away], n++ * EACH);
  };
  const [under, over] = GIVE.under;
  /** How much of what reaches from `lo` to `hi` m over the ground is felt low, and high. */
  const felt = (lo: number, hi: number): [number, number] => [Math.min(1, Math.max(0, Math.min(hi, over) - Math.max(lo, 0)) * 1.5), Math.min(1, Math.max(0, hi - Math.max(lo, under)) * 0.7)];
  for (let i = 0; i < gusts.count; i++) {
    const g = (k: number): number => gusts.data[i * GUST_STRIDE + k] as number;
    const z = g(2) - tiles.ground(g(0), g(1));
    const [low, high] = felt(z - g(7), z + g(7));
    put(g(0), g(1), g(3) * 1.2, low * GIVE.push[0], high * GIVE.push[1], g(4), g(5), g(6));
  }
  for (const b of bodies) {
    const z = b.z - tiles.ground(b.x, b.y);
    const [low, high] = felt(z, z + Math.min(TALL, b.radius * 5));
    put(b.x, b.y, b.radius + GIVE.body[1], low * GIVE.body[0], high * GIVE.body[0] * 0.4, 0, 0, 1);
  }
  return n;
}

export class GpuGive {
  private readonly spring: WebGLProgram;
  private readonly shove: WebGLProgram;
  private readonly lean: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly fbo: WebGLFramebuffer;
  private readonly texs: [WebGLTexture, WebGLTexture];
  private readonly leans: [WebGLTexture, WebGLTexture];
  /** The wind's field: its corner (cells; NaN: none yet) and realm. */
  private lx = NaN;
  private ly = NaN;
  private leanRealm = '';
  private readonly ok: boolean;
  private readonly by = new Float32Array(MOST * EACH);
  private last = 0;
  private pushed = -1e9;
  private realm = '';
  /** Its corner in the world (m), and whether anything is bent. */
  x = NaN;
  y = NaN;
  on = false;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.ok = gl.getExtension('EXT_color_buffer_float') !== null;
    this.spring = compile(gl, FULL, SPRING);
    this.shove = compile(gl, SHOVE_VS, SHOVE_FS);
    this.lean = compile(gl, FULL, LEAN);
    this.vao = gl.createVertexArray() as WebGLVertexArrayObject;
    this.fbo = gl.createFramebuffer() as WebGLFramebuffer;
    const make = (): WebGLTexture => {
      const t = makeTexture(gl, gl.RGBA16F, N * 2, N, gl.RGBA, gl.HALF_FLOAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    };
    this.texs = [make(), make()];
    this.leans = [make(), make()];
  }

  /** Whether the air round the eye bends plants; past `SWAY.near` they go by the wind's gusts. */
  get blows(): boolean {
    return !Number.isNaN(this.lx);
  }

  /** For a program with LEAN_VERTEX: `x`, `y` is the place its own places are measured from. */
  bindLean(tex: WebGLUniformLocation | null, at: WebGLUniformLocation | null, unit: number, x: number, y: number): void {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.leans[0]);
    gl.uniform1i(tex, unit);
    gl.uniform3f(at, this.blows ? x - this.lx * CELL : 0, this.blows ? y - this.ly * CELL : 0, this.blows ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** The plants' springs in the surface fog's moving air, `dt` s on. */
  private blow(dt: number, realm: string, ox: number, oy: number, air: GpuSurfaceFog): void {
    const { gl, lean: p } = this;
    if (!air.moves) {
      this.lx = this.ly = NaN;
      return;
    }
    const kept = this.blows && realm === this.leanRealm;
    const [sx, sy] = kept ? [ox - this.lx, oy - this.ly] : [N, N];
    this.leanRealm = realm;
    this.lx = ox;
    this.ly = oy;
    if (dt === 0 && sx === 0 && sy === 0) return;
    const steps = Math.max(1, Math.ceil(dt / STEP));
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, N * 2, N);
    gl.useProgram(p);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.leans[1], 0);
    air.bindAir(p, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.leans[0]);
    gl.uniform1i(loc(gl, p, 'uWas'), 0);
    gl.uniform2f(loc(gl, p, 'uCorner'), ox * CELL, oy * CELL);
    gl.uniform2i(loc(gl, p, 'uShift'), sx, sy);
    gl.uniform1f(loc(gl, p, 'uDt'), dt / steps);
    gl.uniform1i(loc(gl, p, 'uSteps'), steps);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    this.leans.reverse();
  }

  get tex(): WebGLTexture {
    return this.texs[0];
  }

  /** Moves the springs on to `time` in the air as it moves and under this frame's shoves; what is shoved rests once nothing has pushed for a while. */
  step(time: number, realm: string, eye: { x: number; y: number }, tiles: ReadonlyTiles, gusts: Gusts, bodies: readonly NearBody[], air: GpuSurfaceFog): void {
    const { gl } = this;
    const dt = Math.min(STEP * STEPS, Math.max(0, time - this.last));
    this.last = time;
    if (!this.ok) return;
    const [ox, oy] = [Math.round((eye.x - GIVE.span / 2) / CELL), Math.round((eye.y - GIVE.span / 2) / CELL)];
    this.blow(dt, realm, ox, oy, air);
    const n = shovesOf(gusts, bodies, tiles, ox * CELL, oy * CELL, this.by);
    if (n > 0) this.pushed = time;
    if (time - this.pushed > GIVE.rest) {
      this.on = false;
      return;
    }
    let [sx, sy] = this.on && realm === this.realm ? [ox - Math.round(this.x / CELL), oy - Math.round(this.y / CELL)] : [N, N];
    this.realm = realm;
    this.x = ox * CELL;
    this.y = oy * CELL;
    this.on = true;
    if (dt === 0 && sx === 0 && sy === 0) return;
    const steps = Math.max(1, Math.ceil(dt / STEP));
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, N * 2, N);
    gl.activeTexture(gl.TEXTURE0);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let k = 0; k < steps; k++) {
      gl.disable(gl.BLEND);
      gl.useProgram(this.spring);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texs[1], 0);
      gl.bindTexture(gl.TEXTURE_2D, this.texs[0]);
      gl.uniform1i(loc(gl, this.spring, 'uWas'), 0);
      gl.uniform2i(loc(gl, this.spring, 'uShift'), sx, sy);
      gl.uniform1f(loc(gl, this.spring, 'uDt'), dt / steps);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      sx = sy = 0;
      if (n > 0 && dt > 0) {
        gl.enable(gl.BLEND);
        gl.useProgram(this.shove);
        gl.uniform4fv(loc(gl, this.shove, 'uShove'), this.by);
        gl.uniform1f(loc(gl, this.shove, 'uDt'), dt / steps);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n * 2);
      }
      this.texs.reverse();
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
}
