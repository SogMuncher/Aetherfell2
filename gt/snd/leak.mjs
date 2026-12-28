import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.goto('data:text/html,x');
console.log('OUT leak', JSON.stringify(await p.evaluate(async () => {
  const c = new AudioContext(); await c.resume(); const r = {};
  for (const cut of [false, true]) { let done = 0; const g = c.createGain(); g.connect(c.destination);
    for (let i = 0; i < 20; i++) { const o = c.createOscillator(); o.connect(g); o.onended = () => done++; o.start(); o.stop(c.currentTime + 0.5); }
    if (cut) setTimeout(() => g.disconnect(), 100); await new Promise((f) => setTimeout(f, 2500)); r[cut ? 'cutOff' : 'normal'] = done + '/20 reported ended'; }
  r.state = c.state; r.t = c.currentTime; return r; })));
await b.close();
