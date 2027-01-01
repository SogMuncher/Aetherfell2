/**
 * Near things that are one solid set of pixels (entities/bodyPoints.ts; which and when: raycaster/stillness.ts). Every pixel keeps its
 * own place in the world; only its square faces you, as big as a pixel of its far picture is there. A square lies like a low
 * pyramid, highest in its middle, so two beside each other share a border that slides as you walk and never trade places at once;
 * one turning away from you, melting into the far card shrinks to nothing instead of going out. Leaves keep their size right up to your eye and part round it.
 * One buffer a set. Nearest first: a big thing is a draw of its own, small ones alike and about as far off (a field, a bed of flowers) are drawn in one.
 */
import type { Billboard } from '../entities/spriteRenderer';
import { type BodyPoints, POINT_BYTES, WAYS } from '../entities/bodyPoints';
import { evenPoints } from '../entities/evenPoints';
import type { Env } from '../lighting';
import type { Still } from '../raycaster/stillness';
import { COVERED, type Drawn, GpuCover } from './gpuCover';
import { compile, FAR, loc, NEAR } from './glUtil';
import type { CamBasis } from './glUtil';
import { FACING_BYTES, SOLID } from './gpuSurfaces';
import { GIVE_VERTEX, type GpuGive } from './gpuGive';
import { farWind, LEAN_VERTEX, type WindSway } from './gpuSway';
import { LIMBS, SWAY } from '../../content/sway';
import { GRID, LEVEL, type PixelGrid, SQUARES_HOP, SQUARES_PLACE } from './gpuPixelGrid';
import { MELT, SPRITE_COLOUR, SPRITE_FADE, SPRITE_GLOW } from './gpuSpritesShader';

/**
 * `max` things at once (past that the rest stay cards). `size`: a square against its cell, so the steps of a slope close up. In depth it falls by
 * `slope` cells from its middle to its edge; past `whole` of the way there it drops off to `deep`, so that rim only shuts gaps and covers no leaf. `away`: how far
 * turned from the eye a square of wood starts to shrink and is gone (a leaf shows both its faces). `part`: leaves nearer the eye than
 * the second number (m) are brushed aside, none nearer than the first. `beside`: this near a thing (m) even what the rest of it should hide is drawn, for parted leaves bare it. `grain`: once a leaf is under this many pixels of the screen, fewer and bigger ones stand for all (`least` share of them), the last `ease` of those
 * drawn growing in; a thing of no more leaves than `few` keeps them all, and one of under `wisp` pixels this fine (m), all stalks and blades, has them the third size. `flat`: a thing whose leaves are smaller than this (pixels) needs no pyramids: plain squares, which the card can skip behind what is nearer.
 * `lots`: things are drawn near to far in lots parted at these distances (m); of each next lot, what those before hide whole is dropped before it is drawn.
 * `ring`: things of no more pixels than `few` stand in rings this deep (m) round you; those of one set in one ring are one draw.
 * A set not drawn for `rest` frames is let go.
 */
const POINTS = { max: 1024, size: 1.58, whole: 0.72, slope: 1, deep: 3, away: [0, -0.3], part: [0.42, 1.3], beside: 1.6, grain: 4.2, least: 0.45, ease: 0.15, few: 1200, wisp: [400, 0.08, 1.12], flat: 4, lots: [6, 11], ring: 3, rest: 1800 } as const;
/** Kept a thing: place and colours' row; tint and scale; heat, flash, fade, sway; turn (cos, sin), how much of it shows, billboard number; lean x, y, height, distance (squared) from the eye; which way its own right lies (-1: mirrored), hangs; in whole squares (1) and as how many times as far off. */
const STRIDE = 24;
/** What the card is told of each thing drawn, four numbers a name (`EACH`), the rest being the set's. */
const EACH = ['iAt', 'iTurn', 'iSway', 'iTint', 'iFx', 'iHow', 'iLeaf', 'iStir', 'iGrid'] as const;
const EACH_N = EACH.length * 4;
/** Where a pixel's looseness goes in, after those. */
const LIMB_AT = 4 + EACH.length;

