/**
 * Diagnostic only (never merged): boots the bundled game in CI's real Chromium and measures memory and frame cost in
 * set scenes: JS heap after a full collection, graphics memory (every texture, buffer and renderbuffer the game gives
 * WebGL, by size), 2D canvas memory, and frame script time (mean, 95th percentile, worst, frames over 50 ms).
 */
import { execSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const req = createRequire(import.meta.url);
const { chromium } = req(req.resolve('playwright', { paths: [process.cwd(), execSync('npm root -g').toString().trim()] }));
const PORT = Number(process.env.PORT ?? 4179);
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
mkdirSync('shots', { recursive: true });
const SEED = 123456;
let code = 0;

// Runs in the page before the game: a fixed world seed, and counters for graphics memory, canvases and frame times.
const instrument = (seed) => {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  Math.random = rnd;
  const P = WebGL2RenderingContext.prototype;
  const live = new Map(); // object -> {bytes, kind}
  const bound = new WeakMap(); // gl -> {tex: Map(unit:target -> obj), unit, buf: Map(target -> obj), rb}
  const st = (gl) => { let b = bound.get(gl); if (!b) bound.set(gl, (b = { tex: new Map(), unit: 0, buf: new Map(), rb: null })); return b; };
  const BPP = { 0x8058: 4, 0x1908: 4, 0x1907: 3, 0x8051: 3, 0x881a: 8, 0x8814: 16, 0x822e: 4, 0x8230: 8, 0x822d: 2, 0x822f: 4, 0x8229: 1, 0x822b: 2, 0x8232: 1, 0x8238: 2, 0x8236: 4, 0x8c3a: 4, 0x8d62: 2, 0x81a5: 2, 0x81a6: 4, 0x8cac: 4, 0x88f0: 4, 0x8cad: 8, 0x1909: 1, 0x190a: 2, 0x8c43: 4, 0x8d7c: 4, 0x8d70: 16, 0x8d82: 4, 0x8d8e: 4, 0x8059: 4, 0x8c3d: 4, 0x8231: 1, 0x8233: 2, 0x8234: 2, 0x8235: 4, 0x8237: 4, 0x8239: 8, 0x823a: 8, 0x823b: 4, 0x823c: 8, 0x8d76: 8, 0x8d77: 16, 0x8d88: 8, 0x8d89: 16 };
  const put = (o, add, kind, set) => { if (!o) return; const r = live.get(o) ?? { bytes: 0, kind, levels: new Map() }; if (set) r.levels.set(set.key, add); else r.levels.set('all', add); r.bytes = [...r.levels.values()].reduce((a, b) => a + b, 0); r.kind = kind; live.set(o, r); };
  const wrap = (name, f) => { const o = P[name]; P[name] = function (...a) { try { f.call(this, ...a); } catch {} return o.apply(this, a); }; };
  wrap('activeTexture', function (u) { st(this).unit = u; });
  wrap('bindTexture', function (t, o) { st(this).tex.set(`${st(this).unit}:${t}`, o); });
  wrap('bindBuffer', function (t, o) { st(this).buf.set(t, o); });
  wrap('bindRenderbuffer', function (t, o) { st(this).rb = o; });
  const texOf = (gl, t) => st(gl).tex.get(`${st(gl).unit}:${t === 0x8515 || (t > 0x8515 && t <= 0x851a) ? 0x8513 : t}`);
  wrap('texImage2D', function (t, lvl, fmt, w, h) { if (typeof w === 'number' && typeof h === 'number') put(texOf(this, t), w * h * (BPP[fmt] ?? 4), `tex2D ${w}x${h} f${fmt.toString(16)}`, { key: `${t}:${lvl}` }); });
  wrap('texImage3D', function (t, lvl, fmt, w, h, d) { put(texOf(this, t), w * h * d * (BPP[fmt] ?? 4), `tex3D ${w}x${h}x${d} f${fmt.toString(16)}`, { key: `${lvl}` }); });
  wrap('texStorage2D', function (t, lv, fmt, w, h) { let b = 0; for (let i = 0; i < lv; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i); put(texOf(this, t), b * (BPP[fmt] ?? 4) * (t === 0x8513 ? 6 : 1), `tex2D ${w}x${h} f${fmt.toString(16)} l${lv}`); });
  wrap('texStorage3D', function (t, lv, fmt, w, h, d) { let b = 0; for (let i = 0; i < lv; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i) * (t === 0x8c1a ? d : Math.max(1, d >> i)); put(texOf(this, t), b * (BPP[fmt] ?? 4), `tex3D ${w}x${h}x${d} f${fmt.toString(16)} l${lv}`); });
  wrap('bufferData', function (t, sz) { const n = typeof sz === 'number' ? sz : sz?.byteLength ?? 0; put(st(this).buf.get(t), n, 'buffer'); });
  wrap('renderbufferStorage', function (t, fmt, w, h) { put(st(this).rb, w * h * (BPP[fmt] ?? 4), `rb ${w}x${h} f${fmt.toString(16)}`); });
  wrap('renderbufferStorageMultisample', function (t, n, fmt, w, h) { put(st(this).rb, w * h * n * (BPP[fmt] ?? 4), `rbms ${w}x${h}`); });
  for (const d of ['deleteTexture', 'deleteBuffer', 'deleteRenderbuffer']) wrap(d, function (o) { live.delete(o); });
  const canv = new Set();
  for (const C of [HTMLCanvasElement, typeof OffscreenCanvas === 'undefined' ? null : OffscreenCanvas]) {
    if (!C) continue;
    const g = C.prototype.getContext;
    C.prototype.getContext = function (k, ...r) { if (k === '2d') canv.add(new WeakRef(this)); return g.call(this, k, ...r); };
  }
  const times = [];
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); try { cb(t); } finally { times.push(performance.now() - a); } });
  window.__probe = {
    gpu() {
      let total = 0; const by = new Map(); let n = 0;
      for (const r of live.values()) { total += r.bytes; n++; const k = r.kind.startsWith('buffer') ? 'buffers' : r.kind; const e = by.get(k) ?? [0, 0]; e[0] += r.bytes; e[1]++; by.set(k, e); }
      return { total, n, top: [...by].sort((a, b) => b[1][0] - a[1][0]).slice(0, 12).map(([k, [b, c]]) => `${(b / 1048576).toFixed(1)}MB x${c} ${k}`) };
    },
    canvases() { let px = 0, n = 0; const big = []; for (const w of canv) { const c = w.deref(); if (!c) { canv.delete(w); continue; } n++; px += c.width * c.height; if (c.width * c.height > 250000) big.push(`${c.width}x${c.height}`); } return { bytes: px * 4, n, big: big.slice(0, 8) }; },
    frames() { const a = times.splice(0); a.sort((p, q) => p - q); const m = a.reduce((p, q) => p + q, 0) / Math.max(1, a.length); return { n: a.length, mean: m, p95: a[Math.floor(a.length * 0.95)] ?? 0, max: a[a.length - 1] ?? 0, over50: a.filter((v) => v > 50).length }; },
  };
};

