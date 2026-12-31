import { chromium } from 'playwright-core';
import fs from 'node:fs';
const label = process.argv[2] || 'r1';
const out = process.env.DEV_ARTIFACT_DIR || '.shots';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await page.goto('http://127.0.0.1:5273/?q=high', { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction(() => !!window.__ember, { timeout: 30000 });
await page.waitForTimeout(2400);
const shots = [];
const shot = async (name, t) => {
  if (t !== undefined) {
    await page.evaluate((tt) => window.__ember.seek(tt), t);
    await page.waitForTimeout(420);
  }
  const file = `${out}/${label}_${String(shots.length + 1).padStart(2, '0')}_${name}.png`;
  await page.screenshot({ path: file });
  shots.push({ name, t, file });
};
const Y = await page.evaluate(() => window.__ember.director.totalDuration - 144); // YEAR_DUR
const wk = (i, off = 0.62) => 3.4 + i * 1.28 + off;
await shot('entry');
await shot('year_intro', 1.75);
await shot('year_w14_artemis', wk(13));
await shot('year_w29_worldcup', wk(28));
await shot('year_w47_lightday', wk(46));
await shot('year_outro', 3.4 + 53 * 1.28 + 1.45);
await shot('act1_artemis', Y + 3.6);
await shot('act2_worldcup', Y + 36.2);
await shot('act3_eclipse', Y + 56.9);
await shot('act4_voyager', Y + 82.9);
await shot('act5_aimath', Y + 107.6);
await shot('finale_2027', Y + 131.2);
await shot('harbour_volley4', Y + 140.28);
await shot('harbour_ultimate', Y + 142.32);
await shot('harbour_peak', Y + 142.74);
await shot('free_mode', Y + 146.5);
console.log(JSON.stringify({ label, count: shots.length, errs: errs.slice(0, 5), shots: shots.map((s) => s.file.replace(out + '/', '')) }));
await browser.close();