const f = (v: number): string => v.toFixed(3);
const VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
// uVP: from metres off the eye onto the screen; uGrid: the set's cell 0, 0, 0 and its cell.
// iAt: its foot from the eye, scale; iTurn: turn, which way its right lies, how much of it shows; iSway: the wind on it past the air field (share of a full one), what a push does to its top; iTint: tint, colours' row; iFx: heat, flash, fade, hangs; iHow: its height, 0.5 a tall one (0: small), its number, 1 seen from well outside it; iLeaf: a leaf's size, how many of its pixels, how fast the last grow in, wood's size;
// iStir: how far what hangs loosest on it swings (m; 0: it keeps still), its own beat (where in it, radians a second), how far a full wind leans its top (m); iGrid (SQUARES): cells to a block (below 0: it goes as one, and reaches so far), a leaf that stands for more, how wide its squares are, which size that is.
uniform mat4 uVP; uniform vec4 uGrid; uniform vec3 uFog; uniform float uFogDist, uFpx, uMost, uAfter; uniform vec2 uView; uniform sampler2D uPal;
in uvec4 aCell; in vec4 aInk; in vec4 aOut; in uvec2 aWays;
${EACH.map((name, i) => `layout(location = ${4 + i}) in vec4 ${name};`).join(' ')} layout(location = ${LIMB_AT}) in vec4 aLimb;
flat out uvec4 fOut;
#ifdef PYRAMID
flat out vec4 fBox;
#endif
${SPRITE_COLOUR}${MELT}${SPRITE_GLOW}${FACING_BYTES}${COVERED}${GIVE_VERTEX}${LEAN_VERTEX}
#ifdef SQUARES
${SQUARES_PLACE}
#endif
uniform float uTime;
uint toBytes(vec4 v){ uvec4 b = uvec4(v * 255.0 + 0.5); return b.x | b.y << 8 | b.z << 16 | b.w << 24; }
void main(){
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0;
  float scale = iAt.w;
  vec3 q = uGrid.xyz + vec3(aCell.xyz) * uGrid.w, e = vec3(-dot(iTurn.xy, iAt.xy), -iAt.z, (iTurn.y * iAt.x - iTurn.x * iAt.y) * iTurn.z) / scale - q;
  // From outside it, one that the rest of it always covers from this way is never drawn.
  float way = length(e.xz);
  if (iHow.w > 0.0) {
    int round = int(floor(atan(e.z, e.x) * ${f(WAYS.round / 2 / Math.PI)} + 0.5)) & ${WAYS.round - 1};
    ${WAYS.up.map((v) => `if (e.y > way * ${f(Math.tan(v))}) round += ${WAYS.round};`).join(' ')}
    if ((aWays[round >> 5] >> (round & 31) & 1u) == 0u) return;
  }
#ifdef SQUARES
  // Its whole clump sways as one, and hops as one: everything the wind does is asked of the clump's middle.
  vec3 own3 = q; ivec3 clump = ivec3(aCell.xyz) / ${GRID.clump}; q = uGrid.xyz + (vec3(clump * ${GRID.clump}) + ${f((GRID.clump - 1) / 2)}) * uGrid.w;
#endif
  float up1 = clamp(q.y / iHow.x, 0.0, 1.0);
  // What hangs swings at its foot.
  float free = iFx.w > 0.5 ? 1.0 - up1 : up1;
  float right = q.z * iTurn.z;
  vec3 off3 = iAt.xyz + vec3(iTurn.x * q.x - iTurn.y * right, iTurn.y * q.x + iTurn.x * right, q.y) * scale;
#ifdef SQUARES
  vec3 mid = off3;
#endif
  if (iStir.w > 0.0 && up1 > 0.0) off3.xy += windAt(iAt.xy + uLeanW.xy, iHow.y, iSway.xy) * (iStir.w * up1 * up1);
  off3.xy += iSway.zw * (free * mix(1.0, free, 0.4));
  if (iStir.x > 0.0) {
    // Every bough in its own time, by how loosely it hangs; its leaves tremble each for itself; struck, the tips whip after the trunk.
#ifdef SQUARES
    float loose = floor(aLimb.x * 4.0 + 0.5) * 0.25;
#else
    float loose = aLimb.x;
#endif
    float bough = aLimb.y * 6.2832, t = uTime * iStir.z + iStir.y + bough;
    vec2 wind = windAt(off3.xy + uLeanW.xy, iHow.y, iSway.xy); float blown = min(${f(SWAY.still)} + length(wind) * ${f(1 - SWAY.still)}, 1.3);
    off3 += (vec3(sin(t), cos(t * 0.83 + bough), 0.7 * sin(t * 1.37 + bough * 2.0)) * (0.5 * blown) + vec3(wind * 0.8, 0.0)) * (iStir.x * loose);
    off3.xy += iSway.zw * (loose * ${f(LIMBS.whip)} * cos(bough));
#ifndef SQUARES
    if ((int(aOut.w * 127.0 + 0.5) & 1) == 1) {
      // A shiver that runs through the leaves, so neighbours keep together.
      float own = dot(vec3(aCell.xyz), vec3(0.53, 0.41, 0.47)) + bough, b = uTime * ${f(LIMBS.beat * 2 * Math.PI)} + own;
      off3 += vec3(sin(b), sin(b * 0.79 + own * 0.6), cos(b * 1.13)) * (uGrid.w * scale * (${f(LIMBS.leaf[0])} + ${f(LIMBS.leaf[1])} * blown) * loose);
    }
#endif
    off3 += givesAt(off3, off3.z - iAt.z) * loose;
  }
#ifdef SQUARES
  vec3 sway = off3 - mid; right = own3.z * iTurn.z;
  vec3 stood = iAt.xyz + vec3(iTurn.x * own3.x - iTurn.y * right, iTurn.y * own3.x + iTurn.x * right, own3.y) * scale;
#endif
  int kind = int(aOut.w * 127.0 + 0.5);
  bool leaf = (kind & 1) == 1;
  // Leaves you walk into are brushed aside round your eyes, never made smaller.
#ifdef SQUARES
  float near = length(stood), aside = near < ${f(POINTS.part[1])} ? mix(1.0, (${f(POINTS.part[0])} + near * ${f(1 - POINTS.part[0] / POINTS.part[1])}) / max(near, 1e-3), leaf ? 1.0 : aLimb.x) : 1.0;
  stood *= aside; mid *= aside; off3 = stood + sway;
#else
  float near = length(off3);
  if (near < ${f(POINTS.part[1])}) off3 *= mix(1.0, (${f(POINTS.part[0])} + near * ${f(1 - POINTS.part[0] / POINTS.part[1])}) / max(near, 1e-3), leaf ? 1.0 : aLimb.x);
#endif
  vec4 at = uVP * vec4(off3, 1.0);
  if (at.w < 0.05) return;
  float cell = uGrid.w * scale, h = max(cell * (leaf ? iLeaf.x : iLeaf.w) * uFpx / at.w, 1.0) * 0.5;
  vec2 c0 = (at.xy / at.w * 0.5 + 0.5) * uView;
#ifdef SQUARES
${SQUARES_HOP}#endif
  if (any(lessThan(c0, vec2(-h))) || any(greaterThan(c0, uView + h))) return;
  float own = length(e), len = max(own * scale, 1e-3), whole = kind > 0 ? 1.0 : smoothstep(${f(POINTS.away[1])}, ${f(POINTS.away[0])}, dot(aOut.xyz, e) / own);
  if (leaf) whole *= clamp((iLeaf.y - float(gl_VertexID)) * iLeaf.z, 0.0, 1.0);
  if (iTurn.w < 1.0) whole *= clamp((iTurn.w * 1.3 - melts(ivec2(int(aCell.x) + int(aCell.z) * 157, int(aCell.y)))) / 0.3, 0.0, 1.0);
#ifdef SQUARES
  if (whole < 0.5) return;
#else
  if (whole <= 0.02) return;
  h *= whole;
#endif
  if (uAfter > 0.0 && covered(c0, h, at.z / at.w * 0.5 + 0.5)) return;
  // Points whose middle is out of view are dropped: one half in is held at the edge and cut to where it belongs.
  vec2 c1 = clamp(c0, vec2(0.01), uView - 0.01), off = abs(c1 - c0);
#ifdef PYRAMID
  gl_PointSize = min(uMost, 2.0 * (h + max(off.x, off.y)) + 1.0);
  // How much farther (depth buffer) its rim lies: \`deep\` cells straight away from the eye.
  float w1 = at.w * (1.0 + cell * ${f(POINTS.deep)} / len);
  fBox = vec4(c0, h, ${((FAR * NEAR) / (FAR - NEAR)).toFixed(6)} * (1.0 / at.w - 1.0 / w1));
#else
  gl_PointSize = min(uMost, 2.0 * (h - max(off.x, off.y)));
#endif
  gl_Position = vec4((c1 / uView * 2.0 - 1.0) * at.w, at.z, at.w);
  float side = aOut.z * iTurn.z;
  vec3 n = vec3(iTurn.x * aOut.x - iTurn.y * side, iTurn.y * aOut.x + iTurn.x * side, aOut.y);
  vec3 alb = spriteColour(aInk, int(iTint.w));
  float snow = fract(max(iTint.w, 0.0));
  if (snow > 0.0) alb = mix(alb, vec3(0.88, 0.91, 0.96), snow * smoothstep(0.15, 0.55, n.z));
  alb *= iTint.rgb;
  float fog = min(0.97, 1.0 - exp(-len / uFogDist));
  vec3 glow = glowOf(alb, iFx) * (1.0 - fog) + uFog * fog;
  vec4 a, b; facingBytes(alb, int(iHow.z) + ${SOLID}
#ifdef SQUARES
    + level * ${LEVEL}
#endif
    , n, float(aCell.w) / 255.0, a, b);
  fOut = uvec4(toBytes(a), toBytes(b), packHalf2x16(glow.rg), packHalf2x16(vec2(glow.b, iFx.z)));
}`;
const FS = `#version 300 es
#extension GL_EXT_conservative_depth : enable
precision highp float; precision highp int;
${SPRITE_FADE}
flat in uvec4 fOut; layout(location = 0) out vec4 o; layout(location = 1) out vec4 oAlb; layout(location = 2) out vec4 oNrm;
#ifdef PYRAMID
flat in vec4 fBox;
#ifdef GL_EXT_conservative_depth
layout(depth_greater) out highp float gl_FragDepth;
#endif
#endif
vec4 fromBytes(uint v){ return vec4(uvec4(v, v >> 8, v >> 16, v >> 24) & 255u) / 255.0; }
void main(){
#ifdef PYRAMID
  vec2 d = abs(gl_FragCoord.xy - fBox.xy), bf = unpackHalf2x16(fOut.w); float far = max(d.x, d.y) / fBox.z;
  if ((far > 1.0 && fBox.z > 0.5) || faded(bf.y)) discard;
  gl_FragDepth = gl_FragCoord.z + fBox.w * min(far * ${f(POINTS.slope / POINTS.deep)} + max(0.0, far - ${f(POINTS.whole)}) * ${f((POINTS.deep - POINTS.slope) / POINTS.deep / (1 - POINTS.whole))}, 1.0);
#else
  vec2 bf = unpackHalf2x16(fOut.w);
#endif
  oAlb = fromBytes(fOut.x); oNrm = fromBytes(fOut.y);
  o = vec4(unpackHalf2x16(fOut.z), bf.x, 1.0);
}`;
/** Program text with `PYRAMID` or `SQUARES` on, or neither. */
const kind = (text: string, on: 'PYRAMID' | 'SQUARES'): string => text.replace('precision', `#define ${on}\nprecision`);

