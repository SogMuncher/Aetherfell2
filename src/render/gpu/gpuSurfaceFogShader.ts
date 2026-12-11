// The surface fog's shaders: walls and where fog lies, the stable-fluid steps (advect, swirl, stir, pressure, carried fog) and the sheet over the ground.
import { CONTENT } from '../../content';
import { MAX_STIRS } from '../vfx/fogStirs';
import { GPU_SOLID } from './gpuSolid';
import { LIGHT_LIST } from './gpuLight';
import { WATER_SHADER } from './gpuWater';

const F = CONTENT.surfaceFog;
const S = GPU_SOLID.size;
const H = GPU_SOLID.height;
/** Fluid cells across the field. */
export const FOG_N = Math.round(F.span / F.cell);
/** Sheet vertices every this many metres. */
export const SHEET_STEP = 0.5;
const f1 = (v: number): string => v.toFixed(4);

export const FOG_VS = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const NOISE = `
float hash(vec2 p){ uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334677u, 3812015801u); return float((q.x ^ q.y) * 1597334677u) / 4294967295.0; }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
const float N = ${FOG_N}.0; const float CELL = ${f1(F.cell)};
out vec4 o;
${NOISE}`;

const SOLID = `
uniform highp sampler3D uSolid; uniform highp sampler2D uGround; uniform ivec3 uSolid0;
int solidAt(ivec3 c){ ivec3 q = c - uSolid0; if (any(lessThan(q, ivec3(0))) || any(greaterThanEqual(q, ivec3(${S}, ${S}, ${H})))) return 0; return int(texelFetch(uSolid, q, 0).r * 255.0 + 0.5); }
float groundAt(vec2 p){ vec2 g = clamp(p - vec2(uSolid0.xy), vec2(0.0), vec2(${S}.0)); return texture(uGround, (g + 0.5) / ${S + 1}.0).r + float(uSolid0.z); }`;

// Water depth over the ground (CPU texture, 1 m texels from the field's corner); needs uFog0 and SOLID.
const WET = `
uniform sampler2D uDepth;
float wetAt(vec2 p){ return texture(uDepth, (p - uFog0 + 0.5) / ${f1(F.span + 1)}).r; }
float topAt(vec2 p){ return groundAt(p) + wetAt(p); }`;

/** Per cell: r = wall (1), g = how much fog lies here (the CPU's amount + the low fog level, broken into banks and gaps). */
export const WALLS_FS = (fogAt: string): string => `${HEAD}
${SOLID}
uniform sampler3D uFogTex; uniform vec4 uFW; uniform float uFCell; uniform vec2 uFDrift;
${fogAt}
uniform sampler2D uAmount; uniform float uLive; uniform vec2 uFog0;
${WET}
void main(){
  vec2 p = uFog0 + gl_FragCoord.xy * CELL; float g = groundAt(p);
  bool wall = solidAt(ivec3(floor(p), int(floor(g + 0.4)))) != 0 || solidAt(ivec3(floor(p), int(floor(g + 1.1)))) != 0;
  float live = uFW.w > 0.5 ? fogAt(vec3(p - uFDrift, g + 2.0)) * uLive : 0.0;
  vec2 q = p / ${f1(F.banks.size)}; float bank = smoothstep(0.25, 0.75, vnoise(q) * 0.65 + vnoise(q * 2.7 + 5.3) * 0.35);
  float a = clamp(texture(uAmount, gl_FragCoord.xy / N).r + live, 0.0, 1.0) * (1.0 - ${f1(F.banks.depth)} + ${f1(2 * F.banks.depth)} * bank);
  // Slope of the top surface (water counts), or fog pours into river and lake beds and heaps there.
  vec2 sl = vec2(topAt(p + vec2(0.5, 0.0)) - topAt(p - vec2(0.5, 0.0)), topAt(p + vec2(0.0, 0.5)) - topAt(p - vec2(0.0, 0.5)));
  o = vec4(wall ? 1.0 : 0.0, a, clamp(sl, -1.0, 1.0) * 0.5 + 0.5);
}`;

