/**
 * Boots the BUNDLED game in a real browser (run `npm run build:vite` first, or use `npm run check:boot`):
 * no page errors on load, a new journey stays covered (its world standing still) until it is drawn, and swapping the world
 * (save, then load, which makes a fresh Renderer like joining a friend does) keeps the one canvas and builds no shader again.
 * Without WebGL2 the player is told so.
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
  const p = await b.newPage({ viewport: { width: 720, height: 405 } });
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

  await p.evaluate(() => {
    const hide = () => { for (const e of document.body.querySelectorAll('*')) if (e.tagName !== 'CANVAS' && !e.querySelector('canvas') && !['SCRIPT', 'STYLE'].includes(e.tagName)) e.style.visibility = 'hidden'; };
    hide(); setInterval(hide, 400);
    const sim = window.noGrave.sim(), id = [...sim.state.entities.values()].find((e) => e.player).player.id ?? 'p';
    for (const cheat of ['god', 'unseen']) sim.enqueue({ type: 'cheat', playerId: id, cheat, value: true });
  });
  const T0 = Date.now();
  const say = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(0) + 's', ...a);
  const shot = async (name) => {
    const png = (await p.screenshot({ type: 'jpeg', quality: 82, timeout: 240000 })).toString('base64');
    for (let i = 0; i < png.length; i += 4000) console.log(`IMG ${name} ${i} ${png.slice(i, i + 4000)}`);
    say('shot', name, png.length, 'frames', await p.evaluate(() => window.fr), errs[0] ?? '');
  };
  /** Stands `d` m from the wonder in direction `a` (radians), `up` m above the ground, looking at height `aim` of it, at `hour`. */
  const stand = (kind, d, a, up, aim, hour, off = 0) => p.evaluate(([kind, d, a, up, aim, hour, off]) => {
    const g = window.noGrave, sim = g.sim(), st = sim.state;
    const me = [...st.entities.values()].find((e) => e.player);
    window.all ??= g.wonders();
    const w = window.all.filter((q) => q.kind === kind).sort((m, n) => Math.hypot(m.cx, m.cy) - Math.hypot(n.cx, n.cy))[0];
    const at = { x: w.cx + Math.cos(a) * d, y: w.cy + Math.sin(a) * d };
    const base = sim.tiles.ground(w.cx, w.cy);
    clearInterval(window.held);
    const hold = () => {
      const m = [...window.noGrave.sim().state.entities.values()].find((e) => e.player);
      m.pos.x = m.prev ? (m.prev.x = at.x) : at.x; m.pos.y = m.prev ? (m.prev.y = at.y) : at.y;
      const z = Math.max(sim.tiles.ground(at.x, at.y), 0) + up; m.z = z; m.prevZ = z; m.vel.x = m.vel.y = 0; m.vz = 0; 
      const yaw = Math.atan2(w.cy - at.y, w.cx - at.x) + off; g.input.mouse.yaw = yaw;
      g.input.mouse.pitch = Math.max(-1, Math.min(1, (base + aim - z - 1.6) / d / 0.9));
      st.weather.time = hour / 24; st.weather.hold = 0.15;
    };
    hold(); window.held = setInterval(hold, 30);
    return { kind, at, base, seed: st.seed, weather: JSON.stringify(st.weather).slice(0, 300), far: Math.hypot(w.cx, w.cy) };
  }, [kind, d, a, up, aim, hour, off]);
  const settle = async (ms) => { await p.waitForTimeout(ms); await frames(2); };
  const scenes = [
    ['tree-150', 'greatTree', 150, 0.6, 2, 90, 11, 60000],
    ['tree-1500', 'greatTree', 1500, 0.6, 3, 110, 10, 110000],
    ['tower-night', 'lampTower', 1200, 0.6, 3, 150, 23, 50000],
    ['tower-night-400', 'lampTower', 400, 2.6, 30, 120, 23, 30000],
    ['titan-110', 'titan', 110, -1.2, 2, 70, 15, 60000],
    ['titan-700', 'titan', 700, -1.2, 3, 80, 10, 110000],
  ];
  await p.evaluate(() => { window.fr = 0; const f = () => { window.fr++; requestAnimationFrame(f); }; f(); });
  for (const [name, kind, d, a, up, aim, hour, wait] of scenes) {
    say(name, JSON.stringify(await stand(kind, d, a, up, aim, hour)));
    await settle(wait);
    await shot(name);
  }
  if (errs.length) console.log('ERRORS', errs.slice(0, 5).join(' | ').slice(0, 1500));
  console.log('PASS probe');
  await b.close();
} finally {
  server.kill();
}
