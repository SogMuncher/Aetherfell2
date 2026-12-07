/**
 * Boots the BUNDLED game in a real browser (run `npm run build:vite` first, or use `npm run check:boot`):
 * no page errors on load, a new journey starts on the graphics-card renderer, and swapping the world
 * (save, then load, which makes a fresh Renderer like joining a friend does) leaves exactly one live view canvas.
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
  await p.addInitScript(() => localStorage.setItem('aetherfell2.settings', JSON.stringify({})));
  await p.goto(`http://localhost:${PORT}/`);
  await p.waitForSelector('[data-a=solo]', { timeout: 90000 }).catch(() => fail('menu did not appear', b));
  await p.click('[data-a=solo]', { noWaitAfter: true });
  await p.waitForTimeout(3000);
  await frames(3); // shaders are checked on the first drawn frames; more frames only cost minutes on CI's software GPU
  const canvases = () => p.evaluate(() => document.querySelectorAll('canvas').length);
  const before = await canvases();
  await p.keyboard.press('F5');
  await p.waitForTimeout(500);
  await p.keyboard.press('F9');
  await p.waitForTimeout(3000);
  await frames(3);
  const after = await canvases();
  if (errs.length) await fail(`page errors: ${errs[0]}`, b);
  if (after !== before) await fail(`canvas count changed ${before} -> ${after} (a world swap left an old view behind)`, b);
  console.log('PASS boot: bundle loads, journey starts, world swap keeps one view');
  await b.close();
} finally {
  server.kill();
}