const READ = `
uniform sampler2D uVel, uWalls; uniform vec2 uShift;
bool inField(vec2 c){ return c.x >= 0.0 && c.y >= 0.0 && c.x < N && c.y < N; }
// Old fields are read where this cell was before the field moved (uShift cells); new cells start still.
vec2 velAt(vec2 c){ return inField(c) ? texture(uVel, c / N).xy : vec2(0.0); }
bool wallAt(vec2 c){ return inField(c) && texelFetch(uWalls, ivec2(c), 0).r > 0.5; }
// Fog is heavier than air: it slides down the ground's slope (walls' b, a) on its own.
vec2 driftAt(ivec2 c){ c = clamp(c, ivec2(0), ivec2(int(N) - 1)); return -(texelFetch(uWalls, c, 0).ba * 2.0 - 1.0) * ${f1(F.downhill)}; }
// 1 when no wall stands between cell c and a stir at s (cells): a blast behind a wall leaves this side be.
float openTo(vec2 c, vec2 s){ vec2 d = s - c; float n = min(ceil(length(d) * CELL * 2.0), 16.0);
  for (float i = 1.0; i < 16.0; i++){ if (i >= n) break; if (wallAt(c + d * (i / n))) return 0.0; } return 1.0; }`;

// The swirl pattern (dye) the air carries: it winds into spirals round eddies and slowly returns to this world-fixed pattern.
const DYE = `
uniform vec2 uOrg;
float dyeAt(vec2 c){ vec2 q = (uOrg + c * CELL) / ${f1(F.dye.size)}; return smoothstep(0.2, 0.8, vnoise(q) * 0.6 + vnoise(q * 1.9 + 4.1) * 0.4); }`;

// Per stir: a = x, y, reach, heat clear; b = push x, push y, outward push, own pattern. The outward push is a source in the
// pressure solve, so the air itself blows out and carries the fog (heaped where it slows); lump() makes each one uneven.
const STIRS = `
uniform vec4 uStirs[${MAX_STIRS * 2}]; uniform int uStirN;
float lump(vec2 e, float seed){ return vnoise(e / (length(e) + 1e-3) * 1.7 + seed) * 2.0 - 1.0; }
float sourceAt(vec2 c){
  float r = 0.0; vec2 pm = c * CELL;
  for (int i = 0; i < ${MAX_STIRS}; i++){
    if (i >= uStirN) break;
    vec4 a = uStirs[i * 2]; vec4 b = uStirs[i * 2 + 1]; if (b.z <= 0.0) continue; vec2 e = pm - a.xy; float rr = a.z * a.z;
    float g = exp(-dot(e, e) / rr); if (g < 0.01) continue;
    g *= openTo(c, a.xy / CELL) * (1.0 + ${f1(F.lumps)} * lump(e, b.w));
    r += b.z / a.z * (2.0 - 2.0 * dot(e, e) / rr) * g;
  }
  return r;
}`;

export const CURL_FS = `${HEAD}
uniform sampler2D uVel;
vec2 v(ivec2 c){ return texelFetch(uVel, clamp(c, ivec2(0), ivec2(int(N) - 1)), 0).xy; }
void main(){ ivec2 c = ivec2(gl_FragCoord.xy); o = vec4(0.5 * ((v(c + ivec2(1, 0)).y - v(c - ivec2(1, 0)).y) - (v(c + ivec2(0, 1)).x - v(c - ivec2(0, 1)).x)), 0.0, 0.0, 1.0); }`;

