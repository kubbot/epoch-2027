// Run against the built site. Check the actual title, controls, language-specific
// gifts and a second cold, offline navigation, including the credits.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const root = (process.env.EMBER_BASE || 'http://127.0.0.1:5274').replace(/\/+$/, '') + '/';
const editions = [
  ['zh', 'zh-CN', '', '看烟花', '飞得比以往更远', '给人类的回信'],
  ['en', 'en', 'en.html', 'Play the film', 'farther than ever', 'A reply to humanity'],
  ['ja', 'ja', 'ja.html', '上映を始める', '史上最も遠く', '人類への返事'],
];
const browser = await chromium.launch({ channel: 'chrome', args: [
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=document-user-activation-required',
] });
try {
  const context = await browser.newContext({ viewport: { width: 375, height: 760 },
    isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.on('pageerror', err => errors.push(err.message));
  await context.routeWebSocket(/^wss:/, socket => { errors.push('Unexpected relay'); socket.close(); });
  const go = async url => {
    const response = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    assert(response.ok());
    await page.waitForFunction(() => !!window.__ember || !!window.__emberError);
    assert.equal(await page.evaluate(() => window.__emberError ?? ''), '');
  };
  const tap = selector => page.locator(selector).tap();
  const text = selector => page.locator(selector).textContent();
  for (const [id, language, path, play, opening, letter] of editions) {
    await go(root + path);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 120000 });
    assert.equal(await page.locator('html').getAttribute('lang'), language);
    assert.equal((await text('#btn-start')).trim(), play);
    assert.equal(await page.locator('#entry button:visible').count(), 2);
    assert.equal(await text('#chapters h2'), letter);
    assert.equal(await page.locator('#chapter-list button').count(), 7);
    await tap('#entry-more');
    assert.equal(await page.locator('.languages a[aria-current]').getAttribute('lang'), id);
    await tap('#btn-customize');
    await page.fill('#g-name', 'Noa');
    await tap('#btn-generate');
    await page.waitForSelector('#gift-result:not([hidden])');
    const gift = new URL(await text('#link-box'));
    assert(gift.hash.startsWith('#g='));
    assert.equal(gift.pathname, new URL(root + path).pathname);
    await page.goto('about:blank'); // A recipient opens this URL in a new document.
    await go(gift.href);
    assert.match(await text('#gift-dedication'), /Noa/);
    assert(await page.locator('#entry').isHidden());
    await tap('#gift-share');
    const other = id === 'ja' ? 'en' : 'ja';
    const next = page.locator('#gift-languages a[lang=' + other + ']');
    assert.equal(new URL(await next.getAttribute('href')).hash, gift.hash);
    await next.tap();
    await page.waitForFunction(lang => document.documentElement.lang === lang &&
      !!window.__ember && document.querySelector('#entry-title').textContent.includes('Noa'), other);
    await go(root + path);
    await tap('#btn-start');
    await page.waitForFunction(() => window.__ember.audio.voiceLevel > .01);
    assert((await text('.year-title')).includes(opening));
    await page.waitForFunction(() => document.querySelector('#hud').classList.contains('quiet'));
    await page.touchscreen.tap(162, 290);
    await page.waitForFunction(() => !document.querySelector('#hud').classList.contains('quiet'));
    await tap('#chapters-open');
    await tap('#play-free');
    await page.waitForFunction(() => window.__ember.state().free);
    await tap('#btn-year-list');
    await page.waitForSelector('#year-list .yrow');
    assert.equal(await page.locator('#year-list .yrow').count(), 53);
    if (id === 'en') assert.doesNotMatch((await text('#ui')).replace(await text('.languages'), ''), /[\p{Script=Han}\p{Script=Hiragana}]/u);
    assert.equal(await page.evaluate(() => document.querySelector('#year-list').scrollWidth <=
      document.querySelector('#year-list').clientWidth + 1), true, 'Week list overflow');
    console.log(id, 'menu, gift, language switch, narration, HUD, chapters and 53 weeks passed');
  }
  await (await context.newCDPSession(page)).send('Network.clearBrowserCache');
  await context.setOffline(true);
  for (const [id, language, path, play] of editions) {
    await go(root + path);
    assert.equal(await page.locator('html').getAttribute('lang'), language);
    assert.equal((await text('#btn-start')).trim(), play);
    const photo = await page.locator('#photo-credits').getAttribute('href');
    const response = await page.goto(new URL(photo, root).href);
    assert(response?.fromServiceWorker());
    assert.match(await text('body'), /Dennis Wong/);
    console.log(id, 'offline film and credits passed');
  }
  await context.setOffline(false);
  const fallback = await context.newPage();
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind, ...opts) {
      return kind === 'webgl2' ? null : original.call(this, kind, ...opts);
    };
  });
  await fallback.goto(root + 'ja.html');
  await fallback.waitForSelector('#fatal a');
  assert.equal(await fallback.locator('#fatal a').getAttribute('href'), './first-light.mp4');
  assert.match(await fallback.locator('#fatal a').innerText(), /予告編/);
  const clip = await context.request.get(root + 'first-light.mp4', { headers: { Range: 'bytes=0-127' } });
  assert(clip.ok());
  assert.equal((await clip.body()).subarray(4, 8).toString(), 'ftyp');
  console.log('Non-WebGL fallback and playable trailer container passed');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
