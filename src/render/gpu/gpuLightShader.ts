// The light pass's settings, numbers and fragment shader (the class that runs it is gpuLight.ts).
import { SOLID_SHADER, SOLID_UNIFORMS } from './gpuSolid';
import { CASTER_SHADER } from './gpuCasters';
import { FAR_SHADE_SHADER } from './gpuFarShade';
import { GPU_SPRITE_LIGHT, SPRITE_LIGHT_SHADER } from './gpuSpriteLight';
import { CAUSTICS_SHADER } from './gpuCaustics';


/** The light pass's Video settings: `scale` 1/2/4 pixels per light sample, `sun` 0 off / 1 near shadows / 2 near and far, `sky` roofs block sky light, `ao` corner rays, `lights` per pixel, their shadows, reflections. */
export interface LightQuality {
  scale: number;
  sun: number;
  sky: boolean;
  ao: number;
  lights: number;
  lampShadows: boolean;
  reflections: 'off' | 'screen' | 'traced';
}
export const LIGHT_DEFAULT: Readonly<LightQuality> = { scale: 2, sun: 2, sky: true, ao: 4, lights: 4, lampShadows: true, reflections: 'screen' };

/**
 * All numbers live here: lights are sorted into `bin`-metre squares over `span` metres, at most `perBin` each; near sun
 * rays walk `sunSteps` cells of the solid field; `ao` rays of `aoLen` m; the sky ray `skyLen` m up; `indoor` = ambient
 * where the sky ray is blocked (x times ambient + y); near-field shadows fade out between `nearFade` m from the eye.
 */
export const GPU_LIGHT = { bin: 4, span: 96, perBin: 16, maxPerPixel: 8, steps: 24, sunSteps: 48, pick: 0.15, ao: 4, aoLen: 1.2, aoDark: 0.16, skyLen: 10, indoor: [0.4, 0.02], nearFade: [26, 38] } as const;
export const BINS = GPU_LIGHT.span / GPU_LIGHT.bin;
export const K = GPU_LIGHT.perBin;
/** GLSL `lightsAt(p)`: every lamp in p's square list, unshadowed (bind with `GpuLight.bindLights`). */
export const LIGHT_LIST = `
uniform sampler2D uLights; uniform vec2 uBin0;
vec3 lightsAt(vec3 p){
  ivec2 b = ivec2(floor((p.xy - uBin0) / ${GPU_LIGHT.bin.toFixed(1)}));
  if (b.x < 0 || b.y < 0 || b.x >= ${BINS} || b.y >= ${BINS}) return vec3(0.0);
  int row = b.y * ${BINS} + b.x; vec3 lit = vec3(0.0);
  for (int k = 0; k < ${K}; k++){
    vec4 L = texelFetch(uLights, ivec2(k * 2, row), 0); if (L.w <= 0.0) break;
    float d = length(L.xyz - p) / L.w; if (d < 1.0) lit += texelFetch(uLights, ivec2(k * 2 + 1, row), 0).rgb * (1.0 - d) * (1.0 - d);
  }
  return lit;
}
// As lightsAt, but each lamp lights a surface facing n more, wrapped by w (0 = hard, 1 = all round).
vec3 lightsFacing(vec3 p, vec3 n, float w){
  ivec2 b = ivec2(floor((p.xy - uBin0) / ${GPU_LIGHT.bin.toFixed(1)}));
  if (b.x < 0 || b.y < 0 || b.x >= ${BINS} || b.y >= ${BINS}) return vec3(0.0);
  int row = b.y * ${BINS} + b.x; vec3 lit = vec3(0.0);
  for (int k = 0; k < ${K}; k++){
    vec4 L = texelFetch(uLights, ivec2(k * 2, row), 0); if (L.w <= 0.0) break;
    vec3 t = L.xyz - p; float d = length(t) / L.w;
    if (d < 1.0) lit += texelFetch(uLights, ivec2(k * 2 + 1, row), 0).rgb * (1.0 - d) * (1.0 - d) * (w + (1.0 - w) * max(dot(n, t / max(length(t), 1e-3)), 0.0));
  }
  return lit;
}`;

