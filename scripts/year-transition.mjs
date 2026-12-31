const out = process.env.DEV_ARTIFACT_DIR || '.shots';
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await page.goto((process.env.EMBER_BASE || 'http://127.0.0.1:5273') + '/?q=high', { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__ember, { timeout: 30000 });
const info = await page.evaluate(() => ({ y: window.__ember.director.totalDuration, yearDur: (window.__ember.director.yearCues || []).length }));
console.log('state', JSON.stringify(await page.evaluate(() => window.__ember.state())));
// 1) start full from 0
await page.evaluate(() => window.__ember.start(0));
await page.waitForTimeout(1800);
console.log('start0', JSON.stringify(await page.evaluate(() => ({ ph: window.__ember.state().phase, t: window.__ember.state().time, g: window.__ember.state().globalTime, audio: window.__ember.audio.ctx && window.__ember.audio.ctx.state, errs: 0 }))));
await page.screenshot({ path: out + '/year_live_intro.png' });
// 2) near year-end → should seamlessly enter main act 1
const yd = await page.evaluate(() => { const m = window.__ember.director; return m.yearCues[m.yearCues.length - 1].t; });
const yearDur = await page.evaluate(() => window.__ember.state().totalDuration - (154 - 10));
await page.evaluate((t) => window.__ember.start(t), yearDur - 0.7);
await page.waitForTimeout(2600);
console.log('after year end', JSON.stringify(await page.evaluate(() => ({ ph: window.__ember.state().phase, t: window.__ember.state().time, g: window.__ember.state().globalTime, playing: window.__ember.state().playing, audio: window.__ember.audio.ctx && window.__ember.audio.ctx.state }))));
await page.screenshot({ path: out + '/year_transition_act1.png' });
// 3) direct finale
await page.evaluate((t) => window.__ember.start(t), yearDur + 120);
await page.waitForTimeout(1600);
console.log('direct finale', JSON.stringify(await page.evaluate(() => ({ ph: window.__ember.state().phase, t: window.__ember.state().time, g: window.__ember.state().globalTime, playing: window.__ember.state().playing }))));
console.log('ERRS', errs.slice(0, 8).join(' | ') || '(none)');
await browser.close();
