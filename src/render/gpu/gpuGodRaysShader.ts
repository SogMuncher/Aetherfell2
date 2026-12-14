// Shaders of the sun rays (gpuGodRays.ts): the screen-space fan toward the sun, light shafts marched through the air, and adding both to the scene.
import { CASTER_SHADER } from './gpuCasters';
import { FAR_SHADE_SHADER } from './gpuFarShade';
import { SOLID_SHADER, SOLID_UNIFORMS } from './gpuSolid';

export const VS = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
export const RAYS_FS = (n: number): string => `#version 300 es
precision highp float;
uniform sampler2D uDepth, uCl; uniform vec2 uSun, uSize, uHalf; uniform float uHasCl, uDecay, uReach, uAspect;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uHalf;
  vec2 dv = (uSun - uv) * uReach / ${n}.0;
  // Each pixel starts its walk a fraction of a step in (a fixed pattern), so the samples never line up into bands.
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 q = uv + dv * j; float acc = 0.0, wt = 1.0, tot = 0.0;
  for (int i = 0; i < ${n}; i++){
    q += dv;
    float w = wt; wt *= uDecay; tot += w;
    if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue;
    ivec2 px = ivec2(q * uSize);
    float sky = texelFetch(uDepth, px, 0).r >= 0.99999 ? 1.0 : 0.0;
    // Clouds hide the sun by how thick they are: thin, sunlit edges let light through, so shafts fan out of every gap.
    float a = uHasCl * texture(uCl, q).a;
    float open = sky * (1.0 - a * a * (3.0 - 2.0 * a));
    acc += open * w;
  }
  // How open the line to the sun is (gaps in cloud, leaves and hills make it stripy), squared so shafts stand out of the
  // shade, fading with this pixel's distance from the sun so they fan out across the view.
  float r = acc / tot;
  vec2 off = (uv - uSun) * vec2(uAspect, 1.0);
  // Open sky already holds the sun's glow: rays show mostly over land and cloud, so the sun never swells into a white blot.
  float here = texelFetch(uDepth, ivec2(uv * uSize), 0).r >= 0.99999 ? 1.0 - 0.6 * (1.0 - uHasCl * texture(uCl, uv).a) : 1.0;
  // Right on the sun the fan is held down (the sun's own glow and bloom already fill it), so looking at it never blows out.
  float d = length(off);
  o = vec4(r * r * here * (0.75 * exp(-d * 2.2) + 0.25 * exp(-d * 0.8)) * (0.3 + 0.7 * smoothstep(0.0, 0.35, d)), 0.0, 0.0, 1.0);
}`;
// Light shafts: each pixel walks its view ray through the air up to `uReach` metres and adds the stretches the sun reaches
// (the same shadow rays as surfaces: walls, roofs, leaves, cloud), so beams show from the side through windows and gaps.
export const SHAFT_FS = (n: number, steps: number): string => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
uniform sampler2D uDepth; uniform vec3 uEye, uFwd, uRight, uUp, uSunDir; uniform vec2 uTan, uSize, uHalf;
uniform float uNear, uFar, uReach, uDens, uOpen, uFwdK, uCloudK;
${SOLID_UNIFORMS}
${CASTER_SHADER}
${SOLID_SHADER}
${FAR_SHADE_SHADER}
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uHalf; ivec2 px = min(ivec2(uv * uSize), ivec2(uSize) - 1);
  vec2 nd = uv * 2.0 - 1.0; vec3 r = uFwd + uRight * nd.x * uTan.x + uUp * nd.y * uTan.y;
  float zr = texelFetch(uDepth, px, 0).r; float zn = zr * 2.0 - 1.0;
  float zv = 2.0 * uNear * uFar / (uFar + uNear - zn * (uFar - uNear));
  float len = zr >= 0.99999 ? uReach : min(uReach, zv * length(r));
  vec3 dir = normalize(r);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float dt = len / ${n}.0, lit = 0.0, seen = 0.0;
  for (int i = 0; i < ${n}; i++){
    float t = (float(i) + j) * dt; vec3 p = uEye + dir * t;
    float w = exp(-1.5 * t / uReach); // far air fades out, so the end of the walk never shows as an edge
    lit += shadowRay(p, uSunDir, 64.0, ${steps}, true, -1) * mix(1.0, cloudShade(p), uCloudK) * w * dt; seen += w * dt;
  }
  // Air that is all sunlit (an open field) only hazes a little: beams are for light cut into shafts by shade around them.
  float frac = lit / max(seen, 1e-3);
  float c = max(dot(dir, uSunDir), 0.0); float c3 = c * c * c;
  // Brighter looking toward the sun, but held back right on it so the sun never swells into a white blot.
  float ph = 0.45 + uFwdK * c3 * (1.0 - 0.6 * c3 * c3 * c3);
  o = vec4(0.0, (1.0 - exp(-lit * uDens)) * mix(uOpen, 1.0, 1.0 - frac) * ph, 0.0, 1.0);
}`;
export const ADD_FS = `#version 300 es
precision highp float; uniform sampler2D uRays; uniform vec2 uSize, uTexel; uniform vec3 uCol, uShaft; out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uSize; float g = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) g += texture(uRays, uv + vec2(x, y) * uTexel).g; // smooths the walk's jitter
  vec3 v = uCol * texture(uRays, uv).r + uShaft * g / 9.0;
  // Light saturates softly to at most 0.6: stacked on bright fog or sky it could otherwise push the screen to white.
  o = vec4(0.6 * (1.0 - exp(-v / 0.6)), 0.0);
}`;
