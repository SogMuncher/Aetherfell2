// Water in motion on the graphics card: rivers flow downhill, waves stir the surface (normals and vertices), rain rings, and ripples from things that fall or wade in.
import { loc } from './glUtil';

/**
 * Shared by the terrain's vertex and fragment shaders (one function set, so lifted vertices and lit normals agree).
 * Flow: the slope of the water surface itself (river levels lean downhill along their course, lakes are level), read
 * from the neighbouring water vertices only, so banks slow it and still water never drifts. Waves and the water's own
 * picture ride it in two phases half a `period` apart, each fading out before it has drifted far, so places of
 * different speed never pull the picture into streaks however long you watch.
 * Ripples: every `splash` event (falls, wading, blows) leaves rings built from its own data: force (0..1) sets their
 * height and how long they last, size their wavelength, speed and the hole punched at the middle, velocity which way
 * they run strongest. They lift the near water's vertices (`lift`, metres at force 1), so the surface heaves.
 * Rain on open water draws little rings per half-metre cell. Everything fades with distance so far water stays calm.
 */
export const GPU_WATER = { ripples: 32, life: [1.4, 3.6], speed: 1.4, flow: 1.1, period: 2.2, lift: 1.2, ringLift: 0.32, slope: 1.6, ring: 0.08, rain: 0.0035, near: [25, 140], fine: [10, 45] } as const;

const N = GPU_WATER.ripples;
const f = (x: number): string => x.toFixed(4);

