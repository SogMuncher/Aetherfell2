/**
 * Near things that keep still as you walk round them (trees: raycaster/stillness.ts). Their picture is not hung on a card that
 * turns with you: each of its pixels is a square of its own, standing where that bit of the tree really is (the side it was
 * painted from, out by `Sprite.shape`'s near) and only the square faces you. The next side is drawn in among them,
 * pixel by pixel, whole by half way round, before the first goes. Farther off they ease back into the plain card
 * (`deep` 1 to 0), pixel for pixel, where gpuSprites takes over. One point list a tree, read from the atlas by its number.
 */
import type { Sprite } from '../entities/sprites';
import type { Env } from '../lighting';
import type { Still } from '../raycaster/stillness';
import { attrib, compile, loc } from './glUtil';
import type { CamBasis } from './glUtil';
import { SURFACE_OUT } from './gpuSurfaces';
import { SWAY_VERTEX, type WindSway } from './gpuSway';
import { FAR_SHADE, MELT, SPRITE_COLOUR, SPRITE_FADE, SPRITE_LOOK } from './gpuSpritesShader';

/**
 * `max` pictures at once (past that the rest stay cards). A pixel widens to close on a neighbour within `bridge` m of its depth,
 * to at most `wide` times, and goes on under a nearer neighbour to at most `under` times. `room`: how much of the way from the trunk to you its front may stand out.
 * `clear`: what stands out from the trunk (leaves) thins as the eye comes from the second to the first (m), so a low crown never walls you in; those over your head stay.
 */
const PIXELS = { max: 1024, wide: 3, under: 8, bridge: 0.7, room: 0.45, clear: [1.2, 3.6] } as const;
/** As a billboard's (gpuSprites), then: right x, y, deep, its billboard's number; the pixels shown (from, to, by `melts`), the height it sways by. */
const CARD = 24;
const STRIDE = CARD + 8;

const VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform mat4 uVP; uniform vec3 uEye, uFog; uniform float uFogDist, uFpx, uMost; uniform vec2 uView; uniform sampler2D uAtlas, uPal, uShape;
in vec4 aPos; in vec4 aRect; in vec4 aTint; in vec4 aFx; in vec4 aSize; in vec4 aLean; in vec4 aStand; in vec4 aShow;
flat out vec4 fAlb; flat out vec3 fNrm; flat out vec4 fGlow; flat out vec4 fBox; flat out int fId;${SWAY_VERTEX}
${SPRITE_COLOUR}${MELT}${FAR_SHADE}${SPRITE_LOOK}
// Standing under its crown you would be past the front of it: it draws back to stay before you, as far as ROOM of the way.
float held(float near){ float most = length(uEye.xy - aPos.xy) * ${PIXELS.room}, from = most * 0.6; return near <= from ? near : from + (most - from) * (1.0 - exp((from - near) / (most - from))); }
void main(){
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0;
  ivec2 wh = ivec2(aRect.zw); ivec2 q = ivec2(gl_VertexID % wh.x, gl_VertexID / wh.x);
  if (q.y >= wh.y) return;
  float m = melts(q);
  if (m < aShow.x || m > aShow.y) return;
  ivec2 t = ivec2(aRect.xy) + q;
  vec4 c = texelFetch(uAtlas, t, 0);
  if (c.a < 0.5) return;
  vec4 sh = texelFetch(uShape, t, 0);
  vec3 right = vec3(aStand.xy, 0.0);
  float ca = cos(aTint.w), sa = sin(aTint.w), foot = aSize.w, up1 = 1.0 - (float(q.y) + 0.5) / aRect.w;
  vec3 up = vec3(vec2(right.y, -right.x) * sa, ca), face = vec3(vec2(-right.y, right.x) * ca, sa);
  float W = aSize.x + aSize.y, back = aSize.x * 0.5, near = held(sh.r * W - back);
  vec3 p = vec3(aPos.xy, aPos.z + foot * ca) + right * ((float(q.x) + 0.5) / aRect.z - 0.5) * aSize.x + up * (up1 * aSize.y - foot) + face * near * aStand.z;
  p = swayed(p, aPos.xyz, abs(aFx.w) - 1.0, aShow.z, up1);
  p.xy += aLean.xy * up1 * mix(1.0, up1, 0.4);
  vec4 at = uVP * vec4(p, 1.0);
  if (at.w < 0.05) return;
  vec3 toEye = uEye - p; float len = max(length(toEye), 1e-3);
  if (near > 0.6 && m > smoothstep(${PIXELS.clear[0].toFixed(1)}, ${PIXELS.clear[1].toFixed(1)}, len + 2.0 * max(0.0, p.z - uEye.z - 0.3))) return;
  // The square: as big as a pixel of the picture is there...
  vec2 c0 = (at.xy / at.w * 0.5 + 0.5) * uView;
  vec2 cell = vec2(aSize.x / aRect.z, aSize.y / aRect.w);
  float px = cell.x * uFpx / at.w, h = max(px, 1.0) * 0.5 + 0.01;
  if (any(greaterThan(max(abs(at.xy) - at.w, 0.0) / at.w * 0.5 * uView, vec2(h * ${PIXELS.under.toFixed(1)})))) return;
  vec4 box = vec4(c0 - h, c0 + h), dx = uVP * vec4(right * cell.x, 0.0), dy = uVP * vec4(up * cell.y, 0.0), dz = uVP * vec4(face * aStand.z, 0.0);
  // ...and on to half way to each neighbour that is part of the same surface: seen from aside or below, no gap opens between them.
  for (int i = 0; i < 4; i++) {
    ivec2 by = i < 2 ? ivec2(i * 2 - 1, 0) : ivec2(0, i * 2 - 5), n = q + by;
    if (n.x < 0 || n.y < 0 || n.x >= wh.x || n.y >= wh.y) continue;
    float r = texelFetch(uShape, ivec2(aRect.xy) + n, 0).r, step1 = held(r * W - back) - near;
    if (r == 0.0 || step1 < -${PIXELS.bridge.toFixed(1)}) continue;
    bool under = step1 > ${PIXELS.bridge.toFixed(1)};
    vec4 o = at + dx * float(by.x) - dy * float(by.y) + dz * step1;
    if (o.w < 0.05) continue;
    vec2 to = (o.xy / o.w * 0.5 + 0.5) * uView - c0; float most = h * (under ? ${PIXELS.under.toFixed(1)} : ${PIXELS.wide.toFixed(1)});
    // Something nearer beside it, and it has moved off: what is behind (leaves behind leaves) goes on under it, so no sky shows through where it stood.
    if (under && (abs(texelFetch(uAtlas, ivec2(aRect.xy) + n, 0).r - c.r) > 0.002 || (i < 2 ? to.x * dx.x * float(by.x) : -to.y * dy.y * float(by.y)) <= 0.0)) continue;
    to = clamp(under ? to : to * 0.5, -most, most);
    if (i < 2) { box.x = min(box.x, c0.x + to.x - 0.01); box.z = max(box.z, c0.x + to.x + 0.01); }
    else { box.y = min(box.y, c0.y + to.y - 0.01); box.w = max(box.w, c0.y + to.y + 0.01); }
  }
  fBox = box;
  vec2 mid = (box.xy + box.zw) * 0.5, size = box.zw - box.xy;
  gl_PointSize = min(uMost, max(size.x, size.y) + 1.0);
  // One half off the edge of the view is held at the edge (points whose middle is outside are dropped) and cut to where it belongs.
  at.xy = clamp((mid / uView * 2.0 - 1.0) * at.w, -at.w * 0.9999, at.w * 0.9999);
  // Easing into the card, its depth goes over to the card's: toward the eye by how near it stands.
  if (aStand.z < 1.0) { vec4 d = uVP * vec4(p + toEye * min(max(near, 0.0) * (1.0 - aStand.z) / len, 0.75), 1.0); at.z = d.z / d.w * at.w; }
  gl_Position = at;
  vec2 e = facingOf(sh); vec3 n = right * e.x + up * e.y + face * sqrt(max(0.0, 1.0 - dot(e, e)));
  int pal = int(aPos.w); float span = 1.0 / px;
  if (span > 1.1 && pal >= 0 && c.a < ${254.5 / 255}) c.g = farShade(c, t, span, aRect);
  vec3 alb = snowed(spriteColour(c, pal), sh, fract(max(aPos.w, 0.0))) * aTint.rgb;
  float f = min(0.97, 1.0 - exp(-len / uFogDist));
  fAlb = vec4(alb, sh.g > 0.0 ? sh.a : -1.0); fNrm = n; fId = int(aStand.w);
  fGlow = vec4(glowOf(alb, aFx) * (1.0 - f) + uFog * f, aFx.z);
}`;
const FS = `#version 300 es
precision highp float;
${SURFACE_OUT}${SPRITE_FADE}
flat in vec4 fAlb; flat in vec3 fNrm; flat in vec4 fGlow; flat in vec4 fBox; flat in int fId; layout(location = 0) out vec4 o;
void main(){
  if (any(lessThan(gl_FragCoord.xy, fBox.xy)) || any(greaterThan(gl_FragCoord.xy, fBox.zw)) || faded(fGlow.a)) discard;
  if (fAlb.a >= 0.0) spriteFacing(fAlb.rgb, fId, fNrm, fAlb.a); else spriteOut(fAlb.rgb, fId);
  o = vec4(fGlow.rgb, 1.0);
}`;

/** Where a picture lies in the atlas. */
type At = Readonly<{ x: number; y: number }>;

export class StillPixels {
  private readonly prog: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly buf: WebGLBuffer;
  private readonly data = new Float32Array(STRIDE * PIXELS.max);
  private readonly mostPoint: number;
  private count = 0;
  /** Pixels in the biggest picture waiting to be drawn. */
  private most = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.prog = compile(gl, VS, FS);
    this.vao = gl.createVertexArray() as WebGLVertexArrayObject;
    gl.bindVertexArray(this.vao);
    this.buf = gl.createBuffer() as WebGLBuffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (const [i, name] of ['aPos', 'aRect', 'aTint', 'aFx', 'aSize', 'aLean', 'aStand', 'aShow'].entries()) {
      const a = attrib(this.prog, name);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 4, gl.FLOAT, false, STRIDE * 4, i * 16);
      gl.vertexAttribDivisor(a, 1);
    }
    gl.bindVertexArray(null);
    this.mostPoint = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array | null)?.[1] ?? 64;
  }

  clear(): void {
    this.count = this.most = 0;
  }

  /** Room for one more thing and all it may be melting into. */
  get room(): boolean {
    return this.count + 4 <= PIXELS.max;
  }

  /** Billboard `id`, at `o` of `d` (gpuSprites), pixel by pixel, with the side it melts to (`share`: 0.5 half way round, below 0 for the odd sides) and the one on its other hand. */
  add(d: Float32Array, o: number, id: number, s: Still, share: number, next: At | null, other: At | null): void {
    // As cards one shows where the other does not; standing apart both are whole half way round, so no hole opens between them.
    const goes = Math.abs(share) * (1 - s.deep);
    const comes = Math.abs(share) * (1 + s.deep);
    this.put(d, o, id, s, share < 0 ? 0 : goes, share < 0 ? 1 - goes : 1);
    if (next) this.beside(d, o, id, s, comes, next);
    if (other) this.beside(d, o, id, s, s.otherShare, other);
  }

  private beside(d: Float32Array, o: number, id: number, s: Still, much: number, at: At): void {
    const q = this.put(d, o, id, s, s.odd ? 1 - much : 0, s.odd ? 1 : much);
    this.data[q + 4] = at.x;
    this.data[q + 5] = at.y;
  }

  /** The look-down view it melts to, painted from another height: its own size, lean and foot. */
  addDip(d: Float32Array, o: number, id: number, s: Still, pic: Sprite, at: At & { w: number; h: number }, scale: number, z: number): void {
    const q = this.put(d, o, id, s, 0, s.dipShare);
    const foot = (pic.foot ?? 0) * scale;
    const lean = pic.lean ?? 0;
    this.data.set([z - foot * Math.cos(lean)], q + 2);
    this.data.set([at.x, at.y, at.w, at.h], q + 4);
    this.data[q + 11] = lean;
    this.data[q + 16] = pic.worldW * scale;
    this.data[q + 17] = pic.worldH * scale;
    this.data[q + 19] = foot;
    this.most = Math.max(this.most, at.w * at.h);
  }

  private put(d: Float32Array, o: number, id: number, s: Still, from: number, to: number): number {
    const q = this.count++ * STRIDE;
    const t = this.data;
    for (let i = 0; i < CARD; i++) t[q + i] = d[o + i] ?? 0;
    t[q + 24] = s.rx;
    t[q + 25] = s.ry;
    t[q + 26] = s.deep;
    t[q + 27] = id;
    t[q + 28] = from;
    t[q + 29] = to;
    t[q + 30] = d[o + 17] ?? 0;
    this.most = Math.max(this.most, (d[o + 6] ?? 0) * (d[o + 7] ?? 0));
    return q;
  }

  /** Drops what stands wholly beside the view (a wood has as many trees there as in it), a ball round each tested against the view's sides. */
  private keepSeen(vp: Float32Array): void {
    const t = this.data;
    const v = (i: number): number => vp[i] ?? 0;
    let kept = 0;
    for (let i = 0; i < this.count; i++) {
      const q = i * STRIDE;
      const x = t[q] ?? 0;
      const y = t[q + 1] ?? 0;
      const w = t[q + 16] ?? 0;
      const h = t[q + 17] ?? 0;
      const z = (t[q + 2] ?? 0) + h / 2;
      const r = Math.hypot(w * 0.75, h * 0.55);
      let seen = true;
      for (let k = 0; k < 4 && seen; k++) {
        const s = k & 1 ? -1 : 1;
        const a = k >> 1;
        const nx = v(3) + s * v(a);
        const ny = v(7) + s * v(4 + a);
        const nz = v(11) + s * v(8 + a);
        seen = nx * x + ny * y + nz * z + v(15) + s * v(12 + a) > -r * Math.hypot(nx, ny, nz);
      }
      if (!seen) continue;
      if (kept !== i) t.copyWithin(kept * STRIDE, q, q + STRIDE);
      kept++;
    }
    this.count = kept;
  }

  /** Straight after the cards: their atlas, colours and shapes are still bound (units 0 to 2). */
  draw(vp: Float32Array, cam: CamBasis, eye: { x: number; y: number; z: number }, env: Env, sway: WindSway, height: number): void {
    this.keepSeen(vp);
    if (this.count === 0) return;
    const { gl, prog } = this;
    gl.useProgram(prog);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * STRIDE);
    gl.uniform1i(loc(gl, prog, 'uAtlas'), 0);
    gl.uniform1i(loc(gl, prog, 'uPal'), 1);
    gl.uniform1i(loc(gl, prog, 'uShape'), 2);
    gl.uniformMatrix4fv(loc(gl, prog, 'uVP'), false, vp);
    gl.uniform3f(loc(gl, prog, 'uEye'), eye.x, eye.y, eye.z);
    gl.uniform4fv(loc(gl, prog, 'uSway'), sway.lean);
    gl.uniform3f(loc(gl, prog, 'uFog'), env.fog[0] / 255, env.fog[1] / 255, env.fog[2] / 255);
    gl.uniform1f(loc(gl, prog, 'uFogDist'), env.fogDist);
    gl.uniform1f(loc(gl, prog, 'uFpx'), height / (2 * cam.tanY));
    gl.uniform1f(loc(gl, prog, 'uMost'), this.mostPoint);
    gl.uniform2f(loc(gl, prog, 'uView'), height * cam.aspect, height);
    gl.drawArraysInstanced(gl.POINTS, 0, this.most, this.count);
  }
}