export const VEL_FS = `${HEAD}
${READ}
${STIRS}
uniform sampler2D uCurl; uniform float uDt, uSettle, uSwirl, uTime; uniform vec2 uWind, uOrg;
float curlAt(vec2 c){ return inField(c) ? texelFetch(uCurl, ivec2(c), 0).r : 0.0; }
vec2 vt(vec2 i){ return inField(i) ? texelFetch(uVel, ivec2(i), 0).xy : vec2(0.0); }
vec4 cr(float t){ float t2 = t * t, t3 = t2 * t; return 0.5 * vec4(-t3 + 2.0 * t2 - t, 3.0 * t3 - 5.0 * t2 + 2.0, -3.0 * t3 + 4.0 * t2 + t, t3 - t2); }
// Catmull-Rom back trace kept within its four middle cells: a bilinear one blurs every swirl away within a second or two.
vec2 velCubic(vec2 p){
  p -= 0.5; vec2 i = floor(p), f = p - i; vec4 wx = cr(f.x), wy = cr(f.y); vec2 r = vec2(0.0);
  for (int y = 0; y < 4; y++){ vec2 row = vec2(0.0);
    for (int x = 0; x < 4; x++) row += vt(i + vec2(x - 1, y - 1) + 0.5) * wx[x];
    r += row * wy[y]; }
  vec2 s0 = vt(i + 0.5), s1 = vt(i + vec2(1.5, 0.5)), s2 = vt(i + vec2(0.5, 1.5)), s3 = vt(i + 1.5);
  return clamp(r, min(min(s0, s1), min(s2, s3)), max(max(s0, s1), max(s2, s3)));
}
void main(){
  vec2 c = gl_FragCoord.xy;
  if (wallAt(c)) { o = vec4(0.0); return; }
  vec2 q = c + uShift;
  vec2 bk = q - velAt(q) * uDt / CELL;
  // A touch of blur on the finest scale only: the shared-grid pressure solve can't see cell-sized checkers, and the swirl keeping would feed them.
  vec2 nb = 0.25 * (velAt(bk + vec2(1, 0)) + velAt(bk - vec2(1, 0)) + velAt(bk + vec2(0, 1)) + velAt(bk - vec2(0, 1)));
  vec2 v = mix(velCubic(bk), nb, 0.15);
  // Keep the small swirls alive (vorticity confinement): numerical blur would flatten them in a second.
  vec2 g = vec2(abs(curlAt(q + vec2(1, 0))) - abs(curlAt(q - vec2(1, 0))), abs(curlAt(q + vec2(0, 1))) - abs(curlAt(q - vec2(0, 1))));
  v += uSwirl * vec2(g.y, -g.x) / (length(g) + 1e-4) * curlAt(q) * uDt;
  // A slow breeze of eddies (the curl of drifting noise) keeps still air from ever lying dead.
  vec2 pm = c * CELL; vec2 bq = (uOrg + pm) / ${f1(F.breeze.size)} + uTime * vec2(0.031, -0.023);
  vec2 bg = vec2(vnoise(bq + vec2(0.3, 0)) - vnoise(bq - vec2(0.3, 0)), vnoise(bq + vec2(0, 0.3)) - vnoise(bq - vec2(0, 0.3))) / 0.6;
  v += vec2(bg.y, -bg.x) * ${f1(F.breeze.push)} * uDt;
  v += (uWind - v) * (1.0 - exp(-uDt * uSettle));
  float k = min(1.0, uDt * 10.0);
  for (int i = 0; i < ${MAX_STIRS}; i++){
    if (i >= uStirN) break;
    vec4 a = uStirs[i * 2]; vec4 b = uStirs[i * 2 + 1]; vec2 d = pm - a.xy;
    float w = exp(-dot(d, d) / (a.z * a.z)); if (w < 0.02) continue;
    w *= openTo(c, a.xy / CELL);
    // Eddies shed round every push: a turning shove, uneven by direction, so pushed fog curls instead of leaving a round blob.
    float dl = max(length(d), 0.05); vec2 t = vec2(-d.y, d.x) / dl;
    float sw = ${f1(F.eddies)} * lump(d, b.w + 17.0) * (length(b.xy) + b.z);
    v += (b.xy + d / dl * b.z * (1.0 + ${f1(F.lumps)} * lump(d, b.w)) + t * sw - v) * w * k;
  }
  o = vec4(clamp(v, vec2(-20.0), vec2(20.0)), 0.0, 1.0);
}`;

const NEAR = `
uniform sampler2D uVel, uWalls;
bool wallAt(ivec2 c){ return texelFetch(uWalls, c, 0).r > 0.5; }
bool outAt(ivec2 c){ return c.x < 0 || c.y < 0 || c.x >= int(N) || c.y >= int(N); }`;

// Walls let nothing through them: their side counts as still air.
export const DIV_FS = `${HEAD}
${READ}
${STIRS}
vec2 v(ivec2 c, vec2 own){ if (!inField(vec2(c))) return own; if (wallAt(vec2(c))) return vec2(0.0); return texelFetch(uVel, c, 0).xy; }
void main(){ ivec2 c = ivec2(gl_FragCoord.xy); vec2 m = texelFetch(uVel, c, 0).xy;
  float div = 0.5 * ((v(c + ivec2(1, 0), m).x - v(c - ivec2(1, 0), m).x) + (v(c + ivec2(0, 1), m).y - v(c - ivec2(0, 1), m).y));
  float src = sourceAt(gl_FragCoord.xy); o = vec4(div - src * CELL, src, 0.0, 1.0); }`;

export const SOLVE_FS = `${HEAD}
${NEAR}
uniform sampler2D uP, uDiv;
float p(ivec2 c, float own){ if (outAt(c)) return 0.0; if (wallAt(c)) return own; return texelFetch(uP, c, 0).r; }
void main(){ ivec2 c = ivec2(gl_FragCoord.xy); float m = texelFetch(uP, c, 0).r;
  o = vec4(0.25 * (p(c + ivec2(1, 0), m) + p(c - ivec2(1, 0), m) + p(c + ivec2(0, 1), m) + p(c - ivec2(0, 1), m) - texelFetch(uDiv, c, 0).r), 0.0, 0.0, 1.0); }`;

