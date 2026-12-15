// The footprint map on the GPU: uploads the rows that changed and gives the terrain shader `trackAt` and `trackDent`
import { loc } from './glUtil';
import { TRACKS } from '../../content/tracks';
import type { Tracks } from '../vfx/tracks';

const S = TRACKS.size;
const f = (n: number): string => n.toFixed(5);

/** GLSL: the print at a ground spot (x: dent, y: darkening, 0..1), faded out at the window's rim. */
export const TRACKS_SHADER = `
uniform sampler2D uTrack; uniform vec4 uTrackW; // window centre (m), centre's place in the wrapping map (uv)
vec2 trackAt(vec2 p){
  vec2 d = p - uTrackW.xy; float r = max(abs(d.x), abs(d.y));
  const float R = ${f(S / 2 / TRACKS.res)};
  if (r > R) return vec2(0.0);
  return textureLod(uTrack, d * ${f(TRACKS.res / S)} + uTrackW.zw, 0.0).rg * (1.0 - smoothstep(R * 0.8, R, r));
}
// Darkens the print's floor and bends the normal down its walls (n: the ground's normal before).
vec3 trackDent(vec2 p, inout vec3 col, vec3 n){
  vec2 t = trackAt(p);
  if (t.x + t.y < 0.004) return n;
  const float e = ${f(0.6 / TRACKS.res)};
  vec2 g = vec2(trackAt(p + vec2(e, 0.0)).x - trackAt(p - vec2(e, 0.0)).x, trackAt(p + vec2(0.0, e)).x - trackAt(p - vec2(0.0, e)).x) / (2.0 * e);
  col *= 1.0 - t.y * ${f(TRACKS.dark)};
  return normalize(n + vec3(g * ${f(TRACKS.depth)}, 0.0));
}`;

export class GpuTracks {
  private readonly tex: WebGLTexture;
  private cx = 0;
  private cy = 0;
  private wx = 0;
  private wy = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {
    const t = gl.createTexture();
    if (!t) throw new Error('gl texture');
    this.tex = t;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, S, S, 0, gl.RG, gl.UNSIGNED_BYTE, null);
  }

  /** Sends the rows that changed since last frame (none most frames). */
  upload(t: Tracks): void {
    const gl = this.gl;
    const c = t.ox + S / 2;
    const d = t.oy + S / 2;
    this.cx = c / TRACKS.res;
    this.cy = d / TRACKS.res;
    this.wx = (((c % S) + S) % S) / S;
    this.wy = (((d % S) + S) % S) / S;
    if (t.lo > t.hi) return;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, t.lo, S, t.hi - t.lo + 1, gl.RG, gl.UNSIGNED_BYTE, t.data, t.lo * S * 2);
    t.lo = S;
    t.hi = -1;
  }

  /** For a program that includes TRACKS_SHADER. */
  bind(p: WebGLProgram, unit: number): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(loc(gl, p, 'uTrack'), unit);
    gl.uniform4f(loc(gl, p, 'uTrackW'), this.cx, this.cy, this.wx, this.wy);
  }
}
