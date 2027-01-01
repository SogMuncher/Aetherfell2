// The one grid of whole squares on the screen that things marked `squares` (types/art.ts) are drawn on: its sizes, how a thing keeps its squares while you look about, and what the light and the finish must know of it
import { FAR, NEAR } from './glUtil';

/**
 * `sizes`: the widest squares it may have (pixels of the frame): the one nearest to what the setting asks for is taken, and the smaller ones are its halves, so all of them line up.
 * `fit`: a thing's own pixel, as big as it shows, takes the least square at least this many times as wide. `lag`: how much farther or nearer (times) it must be before its size follows, so none flips to and fro;
 * `rise`: one this share of its height farther off, so that what stands right before you keeps its detail. `clump`: cells to a clump, each way; one sways as a whole.
 * `round`: a thing that reaches this share of the way to you goes in blocks of `block` cells, halved till each lies `apart` times its own width from you, but for what lies less than acos(`ahead`) beside its stem. `tilt`: steps (radians) of looking up or down in which its squares change.
 * `thin`: from this much smaller on, the leaves of a bigger crown stand for those left out. `firm`: a clump lies up to this many cells nearer than it is, always the same, so the same one always wins a square.
 * `tones`: steps of brightness each time it doubles.
 */
export const GRID = { sizes: [2, 3, 4, 6, 8, 12, 16, 24, 32, 48], fit: 1.1, lag: 1.07, rise: 0.3, clump: 8, round: 0.75, block: 32, apart: 3, ahead: 0.7, tilt: 0.25, thin: 0.8, firm: 0.7, tones: 7 } as const;
/** Added to a sprite's number (gpuSurfaces.ts), times 1 for the widest squares, 2 for the next: which size of square its pixel is part of (0: none, or a single pixel). */
export const LEVEL = 4096;
const f = (v: number): string => v.toFixed(3);

/** GLSL for a pass that reads the surfaces. `uSquares`: the grid's widest square (0: off) and how many sizes over one pixel there are. A pixel of a square asks for the one in the square's middle, so all of it gets one light; and that light times its colour goes in even steps. */
export const SQUARES_READ = `uniform vec2 uSquares;
int squareLevel(vec4 al, vec4 nr){ return uSquares.x > 0.0 && al.a > 0.25 && al.a < 0.75 ? (int(nr.g * 255.0 + 0.5) >> 4) & 7 : 0; }
vec2 squareAt(ivec2 px, int level){ float s = floor(uSquares.x / exp2(float(level - 1)) + 0.01); return (floor((vec2(px) + 0.5) / s) + 0.5) * s; }
ivec2 squareMiddle(ivec2 px, int level, sampler2D nrm, vec4 nr){ ivec2 q = min(ivec2(squareAt(px, level)), textureSize(nrm, 0) - 1); return texelFetch(nrm, q, 0) == nr ? q : px; }
vec3 evenTone(vec3 c){ float l = dot(c, vec3(0.3, 0.59, 0.11)) + 1e-4; return c * (exp2(floor(log2(l) * ${f(GRID.tones)} + 0.5) / ${f(GRID.tones)}) / l); }`;

/**
 * The grid lies still on the screen, so whatever is on it moves by whole squares of its own size or not at all.
 * GLSL (vertex), for a thing that keeps its squares while you look about. Where its points lie from each other on the screen is worked out as if you looked straight at it (\`uTilt\`: as far up as you look, in steps; \`uLook\`: which way, and how wide the view is), from where you stand alone;
 * only where it all goes, once for the whole of it, follows the view. One so near that it is all round you goes in blocks, each by itself, stretched in steps as the view stretches it.
 */
export const SQUARES_PLACE = `uniform float uTilt; uniform vec3 uLook;
vec2 tilt_;
/** Across, up and ahead of p for somebody facing d. */
vec3 facing(vec3 p, vec2 d){ float on = dot(p.xy, d); return vec3(${'dot(p.xy, vec2(-d.y, d.x))'}, p.z * tilt_.x - on * tilt_.y, on * tilt_.x + p.z * tilt_.y); }
vec2 flat_(vec3 p){ return p.xy / max(p.z, 0.05) * uFpx; }
vec3 onScreen(vec3 p){ vec4 a = uVP * vec4(p, 1.0); return vec3((a.xy / max(a.w, 0.02) * 0.5 + 0.5) * uView, a.w); }`;

