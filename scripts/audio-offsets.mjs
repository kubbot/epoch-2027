import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto('http://127.0.0.1:5273/?q=high', { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__ember, { timeout: 30000 });
for (const off of [0, 10, 35, 58, 82, 104, 130, 147]) {
  const before = errors.length;
  await page.evaluate((t) => window.__ember.start(t), off);
  await page.waitForTimeout(650);
  const st = await page.evaluate(() => ({ t: window.__ember.director.time, ctx: window.__ember.audio.ctx && window.__ember.audio.ctx.state, started: window.__ember.director.started }));
  console.log('offset', off, JSON.stringify(st), 'newErrors', errors.length - before);
}
// mute toggle
await page.click('#hud-sound');
console.log('muted', await page.evaluate(() => window.__ember.state().muted));
// click customize and close
console.log('ERRORS', errors.length ? errors.join(' | ') : '(none)');
await browser.close();