/** One set on the card. */
interface Held {
  buf: WebGLBuffer;
  vao: WebGLVertexArrayObject;
  used: number;
  /** Its number, so things of one set can be put side by side. */
  no: number;
}

const UNIFORMS = ['uVP', 'uGrid', 'uFog', 'uFogDist', 'uFpx', 'uMost', 'uView', 'uPal', 'uAfter', 'uCover', 'uTime', 'uGive', 'uGiveW', 'uLean', 'uLeanW', 'uTilt', 'uLook'] as const;
type Prog = { prog: WebGLProgram; u: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null> | null };

export class GpuBodyPoints {
  /** With pyramids, without, and in whole squares (made once asked for). */
  private readonly progs: [Prog, Prog, Prog | null];
  private readonly data = new Float32Array(STRIDE * POINTS.max);
  private readonly of: BodyPoints[] = [];
  private readonly order: number[] = [];
  /** By thing: where it comes in the drawing (`place`), and whether it needs no pyramids. */
  private readonly key = new Float64Array(POINTS.max);
  private readonly plain = new Uint8Array(POINTS.max);
  private readonly each = new Float32Array(EACH_N * POINTS.max);
  private readonly eachBuf: WebGLBuffer;
  private readonly vp = new Float32Array(16);
  private made = 0;
  /** By set: as it is, and evened out for whole squares. */
  private readonly sets = [new Map<BodyPoints, Held>(), new Map<BodyPoints, Held>()] as const;
  private readonly mostPoint: number;
  private count = 0;
  private frame = 0;
  /** Pixels handed to the card in the last frame, and in how many draws. */
  drawn = 0;
  draws = 0;

