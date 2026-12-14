// GLSL for the map's miniature: a box round you whose far faces march each pixel's ray through the land's blocks (columns).
/**
 * The land is the far terrain's own level textures (heights, canopy, buildings, colour, water), so the model matches the
 * world and costs no work on the CPU. Each block's column grows out from you as `uFront` passes it (bare outlines first,
 * overshooting into place); beams stand over the marks, and your arrow lies on the block under you. Lit by its own light.
 */

/** Most marks the shader takes (places and friends). */
export const MINI_MARKS = 40;

export const MINI_VS = `#version 300 es
uniform mat4 uVP0; uniform vec3 uC; uniform vec3 uLo; uniform vec3 uHi;
out vec3 vRel;
const int IDX[36] = int[36](0,2,6, 0,6,4, 1,5,7, 1,7,3, 0,4,5, 0,5,1, 2,3,7, 2,7,6, 0,1,3, 0,3,2, 4,6,7, 4,7,5);
void main(){
  int c = IDX[gl_VertexID];
  vec3 k = vec3(float(c & 1), float((c >> 1) & 1), float((c >> 2) & 1));
  vRel = uC + mix(uLo, uHi, k);
  gl_Position = uVP0 * vec4(vRel, 1.0);
}`;

export const MINI_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform mat4 uVP0; uniform vec3 uC; uniform vec3 uLo; uniform vec3 uHi;
uniform sampler2D uH; uniform sampler2D uCol;
uniform ivec2 uTex0; uniform int uM; uniform ivec2 uCell0; uniform vec2 uF;
uniform float uS, uR, uRef, uVk, uUp, uDown, uTier, uTrees, uHouses;
uniform float uFront, uBand, uWire, uOver, uShown, uTime; uniform int uSteps;
uniform vec3 uL; uniform vec3 uSun; uniform float uDay;
uniform float uGlow, uShade, uSides, uPatch, uLeaves, uSoilDepth, uOpacity;
uniform vec3 uSoil; uniform vec2 uWater;
uniform vec4 uLine; uniform float uLineGlow; uniform vec4 uRim; uniform float uRimW;
uniform vec3 uScan; uniform vec3 uSweep;
uniform vec4 uMark[${MINI_MARKS}]; uniform vec3 uMarkCol[4]; uniform int uMarks;
uniform vec4 uBeam; uniform vec4 uYou;
in vec3 vRel; out vec4 o;

struct Cell { float top; float q; vec4 col; vec3 h; float d; };

float hash(ivec2 c){ uint h = uint(c.x) * 1664525u ^ uint(c.y) * 22695477u; h ^= h >> 13; h *= 1274126177u; h ^= h >> 16; return float(h & 65535u) / 65535.0; }
float bayer(ivec2 p){
  const int B[16] = int[16](0,8,2,10, 12,4,14,6, 3,11,1,9, 15,7,13,5);
  return (float(B[(p.y & 3) * 4 + (p.x & 3)]) + 0.5) / 16.0;
}
// Rise with an overshoot (back-out): 0 at q 0, 1 at q 1.
float grow(float q){ float t = q - 1.0; return 1.0 + (uOver + 1.0) * t * t * t + uOver * t * t; }

// One block's column (top in blocks over the base) and its look; top far below when it is not standing yet.
Cell cellAt(ivec2 c){
  Cell k;
  vec2 mc = (vec2(c) + 0.5 - uF) * uS;
  k.d = length(mc);
  k.q = clamp((uFront - k.d) / uBand, 0.0, 1.0);
  k.top = -1e9; k.col = vec4(0.0); k.h = vec3(0.0);
  if (k.d > uR || k.q <= 0.0) return k;
  ivec2 t = clamp(uTex0 + c * uM, ivec2(0), textureSize(uH, 0) - 1);
  k.h = texelFetch(uH, t, 0).rgb;
  k.col = texelFetch(uCol, t, 0);
  float dh = (k.h.r - uRef) * uVk;
  float land = dh > 0.0 ? uUp * tanh(dh / uUp) : -uDown * tanh(-dh / uDown);
  if (k.col.a < 0.99) land += (k.h.g * uTrees + k.h.b * uHouses) * uVk;
  float lo = uLo.z / uS;
  float top = lo + (land / uS - lo) * grow(k.q);
  k.top = max(lo + uTier, floor(top / uTier + 0.5) * uTier);
  return k;
}

