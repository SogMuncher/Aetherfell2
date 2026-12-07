// GPU particles: every particle of the one particle system (vfx/motes.ts) as a square pixel; lit ones in the surface pass, shining ones added after
import type { Env } from '../lighting';
import { compile, loc } from './glUtil';
import type { CamBasis } from './glUtil';
import { SURFACE_OUT } from './gpuSurfaces';
import { MOTE_STRIDE } from '../vfx/motes';
import { PARTICLE_RULES } from '../../content/particles';

/** The particle system's vertex data: x y z size, r g b glow, life (1..0) fade (share of life it dissolves over) palette opacity. */
export interface MoteData {
  readonly data: Float32Array;
  readonly count: number;
}

// `uShine` picks which particles this draw takes: lit ones (glow under 0.5) or shining ones; the rest are pushed off screen.
const VS = `#version 300 es
uniform mat4 uVP; uniform float uFpx, uShine; uniform vec2 uNear;
in vec4 aPos; in vec4 aCol; in vec4 aLife;
flat out vec3 fCol; flat out float fLife; flat out float fSee; out float vDist;
void main(){
  if ((aCol.w >= 0.5) != (uShine > 0.5)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  gl_Position = uVP * vec4(aPos.xyz, 1.0);
  gl_PointSize = max(1.0, aPos.w * uFpx / max(0.1, gl_Position.w));
  fCol = aCol.rgb; fLife = min(1.0, aLife.x / max(0.01, aLife.y)); vDist = max(0.0, gl_Position.w);
  fSee = aLife.w * smoothstep(uNear.x, uNear.y, gl_Position.w);
}`;
const DITHER = `const float BAYER[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
bool gone(float life){ ivec2 px = ivec2(gl_FragCoord.xy); return BAYER[(px.y & 3) * 4 + (px.x & 3)] >= floor(life * 16.0 + 0.5); }`;
const LIT_FS = `#version 300 es
precision highp float;
uniform vec3 uFog; uniform float uFogDist;
${SURFACE_OUT}
flat in vec3 fCol; flat in float fLife; flat in float fSee; in float vDist; layout(location = 0) out vec4 o;
${DITHER}
void main(){
  if (gone(fLife * fSee)) discard;
  // A sprite pixel that is no sprite of its own (number -1): lit from all sides, shades nothing of itself.
  spriteOut(fCol, -1);
  float f = min(0.97, 1.0 - exp(-vDist / uFogDist));
  o = vec4(uFog * f, 1.0);
}`;
const SHINE_FS = `#version 300 es
precision highp float;
uniform float uFogDist;
flat in vec3 fCol; flat in float fLife; flat in float fSee; in float vDist; out vec4 o;
${DITHER}
void main(){
  if (gone(fLife) || fSee < 0.02) discard;
  o = vec4(fCol * fSee * (1.0 - min(0.95, 1.0 - exp(-vDist / uFogDist))), 0.0);
}`;

export class GpuMotes {
  private readonly lit: WebGLProgram;
  private readonly shine: WebGLProgram;
  private readonly vaos: WebGLVertexArrayObject[] = [];
  private readonly buf: WebGLBuffer;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.lit = compile(gl, VS, LIT_FS);
    this.shine = compile(gl, VS, SHINE_FS);
    this.buf = gl.createBuffer() as WebGLBuffer;
    for (const pg of [this.lit, this.shine]) {
      const vao = gl.createVertexArray() as WebGLVertexArrayObject;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      for (const [i, name] of ['aPos', 'aCol', 'aLife'].entries()) {
        const a = gl.getAttribLocation(pg, name);
        if (a < 0) continue;
        gl.enableVertexAttribArray(a);
        gl.vertexAttribPointer(a, 4, gl.FLOAT, false, MOTE_STRIDE * 4, i * 16);
        gl.vertexAttribDivisor(a, 1);
      }
      this.vaos.push(vao);
    }
  }

  /** Drawn while the surface targets are bound, after the sprites: each lit particle writes its depth, colour and "sprite" mark. */
  drawLit(vp: Float32Array, cam: CamBasis, env: Env, height: number, m: MoteData): void {
    if (m.count === 0) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, m.data.subarray(0, m.count * MOTE_STRIDE), gl.DYNAMIC_DRAW);
    this.use(this.lit, 0, vp, cam, env, height);
    gl.uniform3f(loc(gl, this.lit, 'uFog'), env.fog[0] / 255, env.fog[1] / 255, env.fog[2] / 255);
    gl.drawArraysInstanced(gl.POINTS, 0, 1, m.count);
  }

  /** Drawn over the lit scene: shining particles (flames, sparks, glowing spell motes) add their light, depth-tested. */
  drawShine(vp: Float32Array, cam: CamBasis, env: Env, height: number, m: MoteData): void {
    if (m.count === 0) return;
    const gl = this.gl;
    this.use(this.shine, 1, vp, cam, env, height);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.drawArraysInstanced(gl.POINTS, 0, 1, m.count);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  private use(pg: WebGLProgram, shine: number, vp: Float32Array, cam: CamBasis, env: Env, height: number): void {
    const gl = this.gl;
    gl.useProgram(pg);
    gl.bindVertexArray(this.vaos[shine] ?? null);
    gl.uniformMatrix4fv(loc(gl, pg, 'uVP'), false, vp);
    gl.uniform1f(loc(gl, pg, 'uFpx'), height / (2 * cam.tanY));
    gl.uniform1f(loc(gl, pg, 'uShine'), shine);
    gl.uniform1f(loc(gl, pg, 'uFogDist'), env.fogDist);
    gl.uniform2f(loc(gl, pg, 'uNear'), PARTICLE_RULES.near[0], PARTICLE_RULES.near[1]);
  }
}