  readonly cover: GpuCover;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.cover = new GpuCover(gl);
    this.eachBuf = gl.createBuffer() as WebGLBuffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.eachBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.each.byteLength, gl.STREAM_DRAW);
    gl.getExtension('EXT_conservative_depth'); // lets the card skip hidden pyramids too, where it can
    this.progs = [{ prog: compile(gl, kind(VS, 'PYRAMID'), kind(FS, 'PYRAMID')), u: null }, { prog: compile(gl, VS, FS), u: null }, null];
    this.mostPoint = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array | null)?.[1] ?? 64;
  }

  clear(): void {
    this.count = 0;
  }

  private hold(set: BodyPoints, even: boolean): Held {
    const sets = this.sets[even ? 1 : 0];
    let h = sets.get(set);
    if (h) return h;
    const { gl } = this;
    const buf = gl.createBuffer() as WebGLBuffer;
    const vao = gl.createVertexArray() as WebGLVertexArrayObject;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, even ? evenPoints(set) : set.data, gl.STATIC_DRAW);
    for (let a = 0; a < 4; a++) gl.enableVertexAttribArray(a);
    gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_BYTE, POINT_BYTES, 0);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, POINT_BYTES, 4);
    gl.vertexAttribPointer(2, 4, gl.BYTE, true, POINT_BYTES, 8);
    gl.vertexAttribIPointer(3, 2, gl.UNSIGNED_INT, POINT_BYTES, 12);
    gl.enableVertexAttribArray(LIMB_AT);
    gl.vertexAttribPointer(LIMB_AT, 4, gl.UNSIGNED_BYTE, true, POINT_BYTES, 20);
    for (let a = 4; a < 4 + EACH.length; a++) gl.enableVertexAttribArray(a), gl.vertexAttribDivisor(a, 1);
    sets.set(set, (h = { buf, vao, used: this.frame, no: this.made++ % 4096 }));
    return h;
  }

  /** Billboard `b` standing as `s`, number `id` in the list, its colours in row `pal` (with its snow) and its picture `tall` m high; false when there is no room. */
  add(b: Billboard, set: BodyPoints, id: number, pal: number, tall: number, s: Still, share: number): boolean {
    if (this.count >= POINTS.max) return false;
    this.of[this.count] = set;
    this.data.set([b.x, b.y, b.z, pal, b.tr, b.tg, b.tb, b.scale, b.heat, b.flash, b.fade, b.sway ?? 0, s.turn.x, s.turn.y, share, id, b.leanX ?? 0, b.leanY ?? 0, tall, 0, s.mirrored ? -1 : 1, b.hung ? 1 : 0, s.squares ? 1 : 0, s.held || 1], this.count++ * STRIDE);
    return true;
  }

  /** Whether thing `i` stands in the view at all (a wood has as many beside it as in it): a ball round it against the view's sides. */
  private seen(i: number, vp: Float32Array): boolean {
    const t = this.data;
    const q = i * STRIDE;
    const { reach, top } = this.of[i] as BodyPoints;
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

  /** In whole squares: how wide (pixels of the frame) thing `i`'s own pixel counts as. */
  private shows(i: number, off: number, fpx: number): number {
    const v = (k: number): number => this.data[i * STRIDE + k] as number;
    return ((this.of[i] as BodyPoints).cell * v(7) * fpx) / Math.hypot(off * v(23), GRID.rise * v(18));
  }

  /** What the card is told of thing `i`, the `at`th drawn; how many of its set's pixels it needs. */
  private tell(i: number, at: number, eye: { x: number; y: number; z: number }, fpx: number, sway: WindSway, give: GpuGive, grid: PixelGrid | null): number {
    const v = (k: number): number => this.data[i * STRIDE + k] as number;
    const set = this.of[i] as BodyPoints;
    const [x, y, z, scale] = [v(0), v(1), v(2), v(7)];
    const off = Math.sqrt(v(19));
    const widest = grid?.now[0] ?? 0;
    const leaf = (set.cell * scale * fpx) / Math.max(off, 0.1);
    const fine = Math.min(1, Math.max(widest ? GRID.thin : POINTS.least, leaf / (widest || POINTS.grain), Math.cbrt(POINTS.few / Math.max(1, set.n - set.wood))));
    const share = fine ** 3;
    const [square, level] = grid ? grid.size(this.shows(i, off, fpx)) : [0, 0];
    const n = set.wood + Math.ceil((set.n - set.wood) * share);
    const size = set.n < POINTS.wisp[0] && set.cell < POINTS.wisp[1] ? POINTS.wisp[2] : POINTS.size;
    // Well inside the air field round the eye nobody asks for the wind past it.
    const inside = give.blows && Math.max(Math.abs(x - eye.x), Math.abs(y - eye.y)) + set.reach * scale + 1 < SWAY.near[0];
    const [bx, by] = v(11) > 0 && !inside ? farWind(sway, x, y, v(18)) : [0, 0];
    // How far its boughs swing: less and less as its far card takes over, and not at all where nobody could see it.
    const far = v(11) * v(18) * LIMBS.swing * Math.min(1, Math.sqrt(v(18) / LIMBS.tall)) * v(14);
    const stirs = far * fpx > LIMBS.least * off ? far : 0;
    const beat = (SWAY.beat[1] + (SWAY.beat[0] - SWAY.beat[1]) * Math.min(1, v(18) / SWAY.tall)) * LIMBS.quick * 2 * Math.PI;
    this.each.set([
      x - eye.x, y - eye.y, z - eye.z, scale,
      v(12), v(13), v(20), v(14),
      bx, by, v(16), v(17),
      v(4), v(5), v(6), v(3),
      v(8), v(9), v(10), v(21),
      v(18) / scale, v(18) > SWAY.high ? 0.5 : 0, v(15), off > set.reach * scale + POINTS.beside ? 1 : 0,
      size / fine, share < 1 ? n : 1e9, 1 / ((n - set.wood) * POINTS.ease + 1), size,
      stirs, x * 0.37 + y * 0.61, beat, v(11) * v(18),
      off * GRID.round > set.reach * scale ? -set.reach * scale : GRID.block, 1 / fine, square, level,
    ], at * EACH_N);
    return n;
  }

  /** Nearest first, so the card can skip what they hide; small ones alike in one ring round you together. */
  draw(vp: Float32Array, cam: CamBasis, eye: { x: number; y: number; z: number }, env: Env, sway: WindSway, drawn: Drawn, give: GpuGive, grid: PixelGrid): void {
    const { gl, data: t, order, key, plain } = this;
    this.frame++;
    this.drawn = this.draws = 0;
    order.length = 0;
    const fpx = drawn.h / (2 * cam.tanY);
    const ahead = Math.hypot(cam.fwd[0], cam.fwd[1]) || 1;
    const lotOf = (off: number): number => POINTS.lots.reduce((n, d) => n + Number(off > d), 0);
    for (let i = 0; i < this.count; i++) {
      if (!this.seen(i, vp)) continue;
      const q = i * STRIDE;
      const set = this.of[i] as BodyPoints;
      const even = grid.now[0] > 0 && t[q + 22] === 1;
            const off = Math.sqrt((t[q + 19] = ((t[q] as number) - eye.x) ** 2 + ((t[q + 1] as number) - eye.y) ** 2));
      // In broad patches only where a square is wider than its own pixels: nearer, each of those shows as it is.
      plain[i] = even ? (this.shows(i, off, fpx) < grid.now[0] ? 2 : 3) : (set.cell * (t[q + 7] as number) * fpx) / Math.max(off, 0.1) < POINTS.flat && (t[q + 10] as number) >= 1 ? 1 : 0;
      const h = this.hold(set, plain[i] === 2);
      h.used = this.frame;
      key[i] = lotOf(off) * 1e4 + (set.n > POINTS.few ? off : Math.floor(off / POINTS.ring) * POINTS.ring + (plain[i] as number) * 0.1 + h.no * 1e-5);
      order.push(i);
    }
    for (const sets of this.sets) for (const [set, h] of sets) if (this.frame - h.used > POINTS.rest) gl.deleteBuffer(h.buf), gl.deleteVertexArray(h.vao), sets.delete(set);
    if (!order.length) return;
    order.sort((a, b) => (key[a] as number) - (key[b] as number) || (t[a * STRIDE + 19] as number) - (t[b * STRIDE + 19] as number));
    const need = order.map((i, at) => this.tell(i, at, eye, fpx, sway, give, (plain[i] as number) > 1 ? grid : null));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.eachBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.each, 0, order.length * EACH_N);
    for (let r = 0; r < 16; r++) this.vp[r] = r < 12 ? (vp[r] as number) : (vp[r - 12] as number) * eye.x + (vp[r - 8] as number) * eye.y + (vp[r - 4] as number) * eye.z + (vp[r] as number);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, give.tex);
    gl.activeTexture(gl.TEXTURE0);
    let on: Prog | null = null;
    let last: BodyPoints | null = null;
    let lot = 0;
    let covered = 0;
    for (let from = 0, to = 0; from < order.length; from = to) {
      const i = order[from] as number;
      const set = this.of[i] as BodyPoints;
      const at = Math.floor((key[i] as number) / 1e4);
      let n = 0;
      for (to = from; to < order.length; to++) {
        const o = order[to] as number;
        if (this.of[o] !== set || plain[o] !== plain[i] || Math.floor((key[o] as number) / 1e4) !== at) break;
        n = Math.max(n, need[to] as number);
        this.drawn += need[to] as number;
      }
      if (at > lot) {
        lot = at;
        if (from) (covered = 1), this.cover.take(drawn, 2);
        on = last = null;
      }
      const use = this.progs[Math.min(2, plain[i] as number) as 0 | 1 | 2] ?? (this.progs[2] = { prog: compile(gl, kind(VS, 'SQUARES'), kind(FS, 'SQUARES')), u: null });
      const u = (use.u ??= Object.fromEntries(UNIFORMS.map((n) => [n, loc(gl, use.prog, n)])) as NonNullable<Prog['u']>);
      if (use !== on) {
        on = use;
        last = null;
        gl.useProgram(use.prog);
        gl.uniform1i(u.uPal, 1);
        gl.uniform1i(u.uCover, 2);
        gl.uniform1i(u.uGive, 3);
        gl.uniform3f(u.uGiveW, eye.x - give.x, eye.y - give.y, give.on ? 1 : 0);
        give.bindLean(u.uLean, u.uLeanW, 4, eye.x, eye.y);
        gl.uniform1f(u.uTime, sway.lean[2] as number);
        gl.uniform1f(u.uAfter, covered);
        gl.uniform3f(u.uFog, env.fog[0] / 255, env.fog[1] / 255, env.fog[2] / 255);
        gl.uniform1f(u.uFogDist, env.fogDist);
        gl.uniform1f(u.uFpx, fpx);
        gl.uniform3f(u.uLook, cam.fwd[0] / ahead, cam.fwd[1] / ahead, cam.tanY * cam.aspect);
        gl.uniform1f(u.uTilt, Math.round(Math.asin(cam.fwd[2]) / GRID.tilt) * GRID.tilt);
        gl.uniform1f(u.uMost, this.mostPoint);
        gl.uniform2f(u.uView, drawn.w, drawn.h);
        gl.uniformMatrix4fv(u.uVP, false, this.vp);
      }
      if (set !== last) {
        gl.bindVertexArray(this.hold((last = set), plain[i] === 2).vao);
        gl.uniform4f(u.uGrid, set.at[0], set.at[1], set.at[2], set.cell);
      }
      EACH.forEach((_, k) => gl.vertexAttribPointer(4 + k, 4, gl.FLOAT, false, EACH_N * 4, (from * EACH_N + k * 4) * 4));
      gl.drawArraysInstanced(gl.POINTS, 0, n, to - from);
      this.draws++;
    }
    gl.bindVertexArray(null);
  }
}
