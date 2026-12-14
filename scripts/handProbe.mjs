// Diagnostic only (never merged): boots the built game in CI's real Chromium and prints first-person hand frames into the log.
import { execSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const req = createRequire(import.meta.url);
const { chromium } = req(req.resolve('playwright', { paths: [process.cwd(), execSync('npm root -g').toString().trim()] }));
const PORT = 4179;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
mkdirSync('shots', { recursive: true });
let code = 0;
try {
  for (let i = 0; i < 120; i++) { if (await fetch(`http://localhost:${PORT}/`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  p.setDefaultTimeout(600000);
  const frames = (n) => p.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript(() => { localStorage.setItem('aetherfell2.settings', JSON.stringify({})); let a = 1234567; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await p.goto(`http://localhost:${PORT}/`);
  await p.waitForSelector('[data-a=solo]', { timeout: 90000 });
  await p.click('[data-a=solo]', { noWaitAfter: true });
  await p.waitForSelector('[data-m=go]', { timeout: 90000 });
  for (let i = 0; i < 2; i++) { await p.locator('button[data-s]:not(.on)').first().click(); await p.waitForTimeout(300); }
  await p.click('[data-m=go]', { noWaitAfter: true });
  await p.waitForTimeout(13000);
  await frames(5);
  const cheat = (c, v = null) => p.evaluate(([c, v]) => { const s = window.aetherfell.sim(); const pid = Object.keys(s.state.players)[0]; s.enqueue({ type: 'cheat', playerId: pid, cheat: c, value: v }); }, [c, v]);
  const hold = (id) => p.evaluate((id) => { const s = window.aetherfell.sim(); const pid = Object.keys(s.state.players)[0]; s.state.entities.get(s.state.players[pid]).actor.weapon = id; }, id);
  // Holds attack for ms while dragging the view by (dy, dp) radians, as a player's mouse would, then lets go.
  const swing = (ms, dy, dp) => p.evaluate(([ms, dy, dp]) => new Promise((r) => { const inp = window.aetherfell.input; const t0 = performance.now(); let last = t0; const f = () => { const now = performance.now(); const k = Math.min(1, (now - t0) / ms) - Math.min(1, (last - t0) / ms); inp.mouse.yaw += dy * k; inp.mouse.pitch += dp * k; last = now; if (now - t0 < ms) { inp.latched.attack = true; requestAnimationFrame(f); } else r(); }; f(); }), [ms, dy, dp]);
  const latch = (k) => p.evaluate((k) => { window.aetherfell.input.latched[k] = true; }, k);
  const shot = async (name, n = 0) => { if (n) await frames(n); const png = await p.screenshot({ path: `shots/${name}.png`, clip: { x: 0, y: 90, width: 640, height: 270 } }); const t = png.toString('base64'); for (let i = 0; i < t.length; i += 6000) console.log(`IMG ${name} ${i} ${t.slice(i, i + 6000)}`); console.log('shot', name, Date.now()); };
  await cheat('god'); await cheat('endless'); await cheat('daySpeed', 0); await cheat('unseen'); await cheat('weather', 'clear'); await cheat('time', 11);
  await cheat('allRunes');
  // Every frame here takes many seconds in software GL: only steady poses are shown, with the HUD hidden so the hands show.
  await p.evaluate(() => { for (const el of document.body.querySelectorAll('*')) if (el.tagName !== 'CANVAS' && !el.querySelector('canvas')) el.style.visibility = 'hidden'; });
  // Each game frame in software GL takes seconds (so 0.1 s of game time): frames are caught in the page, right after the game draws them.
  const burst = async (name, n, k, dy, dp, key) => {
    const urls = await p.evaluate(([n, k, dy, dp, key]) => new Promise((r) => {
      const inp = window.aetherfell.input;
      const cs = [...document.querySelectorAll('canvas')].filter((c) => c.width > 0 && c.getBoundingClientRect().width > 0);
      const out = document.createElement('canvas');
      out.width = 640; out.height = 270;
      const g = out.getContext('2d');
      const res = [];
      let i = 0;
      const f = () => {
        if (i > 0) {
          g.clearRect(0, 0, 640, 270);
          for (const c of cs) { const b = c.getBoundingClientRect(); g.drawImage(c, b.left, b.top - 90, b.width, b.height); }
          res.push(out.toDataURL('image/png'));
        }
        if (i >= n) return r(res);
        if (i < k && key) { inp.latched[key] = true; inp.mouse.yaw += dy / k; inp.mouse.pitch += dp / k; }
        i++;
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    }), [n, k, dy, dp, key]);
    urls.forEach((u, j) => { const t = u.slice(u.indexOf(',') + 1); for (let i = 0; i < t.length; i += 6000) console.log(`IMG ${name}-${j} ${i} ${t.slice(i, i + 6000)}`); });
    console.log('burst', name, urls.length, Date.now());
  };
  await hold('gear:sword:iron:common'); await frames(3);
  await burst('a-rest', 1, 0, 0, 0, null);
  await burst('b-right', 7, 2, 0.6, 0, 'attack'); await frames(4);
  await burst('c-left', 7, 2, -0.6, 0, 'attack'); await frames(4);
  await burst('d-down', 7, 2, 0, -0.4, 'attack'); await frames(4);
  await burst('e-thrust', 6, 1, 0, 0, 'attack'); await frames(4);
  await p.evaluate(() => window.aetherfell.input.queuePrepare(['fire'])); await frames(2);
  await burst('f-cast', 5, 1, 0, 0, 'cast'); await frames(4);
  await hold(null); await frames(3);
  await burst('g-punch', 5, 1, 0, 0, 'attack');
  await cheat('giveItem', 'bread'); await frames(2);
  await p.evaluate(() => window.aetherfell.input.queueUse('bread'));
  await burst('h-eat', 8, 0, 0, 0, null);
  if (errs.length) { console.log('FAIL page errors:', errs.slice(0, 5).join('\n')); code = 1; } else console.log('PASS no page errors');
  await b.close();
} catch (e) { console.log('FAIL', e); code = 1; } finally { server.kill(); }
process.exit(code);