/** GLSL: in the middle of the points' vertex shader (gpuBodyPoints.ts), which square a point goes to (`c0`, its middle; `h`, half its width) and how deep it lies (`at`). */
export const SQUARES_HOP = `  // Its place in the thing, in its clump and the sway go to whole squares each by itself, none of them asking which way you look.
  float side_ = iGrid.z, w_ = at.w; int level = int(iGrid.w);
  tilt_ = vec2(cos(uTilt), sin(uTilt));
  vec3 rest = iAt.xyz; rest.z += clamp(length(rest.xy) * tilt_.y / tilt_.x, 0.0, iHow.x * scale);
  float far = length(rest.xy); bool one = iGrid.x < 0.0;
  // Of one in blocks, all that stands about its stem still goes as one while that is in view.
  vec2 stem = normalize(iAt.xy), side2 = vec2(-uLook.y, uLook.x), seen = vec2(dot(stem, uLook.xy), dot(stem, side2)); bool in_ = abs(seen.y) < uLook.z * seen.x;
  one = one || (in_ && aside == 1.0 && facing(stood, stem).z > ${f(GRID.ahead)} * near);
  for (float n = one ? 0.0 : iGrid.x; n > 1.5; n *= 0.5) {
    vec3 m = uGrid.xyz + ((floor(vec3(aCell.xyz) / n) + 0.5) * n - 0.5) * uGrid.w; float r_ = m.z * iTurn.z;
    rest = iAt.xyz + vec3(iTurn.x * m.x - iTurn.y * r_, iTurn.y * m.x + iTurn.x * r_, m.y) * scale;
    if (length(rest) > n * cell * ${f(GRID.apart)}) break;
  }
  vec2 d_ = normalize(rest.xy + vec2(1e-4, 0.0)), a_ = vec2(-d_.y, d_.x);
  // Its foot out of view to the side: held where the view ends instead, or the boughs still in view would be drawn out of it too.
  vec2 edge = uLook.xy + side2 * sign(dot(d_, side2)) * uLook.z;
  if (one && abs(dot(d_, side2)) > uLook.z * dot(d_, uLook.xy)) rest.xy += a_ * clamp(dot(edge, a_) / max(dot(edge, d_), 0.05) * far, iGrid.x, -iGrid.x);
  vec3 f1 = facing(stood, d_), f0 = facing(rest, d_), on = onScreen(rest);
  // What is right by you, over you or too far aside goes each cell by itself: held, it would grow huge.
  bool held = one || (aside == 1.0 && min(f0.z, on.z) > 0.55 * length(rest) && f1.z > 0.6 * near);
  if (held && min(f1.z, on.z) < 0.05) return;
  float wide = cell * uFpx / (held ? f1.z : at.w) * (leaf ? iGrid.y : 1.0) / side_; mat2 J = mat2(1.0);
  if (held && !one) {
    vec3 b_ = vec3(-d_ * tilt_.y, tilt_.x); float e_ = f0.z * 0.02;
    J = mat2(onScreen(rest + vec3(a_ * e_, 0.0)).xy - on.xy, onScreen(rest + b_ * e_).xy - on.xy) / (0.02 * uFpx);
    J = mat2(floor(J[0] * 5.0 + 0.5), floor(J[1] * 5.0 + 0.5)) / 5.0; wide *= max(1.0, max(J[0].x, J[1].y));
  }
  float n_ = clamp(ceil(leaf ? wide * 1.25 - 0.25 : wide * 1.42 - 0.1), 1.0, 32.0); vec2 hop;
  if (held) {
    vec2 p0 = J * flat_(f0), p1 = J * flat_(f1), pm = leaf ? J * flat_(facing(mid, d_)) : p1, blown_ = J * (flat_(facing(mid + sway, d_)) - flat_(facing(mid, d_)));
    hop = floor((on.xy - p0) / side_ + 0.5) + (leaf ? floor(pm / side_ + 0.5) : vec2(0.0)) + floor((p1 - (leaf ? pm : vec2(0.0))) / side_ - n_ * 0.5 + 0.5) + floor(blown_ / side_ + 0.5);
    w_ = on.z * f1.z / f0.z;
  } else hop = floor(c0 / side_ - n_ * 0.5 + 0.5);
  h = side_ * n_ * 0.5; c0 = (hop + n_ * 0.5) * side_;
  // The same one always wins a square.
  ivec3 patch_ = ivec3(aCell.xyz) / 2;
  w_ = max(w_ - fract(sin(dot(vec3(patch_), vec3(39.35, 11.14, 83.16))) * 2375.5) * cell * ${f(GRID.firm)}, 0.06);
  at.z += (w_ - at.w) * ${((FAR + NEAR) / (FAR - NEAR)).toFixed(8)}; at.w = w_;
`;

export class PixelGrid {
  /** What `uSquares` is told. */
  readonly now: [number, number] = [0, 0];

  /** `lines`: how many of the widest squares stand on top of each other on the screen (0: off), of `h` pixels. */
  step(h: number, lines: number): void {
    const want = lines > 0 ? h / lines : 0;
    let s = 0;
    for (const v of want ? GRID.sizes : []) if (!s || Math.abs(Math.log(v / want)) < Math.abs(Math.log(s / want))) s = v;
    let sizes = 0;
    for (let v = s; v > 1; v = v % 2 ? 1 : v / 2) sizes++;
    (this.now[0] = s), (this.now[1] = sizes);
  }

  /** The squares a thing has whose own pixel shows `px` wide (pixels of the frame): how wide they are, and which size that is (0: single pixels). */
  size(px: number): [number, number] {
    const [s, sizes] = this.now;
    const want = px * GRID.fit;
    if (want <= 1) return [1, 0];
    for (let i = sizes; i > 0; i--) if (s / 2 ** (i - 1) >= want) return [s / 2 ** (i - 1), i];
    return [Math.max(1, s), s ? 1 : 0];
  }
}
