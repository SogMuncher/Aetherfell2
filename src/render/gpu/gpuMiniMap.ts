// The map's miniature on the graphics card: a knee-high model of the land round you, drawn from the far terrain's own textures.
import { CONTENT } from '../../content';
import type { Env } from '../lighting';
import type { MiniLabel, MiniMapFrame } from '../miniMap';
import { LEVEL_CELL } from '../raycaster/terrainLod';
import { compile, loc } from './glUtil';
import { GPU_TERRAIN, type GpuTerrain } from './gpuTerrain';
import { MINI_FS, MINI_MARKS, MINI_VS } from './gpuMiniMapShader';

/** '#rrggbb' or '#rrggbbaa' as 0..1 colour (the alpha dims it). */
function rgbOf(hex: string): [number, number, number] {
  const v = (i: number): number => parseInt(hex.slice(i, i + 2), 16) / 255;
  const a = hex.length >= 9 ? v(7) : 1;
  return [v(1) * a, v(3) * a, v(5) * a];
}

/** The finest terrain level whose cells are no bigger than a block and that reaches past the rim wherever the eye stands. */
function levelFor(block: number, reach: number): number {
  let L = 0;
  while (L < LEVEL_CELL.length - 1 && (LEVEL_CELL[L + 1] ?? Infinity) <= block) L++;
  // A level is centred on the eye only to its snap step: it surely covers half its width less half a step.
  while (L < LEVEL_CELL.length - 1 && ((GPU_TERRAIN.cells - GPU_TERRAIN.snapCells) / 2) * (LEVEL_CELL[L] ?? 1) < reach) L++;
  return L;
}

export class GpuMiniMap {
  private readonly prog: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly marks = new Float32Array(MINI_MARKS * 4);
  /** Names over the marks, worked out with this frame's view. */
  readonly labels: MiniLabel[] = [];

  constructor(private readonly gl: WebGL2RenderingContext, private readonly terrain: GpuTerrain) {
    this.prog = compile(gl, MINI_VS, MINI_FS);
    this.vao = gl.createVertexArray() as WebGLVertexArrayObject;
  }