// How near a face's edge a point is (in blocks): block edges on tops, block seams and the top edge on sides.
float edgeOf(vec3 p, vec3 n, float top){
  if (n.z > 0.5) { vec2 f = fract(p.xy); return min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)); }
  float a = fract(n.x != 0.0 ? p.y : p.x);
  float z = fract(top - p.z);
  return min(min(a, 1.0 - a), min(z, 1.0 - z));
}

void main(){
  vec3 dir = normalize(vRel);
  vec3 ds = vec3(abs(dir.x) < 1e-6 ? 1e-6 : dir.x, abs(dir.y) < 1e-6 ? 1e-6 : dir.y, abs(dir.z) < 1e-6 ? 1e-6 : dir.z);
  vec3 ro = -uC;
  vec3 ta = (uLo - ro) / ds, tb = (uHi - ro) / ds;
  vec3 tmn = min(ta, tb), tmx = max(ta, tb);
  float t0 = max(max(tmn.x, tmn.y), tmn.z), t1 = min(min(tmx.x, tmx.y), tmx.z);
  // Only the box's far faces march (the near ones would do the same work twice).
  if (t1 <= max(t0, 0.0) || abs(length(vRel) - t1) > 0.01 + 0.01 * t1) discard;
  int axis = t0 == tmn.x ? 0 : (t0 == tmn.y ? 1 : 2);
  t0 = max(t0, 0.0);
  vec3 ov = vec3(ro.xy / uS + uF, ro.z / uS);
  vec3 dv = ds / uS;
  vec3 p0 = ov + dv * t0;
  ivec2 c = ivec2(floor(p0.xy));
  ivec2 st = ivec2(dv.x > 0.0 ? 1 : -1, dv.y > 0.0 ? 1 : -1);
  vec2 tD = abs(1.0 / dv.xy);
  vec2 tM = (vec2(c) + max(vec2(st), 0.0) - ov.xy) / dv.xy;
  float tIn = t0, tHit = -1.0;
  vec3 n = vec3(0.0, 0.0, 1.0);
  Cell hit; hit.top = -1e9; hit.q = 0.0; hit.d = 0.0; hit.col = vec4(0.0); hit.h = vec3(0.0);
  ivec2 hc = c;
  for (int i = 0; i < uSteps; i++) {
    float tOut = min(min(tM.x, tM.y), t1);
    Cell k = cellAt(c);
    if (k.top > -1e8) {
      float zIn = ov.z + dv.z * tIn, zOut = ov.z + dv.z * tOut, th = -1.0;
      vec3 nn = vec3(0.0, 0.0, 1.0);
      if (zIn <= k.top) { th = tIn; if (axis == 0) nn = vec3(-float(st.x), 0.0, 0.0); else if (axis == 1) nn = vec3(0.0, -float(st.y), 0.0); }
      else if (zOut <= k.top) th = (k.top - ov.z) / dv.z;
      // The growing edge stands as bare outlines: a ray through a block's inside goes on.
      if (th >= 0.0 && (k.q >= uWire || edgeOf(ov + dv * th, nn, k.top) < uLine.w * 1.5)) { tHit = th; n = nn; hit = k; hc = c; break; }
    }
    if (tOut >= t1) break;
    if (tM.x < tM.y) { c.x += st.x; tIn = tM.x; tM.x += tD.x; axis = 0; } else { c.y += st.y; tIn = tM.y; tM.y += tD.y; axis = 1; }
  }
  float tEnd = tHit >= 0.0 ? tHit : t1;
  vec3 col = vec3(0.0);
  if (tHit >= 0.0) {
    vec3 p = ov + dv * tHit;
    vec2 mp = (p.xy - uF) * uS;
    bool water = hit.col.a > 0.99;
    vec3 base = hit.col.rgb * (1.0 + (hash(hc + uCell0) - 0.5) * 2.0 * uPatch);
    if (n.z > 0.5 && !water && hit.h.g > 0.5) base *= uLeaves;
    if (n.z < 0.5) base = mix(base * uSides, uSoil, clamp((hit.top - p.z - 0.5) / uSoilDepth, 0.0, 1.0));
    if (water && n.z > 0.5) base += uWater.x * pow(max(0.0, sin(mp.x * 31.0 + mp.y * 17.0 + uTime * uWater.y * 6.2832)), 12.0);
    float lam = max(0.0, dot(n, uL));
    vec3 light = mix(vec3(1.0), mix(vec3(0.55), uSun, 0.7) * (0.45 + 0.75 * lam), uShade);
    col = base * light * (0.35 + 0.65 * uDay) + base * uGlow;
    float holo = 1.0 - hit.q;
    float line = 1.0 - smoothstep(uLine.w * 0.5, uLine.w, edgeOf(p, n, hit.top));
    col += uLine.rgb * line * uLineGlow * (0.5 + 2.0 * holo);
    col += uLine.rgb * 4.0 * hit.q * (1.0 - hit.q) * 0.9;
    float dpt = length(mp);
    col += uRim.rgb * uRim.w * smoothstep(uR - uRimW * uS, uR, dpt) * (n.z < 0.5 ? 1.0 : 0.35);
    float s = fract(atan(mp.y, mp.x) / 6.2832 + 0.5 - uTime / uSweep.x);
    col += uLine.rgb * uSweep.z * exp(-s / uSweep.y) * (n.z > 0.5 ? 1.0 : 0.4);
    col += uLine.rgb * uScan.z * smoothstep(0.8, 1.0, fract((p.z * uS) * uScan.x - uTime * uScan.y * uScan.x));
  }
  float a = tHit >= 0.0 ? 1.0 : 0.0;
  // Beams over places and friends: thin upright light, rising with the land under it.
  for (int i = 0; i < uMarks; i++) {
    vec4 m = uMark[i];
    vec2 q2 = ro.xy - m.xy;
    float A = dot(dir.xy, dir.xy), B = dot(q2, dir.xy), C = dot(q2, q2) - uBeam.x * uBeam.x;
    float D = B * B - A * C;
    if (D < 0.0 || A < 1e-8) continue;
    float tb = (-B - sqrt(D)) / A;
    if (tb < 0.0 || tb > tEnd) continue;
    float rise = clamp((uFront - length(m.xy)) / uBand, 0.0, 1.0);
    float z = ro.z + dir.z * tb, top = uBeam.y * rise;
    if (z < uLo.z || z > top) continue;
    float k = (1.0 - smoothstep(top * 0.55, top, z)) * uBeam.z * (0.75 + 0.25 * sin(uTime * uBeam.w + float(i) * 1.7)) * m.w;
    col = mix(col, uMarkCol[int(m.z)] * (1.0 + k), 0.7 * min(1.0, k));
    a = max(a, 0.7 * min(1.0, k));
  }
  // Your arrow, lying on the block under you, pointing the way you face.
  Cell me = cellAt(ivec2(floor(uF)));
  if (me.top > -1e8 && abs(dir.z) > 1e-4) {
    float ty = (me.top * uS + 0.012 - ro.z) / dir.z;
    if (ty > 0.0 && ty < tEnd + 0.05) {
      vec2 xy = ro.xy + dir.xy * ty;
      float u = dot(xy, uYou.xy), v = abs(xy.x * -uYou.y + xy.y * uYou.x), s = uYou.z;
      if (u <= s && u >= -0.5 * s + v * 0.9 && v <= (s - u) * 0.55) { col = uMarkCol[3] * (1.6 + 0.4 * sin(uTime * 4.0)); a = 1.0; tEnd = ty; }
    }
  }
  if (a <= 0.0 || bayer(ivec2(gl_FragCoord.xy)) > uOpacity * a * smoothstep(0.0, 0.35, uShown)) discard;
  o = vec4(col, 1.0);
  vec4 cp = uVP0 * vec4(dir * tEnd, 1.0);
  gl_FragDepth = (cp.z / cp.w) * 0.5 + 0.5;
}`;
