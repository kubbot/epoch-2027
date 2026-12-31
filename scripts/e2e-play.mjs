import { chromium } from 'playwright-core';
import fs from 'node:fs';
const out = process.env.DEV_ARTIFACT_DIR || '.shots';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errors = [];
const hook = (p, tag) => {
  p.on('pageerror', (e) => errors.push(tag + ' pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(tag + ' console: ' + m.text()); });
};

// ---------- Flow A: free mode interactions ----------
// Rehearse with the browser's local BroadcastChannel on an isolated run.
if (process.env.LOCAL_DUO) await ctx.routeWebSocket(/^wss:/, ws => ws.close());
const page = await ctx.newPage();
hook(page, 'A');
await page.goto((process.env.EMBER_BASE || 'http://127.0.0.1:5273') + '/?q=high&auto=1&t=212.74', { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction(() => !!window.__ember, { timeout: 30000 });
await page.waitForFunction(() => window.__ember.state().free, { timeout: 15000 });
await page.waitForTimeout(1400);
console.log('A free state', JSON.stringify(await page.evaluate(() => window.__ember.state())));
await page.screenshot({ path: out + '/play_free_base.png' });
// 2026 week list sheet
await page.click('#btn-year-list');
await page.waitForTimeout(600);
console.log('year rows:', await page.evaluate(() => document.querySelectorAll('#year-list .yrow').length));
await page.screenshot({ path: out + '/year_sheet.png' });
await page.click('#year-sheet .icon-btn[data-year-close]');
await page.waitForTimeout(350);

// tap to fire
await page.mouse.move(210, 400);
await page.mouse.down();
await page.waitForTimeout(90);
await page.mouse.up();
await page.waitForTimeout(1350);
await page.screenshot({ path: out + '/play_free_tap.png' });
console.log('A after tap', JSON.stringify(await page.evaluate(() => ({ t: window.__ember.director.time }))));

// long-press charge
await page.mouse.move(150, 430);
await page.mouse.down();
await page.waitForTimeout(1500);
const chargeInfo = await page.evaluate(() => ({ charge: window.__ember.director.charge, holding: window.__ember.director.chargeHolding }));
console.log('A charging', JSON.stringify(chargeInfo));
await page.screenshot({ path: out + '/play_free_charge.png' });
await page.mouse.up();
await page.waitForTimeout(1200);
await page.screenshot({ path: out + '/play_free_mega.png' });

// AI prompt
await page.click('#ai-input');
await page.fill('#ai-input', '金色柳雨，落得慢一点');
await page.press('#ai-input', 'Enter');
await page.waitForTimeout(1900);
console.log('A ai card:', await page.textContent('#ai-card-title'), '|', await page.textContent('#ai-card-note'));
await page.screenshot({ path: out + '/play_free_ai.png' });
console.log('A audio', await page.evaluate(() => ({ state: window.__ember.audio.ctx && window.__ember.audio.ctx.state, t: window.__ember.director.time, fps: window.__ember.state().fps })));

// ---------- Flow B: duo with gift link ----------
const link = fs.readFileSync(out + '/test-gift.txt', 'utf8').trim();
const p1 = await ctx.newPage(); const p2 = await ctx.newPage();
hook(p1, 'B1'); hook(p2, 'B2');
await p1.goto(link, { waitUntil: 'load' }); await p1.waitForFunction(() => !!window.__ember, { timeout: 30000 });
await p2.goto(link, { waitUntil: 'load' }); await p2.waitForFunction(() => !!window.__ember, { timeout: 30000 });
await p1.evaluate(() => window.__ember.start(212.74));
await p2.evaluate(() => window.__ember.start(212.74));
await p1.waitForFunction(() => window.__ember.state().free, { timeout: 15000 });
await p2.waitForFunction(() => window.__ember.state().free, { timeout: 15000 });
await p1.waitForTimeout(2500);
console.log('B peer online p1/p2:', await p1.evaluate(() => window.__ember.state().peerOnline), await p2.evaluate(() => window.__ember.state().peerOnline));

// p1 fires -> p2 should show toast + receive
await p1.mouse.click(200, 390);
await p2.waitForTimeout(900);
console.log('B toast on p2:', await p2.textContent('#toast'), 'visible=', await p2.evaluate(() => document.querySelector('#toast').classList.contains('visible')));
await p2.screenshot({ path: out + '/duo_peer_fire.png' });

// both hold to resonate
await p1.mouse.move(195, 350); await p2.mouse.move(195, 350);
await p1.mouse.down();
await p2.mouse.down();
await p1.waitForTimeout(1700);
const duoState = await Promise.all([p1, p2].map((p) => p.evaluate(() => ({ both: window.__ember.state().free && window.__ember.director.charge >= 0.98, fusion: !!window.__ember.director.fusion, toast: document.querySelector('#toast').textContent }))));
console.log('B duo during hold:', JSON.stringify(duoState));
await p1.screenshot({ path: out + '/duo_fusion.png' });
await p2.screenshot({ path: out + '/duo_fusion_p2.png' });
await p1.mouse.up(); await p2.mouse.up();
await p1.waitForTimeout(700);
await p2.close(); await p1.close();
console.log('ERRORS:', errors.slice(0, 10).join('\n') || '(none)');
await browser.close();
