import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto((process.env.EMBER_BASE || 'http://127.0.0.1:5273') + '/?q=high', { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__ember, { timeout: 30000 });
const offs = [
  ['year_intro', 0], ['year_mid', 40], ['year_outro', 70], ['main_start', 76.14],
  ['act1', 76.14], ['act2', 101.14], ['act3', 124.14], ['act4', 148.14],
  ['act5', 170.14], ['finale', 196.14], ['harbour', 213.14], ['attack', 218.39], ['free', 220.3],
];
for (const [name, off] of offs) {
  const before = errors.length;
  await page.evaluate((t) => window.__ember.start(t), off);
  await page.waitForTimeout(700);
  const st = await page.evaluate(() => ({ phase: window.__ember.director.phase, t: Math.round(window.__ember.director.time * 10) / 10, ctx: window.__ember.audio.ctx && window.__ember.audio.ctx.state, started: window.__ember.director.started, free: window.__ember.state().free, yearCtx: !!(window.__ember.audio.yearEndCtx), base: !!window.__ember.audio.yearBase }));
  console.log('offset', name, off, JSON.stringify(st), 'newErrors', errors.length - before);
}
// let the year -> main transition play through if needed is covered in year-transition.mjs
await page.mouse.move(164, 325);
await page.click('#hud-sound');
console.log('muted', await page.evaluate(() => window.__ember.state().muted));
console.log('ERRORS', errors.length ? errors.join(' | ') : '(none)');
await browser.close();
