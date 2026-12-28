// Sun rays (god rays): light streaming past clouds, hills, trees and walls toward the eye, from the depth and cloud cover.
/**
 * At half resolution, every pixel walks toward the sun on the screen and sums the open sky it passes (sky not hidden by
 * a surface, nor by cloud), fading with each step, so gaps between clouds or leaves throw bright shafts and whatever
 * stands in front of the sun throws dark ones. The result is added over the scene in the sun's colour, only while the
 * sun is up and on (or near) the screen. Light shafts march the air in the world instead (seen from the side too).
 * Settings in `SkyDef.rays` and `SkyDef.shafts`.
 */
import { CONTENT } from '../../content';
import type { Env } from '../lighting';
import { compile, loc, makeTexture } from './glUtil';
import type { CamBasis } from './glUtil';
import type { GpuCasters } from './gpuCasters';
import type { GpuFarShade } from './gpuFarShade';
import { ADD_FS, RAYS_FS, SHAFT_FS, VS } from './gpuGodRaysShader';
import type { GpuSolid } from './gpuSolid';

/** The sun on the screen (-1..1 each way) and how much it counts (0 when down or behind the eye), for sun rays and lens flare. */
export function sunOnScreen(cam: CamBasis, env: Env): { sx: number; sy: number; seen: number } {
  const s = env.sunDir;
  const dot = (a: ArrayLike<number>): number => (a[0] ?? 0) * (s[0] ?? 0) + (a[1] ?? 0) * (s[1] ?? 0) + (a[2] ?? 0) * (s[2] ?? 0);
  const f = dot(cam.fwd);
  const sx = f > 0.01 ? dot(cam.right) / (f * cam.tanY * cam.aspect) : 9;
  const sy = f > 0.01 ? dot(cam.up) / (f * cam.tanY) : 9;
  const up = Math.max(0, Math.min(1, (env.sunEl + 0.02) / 0.1));
  return { sx, sy, seen: env.open ? up * Math.max(0, Math.min(1, f / 0.3)) : 0 };
}

/** What the light shafts walk through: the solid field, its sprite casters and the cloud shade, as the light pass reads them. */
export interface ShaftWorld {
  /** 0..1 as they come in after the start. */
  grown: number;
  eye: { x: number; y: number; z: number };
  solid: GpuSolid;
  casters: GpuCasters;
  farShade: GpuFarShade;
  near: number;
  far: number;
  /** Video setting 0..1 (0 skips the walk). */
  amount: number;
}