export const GRAD_FS = `${HEAD}
${NEAR}
uniform sampler2D uP;
float p(ivec2 c, float own){ if (outAt(c)) return 0.0; if (wallAt(c)) return own; return texelFetch(uP, c, 0).r; }
void main(){ ivec2 c = ivec2(gl_FragCoord.xy); if (wallAt(c)) { o = vec4(0.0); return; } float m = texelFetch(uP, c, 0).r;
  o = vec4(texelFetch(uVel, c, 0).xy - 0.5 * vec2(p(c + ivec2(1, 0), m) - p(c - ivec2(1, 0), m), p(c + ivec2(0, 1), m) - p(c - ivec2(0, 1), m)), 0.0, 1.0); }`;

/** Fog carried by the air plus its own shove, traced back (first half of MacCormack). */
export const ADV_FS = `${HEAD}
${READ}
${STIRS}
${DYE}
uniform sampler2D uDen; uniform float uDt;
void main(){
  vec2 c = gl_FragCoord.xy; vec4 w = texelFetch(uWalls, ivec2(c), 0);
  if (w.r > 0.5) { o = vec4(0.0); return; }
  vec2 b = c + uShift - (texture(uVel, c / N).xy + driftAt(ivec2(c))) * uDt / CELL;
  o = vec4(inField(b) ? texture(uDen, b / N).rg : vec2(w.g, dyeAt(c)), 0.0, 1.0);
}`;

// Shoved fog piles up where the shove slows and leaves a hollow where it starts (the -d div term);
// piles slump outward (d^2 spreading, like a heavy layer) and the hollow refills from round it.
export const DENS_FS = `${HEAD}
${READ}
${STIRS}
${DYE}
uniform sampler2D uDen, uFwd, uSrc; uniform float uDt, uGather, uThin;
float fw(ivec2 c, float own){ if (c.x < 0 || c.y < 0 || c.x >= int(N) || c.y >= int(N) || texelFetch(uWalls, c, 0).r > 0.5) return own; return texelFetch(uFwd, c, 0).r; }
vec2 old(vec2 c){ return texelFetch(uDen, clamp(ivec2(c), ivec2(0), ivec2(int(N) - 1)), 0).rg; }
void main(){
  vec2 c = gl_FragCoord.xy; ivec2 ci = ivec2(c); vec4 w = texelFetch(uWalls, ci, 0);
  if (w.r > 0.5) { o = vec4(0.0); return; }
  vec2 V = (texture(uVel, c / N).xy + driftAt(ci)) * uDt / CELL;
  vec2 f2 = texelFetch(uFwd, ci, 0).rg, d2 = f2;
  vec2 q = c + uShift, b = q - V;
  if (inField(q) && inField(b)) {
    // MacCormack: undo the blur of the back trace, kept within the four cells it read so it never rings.
    d2 = f2 + 0.5 * (texture(uDen, q / N).rg - texture(uFwd, (c + V) / N).rg);
    vec2 b0 = floor(b - 0.5);
    vec2 s0 = old(b0), s1 = old(b0 + vec2(1, 0)), s2 = old(b0 + vec2(0, 1)), s3 = old(b0 + vec2(1, 1));
    d2 = clamp(d2, min(min(s0, s1), min(s2, s3)), max(max(s0, s1), max(s2, s3)));
  }
  float fh = f2.x;
  float sink = 0.5 / CELL * (driftAt(ci + ivec2(1, 0)).x - driftAt(ci - ivec2(1, 0)).x + driftAt(ci + ivec2(0, 1)).y - driftAt(ci - ivec2(0, 1)).y);
  float d = d2.x * exp(-(texelFetch(uSrc, ci, 0).g + sink) * uDt);
  // Spirals wound finer than a cell would only alias into hatching: blur the dye a little.
  vec4 dn = vec4(texelFetch(uFwd, clamp(ci + ivec2(1, 0), ivec2(0), ivec2(int(N) - 1)), 0).g, texelFetch(uFwd, clamp(ci - ivec2(1, 0), ivec2(0), ivec2(int(N) - 1)), 0).g,
    texelFetch(uFwd, clamp(ci + ivec2(0, 1), ivec2(0), ivec2(int(N) - 1)), 0).g, texelFetch(uFwd, clamp(ci - ivec2(0, 1), ivec2(0), ivec2(int(N) - 1)), 0).g);
  float dye = mix(d2.y, dot(dn, vec4(0.25)), min(1.0, uDt * 2.5));
  dye += (dyeAt(c) - dye) * (1.0 - exp(-uDt * ${f1(F.dye.relax)}));
  vec4 nb = vec4(fw(ci + ivec2(1, 0), fh), fw(ci - ivec2(1, 0), fh), fw(ci + ivec2(0, 1), fh), fw(ci - ivec2(0, 1), fh));
  // Explicit spreading: capped where one step would overshoot (fine cells and thick heaps), or it rings into checkers.
  d += min(${f1(F.slump / 2)} * uDt / (CELL * CELL), 0.1 / max(fh, 0.05)) * (dot(nb, nb) - 4.0 * fh * fh);
  d += (w.g - d) * (1.0 - exp(-uDt * (d < w.g ? uGather : uThin)));
  vec2 pm = c * CELL; float k = min(1.0, uDt * 10.0);
  for (int i = 0; i < ${MAX_STIRS}; i++){
    if (i >= uStirN) break;
    vec4 a = uStirs[i * 2]; if (a.w <= 0.0) continue; vec2 e = pm - a.xy;
    d *= 1.0 - a.w * exp(-dot(e, e) / (a.z * a.z)) * k * openTo(c, a.xy / CELL);
  }
  o = vec4(clamp(d, 0.0, 3.0), clamp(dye, 0.0, 1.0), 0.0, 1.0);
}`;