export const WATER_SHADER = `
uniform vec4 uRip[${N}]; uniform vec4 uRipB[${N}]; uniform float uTime;
float wHash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
// Downhill along the water surface at this grid vertex (unit direction x strength 0..1).
vec2 waterFlow(sampler2D H, sampler2D C, ivec2 ij, float cell){
  ivec2 hi = textureSize(H, 0) - 1; const int K = 2;
  ivec2 e = min(ij + ivec2(K, 0), hi), w = max(ij - ivec2(K, 0), ivec2(0)), n = min(ij + ivec2(0, K), hi), s = max(ij - ivec2(0, K), ivec2(0));
  bool we = texelFetch(C, e, 0).a > 0.99, ww = texelFetch(C, w, 0).a > 0.99, wn = texelFetch(C, n, 0).a > 0.99, ws = texelFetch(C, s, 0).a > 0.99, wo = texelFetch(C, ij, 0).a > 0.99;
  float h0 = texelFetch(H, ij, 0).r, hE = texelFetch(H, e, 0).r, hW = texelFetch(H, w, 0).r, hN = texelFetch(H, n, 0).r, hS = texelFetch(H, s, 0).r;
  float k = float(K) * cell;
  float dx = we && ww ? (hE - hW) / (2.0 * k) : !wo ? 0.0 : we ? (hE - h0) / k : ww ? (h0 - hW) / k : 0.0;
  float dy = wn && ws ? (hN - hS) / (2.0 * k) : !wo ? 0.0 : wn ? (hN - h0) / k : ws ? (h0 - hS) / k : 0.0;
  vec2 g = vec2(dx, dy); float m = length(g);
  return m < 1e-5 ? vec2(0.0) : -g / m * smoothstep(0.001, 0.015, m);
}
// Flow phases: how far phase ph (0 or 0.5) has drifted (m) and phase 0's weight now (1 at its least drifted moment).
vec2 flowShift(vec2 flow, float ph){
  float t = uTime / ${f(GPU_WATER.period)} + ph;
  return flow * (fract(t) - 0.5) * ${f(GPU_WATER.period * GPU_WATER.flow)} + floor(t) * vec2(3.7, 6.1) * min(1.0, length(flow) * 20.0);
}
float flowWeight(){ return 1.0 - abs(2.0 * fract(uTime / ${f(GPU_WATER.period)}) - 1.0); }
// Waves at q: height (x) and slope (yz). Crests lean across a river's course; still water just stirs.
vec3 wavesAt(vec2 q, vec2 flow){
  float fl = length(flow); vec2 a = fl > 0.0 ? flow / fl : vec2(0.8, 0.6), b = vec2(-a.y, a.x);
  q += 0.3 * sin(q.yx * 0.83 + uTime * 0.5);
  vec3 s = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float t = float(i); vec2 dd = normalize(mix(a, b, 0.35 + 0.3 * mod(t, 2.0)) * (i < 2 ? 1.0 : -1.0) + a * (t - 1.5) * 0.4);
    float k = 1.1 + t * 1.35, amp = 0.016 / (1.0 + t * 0.8), ph = dot(q, dd) * k + uTime * sqrt(9.8 * k) * 0.45 + t * 1.7;
    s += vec3(sin(ph), dd * k * cos(ph)) * amp;
  }
  return s * (1.0 + fl * 0.6);
}
// Waves riding the flow: the two phases blended, kept at one strength through the fade.
vec3 waterWaves(vec2 p, vec2 flow){
  if (dot(flow, flow) < 1e-8) return wavesAt(p, flow);
  float w = flowWeight();
  return (wavesAt(p - flowShift(flow, 0.0), flow) * w + wavesAt(p - flowShift(flow, 0.5), flow) * (1.0 - w)) * inversesqrt(w * w + (1.0 - w) * (1.0 - w));
}
// Rings from splashes, plus the hole each punched: the heave's height (x, metres) and the surface slope (yz) of the
// heave and the fine rings on it together, so lit normals follow the lifted vertices. Wave numbers scale with size.
vec3 waterRipples(vec2 p){
  vec3 s = vec3(0.0);
  for (int i = 0; i < ${N}; i++) {
    vec4 r = uRip[i], b = uRipB[i]; float age = uTime - r.z;
    if (r.w <= 0.0 || age < 0.0 || age > b.w) continue;
    vec2 dv = p - r.xy; float d = length(dv) + 1e-3; vec2 u = dv / d;
    float sz = 0.3 + b.x, kw = 5.0 / sz, kl = 1.8 / sz, fade = 1.0 - age / b.w, x = d - b.x - age * ${f(GPU_WATER.speed)} * sqrt(sz / 0.6);
    float vl = length(b.yz), ahead = vl > 0.1 ? 1.0 + 0.8 * dot(u, b.yz / vl) * min(1.0, vl / 4.0) : 1.0; // strongest the way it moved
    float env = exp(-x * x * 1.5 / sz) * fade * fade * r.w * ahead / (1.0 + d * 0.6);
    float hs = sz * sz, hk = exp(-d * d / hs - age * 5.0) * r.w; // the hole it punched, filling back in
    vec2 gh = u * (kl * cos(x * kl) * env + hk * 2.0 * d / hs);
    s += vec3((sin(x * kl) * env - hk) * ${f(GPU_WATER.ringLift)}, gh * ${f(GPU_WATER.ringLift)} + u * kw * cos(x * kw) * env * ${f(GPU_WATER.ring)});
  }
  return s;
}
// How far a water vertex rises or falls now (d: distance from the eye).
float waterLift(vec2 p, vec2 flow, float d){
  return (waterWaves(p, flow).x * ${f(GPU_WATER.lift)} + waterRipples(p).x) * (1.0 - smoothstep(30.0, 80.0, d));
}
// Rain rings: one drop per half-metre cell (two offset grids), each ring grows and fades, then the next drop falls.
vec2 rainRings(vec2 p){
  vec2 g = vec2(0.0);
  for (int l = 0; l < 2; l++) {
    vec2 o = vec2(float(l) * 0.5), c = floor(p * 2.0 + o); float h = wHash(c + o * 7.0);
    vec2 dv = p - (c - o + 0.3 + 0.4 * vec2(h, fract(h * 7.13))) * 0.5; float d = length(dv) + 1e-3;
    float ph = fract(uTime * 0.85 + fract(h * 13.7)), x = d - ph * 0.2;
    g += dv / d * cos(x * 90.0) * exp(-x * x * 2500.0) * (1.0 - ph) * 90.0;
  }
  return g;
}
// The water surface's normal at p: waves, ripples and (in rain) rings, fading with distance.
vec3 waterNormal(vec2 p, vec2 flow, float d, float rain){
  float near = 1.0 - smoothstep(${f(GPU_WATER.near[0])}, ${f(GPU_WATER.near[1])}, d), fine = 1.0 - smoothstep(${f(GPU_WATER.fine[0])}, ${f(GPU_WATER.fine[1])}, d);
  vec2 g = waterWaves(p, flow).yz * ${f(GPU_WATER.slope)} * near + waterRipples(p).yz * fine;
  if (rain > 0.0) g += rainRings(p) * ${f(GPU_WATER.rain)} * fine;
  return normalize(vec3(-g, 1.0));
}
// The water picture's slow sway (metres), on top of the flow phases.
vec2 waterSway(vec2 p){ return 0.06 * sin(uTime * vec2(0.7, 0.53) + p.yx * 0.4); }
`;

/** Recent splashes, newest overwriting the oldest; read by the terrain shaders as `uRip` and `uRipB`. */
export class Ripples {
  private readonly a = new Float32Array(N * 4);
  private readonly b = new Float32Array(N * 4);
  private next = 0;

  /** A splash's force (0..1), size (m) and velocity across the surface (m/s), starting at `time`. */
  add(x: number, y: number, force: number, size: number, vx: number, vy: number, time: number): void {
    const i = (this.next++ % N) * 4;
    const [l0, l1] = GPU_WATER.life;
    this.a.set([x, y, time, force], i);
    this.b.set([size, vx, vy, l0 + (l1 - l0) * force], i);
  }

  bind(gl: WebGL2RenderingContext, p: WebGLProgram): void {
    gl.uniform4fv(loc(gl, p, 'uRip'), this.a);
    gl.uniform4fv(loc(gl, p, 'uRipB'), this.b);
  }
}
