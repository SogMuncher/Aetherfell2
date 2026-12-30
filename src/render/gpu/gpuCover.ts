// What this frame's nearer things hide of the rest: the farthest depth of every few pixels, taken between two lots and asked by the shaders of what comes after
import { compile, loc, makeTexture } from './glUtil';

/** Screen pixels to a cell of the cover, each way. */
const CELL = 4;

const VS = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uDepth;
void main(){
  ivec2 a = ivec2(gl_FragCoord.xy) * ${CELL}, last = textureSize(uDepth, 0) - 1;
  float m = 0.0;
  for (int i = 0; i < ${CELL * CELL}; i++) m = max(m, texelFetch(uDepth, min(a + ivec2(i % ${CELL}, i / ${CELL}), last), 0).r);
  gl_FragDepth = m;
}`;

/** Squares up to this many cells across are asked for; a bigger one is a pixel right before you. */
const ASK = 4;

/** GLSL (vertex): whether a square of half width `h` (pixels) round `c` with its nearest at depth `z` is wholly hidden: its middle is asked first, as it shows most. */
export const COVERED = `
uniform sampler2D uCover;
bool covered(vec2 c, float h, float z){
  if (h > ${(CELL * ASK) / 2}.0) return false;
  ivec2 last = textureSize(uCover, 0) - 1, a = clamp(ivec2((c - h) / ${CELL}.0), ivec2(0), last), b = clamp(ivec2((c + h) / ${CELL}.0), ivec2(0), last);
  if (z <= texelFetch(uCover, (a + b) / 2, 0).r) return false;
  for (int y = a.y; y <= b.y; y++) for (int x = a.x; x <= b.x; x++) if (z <= texelFetch(uCover, ivec2(x, y), 0).r) return false;
  return true;
}`;

/** GLSL (fragment): whether everything on the screen round this pixel lies nearer than depth `z`. */
export const COVERED_HERE = `
uniform highp sampler2D uCover;
bool coveredHere(float z){ return z > texelFetch(uCover, ivec2(gl_FragCoord.xy) / ${CELL}, 0).r; }`;

/** What a pass that takes a cover part way through needs: the depth drawn so far, its size and where drawing goes on. */
export interface Drawn {
  depth: WebGLTexture;
  w: number;
  h: number;
  back: WebGLFramebuffer;
}

export class GpuCover {
  private readonly prog: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly fbo: WebGLFramebuffer;
  private tex: WebGLTexture | null = null;
  private w = 0;
  private h = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.prog = compile(gl, VS, FS);
    this.vao = gl.createVertexArray() as WebGLVertexArrayObject;
    this.fbo = gl.createFramebuffer() as WebGLFramebuffer;
  }

  /** Takes what is drawn so far and binds it to texture unit `unit`. */
  take({ depth, w, h, back }: Drawn, unit: number): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    if (this.w !== w || this.h !== h) {
      gl.deleteTexture(this.tex);
      gl.activeTexture(gl.TEXTURE0 + unit);
      this.tex = makeTexture(gl, gl.DEPTH_COMPONENT24, Math.ceil(w / CELL), Math.ceil(h / CELL), gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0);
      [this.w, this.h] = [w, h];
    }
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.viewport(0, 0, Math.ceil(w / CELL), Math.ceil(h / CELL));
    gl.useProgram(this.prog);
    gl.uniform1i(loc(gl, this.prog, 'uDepth'), unit);
    gl.bindVertexArray(this.vao);
    gl.depthFunc(gl.ALWAYS);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LESS);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, back);
    gl.viewport(0, 0, w, h);
  }
}
