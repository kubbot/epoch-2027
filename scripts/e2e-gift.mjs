import { chromium } from 'playwright-core';
import fs from 'node:fs';
const out = process.env.DEV_ARTIFACT_DIR || '.shots';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
// Rehearse with the browser's local BroadcastChannel on an isolated run.
if (process.env.LOCAL_DUO) await ctx.routeWebSocket(/^wss:/, ws => ws.close());
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto((process.env.EMBER_BASE || 'http://127.0.0.1:5273') + '/?q=high', { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction(() => !!window.__ember, { timeout: 30000 });
await page.waitForTimeout(700);
await page.click('#btn-customize');
await page.waitForTimeout(650);
await page.screenshot({ path: out + '/gift_sheet.png' });
await page.fill('#g-name', '小满');
await page.fill('#g-blessing', '愿新岁，光向你而来');
await page.fill('#g-sender', '阿澈');
await page.setInputFiles('#g-photo-input', {
  name: 'test.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync('public/og.jpg'),
});
await page.waitForSelector('#photo-slots .photo-slot.filled img', { timeout: 8000 });
await page.screenshot({ path: out + '/gift_filled.png' });
await page.check('#g-duo');
await page.click('#btn-generate');
await page.waitForSelector('#gift-result:not([hidden])', { timeout: 8000 });
await page.waitForTimeout(600);
await page.screenshot({ path: out + '/gift_result.png' });
const link = await page.textContent('#link-box');
console.log('LINK length', link.length, 'meta', await page.textContent('#link-meta'));
console.log('state after gen', JSON.stringify(await page.evaluate(() => window.__ember.state())));
await page.click('#btn-preview');
await page.waitForTimeout(1200);
console.log('state after preview', JSON.stringify(await page.evaluate(() => window.__ember.state())));
await page.evaluate(() => window.__ember.seek(window.__ember.director.totalDuration - 144 + 141.4 - 10));
await page.waitForTimeout(900);
await page.screenshot({ path: out + '/gift_finale_141.png' });
await page.evaluate(() => window.__ember.seek(window.__ember.director.totalDuration - 144 + 150.0 - 10));
await page.waitForTimeout(900);
await page.screenshot({ path: out + '/gift_finale_150.png' });
console.log('photoCount', await page.evaluate(() => window.__ember.renderer.photoRing.count));

// open the link fresh
const page2 = await ctx.newPage();
const logs2 = [];
page2.on('console', (m) => { if (m.type() === 'error') logs2.push(m.text()); });
page2.on('pageerror', (e) => logs2.push('ERR ' + e.message));
await page2.goto(link, { waitUntil: 'load', timeout: 60000 });
await page2.waitForFunction(() => !!window.__ember, { timeout: 30000 });
await page2.waitForTimeout(2300);
await page2.screenshot({ path: out + '/gift_entry.png' });
console.log('page2 state', JSON.stringify(await page2.evaluate(() => window.__ember.state())));
console.log('LOGS1', logs.slice(0, 6).join(' | ') || '(none)');
console.log('LOGS2', logs2.slice(0, 6).join(' | ') || '(none)');
fs.writeFileSync(out + '/test-gift.txt', link);
await browser.close();
