/**
 * Near things that are one solid set of pixels (entities/bodyPoints.ts; which and when: raycaster/stillness.ts). Every pixel keeps its
 * own place in the world; only its square faces you, as big as a pixel of its far picture is there. A square lies like a low
 * pyramid, highest in its middle, so two beside each other share a border that slides as you walk and never trade places at once;
 * one turning away from you, melting into the far card or right before your eye shrinks to nothing instead of going out.
 * One buffer a set, one draw for all things of that shape in view.
 */
import type { Billboard } from '../entities/spriteRenderer';
import { type BodyPoints, POINT_BYTES, WAYS } from '../entities/bodyPoints';
import type { Env } from '../lighting';
import { attrib, compile, loc } from './glUtil';
import type { CamBasis } from './glUtil';
import { SOLID, SURFACE_OUT } from './gpuSurfaces';
import { SWAY_VERTEX, type WindSway } from './gpuSway';
import { MELT, SPRITE_COLOUR, SPRITE_FADE, SPRITE_GLOW } from './gpuSpritesShader';

/**
 * `max` things at once (past that the rest stay cards). `size`: a square against its cell, so the steps of a slope close up. In depth it falls by
 * `slope` cells from its middle to its edge; past `whole` of the way there it drops off to `deep`, so that rim only shuts gaps and covers no leaf. `away`: how far
 * turned from the eye a square of wood starts to shrink and is gone (a leaf shows both its faces). `clear`: leaves this near the eye (m) shrink, so a low
 * crown never walls you in. A set not drawn for `rest` frames is let go.
 */
const POINTS = { max: 1024, size: 1.58, whole: 0.72, slope: 1, deep: 3, away: [0, -0.3], clear: [0.5, 2.2], rest: 1800 } as const;
/** Place and colours' row; tint and scale; heat, flash, fade, sway; turn (cos, sin), how much of it shows, billboard number; lean x, y, height. */
const STRIDE = 20;