try {
  for (let i = 0; i < 120; i++) { if (await fetch(`http://localhost:${PORT}/`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const p = await b.newPage({ viewport: { width: 480, height: 270 } });
  p.setDefaultTimeout(900000);
  const cdp = await p.context().newCDPSession(p);
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if ((m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) || /atlas/i.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(() => localStorage.setItem('aetherfell2.settings', JSON.stringify({})));
  await p.addInitScript(instrument, SEED);
  await p.goto(`http://localhost:${PORT}/`);
  await p.waitForSelector('[data-a=solo]', { timeout: 120000 });
  await p.click('[data-a=solo]', { noWaitAfter: true });
  await p.waitForSelector('[data-m=go]', { timeout: 120000 });
  for (let k = 0; k < 2; k++) { const ps = await p.$$('button[data-s]'); await ps[k]?.click().catch(() => {}); }
  await p.click('[data-m=go]', { noWaitAfter: true });
  await p.waitForTimeout(15000);
  const seed = await p.evaluate(() => window.aetherfell.sim().state.seed);
  const spots = JSON.parse(execSync(`node /tmp/pb/ps.mjs ${seed}`).toString());
  console.log('SPOTS', JSON.stringify(spots));
  const cheat = (c, v = null) => p.evaluate(([c, v]) => { const s = window.aetherfell.sim(); const pid = Object.keys(s.state.players)[0]; s.enqueue({ type: 'cheat', playerId: pid, cheat: c, value: v }); }, [c, v]);
  const rows = [];
  const measure = async (name, waitMs = 10000) => {
    await p.waitForTimeout(waitMs);
    await p.evaluate(() => window.__probe.frames());
    await p.waitForTimeout(12000);
    const f = await p.evaluate(() => window.__probe.frames());
    await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage');
    const h = await cdp.send('Runtime.getHeapUsage');
    const g = await p.evaluate(() => window.__probe.gpu());
    const c = await p.evaluate(() => window.__probe.canvases());
    const w = await p.evaluate(() => { const s = window.aetherfell.sim().state; return { tick: s.tick, things: s.entities.size, bricks: s.volume.bricks.size, chunks: s.chunks.size, asleep: [...s.asleep.values()].reduce((a, l) => a + l.length, 0) }; });
    const row = { name, heapMB: +(h.usedSize / 1048576).toFixed(1), gpuMB: +(g.total / 1048576).toFixed(1), canvasMB: +(c.bytes / 1048576).toFixed(1), frameMs: +f.mean.toFixed(1), p95: +f.p95.toFixed(1), worst: +f.max.toFixed(0), over50: f.over50, frames: f.n, ...w };
    rows.push(row);
    console.log('ROW', JSON.stringify(row));
    console.log('GPU', name, g.n, g.top.join(' | '));
    console.log('CANVAS', name, c.n, c.big.join(' '));
    await p.screenshot({ path: `shots/${rows.length}-${name}.png` });
    if (/city|under/.test(name)) {
      const b64 = (await p.screenshot({ type: 'jpeg', quality: 45 })).toString('base64');
      for (let o = 0; o < b64.length; o += 4000) console.log(`IMG ${PORT}-${name.replace(/ /g, '_')} ${o} ${b64.slice(o, o + 4000)}`);
    }
  };
  await cheat('god'); await cheat('daySpeed', 0); await cheat('time', 12); await cheat('unseen');
  await measure('spawn', 2000);
  await cheat('toCoords', `${spots.forest.x} ${spots.forest.y}`); await measure('forest', 20000);
  if (spots.mega) { await cheat('toCoords', `${spots.mega.x + 0.5} ${spots.mega.y + 0.5}`); await measure('city noon', 45000); }
  await cheat('horde', 'raider'); await cheat('horde', 'raider'); await cheat('horde', 'raider'); await measure('city raid', 3000);
  await cheat('banish'); await cheat('unseen');
  for (let i = 0; i < 4; i++) { await cheat('horde', 'wolf'); await cheat('horde', 'raider'); }
  await measure('fight 48', 3000);
  await cheat('banish'); await cheat('unseen');
  await cheat('realm', 'underworld'); await measure('underworld', 25000);
  await cheat('realm', 'overworld'); await p.waitForTimeout(10000);
  for (let k = 0; k < 10; k++) { await cheat('ahead', 3000); await p.waitForTimeout(8000); }
  await measure('after 30 km', 60000);
  writeFileSync('shots/rows.json', JSON.stringify(rows, null, 1));
  console.log('TABLE');
  for (const r of rows) console.log(`| ${r.name} | ${r.heapMB} | ${r.gpuMB} | ${r.canvasMB} | ${r.frameMs} | ${r.p95} | ${r.worst} | ${r.over50}/${r.frames} | ${r.things} | ${r.bricks} | ${r.chunks} | ${r.tick} |`);
  if (errs.length) { console.log('PAGE ERRORS', errs.slice(0, 5).join('\n')); }
  await b.close();
} catch (e) { console.log('FAIL', e); code = 1; } finally { server.kill(); }
process.exit(code);
