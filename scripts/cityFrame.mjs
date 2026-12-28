// Fast travel bench (not a check): the built game in a browser with drawing stubbed out, a traveller carried over the land at speed; reports frame time and how near the coarse far ground, bare ground and unraised buildings come.
/** `npm run build:vite && node scripts/flyBench.mjs [m/s] [seconds] [height m] [profile.json]`. Env SEED, FROM (x,y), DIR (radians), CORES, OUT (build folder), PORT. */
import { execSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const req = createRequire(import.meta.url);
const { chromium } = req(req.resolve('playwright', { paths: [process.cwd(), execSync('npm root -g').toString().trim()] }));
const [secs = 40] = process.argv.slice(2, 3).map(Number);
const prof = process.argv[3];
const PORT = Number(process.env.PORT ?? 4183);
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort', '--outDir', process.env.OUT ?? 'dist'], { stdio: 'ignore' });
const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (let i = 0; i < 120; i++) { if (await fetch(`http://localhost:${PORT}/`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  const p = await b.newPage({ viewport: { width: 400, height: 225 } });
  p.setDefaultTimeout(300000);
  p.on('pageerror', (e) => console.log('page error', String(e)));
  await p.addInitScript(({ seed, cores }) => {
    let s = seed;
    Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    if (cores) Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => cores });
    const G = WebGL2RenderingContext.prototype;
    window.stub = false;
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawBuffers', 'blitFramebuffer', 'clear']) { const f = G[k]; if (k !== 'drawBuffers') G[k] = function (...a) { if (!window.stub) f.apply(this, a); }; }
    const raf = window.requestAnimationFrame.bind(window);
    window.frames = [];
    window.requestAnimationFrame = (f) => raf((t) => { window.gaps?.push(t - (window.lastT ?? t)); window.lastT = t; const a = performance.now(); f(t); window.frames.push(performance.now() - a); window.look?.(); });
  }, { seed: Number(process.env.SEED ?? 4242), cores: Number(process.env.CORES ?? 0) });
  await p.goto(`http://localhost:${PORT}/`);
  await p.click('[data-a=solo]', { noWaitAfter: true });
  await p.waitForTimeout(500);
  await p.click('[data-m=go]', { noWaitAfter: true });
  for (;;) {
    await p.waitForTimeout(300);
    const s = await p.evaluate(() => ({ line: document.querySelector('.cover-line')?.textContent ?? '', tick: window.noGrave.sim().state.tick, up: document.getElementById('ui').classList.contains('covered') }));
    if (s.line.includes('Press any key')) await p.keyboard.press('Shift');
    if (!s.up && s.tick > 10) break;
  }
  const at = await p.evaluate((kind) => {
    window.stub = true;
    const sim = window.noGrave.sim();
    const s = sim.state, me = s.entities.get(s.players.local);
    const c = window.findSite(sim, kind);
    window.site = c;
    sim.enqueue({ type: 'cheat', playerId: 'local', cheat: 'time', value: 11 });
    me.pos.x = c.cx + 0.5; me.pos.y = c.cy - 60; me.vel.x = me.vel.y = 0;
    return [c.name, c.cx, c.cy, s.seed];
  }, process.env.KIND ?? 'megacity');
  console.log('site', JSON.stringify(at));
  const up = () => p.evaluate(() => { const s = window.noGrave.sim().state; const l = s.locations.find((q) => q.name === window.site.name); return { up: !!l?.populated && l.patch === undefined, n: s.entities.size, ai: [...s.entities.values()].filter((e) => e.ai).length, line: document.querySelector('.cover-line')?.textContent ?? '' }; });
  await p.waitForTimeout(3000);
  await p.evaluate(() => { const s = window.noGrave.sim().state, me = s.entities.get(s.players.local); me.pos.x = window.site.cx + 0.5; me.pos.y = window.site.cy + 0.5; });
  let st; for (let i = 0; i < 90; i++) { await p.waitForTimeout(1000); st = await up(); if (st.up) break; }
  await p.waitForTimeout(10000);
  console.log('ready', JSON.stringify(await up()));
  const cdp = prof ? await p.context().newCDPSession(p) : null;
  if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  await p.evaluate(() => {
    const sim = window.noGrave.sim();
    const me = sim.state.entities.get(sim.state.players.local);
    const step = sim.step.bind(sim);
    window.steps = [];
    let i = 0;
    sim.step = (...a) => {
      const an = (i++ / 800) * Math.PI * 2;
      me.pos.x = window.site.cx + 0.5 + Math.cos(an) * 30; me.pos.y = window.site.cy + 0.5 + Math.sin(an) * 30;
      if (me.actor) me.hp = me.maxHp;
      const t = performance.now(); const r = step(...a); window.steps.push(performance.now() - t); return r;
    };
    window.frames.length = 0; window.gaps = []; window.t0 = performance.now();
  });
  await p.waitForTimeout(secs * 1000);
  const r = await p.evaluate(() => ({ secs: (performance.now() - window.t0) / 1000, gaps: window.gaps, frames: window.frames, steps: window.steps }));
  if (cdp) writeFileSync(prof, JSON.stringify((await cdp.send('Profiler.stop')).profile));
  const q = (a, f) => { const s = [...a].sort((x, y) => x - y); return (s[Math.min(s.length - 1, Math.floor(s.length * f))] ?? 0).toFixed(1); };
  const line = (n, a) => console.log(`${n}: mean ${(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1)} p50 ${q(a, 0.5)} p95 ${q(a, 0.95)} p99 ${q(a, 0.99)} worst ${q(a, 1)} ms; over 16 ms ${a.filter((x) => x > 16.7).length}, over 8 ms ${a.filter((x) => x > 8).length}, over 33 ms ${a.filter((x) => x > 33).length} of ${a.length}`);
  console.log(`${r.frames.length} frames, ${r.steps.length} steps in ${r.secs.toFixed(0)} s`);
  line('frame', r.frames);
  line('step', r.steps);
  line('between pictures', r.gaps);
} finally {
  await b.close();
  server.kill();
}