const f = (v: number): string => v.toFixed(3);
const VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform mat4 uVP; uniform vec3 uEye, uFog; uniform vec4 uGrid; uniform float uReach, uFogDist, uFpx, uMost; uniform vec2 uView; uniform sampler2D uPal;
in uvec4 aCell; in vec4 aInk; in vec4 aOut; in uvec2 aWays; in vec4 aPos; in vec4 aTint; in vec4 aFx; in vec4 aTurn; in vec4 aLean;
flat out vec4 fAlb; flat out vec3 fNrm; flat out vec4 fGlow; flat out vec3 fBox; flat out vec2 fZ; flat out int fId;${SWAY_VERTEX}
${SPRITE_COLOUR}${MELT}${SPRITE_GLOW}
// Forward, up and side of the thing's own space, out in the world.
vec3 turned(vec3 v){ return vec3(aTurn.x * v.x - aTurn.y * v.z, aTurn.y * v.x + aTurn.x * v.z, v.y); }
void main(){
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0;
  vec3 n = turned(aOut.xyz), q = turned(uGrid.xyz + vec3(aCell.xyz) * uGrid.w) * aTint.w;
  // From outside it, one that the rest of it always covers from this way is never drawn.
  vec3 e = uEye - aPos.xyz - q; float way = length(e.xy);
  if (distance(uEye.xy, aPos.xy) > uReach * aTint.w) {
    int round = int(floor(atan(aTurn.x * e.y - aTurn.y * e.x, aTurn.x * e.x + aTurn.y * e.y) * ${f(WAYS.round / 2 / Math.PI)} + 0.5)) & ${WAYS.round - 1};
    ${WAYS.up.map((v) => `if (e.z > way * ${f(Math.tan(v))}) round += ${WAYS.round};`).join(' ')}
    if ((aWays[round >> 5] >> (round & 31) & 1u) == 0u) return;
  }
  int kind = int(aOut.w * 127.0 + 0.5);
  float up1 = clamp(q.z / aLean.z, 0.0, 1.0);
  vec3 p = swayed(aPos.xyz + q, aPos.xyz, aFx.w, aLean.z, up1);
  p.xy += aLean.xy * up1 * mix(1.0, up1, 0.4);
  vec3 toEye = uEye - p; float len = max(length(toEye), 1e-3), nv = dot(n, toEye) / len;
  float whole = kind > 0 ? 1.0 : smoothstep(${f(POINTS.away[1])}, ${f(POINTS.away[0])}, nv);
  if ((kind & 1) == 1) whole *= smoothstep(${f(POINTS.clear[0])}, ${f(POINTS.clear[1])}, len);
  if (aTurn.z < 1.0) whole *= clamp((aTurn.z * 1.3 - melts(ivec2(int(aCell.x) + int(aCell.z) * 157, int(aCell.y)))) / 0.3, 0.0, 1.0);
  if (whole <= 0.02) return;
  vec4 at = uVP * vec4(p, 1.0);
  if (at.w < 0.05) return;
  float cell = uGrid.w * aTint.w, h = max(cell * ${f(POINTS.size)} * uFpx / at.w, 1.0) * 0.5 * whole;
  vec2 c0 = (at.xy / at.w * 0.5 + 0.5) * uView;
  if (any(lessThan(c0, vec2(-h))) || any(greaterThan(c0, uView + h))) return;
  fBox = vec3(c0, h);
  // Points whose middle is out of view are dropped: one half in is held at the edge and cut to where it belongs.
  vec2 c1 = clamp(c0, vec2(0.01), uView - 0.01), off = abs(c1 - c0);
  gl_PointSize = min(uMost, 2.0 * (h + max(off.x, off.y)) + 1.0);
  vec4 back = uVP * vec4(p - toEye / len * cell * ${f(POINTS.deep)}, 1.0);
  fZ = vec2(at.z / at.w, back.z / back.w) * 0.5 + 0.5;
  gl_Position = vec4((c1 / uView * 2.0 - 1.0) * at.w, at.z, at.w);
  vec3 alb = spriteColour(aInk, int(aPos.w));
  float snow = fract(max(aPos.w, 0.0));
  if (snow > 0.0) alb = mix(alb, vec3(0.88, 0.91, 0.96), snow * smoothstep(0.15, 0.55, n.z));
  alb *= aTint.rgb;
  float fog = min(0.97, 1.0 - exp(-len / uFogDist));
  fAlb = vec4(alb, float(aCell.w) / 255.0); fNrm = n; fId = int(aTurn.w);
  fGlow = vec4(glowOf(alb, aFx) * (1.0 - fog) + uFog * fog, aFx.z);
}`;
const FS = `#version 300 es
precision highp float;
${SURFACE_OUT}${SPRITE_FADE}
flat in vec4 fAlb; flat in vec3 fNrm; flat in vec4 fGlow; flat in vec3 fBox; flat in vec2 fZ; flat in int fId; layout(location = 0) out vec4 o;
void main(){
  vec2 d = abs(gl_FragCoord.xy - fBox.xy); float far = max(d.x, d.y) / fBox.z;
  if ((far > 1.0 && fBox.z > 0.5) || faded(fGlow.a)) discard;
  gl_FragDepth = clamp(mix(fZ.x, fZ.y, min(far * ${f(POINTS.slope / POINTS.deep)} + max(0.0, far - ${f(POINTS.whole)}) * ${f((POINTS.deep - POINTS.slope) / POINTS.deep / (1 - POINTS.whole))}, 1.0)), 0.0, 1.0);
  spriteFacing(fAlb.rgb, fId + ${SOLID}, fNrm, fAlb.a);
  o = vec4(fGlow.rgb, 1.0);
}`;

/** One set on the card, and this frame's things of that shape. */
interface Held {
  set: BodyPoints;
  buf: WebGLBuffer;
  vao: WebGLVertexArrayObject;
  from: number;
  count: number;
  used: number;
}

export class GpuBodyPoints {
  private readonly prog: WebGLProgram;
  private readonly buf: WebGLBuffer;
  /** As they were added, and put together by shape for drawing. */
  private readonly data = new Float32Array(STRIDE * POINTS.max);
  private readonly sorted = new Float32Array(STRIDE * POINTS.max);
  private readonly of: Held[] = [];
  private readonly sets = new Map<BodyPoints, Held>();
  private each: number[] | null = null;
  private readonly mostPoint: number;
  private count = 0;
  private frame = 0;
  /** Pixels handed to the card in the last frame. */
  drawn = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.prog = compile(gl, VS, FS);
    this.buf = gl.createBuffer() as WebGLBuffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    this.mostPoint = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array | null)?.[1] ?? 64;
  }

  clear(): void {
    this.count = 0;
  }

  private hold(set: BodyPoints): Held {
    let h = this.sets.get(set);
    if (h) return h;
    const { gl, prog } = this;
    const buf = gl.createBuffer() as WebGLBuffer;
    const vao = gl.createVertexArray() as WebGLVertexArrayObject;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, set.data, gl.STATIC_DRAW);
    const [cell, ink, out, ways] = [attrib(prog, 'aCell'), attrib(prog, 'aInk'), attrib(prog, 'aOut'), attrib(prog, 'aWays')];
    for (const a of [cell, ink, out, ways]) gl.enableVertexAttribArray(a);
    gl.vertexAttribIPointer(cell, 4, gl.UNSIGNED_BYTE, POINT_BYTES, 0);
    gl.vertexAttribPointer(ink, 4, gl.UNSIGNED_BYTE, true, POINT_BYTES, 4);
    gl.vertexAttribPointer(out, 4, gl.BYTE, true, POINT_BYTES, 8);
    gl.vertexAttribIPointer(ways, 2, gl.UNSIGNED_INT, POINT_BYTES, 12);
    for (const name of INSTANCE) {
      const a = attrib(prog, name);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribDivisor(a, 1);
    }
    gl.bindVertexArray(null);
    this.sets.set(set, (h = { set, buf, vao, from: 0, count: 0, used: this.frame }));
    return h;
  }

  /** Billboard `b`, number `id` in the list, its colours in row `pal` (with its snow) and its picture `tall` m high; false when there is no room. */
  add(b: Billboard, set: BodyPoints, id: number, pal: number, tall: number, turn: { x: number; y: number }, share: number): boolean {
    if (this.count >= POINTS.max) return false;
    this.of[this.count] = this.hold(set);
    this.data.set([b.x, b.y, b.z, pal, b.tr, b.tg, b.tb, b.scale, b.heat, b.flash, b.fade, b.sway ?? 0, turn.x, turn.y, share, id, b.leanX ?? 0, b.leanY ?? 0, tall, 0], this.count++ * STRIDE);
    return true;
  }

  /** Whether thing `i` stands in the view at all (a wood has as many beside it as in it): a ball round it against the view's sides. */
  private seen(i: number, vp: Float32Array): boolean {
    const t = this.data;
    const q = i * STRIDE;
    const { reach, top } = (this.of[i] as Held).set;
    const scale = t[q + 7] as number;
    const z = (t[q + 2] as number) + (top * scale) / 2;
    const r = Math.hypot(reach, top / 2) * scale * 1.05;
    const v = (k: number): number => vp[k] ?? 0;
    for (let k = 0; k < 4; k++) {
      const s = k & 1 ? -1 : 1;
      const a = k >> 1;
      const nx = v(3) + s * v(a);
      const ny = v(7) + s * v(4 + a);
      const nz = v(11) + s * v(8 + a);
      if (nx * (t[q] as number) + ny * (t[q + 1] as number) + nz * z + v(15) + s * v(12 + a) <= -r * Math.hypot(nx, ny, nz)) return false;
    }
    return true;
  }

  /** Straight after the cards: their colours are still bound (unit 1). */
  draw(vp: Float32Array, cam: CamBasis, eye: { x: number; y: number; z: number }, env: Env, sway: WindSway, height: number): void {
    const { gl, prog } = this;
    this.frame++;
    this.drawn = 0;
    for (const h of this.sets.values()) h.count = 0;
    let n = 0;
    for (let i = 0; i < this.count; i++) {
      if (!this.seen(i, vp)) continue;
      (this.of[i] as Held).count++;
      this.of[n] = this.of[i] as Held;
      if (n !== i) this.data.copyWithin(n * STRIDE, i * STRIDE, (i + 1) * STRIDE);
      n++;
    }
    let from = 0;
    for (const h of this.sets.values()) {
      h.from = from;
      from += h.count;
      if (h.count) h.used = this.frame;
      else if (this.frame - h.used > POINTS.rest) gl.deleteBuffer(h.buf), gl.deleteVertexArray(h.vao), this.sets.delete(h.set);
      h.count = 0;
    }
    if (n === 0) return;
    for (let i = 0; i < n; i++) {
      const h = this.of[i] as Held;
      this.sorted.set(this.data.subarray(i * STRIDE, (i + 1) * STRIDE), (h.from + h.count++) * STRIDE);
    }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sorted, 0, n * STRIDE);
    gl.uniform1i(loc(gl, prog, 'uPal'), 1);
    gl.uniformMatrix4fv(loc(gl, prog, 'uVP'), false, vp);
    gl.uniform3f(loc(gl, prog, 'uEye'), eye.x, eye.y, eye.z);
    gl.uniform4fv(loc(gl, prog, 'uSway'), sway.lean);
    gl.uniform3f(loc(gl, prog, 'uFog'), env.fog[0] / 255, env.fog[1] / 255, env.fog[2] / 255);
    gl.uniform1f(loc(gl, prog, 'uFogDist'), env.fogDist);
    gl.uniform1f(loc(gl, prog, 'uFpx'), height / (2 * cam.tanY));
    gl.uniform1f(loc(gl, prog, 'uMost'), this.mostPoint);
    gl.uniform2f(loc(gl, prog, 'uView'), height * cam.aspect, height);
    const each = (this.each ??= INSTANCE.map((name) => attrib(prog, name)));
    for (const h of this.sets.values()) {
      if (!h.count) continue;
      gl.bindVertexArray(h.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      for (const [i, a] of each.entries()) gl.vertexAttribPointer(a, 4, gl.FLOAT, false, STRIDE * 4, (h.from * STRIDE + i * 4) * 4);
      gl.uniform4f(loc(gl, prog, 'uGrid'), h.set.at[0], h.set.at[1], h.set.at[2], h.set.cell);
      gl.uniform1f(loc(gl, prog, 'uReach'), h.set.reach);
      gl.drawArraysInstanced(gl.POINTS, 0, h.set.n, h.count);
      this.drawn += h.set.n * h.count;
    }
    gl.bindVertexArray(null);
  }
}

const INSTANCE = ['aPos', 'aTint', 'aFx', 'aTurn', 'aLean'] as const;
