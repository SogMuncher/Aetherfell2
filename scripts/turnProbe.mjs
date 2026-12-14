/**
 * Diagnostic only (never merged): boots the bundled game in CI's real Chromium (software GPU), fails on any shader
 * error, and prints screenshots of a person turning round (head, chest, then hips) and squaring up to fight, frame by frame on a clock the probe winds by hand.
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
  const shot = async (name, n = 12) => { if (n) await frames(n);
    console.log('state', name, await p.evaluate(() => { const s = window.aetherfell.sim(); const me = s.state.entities.get(Object.values(s.state.players)[0]); const r = s.state.entities.get(window.__probe); return JSON.stringify({ hp: me?.hp, max: me?.maxHp, down: me?.player?.downed, look: me?.player?.look, z: me?.z, vz: me?.vz, rAng: r?.angle, rHp: r?.hp, status: me?.status, hits: window.__hits?.slice(-6), t: window.__t }); })); const png = await p.screenshot({ path: `shots/${name}.png` }); const t = png.toString('base64'); for (let i = 0; i < t.length; i += 6000) console.log(`IMG ${name} ${i} ${t.slice(i, i + 6000)}`); console.log('shot', name); };
  await cheat('god'); await cheat('daySpeed', 0); await cheat('unseen'); await cheat('weather', 'clear'); await cheat('time', 11);
  await cheat('banish'); await frames(10); await cheat('stopAi'); await frames(5);
  await cheat('spawn', 'raider'); await frames(10);
  // Stand the raider 3.2 m ahead of the eye, side on, a little turned away; then let its body turn it to face the eye.
  const place = (start) => p.evaluate((start) => {
    const s = window.aetherfell.sim();
    const me = s.state.entities.get(Object.values(s.state.players)[0]);
    let best = null;
    for (const e of s.state.entities.values()) if (e !== me && e.ai && !e.dead && (!best || Math.hypot(e.pos.x - me.pos.x, e.pos.y - me.pos.y) < Math.hypot(best.pos.x - me.pos.x, best.pos.y - me.pos.y))) best = e;
    if (!best) return 'none';
    const a = me.angle;
    best.pos.x = me.pos.x + Math.cos(a) * 3.2; best.pos.y = me.pos.y + Math.sin(a) * 3.2;
    best.prevPos && (best.prevPos.x = best.pos.x, best.prevPos.y = best.pos.y);
    best.vel.x = best.vel.y = 0;
    best.angle = a + start; if (best.ai) best.ai.yaw = best.angle;
    window.__probe = best.id;
    return `${best.def} weapon ${best.actor?.weapon} at ${best.pos.x.toFixed(1)},${best.pos.y.toFixed(1)}`;
  }, start);
  const face = (to) => p.evaluate((to) => { const s = window.aetherfell.sim(); const me = s.state.entities.get(Object.values(s.state.players)[0]); const e = s.state.entities.get(window.__probe); e.angle = me.angle + to; return e.angle; }, to);
  console.log('placed', await place(Math.PI / 2 - 0.9));
  // From here the page's clock and frames are wound by hand: each shot shows exactly the moment asked for.
  await p.evaluate(() => {
    const t0 = performance.now();
    window.__t = t0;
    performance.now = () => window.__t;
    window.__q = [];
    window.requestAnimationFrame = (cb) => { window.__q.push(cb); return 0; };
    // Blows on the eye would wash the view red and shake it: note who struck and keep them off the screen.
    const s = window.aetherfell.sim(); const me = Object.values(s.state.players)[0]; const st = s.step.bind(s); window.__hits = [];
    s.step = () => st().filter((e) => !(e.type === 'hit' && e.target === me) || (window.__hits.push(`${e.source}:${e.damage}`), false));
  });
  const wind = (ms) => p.evaluate((ms) => { for (let el = 0; el < ms; el += 1000 / 60) { window.__t += 1000 / 60; const q = window.__q; window.__q = []; for (const cb of q) cb(window.__t); } }, ms);
  const step = async (name, ms) => { await wind(ms); await shot(name, 0); };
  await wind(1500);
  await shot('0-start', 0);
  await face(Math.PI);
  for (const [i, ms] of [[1, 60], [2, 60], [3, 60], [4, 90], [5, 150], [6, 300]]) await step(`turn-${i}-${ms}`, ms);
  // Its head watches something off to the side while the body stays: then the chest, then the feet follow.
  console.log('placed', await place(Math.PI / 2)); await wind(1500); await shot('w-0', 0);
  await face(Math.PI / 2 + 1.3);
  for (const [i, ms] of [[1, 100], [2, 300]]) await step(`watch-${i}-${ms}`, ms);
  // Minds back on, seen: the raider squares up and fights (stance, guard, blows over moving legs).
  await cheat('stopAi'); await cheat('unseen'); await wind(3000);
  for (let i = 0; i < 3; i++) await step(`fight-${i}`, 250);
  if (errs.length) { console.log('FAIL page errors:', errs.slice(0, 5).join('\n')); code = 1; } else console.log('PASS no page or shader errors');
  await b.close();
} catch (e) { console.log('FAIL', e); code = 1; } finally { server.kill(); }
process.exit(code);
