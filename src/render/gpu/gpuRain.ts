// GPU rain: screen-space streaks slanted by the wind across your view (the particles themselves are gpuMotes.ts)
import type { Env } from '../lighting';
import { compile, loc } from './glUtil';

/** All numbers live here. */
export const GPU_FX = { rainLen: [4, 5, 6, 7], rainSpeed: 420, rainColour: [190, 200, 225], rainStrength: 0.25 } as const;

const RAIN_VS = `#version 300 es
uniform vec2 uSize; uniform float uTime, uSlant, uSpeed, uCount; uniform vec4 uLens;
void main(){
  int i = gl_VertexID >> 1; int end = gl_VertexID & 1; float fi = float(i);
  if (fi >= uCount){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float hx = mod(fi * 7919.0 + floor(uTime * 37.0) * 104729.0, uSize.x * 13.0) / 13.0;
  float hy = mod(mod(fi * 15485863.0, uSize.y) + uTime * uSpeed * (1.0 + float(i % 3) * 0.3), uSize.y);
  float len = uLens[i % 4]; float k = end == 1 ? len : 0.0;
  vec2 p = vec2(hx + uSlant * k, hy + k);
  gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, 1.0 - p.y / uSize.y * 2.0, 0.0, 1.0);
}`;
const RAIN_FS = `#version 300 es
precision highp float; uniform vec4 uCol; out vec4 o;
void main(){ o = uCol; }`;

export class GpuRain {
  private readonly rain: WebGLProgram;
  private readonly rainVao: WebGLVertexArrayObject;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.rain = compile(gl, RAIN_VS, RAIN_FS);
    this.rainVao = gl.createVertexArray() as WebGLVertexArrayObject;
  }

  /** Screen-space streaks slanted by the wind across your view; none under a roof (the caller sets env.rain to 0). */
  drawRain(env: Env, w: number, h: number, windSide: number, time: number): void {
    if (env.rain < 0.05) return;
    const gl = this.gl;
    const p = this.rain;
    const n = Math.floor(env.rain * w * 0.9);
    gl.useProgram(p);
    gl.bindVertexArray(this.rainVao);
    gl.uniform2f(loc(gl, p, 'uSize'), w, h);
    gl.uniform1f(loc(gl, p, 'uTime'), time);
    gl.uniform1f(loc(gl, p, 'uSlant'), Math.max(-1.5, Math.min(1.5, windSide * 0.12)));
    gl.uniform1f(loc(gl, p, 'uSpeed'), GPU_FX.rainSpeed);
    gl.uniform1f(loc(gl, p, 'uCount'), n);
    gl.uniform4f(loc(gl, p, 'uLens'), GPU_FX.rainLen[0], GPU_FX.rainLen[1], GPU_FX.rainLen[2], GPU_FX.rainLen[3]);
    const light = 0.45 + env.day * 0.4;
    const c = GPU_FX.rainColour;
    gl.uniform4f(loc(gl, p, 'uCol'), (c[0] / 255) * light, (c[1] / 255) * light, (c[2] / 255) * light, GPU_FX.rainStrength);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.LINES, 0, n * 2);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
  }
}