/** The sheet: a 1 m grid laid on the field's ground heights, `lift` over it. */
export const SHEET_VS = `#version 300 es
precision highp float; precision highp sampler3D;
layout(location = 0) in vec2 aAt;
${SOLID}
uniform mat4 uVP; uniform vec3 uEye0; uniform sampler2D uDen; uniform vec2 uWind, uFog0;
${WET}
${WATER_SHADER}
${NOISE}
float shownAt(vec2 uv){ vec2 t = texture(uDen, uv).rg; return t.x * (${f1(1 - F.dye.depth)} + ${f1(2 * F.dye.depth)} * t.y); }
out vec2 vLocal; out vec3 vRel;
void main(){
  vec2 p = uFog0 + aAt * ${f1(SHEET_STEP)}; vec2 uv = aAt * ${f1(SHEET_STEP / F.span)}, e = vec2(${f1(0.35 / F.span)}, 0.0);
  // The fog swells over its heaps and swirls and rolls with the wind; sampled wide so the 1 m grid's corners never show as peaks.
  float den = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) den += shownAt(uv + vec2(i, j) * e.x) * (i == 0 && j == 0 ? 0.2 : (i == 0 || j == 0 ? 0.125 : 0.075));
  vec2 nq = (p - uWind * uTime) / ${f1(F.heave.size)} + vec2(uTime * 0.05, -uTime * 0.04);
  float roll = vnoise(nq) * 0.65 + vnoise(nq * 2.1 + 3.3) * 0.35;
  // Thin fog lies flat on the ground; only where it gathers thick does it stand up.
  float body = smoothstep(${f1(F.heave.from)}, 1.2, den);
  // Over water it floats on the surface and rides its waves, splash rings and wakes, a little higher so the two never cross.
  float wd = wetAt(p);
  float wl = wd + smoothstep(0.0, 0.15, wd) * (waterLift(p, vec2(0.0), length(p - uEye0.xy)) + ${f1(F.overWater)});
  // Over open water it lies as flat sea smoke, not dunes.
  body *= mix(1.0, ${f1(F.calmOnWater)}, smoothstep(0.01, 0.3, wd));
  vec3 w = vec3(p, groundAt(p) + wl + ${f1(F.lift)} + body * (${f1(F.heave.den)} + ${f1(F.heave.wind)} * roll));
  vLocal = aAt * ${f1(SHEET_STEP)}; vRel = w - uEye0;
  gl_Position = uVP * vec4(vRel, 1.0);
}`;

