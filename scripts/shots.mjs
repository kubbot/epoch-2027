import { chromium } from 'playwright-core';
import fs from 'node:fs';

const args = process.argv.slice(2);
const outDir = '/Users/cubxxw/data/ember-2027/.shots';
fs.mkdirSync(outDir, { recursive: true });
const times = args.filter((a) => !a.startsWith('--')).map(Number);
const label = (args.find((a) => a.startsWith('--label=')) || '--label=shot').split('=')[1];
const url = (args.find((a) => a.startsWith('--url=')) || '--url=http://127.0.0.1:5273/?q=high').split('=')[1];
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(url, { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction(() => !!window.__ember || !!window.__emberError, { timeout: 30000 });
const err = await page.evaluate(() => window.__emberError || null);
if (err) { console.log('BOOT ERROR', err); console.log(logs.join('\n')); await browser.close(); process.exit(1); }
for (const t of times) {
  const t0 = Date.now();
  await page.evaluate((tt) => window.__ember.seek(tt), t);
  await page.waitForTimeout(180);
  const file = `${outDir}/${label}_${t.toFixed(2)}.png`;
  await page.screenshot({ path: file });
  console.log('shot', t, file, (Date.now() - t0) + 'ms', JSON.stringify(await page.evaluate(() => window.__ember.state())));
}
if (logs.length) console.log('LOGS:', logs.slice(0, 12).join('\n'));
await browser.close();
