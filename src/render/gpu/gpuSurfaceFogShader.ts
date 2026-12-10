// The surface fog's shaders: walls and where fog lies, the stable-fluid steps (advect, swirl, stir, pressure, carried fog) and the sheet over the ground.
import { CONTENT } from '../../content';
import { MAX_STIRS } from '../vfx/fogStirs';
import { GPU_SOLID } from './gpuSolid';
import { LIGHT_LIST } from './gpuLight';

const F = CONTENT.surfaceFog;
const S = GPU_SOLID.size;
const H = GPU_SOLID.height;
/** Fluid cells across the field. */
export const FOG_N = Math.round(S / F.cell);
const f1 = (v: number): string => v.toFixed(4);

export const FOG_VS = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
const float N = ${FOG_N}.0; const float CELL = ${f1(F.cell)};
out vec4 o;
float hash(vec2 p){ uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334677u, 3812015801u); return float((q.x ^ q.y) * 1597334677u) / 4294967295.0; }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

const SOLID = `
uniform highp sampler3D uSolid; uniform highp sampler2D uGround; uniform ivec3 uSolid0;
int solidAt(ivec3 c){ ivec3 q = c - uSolid0; if (any(lessThan(q, ivec3(0))) || any(greaterThanEqual(q, ivec3(${S}, ${S}, ${H})))) return 0; return int(texelFetch(uSolid, q, 0).r * 255.0 + 0.5); }
float groundAt(vec2 p){ vec2 g = clamp(p - vec2(uSolid0.xy), vec2(0.0), vec2(${S}.0)); return texture(uGround, (g + 0.5) / ${S + 1}.0).r + float(uSolid0.z); }`;

/** Per cell: r = wall (1), g = how much fog lies here (the CPU's amount + the low fog level, broken into banks and gaps). */
export const WALLS_FS = (fogAt: string): string => `${HEAD}
${SOLID}
uniform sampler3D uFogTex; uniform vec4 uFW; uniform float uFCell; uniform vec2 uFDrift;
${fogAt}
uniform sampler2D uAmount; uniform float uLive;
void main(){
  vec2 p = vec2(uSolid0.xy) + gl_FragCoord.xy * CELL; float g = groundAt(p);
  bool wall = solidAt(ivec3(floor(p), int(floor(g + 0.4)))) != 0 || solidAt(ivec3(floor(p), int(floor(g + 1.1)))) != 0;
  float live = uFW.w > 0.5 ? fogAt(vec3(p - uFDrift, g + 2.0)) * uLive : 0.0;
  vec2 q = p / ${f1(F.banks.size)}; float bank = smoothstep(0.25, 0.75, vnoise(q) * 0.65 + vnoise(q * 2.7 + 5.3) * 0.35);
  float a = clamp(texture(uAmount, gl_FragCoord.xy / N).r + live, 0.0, 1.0) * (1.0 - ${f1(F.banks.depth)} + ${f1(2 * F.banks.depth)} * bank);
  o = vec4(wall ? 1.0 : 0.0, a, 0.0, 1.0);
}`;

const READ = `
uniform sampler2D uVel, uWalls; uniform vec2 uShift;
bool inField(vec2 c){ return c.x >= 0.0 && c.y >= 0.0 && c.x < N && c.y < N; }
// Old fields are read where this cell was before the field moved (uShift cells); new cells start still.
vec2 velAt(vec2 c){ return inField(c) ? texture(uVel, c / N).xy : vec2(0.0); }
bool wallAt(vec2 c){ return inField(c) && texelFetch(uWalls, ivec2(c), 0).r > 0.5; }`;

// Per stir: a = x, y, reach, heat clear; b = push x, push y, outward push. pushAt = the fog's own shove (xy) and its spread (z).
const STIRS = `
uniform vec4 uStirs[${MAX_STIRS * 2}]; uniform int uStirN;
vec3 pushAt(vec2 pm){
  vec3 r = vec3(0.0);
  for (int i = 0; i < ${MAX_STIRS}; i++){
    if (i >= uStirN) break;
    vec4 a = uStirs[i * 2]; vec4 b = uStirs[i * 2 + 1]; vec2 e = pm - a.xy; float rr = a.z * a.z;
    float g = exp(-dot(e, e) / rr); if (g < 0.01) continue;
    r += vec3(b.xy + b.z * e / a.z, dot(b.xy, -2.0 * e / rr) + b.z / a.z * (2.0 - 2.0 * dot(e, e) / rr)) * g;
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
void main(){
  vec2 c = gl_FragCoord.xy;
  if (wallAt(c)) { o = vec4(0.0); return; }
  vec2 q = c + uShift;
  vec2 v = velAt(q - velAt(q) * uDt / CELL);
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
    v += (b.xy + d / max(length(d), 0.05) * b.z - v) * w * k;
  }
  o = vec4(clamp(v, vec2(-20.0), vec2(20.0)), 0.0, 1.0);
}`;

