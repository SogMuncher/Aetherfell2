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
  village: [81, 95, 1.7, 0.45, 1.57, -0.05],
  woods: [700, 452, 1.7, 0.4, 0.3, 0],
  city: [-102, 441, 1.7, 0.6, 0.8, 0],
  night: [81, 110, 1.7, 0.95, 1.57, -0.05],
  aloft: [-400, 441, 60, 0.35, 0, -0.35],
};
const pick = process.argv[3]?.split(',') ?? Object.keys(SCENES);
const PORT = Number(process.env.PORT ?? 4187);
const FRAMES = Number(process.env.FRAMES ?? 12);
mkdirSync(dir, { recursive: true });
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
    let s = 4242; window.seed = () => { s = 777; };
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
    window.at = null; window.stopAt = 80;
    sim.step = (...a) => {
      const s = window.at;
      if (sim.state.tick >= window.stopAt) return [];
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
    const wrap = (o, k, name) => {
      if (!o || !o[k]) return console.log('no', name);
      const f = o[k];
      o[k] = function (...a) {
        if (!window.timing) return f.apply(this, a);
        wait();
        const s = performance.now();
        const r = f.apply(this, a);
        wait();
        window.cost[name] = (window.cost[name] ?? 0) + performance.now() - s;
        return r;
      };
    };
    for (const [n, k] of [['sky', 'draw'], ['terrain', 'update'], ['terrain', 'draw'], ['terrain', 'lay'], ['terrain', 'shade'], ['blocks', 'draw'], ['structures', 'draw'], ['farBuildings', 'draw'], ['hiz', 'capture'], ['sprites', 'draw'], ['light', 'draw'], ['solid', 'update'], ['clouds', 'prepare'], ['clouds', 'draw'], ['farLights', 'draw'], ['reflect', 'draw'], ['air', 'draw'], ['motes', 'drawLit'], ['motes', 'drawShine'], ['fx', 'drawRain'], ['overlay', 'draw'], ['post', 'finish'], ['casters', 'update']]) wrap(g[n], k, `${n}.${k}`);
    for (const [n, k] of [['rays', 'draw'], ['bloom', 'run'], ['surfaceFog', 'step'], ['surfaceFog', 'draw']]) {
      const o = g[n];
      if (o?.pass) wrap(o.pass, k, `${n}.${k}`);
    }
    wrap(g, 'draw', 'ALL');
    if (!g.terrain.lay) {
      const T = g.terrain, args = {};
      for (const [o, k, id] of [[g.sky, 'draw', 'sky'], [T, 'draw', 'land'], [g.blocks, 'draw', 'b'], [g.structures, 'draw', 's'], [g.farBuildings, 'draw', 'f'], [g.motes, 'drawLit', 'lit'], [g.motes, 'drawShine', 'shine'], [g.farLights, 'draw', 'far']]) { const f = o[k].bind(o); o[k] = (...a) => { args[id] = [f, a]; return f(...a); }; }
      const cap = g.hiz.capture.bind(g.hiz);
      const grab = () => [0, 2].map((i) => { const w = g.canvas.width, h = g.canvas.height, q = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, g.post.sceneTarget); gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, q); return q; });
      const plain = gl.drawArrays;
      const each = function (m, s, n) {
        if (m !== gl.POINTS) return plain.call(gl, m, s, n);
        const on = []; for (let i = 0; i < 16; i++) if (gl.getVertexAttrib(i, gl.VERTEX_ATTRIB_ARRAY_ENABLED)) on.push(i);
        for (const i of on) gl.vertexAttribDivisor(i, 1);
        gl.drawArraysInstanced(gl.POINTS, 0, 1, n);
        for (const i of on) gl.vertexAttribDivisor(i, 0);
      };
      const solids = () => { g.post.begin(g.canvas.width, g.canvas.height); args.sky[0](...args.sky[1]); g.post.surfaces(true); for (const k of ['land', 'b', 's', 'f']) args[k][0](...args[k][1]); };
      const points = (old, none) => { solids(); if (!none) { if (old) gl.drawArrays = each; args.lit[0](...args.lit[1]); g.post.surfaces(false); gl.bindFramebuffer(gl.FRAMEBUFFER, g.post.sceneTarget); args.far?.[0](...args.far[1]); args.shine[0](...args.shine[1]); delete gl.drawArrays; } else g.post.surfaces(false); const q = grab(); g.post.surfaces(true); return q; };
      const diff = (a, b) => a.map((x, i) => { let n = 0; for (let k = 0; k < x.length; k++) if (x[k] !== b[i][k]) n++; return n; }).join(' ');
      g.hiz.capture = (...a) => {
        if (window.still && window.count === 63) console.error('ERR in play', gl.getError(), gl.getError());
        if (window.still && window.count === 70) {
          gl.getError();
          const e0 = gl.getError(), fresh = points(false), old = points(true), none = points(false, true);
          console.error(`POINTS bytes off, new against old: ${diff(fresh, old)} | drawn at all: ${diff(fresh, none)} | err ${e0} ${gl.getError()}`);
          const src = gl.getAttachedShaders(T.prog).map((s) => gl.getShaderSource(s));
          const vs = src.find((s) => s.includes('gl_Position')), fs = src.find((s) => s !== vs);
          const cuts = {
            all: (s) => s, bare: (s) => s.replace(/void main\(\)\{/, 'void main(){ if (uFogDist > 0.0) { surfaceOut(vCol, vec3(0.0, 0.0, 1.0), 1.0, 0.0); o = vec4(0.0); return; }'),
            noPicture: (s) => s.replace('base = terrainPicture(base, d);', ''), noPatches: (s) => s.replace('base = surfPatches(base, vPos.xy, d);', ''),
            noStates: (s) => s.replace(/base = blendStates\([^;]*;/, ''), noRain: (s) => s.replace(/base = rainStates\([^;]*;/, ';'), noLie: (s) => s.replace('yrLie(vPos.xy, vLand) *', '0.0 *'),
            noLitter: (s) => s.replace('if (vWood > 0.02 && vA < 0.01) {', 'if (vWood > 9.0) {'), noTracks: (s) => s.replace('n = trackDent(vPos.xy, base, n);', ''), noMoss: (s) => s.replace(/moss = mossOn\([^;]*;/, ';'),
            noRipple: (s) => s.replace(/float pw = [^;]*;/, 'float pw = 0.0;'), noEdge: (s) => s.replace(/vec2 w = edgeLean\([^;]*;/, 'vec2 w = vec2(0.0);'), noWater: (s) => s.replace('if (vA > 0.99) { // far water', 'if (vA > 9.0) {//'),
          };
          const keep = T.prog, out = [];
          for (const [name, cut] of Object.entries(cuts)) {
            const p = gl.createProgram(), f2 = cut(fs);
            for (const [t, x] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, f2]]) { const s = gl.createShader(t); gl.shaderSource(s, x); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) out.push(name + ' BAD ' + gl.getShaderInfoLog(s).slice(0, 120)); gl.attachShader(p, s); }
            for (let i = 0; i < 8; i++) { const x = gl.getActiveAttrib(keep, i); if (x) gl.bindAttribLocation(p, gl.getAttribLocation(keep, x.name), x.name); }
            gl.linkProgram(p);
            T.prog = p; let ms = 1e9;
            for (let i = 0; i < 3; i++) { solids(); wait(); const t0 = performance.now(); args.land[0](...args.land[1]); wait(); ms = Math.min(ms, performance.now() - t0); g.post.begin(g.canvas.width, g.canvas.height); g.post.surfaces(true); wait(); const t1 = performance.now(); args.land[0](...args.land[1]); wait(); ms = Math.min(ms, performance.now() - t1); }
            out.push(`${name} ${ms.toFixed(0)}${f2 === fs && name !== 'all' ? ' (no cut)' : ''}`);
          }
          T.prog = keep; solids(); console.error('CUTS ' + out.join(', '));
        }
        return cap(...a);
      };
    }
    const render = v.render.bind(v);
    v.render = (f) => {
      if (!window.still) return render(f);
      v.time = 500 + (window.count ?? 0) * 0.05;
      window.count = (window.count ?? 0) + 1; window.stub = window.count <= 60;
      if (window.count > window.until) return;
      window.timing = window.count > window.until - window.frames;
      render({ ...f, dt: 0.05, alpha: 1, selfAlpha: 1, yaw: window.at[4], pitch: window.at[5] });
      if (window.count === window.until) (window.timing = false), (window.shot = g.canvas.toDataURL('image/png'));
    };
  });
  const sum = {};
  for (const name of pick) {
    const s = SCENES[name];
    await p.waitForFunction(() => window.noGrave.sim().state.tick >= window.stopAt, null, { polling: 100 });
    await p.evaluate((s) => { window.still = false; window.stub = true; window.at = s; window.stopAt += 100; }, s);
    await p.waitForFunction(() => window.noGrave.sim().state.tick >= window.stopAt, null, { polling: 100 });
    await p.waitForTimeout(9000);
    await p.evaluate((n) => { window.shot = null; window.cost = {}; window.count = 0; window.frames = n; window.until = n + 84; window.seed(); const g = window.noGrave.view().gpu; g.frames = 0; g.clouds.frame = 0; window.still = true; }, FRAMES);
    await p.waitForFunction(() => window.shot, null, { polling: 200 });
    const r = await p.evaluate(() => ({ cost: window.cost, shot: window.shot, size: [window.noGrave.view().gpu.canvas.width, window.noGrave.view().gpu.canvas.height] }));
    writeFileSync(`${dir}/${name}.png`, Buffer.from(r.shot.split(',')[1], 'base64'));
    for (const [k, v] of Object.entries(r.cost)) ((sum[k] ??= {})[name] = v / FRAMES);
    sum.size = r.size;
  }
  console.log('ms a frame'.padEnd(20), pick.map((n) => n.padStart(9)).join(''), ` at ${sum.size}`);
  delete sum.size;
  for (const [k, v] of Object.entries(sum).sort((x, y) => Math.max(...Object.values(y[1])) - Math.max(...Object.values(x[1])))) console.log(k.padEnd(20), pick.map((n) => (v[n] ?? 0).toFixed(1).padStart(9)).join(''));
} finally {
  await b.close();
  server.kill();
}
