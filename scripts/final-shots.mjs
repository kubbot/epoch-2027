import { chromium } from 'playwright-core';
const out = (process.env.DEV_ARTIFACT_DIR || '.shots') + '/final';
import fs from 'node:fs';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await page.goto('http://127.0.0.1:5273/?q=high', { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction(() => !!window.__ember, { timeout: 30000 });
await page.waitForTimeout(2600);
const shots = [
  ['01-entry', undefined],
  ['02-year-intro', 1.75],
  ['03-year-w14', 3.4 + 13 * 1.28 + 0.62],
  ['04-year-w47', 3.4 + 46 * 1.28 + 0.62],
  ['05-year-outro', 3.4 + 53 * 1.28 + 1.45],
  ['06-act1', 76.14 + 3.6],
  ['07-act2', 76.14 + 36.2],
  ['08-act3', 76.14 + 56.9],
  ['09-act4', 76.14 + 82.9],
  ['10-act5', 76.14 + 107.6],
  ['11-finale', 76.14 + 131.2],
  ['12-harbour', 76.14 + 142.74],
  ['13-free', 76.14 + 146.5],
];
for (const [name, t] of shots) {
  if (t !== undefined) { await page.evaluate((tt) => window.__ember.seek(tt), t); await page.waitForTimeout(450); }
  await page.screenshot({ path: out + '/' + name + '.png' });
  console.log('shot', name, t === undefined ? 'entry' : t.toFixed(2));
}
console.log('errs', errs.slice(0, 5).join(' | ') || '(none)');
await browser.close();
