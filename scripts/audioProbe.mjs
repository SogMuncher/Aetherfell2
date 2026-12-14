// Diagnostic only (never merged): bundles scripts/audioProbe.ts and runs it in Chromium, printing what sound costs.
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const req = createRequire(import.meta.url);
const { chromium } = req(req.resolve('playwright', { paths: [process.cwd(), execSync('npm root -g').toString().trim()] }));
const bundle = (dir, out) => execSync(`npx esbuild ${dir}/scripts/audioProbe.ts --bundle --format=iife --platform=browser --define:process.env={} --outfile=${out} --log-level=warning`, { stdio: 'inherit' });
bundle('.', '/tmp/fix.js');
execSync('git fetch -q --depth=1 origin main && git worktree add -q /tmp/base FETCH_HEAD && cp scripts/audioProbe.ts /tmp/base/scripts/ && ln -s $PWD/node_modules /tmp/base/node_modules', { stdio: 'inherit' });
bundle('/tmp/base', '/tmp/base.js');

const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage();
p.setDefaultTimeout(600000);
p.on('console', (m) => console.log('page:', m.text()));
p.on('pageerror', (e) => console.log('pageerror:', String(e)));
for (const round of [1, 2]) for (const which of ['base', 'fix']) {
  await p.goto('about:blank');
  await p.addScriptTag({ content: readFileSync(`/tmp/${which}.js`, 'utf8') });
  const r = await p.evaluate(() => window.__probe());
  console.log(`AUDIO_PROBE ${which} ${round} ` + JSON.stringify(r));
}
console.log('cores', (await p.evaluate(() => navigator.hardwareConcurrency)));
await b.close();
