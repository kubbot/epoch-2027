const out = process.env.DEV_ARTIFACT_DIR || '.shots';
import { chromium } from 'playwright-core';
const base = process.env.EMBER_BASE || 'http://127.0.0.1:5274';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await page.goto(base + '/?q=high', { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction(() => !!window.__ember || !!window.__emberError, { timeout: 30000 });
console.log('boot err:', await page.evaluate(() => window.__emberError || null));
await page.waitForTimeout(1800);
const sw = await page.evaluate(async () => {
  if (!('serviceWorker' in navigator)) return 'no-sw';
  try {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((res) => setTimeout(() => res(null), 4000))]);
    if (!reg) return 'timeout; regs=' + (await navigator.serviceWorker.getRegistrations()).length;
    return reg.active ? 'active' : 'none';
  } catch (e) { return 'err:' + e.message; }
});
console.log('service worker:', sw);
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => !!window.__ember, { timeout: 30000 });
await page.waitForTimeout(1200);
const cached = await page.evaluate(async () => { const keys = await caches.keys(); const c = await caches.open(keys[0]); const reqs = await c.keys(); return { keys, count: reqs.length }; });
console.log('caches:', JSON.stringify(cached));
// click start in prod & check
await page.click('#btn-start');
await page.waitForTimeout(2500);
console.log('live:', JSON.stringify(await page.evaluate(() => window.__ember.state())));
await page.evaluate(() => window.__ember.seek(window.__ember.director.totalDuration - 144 + 141.2 - 10));
await page.waitForTimeout(500);
await page.screenshot({ path: out + '/prod_finale.png' });
// offline test
await ctx.setOffline(true);
let offlineOk = false;
try {
  await page.reload({ waitUntil: 'load', timeout: 20000 });
  await page.waitForFunction(() => !!window.__ember, { timeout: 20000 });
  offlineOk = true;
} catch (e) { console.log('offline reload failed:', e.message); }
console.log('offline boot:', offlineOk);
console.log('ERRORS:', errs.length ? errs.slice(0, 8).join(' | ') : '(none)');
await browser.close();
