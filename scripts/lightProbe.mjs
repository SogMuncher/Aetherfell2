/**
 * Diagnostic only (never merged): boots the bundled game in CI's real Chromium (software GPU), fails on any shader
 * error, and saves screenshots to shots/ for the workflow to upload: sunset, a fight in daylight, a fire at night.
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
  const p = await b.newPage({ viewport: { width: 480, height: 270 } });
  p.setDefaultTimeout(600000);
  const frames = (n) => p.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errs.push(m.text()); });
  await p.addInitScript(() => { localStorage.setItem('aetherfell2.settings', JSON.stringify({})); let a = 1234567; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await p.goto(`http://localhost:${PORT}/`);
  await p.waitForSelector('[data-a=solo]', { timeout: 90000 });
  await p.click('[data-a=solo]', { noWaitAfter: true });
  await p.waitForSelector('[data-m=go]', { timeout: 90000 });
  for (let i = 0; i < 2; i++) { await p.locator('button[data-s]:not(.on)').first().click(); await p.waitForTimeout(300); }
  await p.click('[data-m=go]', { noWaitAfter: true });
  await p.waitForTimeout(8000);
  await p.waitForTimeout(5000);
  await frames(5);
  const cheat = (c, v = null) => p.evaluate(([c, v]) => { const s = window.aetherfell.sim(); const pid = Object.keys(s.state.players)[0]; s.enqueue({ type: 'cheat', playerId: pid, cheat: c, value: v }); }, [c, v]);
  const shot = async (name, n = 12) => { await frames(n); const png = await p.screenshot({ path: `shots/${name}.png` }); const t = png.toString('base64'); for (let i = 0; i < t.length; i += 6000) console.log(`IMG ${name} ${i} ${t.slice(i, i + 6000)}`); console.log('shot', name); };
  await cheat('god'); await cheat('daySpeed', 0); await cheat('unseen'); await cheat('weather', 'clear');
  await cheat('time', 18.5); await shot('1-sunset');
  await cheat('time', 10); await shot('2-morning');
  await cheat('horde', 'raider'); await cheat('spawn', 'wolf'); await shot('3-group-day', 20);
  await cheat('unseen'); await p.waitForTimeout(4000); await shot('4-fight-day', 20);
  await cheat('time', 22); await cheat('placeThing', 'campfire'); await shot('5-fire-night', 20);
  await cheat('time', 16); await shot('6-low-sun', 12);
  if (errs.length) { console.log('FAIL page errors:', errs.slice(0, 5).join('\n')); code = 1; } else console.log('PASS no page or shader errors');
  await b.close();
} catch (e) { console.log('FAIL', e); code = 1; } finally { server.kill(); }
process.exit(code);