export const SHEET_FS = `${HEAD}
in vec2 vLocal; in vec3 vRel;
uniform sampler2D uDen, uVel; uniform vec3 uEye0, uCol, uAmb, uSun, uSunDir; uniform float uTime, uFade, uPixel; uniform vec2 uFog0;
${LIGHT_LIST}
float shownAt(vec2 uv){ vec2 t = texture(uDen, uv).rg; return t.x * (${f1(1 - F.dye.depth)} + ${f1(2 * F.dye.depth)} * t.y); }
float wisps(vec2 p){ return vnoise(p) * 0.68 + vnoise(p * 2.3 + 7.1) * 0.32; }
// Smeared along the flow (taps down the velocity), so moving fog shows fine streaks that follow its swirls.
float streaks(vec2 p, vec2 a){ return (wisps(p - a) + wisps(p) + wisps(p + a)) / 3.0; }
void main(){
  // Pixel look: read everything at the ground textures' own pixel (16 per metre).
  vec2 loc = uPixel > 0.5 ? (floor(vLocal * 16.0) + 0.5) / 16.0 : vLocal;
  vec2 uv = loc / ${f1(F.span)}; float den = shownAt(uv);
  float edge = 1.0 - smoothstep(2.0, uFade, length(vRel.xy));
  if (den * edge < 0.01) discard;
  // Wisps ride the flow: two copies drifting with it, half a cycle apart, each faded in as the other resets.
  // Flow averaged over a metre: round an eddy's core the turning vectors cancel, so wisps there stay put instead of pinching.
  float h = 0.5 / ${f1(F.span)};
  vec2 v = 0.25 * (texture(uVel, uv + vec2(h, 0)).xy + texture(uVel, uv - vec2(h, 0)).xy + texture(uVel, uv + vec2(0, h)).xy + texture(uVel, uv - vec2(0, h)).xy);
  v *= min(1.0, 2.0 / (length(v) + 1e-4)); vec2 wp = uFog0 + loc; vec2 w = (wp - floor(wp / 512.0) * 512.0) / ${f1(F.wisp)};
  float t0 = fract(uTime * 0.25), t1 = fract(uTime * 0.25 + 0.5);
  vec2 sa = v * ${f1(F.streak / F.wisp)};
  float a0 = streaks(w - v * t0 * 1.5 / ${f1(F.wisp)}, sa), a1 = streaks(w + 31.7 - v * t1 * 1.5 / ${f1(F.wisp)}, sa);
  float wisp = smoothstep(0.15, 0.85, mix(a0, a1, abs(t0 * 2.0 - 1.0)));
  // Thin fog frays into wisps, thick fog keeps its body.
  // Piles look full, never blown out: a soft cap on how much fog shows.
  float raw = den; den = ${f1(F.cap)} * (1.0 - exp(-raw / ${f1(F.cap)}));
  float thick = den * (1.0 - ${f1(F.wispy)} * (1.0 - wisp) * (1.0 - 0.5 * min(den, 1.0)));
  if (thick * edge < 0.005) discard;
  // The fog's top as a surface (its depth is the density) so heaps and hollows catch the light.
  float e = 1.0 / N; vec2 gr = vec2(shownAt(uv + vec2(e, 0)) - shownAt(uv - vec2(e, 0)), shownAt(uv + vec2(0, e)) - shownAt(uv - vec2(0, e)));
  gr *= exp(-raw / ${f1(F.cap)});
  vec3 n = normalize(vec3(-gr * ${f1(F.relief / (2 * F.cell))}, 1.0));
  float s = max(abs(normalize(vRel).z), ${f1(1 / F.grazing)});
  float a = (1.0 - exp(-${f1(F.thick)} * thick * (0.35 + 0.65 * min(thick, 1.5)) / s)) * edge;
  vec3 sun = uSun * smoothstep(-0.05, 0.15, uSunDir.z) * (0.35 + 0.65 * max(dot(n, uSunDir), 0.0));
  vec3 lamps = lightsFacing(vRel + uEye0 + vec3(0.0, 0.0, 0.2 + 0.3 * min(thick, 1.5)), n, 0.35) * ${f1(F.glow)};
  // Thick fog scatters more and looks whiter; thin fog lets the ground's dark through.
  // Swirls get a faint pale rim where the fog's edge is steep, so their shapes read.
  float body = 0.45 + 0.65 * smoothstep(0.05, 1.0, thick) + ${f1(F.rim)} * smoothstep(0.05, 0.3, length(gr));
  vec3 col = uCol * (uAmb * (0.55 + 0.45 * n.z) + sun + lamps + ${f1(F.shine)}) * body;
  if (uPixel > 0.5) { a = floor(a * 16.0 + 0.5) / 16.0; col = floor(col * 24.0 + 0.5) / 24.0; }
  o = vec4(col, a);
}`;
