/**
 * Diagnostic only (never merged): boots the bundled game in CI's real Chromium (software GPU), walks down to an
 * underworld hall with a roof hole, fails on any page or shader error, and saves screenshots to shots/ by day,
 * at night and in rain.
 */
import { execSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { build } from 'esbuild';

const req = createRequire(import.meta.url);
const { chromium } = req(req.resolve('playwright', { paths: [process.cwd(), execSync('npm root -g').toString().trim()] }));
await build({ stdin: { contents: "export { skylightsNear } from './src/sim/world/skylights';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile: 'shots-tmp/sky.mjs', logLevel: 'error' });
const { skylightsNear } = await import(`${process.cwd()}/shots-tmp/sky.mjs`);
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
  await p.addInitScript(() => localStorage.setItem('aetherfell2.settings', JSON.stringify({})));
  await p.goto(`http://localhost:${PORT}/`);
  await p.waitForSelector('[data-a=solo]', { timeout: 90000 });
  await p.click('[data-a=solo]', { noWaitAfter: true });
  await p.waitForSelector('[data-m=go]', { timeout: 90000 });
  const picks = await p.$$('button[data-s]'); for (const b of picks.slice(0, 2)) await b.click();
  await p.click('[data-m=go]', { noWaitAfter: true });
  await p.waitForTimeout(12000);
  await frames(5);
  const cheat = (c, v = null) => p.evaluate(([c, v]) => { const s = window.aetherfell.sim(); const pid = Object.keys(s.state.players)[0]; s.enqueue({ type: 'cheat', playerId: pid, cheat: c, value: v }); }, [c, v]);
  const me = () => p.evaluate(() => { const s = window.aetherfell.sim(); const e = s.state.entities.get(Object.values(s.state.players)[0]); return { seed: s.state.seed, realm: s.state.realm, x: e.pos.x, y: e.pos.y, z: e.z }; });
  const look = (yaw, pitch) => p.evaluate(([y, t]) => { const m = window.aetherfell.input.mouse; m.yaw = y; m.pitch = t; }, [yaw, pitch]);
  const shot = async (name, n = 16) => { await frames(n); const png = await p.screenshot({ path: `shots/${name}.png` }); const t = png.toString('base64'); for (let i = 0; i < t.length; i += 6000) console.log(`IMG ${name} ${i} ${t.slice(i, i + 6000)}`); console.log('shot', name, JSON.stringify(await me())); };
  await cheat('god'); await cheat('daySpeed', 0); await cheat('unseen'); await cheat('weather', 'clear');
  const at = await me();
  let s = null;
  for (let reach = 300; !s && reach <= 2400; reach *= 2) s = skylightsNear(at.seed, at.x, at.y, reach).sort((a, c) => Math.hypot(a.cx - at.x, a.cy - at.y) - Math.hypot(c.cx - at.x, c.cy - at.y))[0] ?? null;
  if (!s) throw new Error('no skylight near spawn');
  console.log('skylight', JSON.stringify({ cx: s.cx, cy: s.cy, r: s.r, ceil: s.ceil, hx: s.hx, hy: s.hy }));
  const off = Math.min(s.r + 3, Math.max(1, Math.min(s.hx, s.hy) - 1.5));
  await cheat('time', 12);
  await cheat('toCoords', `${s.cx + s.r + 4} ${s.cy}`); await look(Math.PI, -0.3); await shot('0-surface-hole-day', 24);
  await cheat('realm', 'underworld'); await p.waitForTimeout(6000); await frames(10);
  await cheat('toCoords', `${s.cx - off} ${s.cy}`); await p.waitForTimeout(3000);
  await look(0, 0.15); await shot('1-day-level', 30);
  await look(0, 0.9); await shot('2-day-up', 16);
  await cheat('time', 15.5); await look(0, 0.15); await shot('3-afternoon-level', 16);
  await cheat('time', 23); await shot('4-night-level', 20);
  await look(0, 0.9); await shot('5-night-up', 16);
  await cheat('time', 2); await look(0, 0.15); await shot('6-late-night-level', 16);
  await cheat('time', 12); await cheat('weather', 'rain'); await p.waitForTimeout(3000); await shot('7-rain-level', 30);
  await look(0, 0.9); await shot('8-rain-up', 16);
  if (errs.length) { console.log('FAIL page errors:', errs.slice(0, 5).join('\n')); code = 1; } else console.log('PASS no page or shader errors');
  await b.close();
} catch (e) { console.log('FAIL', e); code = 1; } finally { server.kill(); }
process.exit(code);
