// Drawing pass bench (not a check): stands still in the built game at a few spots and hours and times every GPU pass (each waited for), and keeps a picture of each to compare builds by.
/** `npm run build:vite && node scripts/passBench.mjs <picture folder> [scene,scene]`. Env OUT (build folder), PORT, FRAMES, SETTINGS (json). Software drawing: compare builds, never read the ms as a real card's. */
import { execSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const req = createRequire(import.meta.url);
const { chromium } = req(req.resolve('playwright', { paths: [process.cwd(), execSync('npm root -g').toString().trim()] }));
const dir = process.argv[2] ?? '/tmp/passes';
/** x, y, m over the ground, hour (0..1), look (yaw, pitch), wet air. */
const SCENES = {
  village: [81, 95, 1.7, 0.42, 1.57, 0.05],
  woods: [700, 452, 1.7, 0.36, 0.3, 0.1],
  city: [-102, 441, 1.7, 0.36, 0.3, 0.05],
};
const pick = process.argv[3]?.split(',') ?? Object.keys(SCENES);
const PORT = Number(process.env.PORT ?? 4187);
const FRAMES = Number(process.env.FRAMES ?? 12);

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort', '--outDir', process.env.OUT ?? 'dist'], { stdio: 'ignore' });
const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (let i = 0; i < 120; i++) { if (await fetch(`http://localhost:${PORT}/`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 250)); }
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  p.setDefaultTimeout(300000);
  p.on('pageerror', (e) => console.log('page error', String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) console.log('console', m.text().slice(0, 600)); });
  await p.addInitScript((settings) => {
    localStorage.setItem('no-grave-but-the-road.settings', settings);
    let s = 4242;
    Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const G = WebGL2RenderingContext.prototype;
    window.stub = false;
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'blitFramebuffer', 'clear']) { const f = G[k]; G[k] = function (...a) { if (!window.stub) f.apply(this, a); }; }
  }, JSON.stringify({ adaptive: '0', ...JSON.parse(process.env.SETTINGS ?? '{}') }));
  await p.goto(`http://localhost:${PORT}/`);
  await p.click('[data-a=solo]', { noWaitAfter: true });
  await p.click('[data-m=go]', { noWaitAfter: true });
  for (;;) {
    await p.waitForTimeout(300);
    const s = await p.evaluate(() => ({ line: document.querySelector('.cover-line')?.textContent ?? '', tick: window.noGrave.sim().state.tick, up: document.getElementById('ui').classList.contains('covered') }));
    if (s.line.includes('Press any key')) await p.keyboard.press('Shift');
    if (!s.up && s.tick > 2) break;
  }
  await p.evaluate(() => {
    window.stub = true;
    const sim = window.noGrave.sim();
    const me = sim.state.entities.get(sim.state.players.local);
    const step = sim.step.bind(sim);
    window.at = null;
    sim.step = (...a) => {
      const s = window.at;
      if (!s) return step(...a);
      if (window.still) return [];
      me.pos.x = s[0]; me.pos.y = s[1];
      me.vel.x = me.vel.y = 0;
      me.z = me.prevZ = sim.tiles.ground(s[0], s[1]) + s[2] - 1.7;
      sim.state.weather.time = s[3];
      const w = sim.state.weather;
      w.hold = 0; w.nextShift = 1e9;
      return step(...a);
    };
    const v = window.noGrave.view();
    const g = v.gpu;
    const gl = g.gl;
    window.cost = {};
    const px = new Uint8Array(4);
    // Waits for all asked so far: a pixel read back from a framebuffer of its own.
    const fb = gl.createFramebuffer();
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const wait = () => {
      const was = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was);
    };

    const render = v.render.bind(v);
    window.keep = (P, V) => { // as shown: blended 3x3
      const w = P.w, h = P.h, a = new Uint8Array(w * h * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, P.fbo); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const q = new Float32Array(w * h);
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { let t = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) t += a[((y + j) * w + x + i) * 4 + 1]; q[y * w + x] = t / 9; }
      V.seq.push(q);
    };
    const pass = () => g.rays.pass;
    let all = null;
    const turn = (env, k) => { const t = k * 0.05 / 960 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return new Proxy(env, { get: (e, n) => n === 'lx' ? e.lx * c - e.ly * s : n === 'ly' ? e.lx * s + e.ly * c : e[n] }); };
    v.render = (f) => {
      if (!window.still) return render(f);
      const s = window.at, n = window.count = (window.count ?? 0) + 1;
      if (n > window.until) return;
      const k = Math.max(0, n - window.warm), sim = window.noGrave.sim();
      v.time = 500;
      sim.state.weather.time = s[3];
      const side = window.mode === 'walk' ? k * 0.05 : 0;
      me.pos.x = me.prev.x = s[0] - Math.sin(s[4]) * side; me.pos.y = me.prev.y = s[1] + Math.cos(s[4]) * side;
      const P = pass();
      if (P && !P.timed) {
        P.timed = true;
        all = Object.fromEntries(Object.entries(window.VAR).map(([n, C]) => [n, { p: new C(gl), seq: [], ms: [] }]));
        const d = P.draw;
        P.draw = function (cam, env, ...a) {
          if (window.go) for (const [name, V] of Object.entries(all)) for (let i = 0; i < window.go; i++) {
            wait(); const t = performance.now(); V.p.draw(cam, window.go > 1 ? turn(env, i) : env, ...a); wait(); V.ms.push(performance.now() - t); window.keep(V.p, V);
          }
          d.call(this, cam, env, ...a);
        };
      }
      window.go = k > 0 ? (window.mode === 'sun' ? 30 : 1) : 0;
      render({ ...f, dt: 0.001, alpha: 1, selfAlpha: 1, yaw: s[4], pitch: s[5] });
      window.go = 0;
      if (n === window.until) {
        const O = all.old.seq, N = O[0].length, T = O.length, r = {};
        for (const [name, V] of Object.entries(all)) {
          const S = V.seq; let mean = 0, d1 = 0, d2 = 0, worst = 0, busy = 0, off = 0, chop = 0;
          for (let p = 0; p < N; p++) { let j = 0; for (let t = 0; t < T; t++) { mean += S[t][p]; off += Math.abs(S[t][p] - O[t][p]); if (t) { d1 += Math.abs(S[t][p] - S[t - 1][p]); chop += Math.abs(S[t][p] - S[t - 1][p] - O[t][p] + O[t - 1][p]); } if (t > 1) { const c = Math.abs(S[t][p] - 2 * S[t - 1][p] + S[t - 2][p]); d2 += c; j += c; if (c > worst) worst = c; } } if (j / (T - 2) > 1) busy++; }
          r[name] = { mean: (mean / N / T).toFixed(2), off: (off / N / T).toFixed(3), move: (d1 / N / (T - 1)).toFixed(4), unlike: (chop / N / (T - 1)).toFixed(4), choppy: (d2 / N / (T - 2)).toFixed(4), worst: worst.toFixed(1), flicker: (busy / N * 100).toFixed(2) + '%', ms: V.ms.sort((x, y) => x - y)[T >> 1].toFixed(1) };
          V.seq = []; V.ms = [];
        }
        window.out = r;
      }
    };
  });
  for (const name of pick) for (const mode of ['sun', 'walk']) {
    const s = SCENES[name];
    await p.evaluate((s) => { window.still = false; window.stub = true; window.at = s; }, s);
    await p.waitForTimeout(9000);
    await p.evaluate((m) => { window.out = null; window.mode = m; window.count = 0; window.warm = 14; window.until = m === 'sun' ? 15 : 40; window.stub = false; window.still = true; }, mode);
    await p.waitForFunction(() => window.out, null, { polling: 200 });
    for (const [n, o] of Object.entries(await p.evaluate(() => window.out))) console.log('OUT', name, mode, n.padEnd(7), Object.entries(o).map(([k, v]) => k + ' ' + v).join('  '));
  }
} finally {
  await b.close();
  server.kill();
}