  draw(vp0: Float32Array, eye: { x: number; y: number; z: number }, env: Env, f: MiniMapFrame | null, time: number): void {
    this.labels.length = 0;
    const d = CONTENT.miniMap;
    const lv = f ? this.terrain.heights(levelFor(d.block, d.reach)) : null;
    if (!f || !lv) return;
    const gl = this.gl;
    const p = this.prog;
    const vox = Math.max(d.block, lv.cs);
    const m = Math.max(1, Math.round(vox / lv.cs));
    const s = (d.radius * vox) / d.reach;
    const k = d.radius / d.reach;
    const cx0 = Math.floor(f.x / vox);
    const cy0 = Math.floor(f.y / vox);
    const L = d.look;
    const lo = -(d.down + d.tier * s * 2);
    const hi = Math.max(d.up + 0.2, d.marks.beamHeight) + 0.05;
    const cx = f.x - eye.x;
    const cy = f.y - eye.y;
    const cz = f.base - eye.z;
    gl.useProgram(p);
    gl.bindVertexArray(this.vao);
    gl.uniformMatrix4fv(loc(gl, p, 'uVP0'), false, vp0);
    gl.uniform3f(loc(gl, p, 'uC'), cx, cy, cz);
    gl.uniform3f(loc(gl, p, 'uLo'), -d.radius, -d.radius, lo);
    gl.uniform3f(loc(gl, p, 'uHi'), d.radius, d.radius, hi);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, lv.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, lv.col);
    gl.uniform1i(loc(gl, p, 'uH'), 0);
    gl.uniform1i(loc(gl, p, 'uCol'), 1);
    gl.uniform2i(loc(gl, p, 'uTex0'), cx0 * m + (m >> 1) - Math.round(lv.ox / lv.cs), cy0 * m + (m >> 1) - Math.round(lv.oy / lv.cs));
    gl.uniform1i(loc(gl, p, 'uM'), m);
    gl.uniform2i(loc(gl, p, 'uCell0'), cx0, cy0);
    gl.uniform2f(loc(gl, p, 'uF'), f.x / vox - cx0, f.y / vox - cy0);
    gl.uniform1f(loc(gl, p, 'uS'), s);
    gl.uniform1f(loc(gl, p, 'uR'), d.radius);
    gl.uniform1f(loc(gl, p, 'uRef'), f.ground);
    gl.uniform1f(loc(gl, p, 'uVk'), k * d.relief.land);
    gl.uniform1f(loc(gl, p, 'uUp'), d.up);
    gl.uniform1f(loc(gl, p, 'uDown'), d.down);
    gl.uniform1f(loc(gl, p, 'uTier'), d.tier);
    gl.uniform1f(loc(gl, p, 'uTrees'), d.relief.trees / d.relief.land);
    gl.uniform1f(loc(gl, p, 'uHouses'), d.relief.houses / d.relief.land);
    gl.uniform1f(loc(gl, p, 'uFront'), f.front);
    gl.uniform1f(loc(gl, p, 'uBand'), d.open.band);
    gl.uniform1f(loc(gl, p, 'uWire'), d.open.wire);
    gl.uniform1f(loc(gl, p, 'uOver'), d.open.overshoot);
    gl.uniform1f(loc(gl, p, 'uShown'), f.shown);
    gl.uniform1f(loc(gl, p, 'uTime'), time);
    gl.uniform1i(loc(gl, p, 'uSteps'), d.steps);
    const lz = env.lz > 0.05 ? 1 : 0;
    const ll = Math.hypot(env.lx * lz, env.ly * lz, lz ? env.lz : 1);
    gl.uniform3f(loc(gl, p, 'uL'), (env.lx * lz) / ll, (env.ly * lz) / ll, (lz ? env.lz : 1) / ll);
    gl.uniform3f(loc(gl, p, 'uSun'), env.sunR, env.sunG, env.sunB);
    gl.uniform1f(loc(gl, p, 'uDay'), env.open ? env.day : 0);
    gl.uniform1f(loc(gl, p, 'uGlow'), L.glow + L.nightGlow * (1 - (env.open ? env.day : 0)));
    gl.uniform1f(loc(gl, p, 'uShade'), L.sunShade);
    gl.uniform1f(loc(gl, p, 'uSides'), L.sides);
    gl.uniform1f(loc(gl, p, 'uPatch'), L.patch);
    gl.uniform1f(loc(gl, p, 'uLeaves'), L.leaves);
    gl.uniform1f(loc(gl, p, 'uSoilDepth'), L.soilDepth);
    gl.uniform1f(loc(gl, p, 'uOpacity'), L.opacity);
    gl.uniform3f(loc(gl, p, 'uSoil'), L.soil[0] / 255, L.soil[1] / 255, L.soil[2] / 255);
    gl.uniform2f(loc(gl, p, 'uWater'), L.water.glint, L.water.speed);
    gl.uniform4f(loc(gl, p, 'uLine'), L.line[0] / 255, L.line[1] / 255, L.line[2] / 255, L.lineWidth);
    gl.uniform1f(loc(gl, p, 'uLineGlow'), L.lineGlow);
    gl.uniform4f(loc(gl, p, 'uRim'), L.rim[0] / 255, L.rim[1] / 255, L.rim[2] / 255, L.rimGlow);
    gl.uniform1f(loc(gl, p, 'uRimW'), L.rimWidth);
    gl.uniform3f(loc(gl, p, 'uScan'), L.scan.density, L.scan.speed, L.scan.glow);
    gl.uniform3f(loc(gl, p, 'uSweep'), L.sweep.seconds, L.sweep.width, L.sweep.glow);
    const hud = CONTENT.hud;
    const cols = [rgbOf(hud.mapFound), rgbOf(hud.mapUnknown), rgbOf(hud.mapFriend), rgbOf(hud.mapFoe)].flat();
    gl.uniform3fv(loc(gl, p, 'uMarkCol'), cols);
    const n = Math.min(MINI_MARKS, f.marks.length);
    for (let i = 0; i < n; i++) {
      const mk = f.marks[i];
      if (!mk) continue;
      this.marks.set([(mk.x - f.x) * k, (mk.y - f.y) * k, mk.kind, mk.kind === 1 ? 0.5 : 1], i * 4);
    }
    gl.uniform4fv(loc(gl, p, 'uMark'), this.marks);
    gl.uniform1i(loc(gl, p, 'uMarks'), n);
    gl.uniform4f(loc(gl, p, 'uBeam'), d.marks.beam, d.marks.beamHeight, d.marks.beamGlow, d.marks.pulse);
    gl.uniform4f(loc(gl, p, 'uYou'), Math.cos(f.angle), Math.sin(f.angle), d.marks.you, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    if (d.overWorld) gl.depthFunc(gl.ALWAYS);
    gl.drawArrays(gl.TRIANGLES, 0, 36);
    gl.depthFunc(gl.LESS);
    this.label(vp0, f, cx, cy, cz, k);
  }

  /** Each named mark's name, just over its beam's top, placed by this frame's view. */
  private label(vp0: Float32Array, f: MiniMapFrame, cx: number, cy: number, cz: number, k: number): void {
    const d = CONTENT.miniMap;
    for (const mk of f.marks) {
      if (!mk.name) continue;
      const mx = (mk.x - f.x) * k;
      const my = (mk.y - f.y) * k;
      const rise = Math.max(0, Math.min(1, (f.front - Math.hypot(mx, my)) / d.open.band));
      if (rise < 0.5) continue;
      const x = cx + mx;
      const y = cy + my;
      const z = cz + d.marks.beamHeight * rise + 0.03;
      const w = (vp0[3] ?? 0) * x + (vp0[7] ?? 0) * y + (vp0[11] ?? 0) * z + (vp0[15] ?? 0);
      if (w < 0.1) continue;
      const sx = ((vp0[0] ?? 0) * x + (vp0[4] ?? 0) * y + (vp0[8] ?? 0) * z + (vp0[12] ?? 0)) / w;
      const sy = ((vp0[1] ?? 0) * x + (vp0[5] ?? 0) * y + (vp0[9] ?? 0) * z + (vp0[13] ?? 0)) / w;
      if (Math.abs(sx) > 1.1 || Math.abs(sy) > 1.1) continue;
      this.labels.push({ text: mk.name, x: sx * 0.5 + 0.5, y: 0.5 - sy * 0.5, kind: mk.kind, alpha: (rise - 0.5) * 2 * Math.min(1, f.shown * 2) });
    }
  }
}