export class GpuGodRays {
  private readonly rays: WebGLProgram;
  private readonly shafts: WebGLProgram;
  private readonly add: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly fbo: WebGLFramebuffer;
  private readonly none: WebGLTexture;
  private tex: WebGLTexture;
  private w = 0;
  private h = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.rays = compile(gl, VS, RAYS_FS(CONTENT.sky.rays.samples));
    this.shafts = compile(gl, VS, SHAFT_FS(CONTENT.sky.shafts.samples, CONTENT.sky.shafts.steps));
    this.add = compile(gl, VS, ADD_FS);
    this.vao = gl.createVertexArray() as WebGLVertexArrayObject;
    this.fbo = gl.createFramebuffer() as WebGLFramebuffer;
    this.none = makeTexture(gl, gl.RGBA8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE);
    this.tex = this.none;
  }

  /** Adds the sun's rays and light shafts over the scene in `sceneFbo` (`clouds` = the cloud cover drawn this frame, if any). */
  draw(cam: CamBasis, env: Env, w: number, h: number, depth: WebGLTexture, clouds: WebGLTexture | null, sceneFbo: WebGLFramebuffer, world: ShaftWorld): void {
    const R = CONTENT.sky.rays;
    const S = CONTENT.sky.shafts;
    // Under rock only the shafts, and only down a skylight (env.ts `through`), in its light.
    const T = env.through;
    const sky = env.open ? [env.sunR, env.sunG, env.sunB] : T;
    if (!env.open && T[0] + T[1] + T[2] <= 0.002) return;
    const { sx, sy, seen } = sunOnScreen(cam, env);
    // Broken cloud shows shafts best (clear sky has nothing to cut them, full overcast no sun); low sun makes them longer and warmer.
    const k = world.grown * R.strength * seen * (0.75 + 0.6 * Math.min(1, env.cloud * 2) * (1 - env.rain)) * (1 + 0.5 * env.dusk) * (1 - Math.max(0, Math.min(1, (Math.max(Math.abs(sx), Math.abs(sy)) - 1) / 0.9)));
    const ks = env.lz > 0.02 ? world.grown * S.strength * world.amount * Math.min(1, (env.lz - 0.02) / 0.08) * (1 + 0.5 * env.dusk) * (1 - 0.6 * env.rain) : 0;
    if (k <= 0.002 && ks <= 0.002) return;
    const gl = this.gl;
    const hw = Math.max(1, Math.ceil(w / 2));
    const hh = Math.max(1, Math.ceil(h / 2));
    if (hw !== this.w || hh !== this.h) {
      this.w = hw;
      this.h = hh;
      if (this.tex !== this.none) gl.deleteTexture(this.tex);
      this.tex = makeTexture(gl, gl.RGBA8, hw, hh, gl.RGBA, gl.UNSIGNED_BYTE);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    }
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, hw, hh);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (k > 0.002) {
      const p = this.rays;
      gl.colorMask(true, false, false, false);
      gl.useProgram(p);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.uniform1i(loc(gl, p, 'uDepth'), 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, clouds ?? this.none);
      gl.uniform1i(loc(gl, p, 'uCl'), 2);
      gl.uniform1f(loc(gl, p, 'uHasCl'), clouds ? 1 : 0);
      gl.uniform2f(loc(gl, p, 'uSun'), sx * 0.5 + 0.5, sy * 0.5 + 0.5);
      gl.uniform2f(loc(gl, p, 'uSize'), w, h);
      gl.uniform2f(loc(gl, p, 'uHalf'), hw, hh);
      gl.uniform1f(loc(gl, p, 'uDecay'), R.decay);
      gl.uniform1f(loc(gl, p, 'uReach'), R.reach);
      gl.uniform1f(loc(gl, p, 'uAspect'), w / h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (ks > 0.002) {
      const p = this.shafts;
      gl.colorMask(false, true, false, false);
      gl.useProgram(p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.uniform1i(loc(gl, p, 'uDepth'), 0);
      world.solid.bind(p, 1);
      const fl = Math.hypot(cam.fwd[0], cam.fwd[1]) || 1;
      world.casters.bind(p, 5, [cam.fwd[0] / fl || 1, cam.fwd[1] / fl]);
      world.farShade.bind(p, 8);
      world.solid.bindFrames(p, 12);
      const v3 = (n: string, v: readonly number[]): void => gl.uniform3f(loc(gl, p, n), v[0] ?? 0, v[1] ?? 0, v[2] ?? 0);
      v3('uEye', [world.eye.x, world.eye.y, world.eye.z]);
      v3('uFwd', cam.fwd);
      v3('uRight', cam.right);
      v3('uUp', cam.up);
      v3('uSunDir', [env.lx, env.ly, env.lz]);
      gl.uniform2f(loc(gl, p, 'uTan'), cam.tanY * cam.aspect, cam.tanY);
      gl.uniform2f(loc(gl, p, 'uSize'), w, h);
      gl.uniform2f(loc(gl, p, 'uHalf'), hw, hh);
      gl.uniform1f(loc(gl, p, 'uNear'), world.near);
      gl.uniform1f(loc(gl, p, 'uFar'), world.far);
      gl.uniform1f(loc(gl, p, 'uReach'), S.reach);
      gl.uniform1f(loc(gl, p, 'uDens'), S.density);
      gl.uniform1f(loc(gl, p, 'uOpen'), S.open);
      gl.uniform1f(loc(gl, p, 'uFwdK'), S.forward);
      gl.uniform1f(loc(gl, p, 'uCloudK'), env.open ? 1 : 0);
      gl.uniform1f(loc(gl, p, 'uSkyZ'), env.open ? -1e9 : env.skyZ);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.colorMask(true, true, true, true);
    const p = this.add;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo);
    gl.viewport(0, 0, w, h);
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(loc(gl, p, 'uRays'), 0);
    gl.uniform2f(loc(gl, p, 'uSize'), w, h);
    gl.uniform2f(loc(gl, p, 'uTexel'), 1 / hw, 1 / hh);
    const kr = k > 0.002 ? k : 0;
    gl.uniform3f(loc(gl, p, 'uCol'), env.sunR * kr, env.sunG * kr, env.sunB * kr);
    gl.uniform3f(loc(gl, p, 'uShaft'), (sky[0] ?? 0) * ks, (sky[1] ?? 0) * ks, (sky[2] ?? 0) * ks);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); // screen: brightens the dark, never past white
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
  }
}
