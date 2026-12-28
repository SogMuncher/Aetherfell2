/**
 * Boots the BUNDLED game in a real browser (run `npm run build:vite` first, or use `npm run check:boot`):
 * no page errors on load, a new journey stays covered (its world standing still) until it is drawn, and swapping the world
 * (save, then load, which makes a fresh Renderer like joining a friend does) keeps the one canvas and builds no shader again.
 * No sprite shows through something nearer (a wall right before the eye). Without WebGL2 the player is told so.
 */
import { execSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';

// Playwright is not a project dependency: use a local install or the global one (the cloud sessions have it).
const req = createRequire(import.meta.url);
const { chromium } = req(req.resolve('playwright', { paths: [process.cwd(), execSync('npm root -g').toString().trim()] }));

const PORT = 4179;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const fail = async (msg, b) => {
  console.log('FAIL', msg);
  await b?.close();
  server.kill();
  process.exit(1);
};
try {
  // a fixed sleep raced the preview server on slow CI runners: wait until it answers
  for (let i = 0; i < 120; i++) { if (await fetch(`http://localhost:${PORT}/`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  // the full browser, not the headless shell: the shell's memory climbs by GBs while the page is busy, which killed CI runners
  const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 400, height: 225 } });
  p.setDefaultTimeout(300000); // the CI runner builds the world on a slow software GPU: the page can be busy for a while
  const frames = (n) => p.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errs.push(m.text()); }); // a caught failure (a shader that will not build) still shows a black screen
  await p.addInitScript(() => {
    localStorage.setItem('no-grave-but-the-road.settings', JSON.stringify({}));
    const G = WebGL2RenderingContext.prototype;
    const link = G.linkProgram;
    window.links = 0;
    G.linkProgram = function (x) { window.links++; return link.call(this, x); };
    // While `wall` is set, the next frame's sprites are drawn behind a wall that fills the view, and what still shows is
    // counted: 'solid' as the game draws them, 'glass' with the depth test off (proves sprites were there to be seen).
    window.wall = null;
    window.shown = {};
    const draw = G.drawArraysInstanced;
    G.drawArraysInstanced = function (...a) {
      const kind = window.wall;
      const p = kind && this.getParameter(this.CURRENT_PROGRAM);
      if (!p || this.getAttribLocation(p, 'aLean') < 0) return draw.apply(this, a);
      window.wall = null;
      const was = this.getParameter(this.DEPTH_WRITEMASK);
      this.depthMask(true);
      this.clearDepth(0);
      this.clear(this.DEPTH_BUFFER_BIT);
      this.clearDepth(1);
      this.depthMask(was);
      const tested = this.isEnabled(this.DEPTH_TEST);
      if (kind === 'glass') this.disable(this.DEPTH_TEST);
      const q = this.createQuery();
      this.beginQuery(this.ANY_SAMPLES_PASSED, q);
      draw.apply(this, a);
      this.endQuery(this.ANY_SAMPLES_PASSED);
      if (tested) this.enable(this.DEPTH_TEST);
      const read = () => { if (this.getQueryParameter(q, this.QUERY_RESULT_AVAILABLE)) window.shown[kind] = this.getQueryParameter(q, this.QUERY_RESULT) > 0; else setTimeout(read, 20); };
      setTimeout(read, 20);
    };
  });
  await p.goto(`http://localhost:${PORT}/`);
  await p.waitForSelector('[data-a=solo]', { timeout: 90000 }).catch(() => fail('menu did not appear', b));
  const now = () => p.evaluate(() => ({ awaits: (document.querySelector('.cover-line')?.textContent ?? '').includes('Press any key'), tick: window.noGrave.sim().state.tick, links: window.links, canvases: document.querySelectorAll('canvas').length }));
  await p.evaluate(() => {
    const ui = document.getElementById('ui');
    window.lifted = []; // the world's step each time the cover lifted
    let up = false;
    new MutationObserver(() => {
      const now = ui.classList.contains('covered');
      if (up && !now) window.lifted.push(window.noGrave.sim().state.tick);
      up = now;
    }).observe(ui, { attributes: true, attributeFilter: ['class'] });
  });
  /** Waits until the cover has gone up and lifted `n` times (a key goes in when it asks for one); the world's step as it last did. */
  const goneIn = async (n) => {
    for (const end = Date.now() + 240000; Date.now() < end; await p.waitForTimeout(200)) {
      const l = await p.evaluate(() => window.lifted);
      if (l.length >= n) return l[n - 1];
      if ((await now()).awaits) await p.keyboard.press('Shift');
    }
    return fail(`the cover did not go up and lift (${n})`, b);
  };
  await p.click('[data-a=solo]', { noWaitAfter: true });
  await p.click('[data-m=go]', { noWaitAfter: true });
  const seen = await goneIn(1);
  if (seen > 25) await fail(`the world ran ${seen} steps unseen`, b);
  await frames(3); // shaders are checked on the first drawn frames; more frames only cost minutes on CI's software GPU
  const before = await now();
  if (before.tick <= seen) await fail('the world does not run once the cover has lifted', b);
  // A crate two steps ahead, so there is a sprite in view; then the wall before the eye, seen through and solid.
  await p.evaluate(() => { const s = window.noGrave.sim(); s.enqueue({ type: 'cheat', playerId: Object.keys(s.state.players)[0], cheat: 'placeThing', value: 'crate' }); });
  await frames(3);
  const behindWall = async (kind) => {
    await p.evaluate((k) => { window.wall = k; }, kind);
    return p.waitForFunction((k) => window.shown[k] !== undefined, kind, { timeout: 60000 }).then(() => p.evaluate((k) => window.shown[k], kind), () => fail(`no sprites were drawn to look for behind a wall (${kind})`, b));
  };
  if (!(await behindWall('glass'))) await fail('no sprite was in view, so the wall check proves nothing', b);
  if (await behindWall('solid')) await fail('sprites show through a wall right before the eye', b);
  await p.keyboard.press('F5');
  await p.waitForTimeout(500);
  await p.keyboard.press('F9');
  await goneIn(2);
  await frames(3);
  const after = await now();
  if (errs.length) await fail(`page errors: ${errs[0]}`, b);
  if (after.canvases !== before.canvases) await fail(`canvas count changed ${before.canvases} -> ${after.canvases} (a world swap left an old view behind)`, b);
  if (after.links !== before.links) await fail(`a world swap built ${after.links - before.links} shader programs again`, b);
  await p.close(); // it keeps the software GPU busy, starving the next page
  // Without WebGL2 the player is told, and the world does not run.
  const q = await b.newPage({ viewport: { width: 400, height: 225 } });
  await q.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return k === 'webgl2' ? null : get.call(this, k, ...a); }; });
  await q.goto(`http://localhost:${PORT}/`);
  await q.click('[data-a=solo]');
  await q.click('[data-m=go]');
  await q.waitForFunction(() => (document.querySelector('.cover-line')?.textContent ?? '').includes('WebGL2'), null, { timeout: 60000 }).catch(() => undefined);
  await q.waitForTimeout(500);
  const told = await q.evaluate(() => ({ line: document.querySelector('.cover-line')?.textContent ?? '', covered: document.getElementById('ui').classList.contains('covered'), tick: window.noGrave.sim().state.tick }));
  if (!told.covered || !told.line.includes('WebGL2') || told.tick > 0) await fail(`no graphics: ${JSON.stringify(told)}`, b);
  console.log('PASS boot: bundle loads, journey starts once seen, no sprite shows through a wall, world swap builds nothing again, no graphics is said');
  await b.close();
} finally {
  server.kill();
}
