/**
 * Diagnostic only (never merged): boots the bundled game in CI's real Chromium and photographs the nearest city's great
 * landmark from far and near (shots/ and IMG lines in the log).
 */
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
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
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
  const me = () => p.evaluate(() => { const s = window.aetherfell.sim(); const e = s.state.entities.get(Object.values(s.state.players)[0]); return { seed: s.state.seed, x: e.pos.x, y: e.pos.y }; });
  // Hide the HUD: everything but the canvases and their parents.
  await p.addStyleTag({ content: 'body *:not(canvas){visibility:hidden !important} canvas{visibility:visible !important}' });
  const shot = async (name, n = 12) => { await frames(n); const png = await p.screenshot({ path: `shots/${name}.png` }); const t = png.toString('base64'); for (let i = 0; i < t.length; i += 6000) console.log(`IMG ${name} ${i} ${t.slice(i, i + 6000)}`); console.log('shot', name); };
  const at = await me();
  const found = execSync(`npx tsx scripts/landmarkFind.ts ${at.seed} ${Math.round(at.x)} ${Math.round(at.y)}`).toString();
  const line = found.split('\n').find((l) => l.startsWith('FIND '));
  console.log(line);
  const city = JSON.parse(line.slice(5));
  const T = city.tall[0];
  await cheat('god'); await cheat('daySpeed', 0); await cheat('unseen'); await cheat('weather', 'clear'); await cheat('time', 10); await cheat('fly');
  // Stand `d` m from the landmark on the side `side` (radians), `up` m over the ground, and look at it.
  const view = async (name, d, side, up, pitch = 0) => {
    const x = T.x + Math.cos(side) * d, y = T.y + Math.sin(side) * d;
    await cheat('toCoords', `${Math.round(x)} ${Math.round(y)}`);
    await p.waitForTimeout(1500);
    await p.evaluate(([up, yaw, pitch]) => { const s = window.aetherfell.sim(); const e = s.state.entities.get(Object.values(s.state.players)[0]); e.z += up; e.vel.z = 0; const m = window.aetherfell.input.mouse; m.yaw = yaw; m.pitch = pitch; }, [up, Math.atan2(-Math.sin(side), -Math.cos(side)), pitch]);
    await p.waitForTimeout(30000);
    await p.evaluate(([yaw, pitch]) => { const m = window.aetherfell.input.mouse; m.yaw = yaw; m.pitch = pitch; }, [Math.atan2(-Math.sin(side), -Math.cos(side)), pitch]);
    await shot(name, 20);
  };
  await view('1-far-1000m-high', 1000, Math.PI / 2, 70, -0.04);
  await view('2-far-600m-high', 600, Math.PI / 2, 40, -0.03);
  await view('3-mid-300m', 300, Math.PI / 2, 14, 0.02);
  await view('4-near-120m', 120, Math.PI / 2, 4, 0.18);
  await view('5-west-450m-high', 450, Math.PI, 35, -0.03);
  if (errs.length) console.log('page errors:', errs.slice(0, 5).join('\n'));
  await b.close();
} catch (e) { console.log('FAIL', e); code = 1; } finally { server.kill(); }
process.exit(code);