const NEAR = `
uniform sampler2D uVel, uWalls;
bool wallAt(ivec2 c){ return texelFetch(uWalls, c, 0).r > 0.5; }
bool outAt(ivec2 c){ return c.x < 0 || c.y < 0 || c.x >= int(N) || c.y >= int(N); }`;

// Walls let nothing through them: their side counts as still air.
export const DIV_FS = `${HEAD}
${NEAR}
vec2 v(ivec2 c, vec2 own){ if (outAt(c)) return own; if (wallAt(c)) return vec2(0.0); return texelFetch(uVel, c, 0).xy; }
void main(){ ivec2 c = ivec2(gl_FragCoord.xy); vec2 m = texelFetch(uVel, c, 0).xy;
  o = vec4(0.5 * ((v(c + ivec2(1, 0), m).x - v(c - ivec2(1, 0), m).x) + (v(c + ivec2(0, 1), m).y - v(c - ivec2(0, 1), m).y)), 0.0, 0.0, 1.0); }`;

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
uniform sampler2D uDen; uniform float uDt;
void main(){
  vec2 c = gl_FragCoord.xy; vec4 w = texelFetch(uWalls, ivec2(c), 0);
  if (w.r > 0.5) { o = vec4(0.0); return; }
  vec2 b = c + uShift - (texture(uVel, c / N).xy + pushAt(c * CELL).xy) * uDt / CELL;
  o = vec4(inField(b) ? texture(uDen, b / N).r : w.g, 0.0, 0.0, 1.0);
}`;

// Shoved fog piles up where the shove slows and leaves a hollow where it starts (the -d div term);
// piles slump outward (d^2 spreading, like a heavy layer) and the hollow refills from round it.
export const DENS_FS = `${HEAD}
${READ}
${STIRS}
uniform sampler2D uDen, uFwd; uniform float uDt, uGather, uThin;
float fw(ivec2 c, float own){ if (c.x < 0 || c.y < 0 || c.x >= int(N) || c.y >= int(N) || texelFetch(uWalls, c, 0).r > 0.5) return own; return texelFetch(uFwd, c, 0).r; }
float old(vec2 c){ return texelFetch(uDen, clamp(ivec2(c), ivec2(0), ivec2(int(N) - 1)), 0).r; }
void main(){
  vec2 c = gl_FragCoord.xy; ivec2 ci = ivec2(c); vec4 w = texelFetch(uWalls, ci, 0);
  if (w.r > 0.5) { o = vec4(0.0); return; }
  vec3 pu = pushAt(c * CELL); vec2 V = (texture(uVel, c / N).xy + pu.xy) * uDt / CELL;
  float fh = texelFetch(uFwd, ci, 0).r, d = fh;
  vec2 q = c + uShift, b = q - V;
  if (inField(q) && inField(b)) {
    // MacCormack: undo the blur of the back trace, kept within the four cells it read so it never rings.
    d = fh + 0.5 * (texture(uDen, q / N).r - texture(uFwd, (c + V) / N).r);
    vec2 b0 = floor(b - 0.5);
    float s0 = old(b0), s1 = old(b0 + vec2(1, 0)), s2 = old(b0 + vec2(0, 1)), s3 = old(b0 + vec2(1, 1));
    d = clamp(d, min(min(s0, s1), min(s2, s3)), max(max(s0, s1), max(s2, s3)));
  }
  d *= exp(-pu.z * uDt);
  vec4 nb = vec4(fw(ci + ivec2(1, 0), fh), fw(ci - ivec2(1, 0), fh), fw(ci + ivec2(0, 1), fh), fw(ci - ivec2(0, 1), fh));
  d += ${f1(F.slump / 2)} * uDt / (CELL * CELL) * (dot(nb, nb) - 4.0 * fh * fh);
  d += (w.g - d) * (1.0 - exp(-uDt * (d < w.g ? uGather : uThin)));
  vec2 pm = c * CELL; float k = min(1.0, uDt * 10.0);
  for (int i = 0; i < ${MAX_STIRS}; i++){
    if (i >= uStirN) break;
    vec4 a = uStirs[i * 2]; if (a.w <= 0.0) continue; vec2 e = pm - a.xy;
    d *= 1.0 - a.w * exp(-dot(e, e) / (a.z * a.z)) * k;
  }
  o = vec4(clamp(d, 0.0, 3.0), 0.0, 0.0, 1.0);
}`;

/** The sheet: a 1 m grid laid on the field's ground heights, `lift` over it. */
export const SHEET_VS = `#version 300 es
precision highp float; precision highp sampler3D;
layout(location = 0) in vec2 aAt;
${SOLID}
uniform mat4 uVP; uniform vec3 uEye0;
out vec2 vLocal; out vec3 vRel;
void main(){
  vec2 p = vec2(uSolid0.xy) + aAt; vec3 w = vec3(p, groundAt(p) + ${f1(F.lift)});
  vLocal = aAt; vRel = w - uEye0;
  gl_Position = uVP * vec4(vRel, 1.0);
}`;

export const SHEET_FS = `${HEAD}
in vec2 vLocal; in vec3 vRel;
uniform sampler2D uDen, uVel; uniform vec3 uEye0, uCol, uAmb, uSun, uSunDir; uniform float uTime, uFade;
${LIGHT_LIST}
float wisps(vec2 p){ return vnoise(p) * 0.6 + vnoise(p * 2.3 + 7.1) * 0.28 + vnoise(p * 5.1 + 3.7) * 0.12; }
void main(){
  vec2 uv = vLocal / ${S}.0; float den = texture(uDen, uv).r;
  float edge = 1.0 - smoothstep(uFade - 12.0, uFade, length(vRel.xy));
  if (den * edge < 0.01) discard;
  // Wisps ride the flow: two copies drifting with it, half a cycle apart, each faded in as the other resets.
  vec2 v = texture(uVel, uv).xy; vec2 w = (vRel.xy + uEye0.xy - floor(uEye0.xy / 512.0) * 512.0) / ${f1(F.wisp)};
  float t0 = fract(uTime * 0.25), t1 = fract(uTime * 0.25 + 0.5);
  float a0 = wisps(w - v * t0 * 4.0 / ${f1(F.wisp)}), a1 = wisps(w + 31.7 - v * t1 * 4.0 / ${f1(F.wisp)});
  float wisp = mix(a0, a1, abs(t0 * 2.0 - 1.0));
  // Thin fog frays into wisps, thick fog keeps its body.
  float thick = den * (1.0 - ${f1(F.wispy)} * (1.0 - wisp) * (1.0 - 0.5 * min(den, 1.0)));
  if (thick * edge < 0.005) discard;
  // The fog's top as a surface (its depth is the density) so heaps and hollows catch the light.
  float e = 1.0 / N; vec2 gr = vec2(texture(uDen, uv + vec2(e, 0)).r - texture(uDen, uv - vec2(e, 0)).r, texture(uDen, uv + vec2(0, e)).r - texture(uDen, uv - vec2(0, e)).r);
  vec3 n = normalize(vec3(-gr * ${f1(F.relief / (2 * F.cell))}, 1.0));
  float s = max(abs(normalize(vRel).z), ${f1(1 / F.grazing)});
  float a = (1.0 - exp(-${f1(F.thick)} * thick * (0.35 + 0.65 * min(thick, 1.5)) / s)) * edge;
  vec3 sun = uSun * smoothstep(-0.05, 0.15, uSunDir.z) * (0.35 + 0.65 * max(dot(n, uSunDir), 0.0));
  vec3 lamps = lightsFacing(vRel + uEye0 + vec3(0.0, 0.0, 0.2 + 0.3 * min(thick, 1.5)), n, 0.35) * ${f1(F.glow)};
  // Thick fog scatters more and looks whiter; thin fog lets the ground's dark through.
  float body = 0.6 + 0.5 * smoothstep(0.0, 1.3, thick);
  o = vec4(uCol * (uAmb * (0.55 + 0.45 * n.z) + sun + lamps + ${f1(F.shine)}) * body, a);
}`;
