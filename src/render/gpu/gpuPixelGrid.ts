// The one grid of whole squares on the screen that things marked `squares` (types/art.ts) are drawn on: its sizes, how it turns with the view, and what the light and the finish must know of it
import type { CamBasis } from './glUtil';

/**
 * `sizes`: the widest squares it may have (pixels of the frame): the one nearest to what the setting asks for is taken, and the smaller ones are its halves, so all of them line up.
 * `fit`: a thing's own pixel, as big as it shows, takes the least square at least this many times as wide. `lag`: how much farther or nearer (times) it must be before its size follows, so none flips to and fro;
 * `apart`: its clumps differ by up to this much, so they change one after another. `clump`: cells to a clump, each way; one hops as a whole.
 * `thin`: from this much smaller on, the leaves of a bigger crown stand for those left out. `firm`: a clump lies up to this many cells nearer than it is, always the same, so the same one always wins a square.
 * `tones`: steps of brightness each time it doubles.
 */
export const GRID = { sizes: [2, 3, 4, 6, 8, 12, 16, 24, 32, 48], fit: 1.1, lag: 1.07, apart: 0.12, clump: 8, thin: 0.8, firm: 0.7, tones: 3.5 } as const;
/** Added to a sprite's number (gpuSurfaces.ts), times 1 for the widest squares, 2 for the next: which size of square its pixel is part of (0: none, or a single pixel). */
export const LEVEL = 4096;
const f = (v: number): string => v.toFixed(3);

/** GLSL, `uSquares`: how far the grid has turned with the view, its widest square (0: off), how many sizes over one pixel there are. `squareFrom`: the whole pixel it starts at; what decides which square a thing goes to is asked of `uSquares.xy` itself, or turning slowly would make it hop to and fro. */
const HEAD = 'uniform vec4 uSquares; vec2 squareFrom(){ return floor(uSquares.xy + 0.5); }';
/** GLSL for a pass that reads the surfaces: a pixel of a square asks for the one in the square's middle, so all of it gets one light; and that light times its colour goes in even steps. */
export const SQUARES_READ = `${HEAD}
int squareLevel(vec4 al, vec4 nr){ return uSquares.z > 0.0 && al.a > 0.25 && al.a < 0.75 ? (int(nr.g * 255.0 + 0.5) >> 4) & 7 : 0; }
ivec2 squareMiddle(ivec2 px, int level, sampler2D nrm, vec4 nr){
  float s = floor(uSquares.z / exp2(float(level - 1)) + 0.01); ivec2 q = ivec2((floor((vec2(px) + 0.5 - squareFrom()) / s) + 0.5) * s + squareFrom());
  q = clamp(q, ivec2(0), textureSize(nrm, 0) - 1);
  return texelFetch(nrm, q, 0) == nr ? q : px;
}
vec3 evenTone(vec3 c){ float l = dot(c, vec3(0.3, 0.59, 0.11)) + 1e-4; return c * (exp2(floor(log2(l) * ${f(GRID.tones)} + 0.5) / ${f(GRID.tones)}) / l); }`;
/** GLSL (vertex): the size a clump's squares have. `px`: how wide its thing's own pixel shows (pixels of the frame); which of the sizes it is goes in `level`. */
export const SQUARES_SIZE = `${HEAD}
float squareSize(float px, out int level){
  level = 0; float s = 1.0, want = px * ${f(GRID.fit)};
  for (int i = int(uSquares.w); i > 0 && s < want; i--) { level = i; s = floor(uSquares.z / exp2(float(i - 1)) + 0.01); }
  return s;
}`;

export class PixelGrid {
  /** What `uSquares` is told. */
  readonly now: [number, number, number, number] = [0, 0, 0, 0];
  private x = 0;
  private y = 0;
  private fwd: readonly number[] | null = null;

  /** `lines`: how many of the widest squares stand on top of each other on the screen (0: off), of `h` pixels. */
  step(cam: CamBasis, h: number, lines: number): void {
    const { now, fwd: was } = this;
    this.fwd = [...cam.fwd];
    const want = lines > 0 ? h / lines : 0;
    let s = 0;
    for (const v of want ? GRID.sizes : []) if (!s || Math.abs(Math.log(v / want)) < Math.abs(Math.log(s / want))) s = v;
    let sizes = 0;
    for (let v = s; v > 1; v = v % 2 ? 1 : v / 2) sizes++;
    // It goes with what stands far off ahead, so looking about changes no square in the middle of the view.
    const dot = (v: readonly number[]): number => (was as readonly number[]).reduce((sum, a, k) => sum + a * (v[k] as number), 0);
    const ahead = was ? dot(cam.fwd) : 0;
    if (ahead > 0.5) {
      const by = h / (2 * cam.tanY) / ahead;
      this.x += dot(cam.right) * by;
      this.y += dot(cam.up) * by;
    }
    const wide = Math.max(1, s);
    this.x -= Math.floor(this.x / wide) * wide;
    this.y -= Math.floor(this.y / wide) * wide;
    (now[0] = this.x), (now[1] = this.y), (now[2] = s), (now[3] = sizes);
  }
}