export const LIGHT_VS = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
export const lightFs = (q: LightQuality): string => `#version 300 es
#define SCALE ${q.scale}
#define SUN ${q.sun}
#define SKY ${q.sky ? 1 : 0}
#define AO ${q.ao}
#define LAMP_SHADOWS ${q.lampShadows ? 1 : 0}
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
uniform sampler2D uAlb, uNrm, uDepth, uLights;
uniform vec3 uEye, uFwd, uRight, uUp, uSunDir, uSun, uAmb; uniform vec2 uTan, uSize, uBin0; uniform float uNear, uFar, uFogDist, uSealed, uBolt; uniform int uCount;
${SOLID_UNIFORMS}
${CASTER_SHADER}
${SOLID_SHADER}
${FAR_SHADE_SHADER}
${SPRITE_LIGHT_SHADER}
${CAUSTICS_SHADER}
out vec4 o;
void main(){
  ivec2 px = min(ivec2(gl_FragCoord.xy) * SCALE + SCALE / 2, ivec2(uSize) - 1); // the pixel this light sample stands for
  vec4 al = texelFetch(uAlb, px, 0);
  if (al.a < 0.25) { o = vec4(0.0); return; }
  vec4 nr = texelFetch(uNrm, px, 0); vec3 n = normalize(nr.xyz * 2.0 - 1.0); bool sprite = al.a < 0.75;
  // A sprite with a painted facing is lit by it (gpuSpriteLight.ts); its openness rides in the albedo's kind byte.
  bool shaped = false; float open = 1.0, jit = 0.3 + fract(dot(vec2(px), vec2(0.7548777, 0.5698403)));
  if (sprite) { vec3 sn = spriteNormal(nr, shaped); if (shaped) { n = sn; open = clamp((al.a - 0.3) * 2.5, 0.0, 1.0); } }
  int self = sprite ? int(nr.r * 255.0 + 0.5) + int(nr.g * 255.0 + 0.5) * 256 - 1 : -1; // which sprite this pixel is on: it never shades itself
  vec2 nd = (vec2(px) + 0.5) / uSize * 2.0 - 1.0; vec3 r = uFwd + uRight * nd.x * uTan.x + uUp * nd.y * uTan.y;
  float zn = texelFetch(uDepth, px, 0).r * 2.0 - 1.0; float zv = 2.0 * uNear * uFar / (uFar + uNear - zn * (uFar - uNear));
  vec3 p = uEye + r * zv; float dist = length(p - uEye);
  float keep = 1.0 - min(0.97, 1.0 - exp(-dist / uFogDist)); // the pass's own fog hides light the same way
  vec3 from = p + (sprite ? -normalize(r) * 0.2 : n * 0.08);
  // The near field (1 m cells, walls, sprites) only reaches so far: its shadows and corner shading fade out by distance
  // from the eye (never at the field's own stepped edge) into the far land walk, so nothing pops as you move.
  float nearW = 1.0 - smoothstep(${GPU_LIGHT.nearFade[0].toFixed(1)}, ${GPU_LIGHT.nearFade[1].toFixed(1)}, length(p.xy - uEye.xy));
  // The nearest lights whose radius reaches this point, from its square's short list.
  ivec2 b = ivec2(floor((p.xy - uBin0) / ${GPU_LIGHT.bin.toFixed(1)}));
  // Ranked by reach (distance over radius). The ones that only just made the cut fade out against the first one left out,
  // so where the chosen set changes across a wall there is no hard edge (that drew wedges over walls lit by many torches).
  int idx[${GPU_LIGHT.maxPerPixel}]; float dd[${GPU_LIGHT.maxPerPixel}]; int got = 0; int row = 0; float cut = 2.0;
  if (b.x >= 0 && b.y >= 0 && b.x < ${BINS} && b.y < ${BINS}) {
    row = b.y * ${BINS} + b.x;
    for (int k = 0; k < ${K}; k++){
      vec4 L = texelFetch(uLights, ivec2(k * 2, row), 0);
      if (L.w <= 0.0) break;
      float d = length(L.xyz - p) / L.w; if (d >= 1.0) continue;
      int at = got;
      if (got < uCount) got++; else { if (d >= dd[uCount - 1]) { cut = min(cut, d); continue; } cut = min(cut, dd[uCount - 1]); at = uCount - 1; }
      while (at > 0 && dd[at - 1] > d){ idx[at] = idx[at - 1]; dd[at] = dd[at - 1]; at--; }
      idx[at] = k; dd[at] = d;
    }
  }
  vec3 lit = vec3(0.0);
  for (int i = 0; i < got; i++){
    vec4 L = texelFetch(uLights, ivec2(idx[i] * 2, row), 0); vec3 c = texelFetch(uLights, ivec2(idx[i] * 2 + 1, row), 0).rgb;
    vec3 to = L.xyz - from; float d = length(to); vec3 dir = to / max(d, 1e-4);
    float ndl = shaped ? facingLit(dot(n, dir)) : sprite ? 1.0 : max(0.0, dot(n, dir)); if (ndl <= 0.0) continue;
    float f = 1.0 - dd[i]; float k = f * f * (sprite ? ndl : 0.35 + 0.65 * ndl) * clamp((cut - dd[i]) / ${GPU_LIGHT.pick.toFixed(2)}, 0.0, 1.0);
    if (LAMP_SHADOWS == 1 && d > 0.7 && nearW > 0.0) k *= mix(1.0, shadowRay(from, dir, d - 0.6, ${GPU_LIGHT.steps}, true, self), nearW);
    if (shaped && i == 0 && d > 0.3 && nearW > 0.0) k *= selfShade(p, dir, min(${GPU_SPRITE_LIGHT.len.toFixed(2)}, d - 0.25), jit);
    lit += c * k;
  }
  // Sky light: open sky above or a roof, and the corners and creases near the point (ambient occlusion).
  float sky = SKY == 1 ? shadowRay(from, vec3(0.0, 0.0, 1.0), ${GPU_LIGHT.skyLen.toFixed(1)}, ${GPU_LIGHT.skyLen + 2}, false, -1) : 1.0;
  vec3 tA = normalize(abs(n.z) < 0.9 ? cross(n, vec3(0.0, 0.0, 1.0)) : cross(n, vec3(1.0, 0.0, 0.0))); vec3 tB = cross(n, tA);
  float spin = fract(sin(dot(vec2(px), vec2(12.9898, 78.233))) * 43758.5453) * 6.2832; float ao = 1.0;
  if (!sprite && nearW > 0.0) for (int i = 0; i < AO; i++){
    float an = spin + float(i) * ${(2 * Math.PI).toFixed(4)} / float(AO); vec3 dir = normalize(n + 0.9 * (cos(an) * tA + sin(an) * tB));
    ao -= nearW * ${(GPU_LIGHT.aoDark * GPU_LIGHT.ao).toFixed(2)} / float(AO) * (1.0 - shadowRay(from, dir, ${GPU_LIGHT.aoLen.toFixed(2)}, 5, false, -1));
  }
  vec3 L = (sky > 0.5 ? uAmb : uAmb * ${GPU_LIGHT.indoor[0].toFixed(2)} + ${GPU_LIGHT.indoor[1].toFixed(2)}) * (shaped ? spriteSky(n, open) : ao) + lit;
  // The sun or moon: through the near field (walls, cells, every sprite), then over the land far off, then the clouds.
  // Under rock (uSealed) only down a skylight's shaft, so only the near field: none when sun shadows are off.
  vec3 sd = normalize(uSunDir);
  float ndl = sprite ? 0.25 + 0.55 * max(0.0, sd.z) : max(0.0, dot(n, sd));
  if (shaped) ndl *= facingLit(dot(n, sd)) * mix(1.0, open, ${GPU_SPRITE_LIGHT.openSun.toFixed(2)});
  float sunVis = 0.0;
  if (uSealed > 0.5) {
#if SUN > 0
    if (uSealed < 1.5 && ndl > 0.0 && sd.z > 0.0 && nearW > 0.0) {
      // Full length at every quality: the walk must climb the whole shaft, and most rays stop at the roof at once.
      float vis = nearW * skyRay(from, sd, 200.0, ${GPU_LIGHT.sunSteps}, true, self);
      if (shaped && vis > 0.0) vis *= selfShade(p, sd, ${GPU_SPRITE_LIGHT.len.toFixed(2)}, jit);
      L += uSun * ndl * vis;
    }
#endif
  } else if (ndl > 0.0) {
    float vis = 1.0;
#if SUN > 0
    if (sd.z > 0.0 && nearW > 0.0) {
      float nv = shadowRay(from, sd, 200.0, SUN > 1 ? ${GPU_LIGHT.sunSteps} : ${GPU_LIGHT.sunSteps / 2}, true, self);
#if SUN > 1
      if (nv > 0.0) nv *= landSun(from, sd, true);
#endif
      vis = SUN > 1 ? nv : mix(1.0, nv, nearW);
    }
#endif
#if SUN > 1
    // Past the near field's reach the land walk does it all; in between the two blend.
    if (sd.z > 0.0 && nearW < 1.0) vis = mix(landSun(from, sd, false), vis, nearW);
#endif
    if (shaped && vis > 0.0 && nearW > 0.0) vis *= selfShade(p, sd, ${GPU_SPRITE_LIGHT.len.toFixed(2)}, jit);
    L += uSun * ndl * vis * mix(cloudShade(p), 1.0, uBolt); // a lightning flash comes from under the clouds
    sunVis = vis;
  }
  // Sunlit water throws a moving net of light on its shallow bed and on the walls and banks beside it.
  if (uSealed < 0.5 && !sprite && sd.z > 0.02 && nearW > 0.0) L += uSun * nearW * cloudShade(p) * causticLight(p, n, sd, sunVis);
#if SCALE == 1
  o = vec4(al.rgb * L * keep, 1.0);
#else
  o = vec4(sqrt(clamp(L * 0.25, 0.0, 1.0)), 1.0); // light alone, kept fine in the dark; spread and applied per pixel
#endif
}`;
