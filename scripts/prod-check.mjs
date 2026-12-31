import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const out = process.env.DEV_ARTIFACT_DIR || '.shots';
const base = (process.env.EMBER_BASE || 'http://127.0.0.1:5274').replace(/\/+$/, '') + '/';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required',
] });

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  async function open(url, offline) {
    const page = await ctx.newPage();
    page.on('requestfailed', req => console.warn(req.url(), req.failure()?.errorText));
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    const delivered = new Set();
    page.on('response', r => {
      if (r.fromServiceWorker() && r.ok()) delivered.add(r.request().resourceType());
    });
    const document = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    assert(document?.ok(), 'Page failed to load: ' + document?.status());
    try {
      await page.waitForFunction(() => !!window.__ember || !!window.__emberError);
    } catch (error) {
      console.error({ url, offline, errors, delivered: [...delivered] });
      throw error;
    }
    assert.equal(await page.evaluate(() => window.__emberError || null), null);
    assert.equal(await page.evaluate(() => navigator.onLine), !offline);
    if (offline) {
      for (const type of ['document', 'script', 'stylesheet', 'font']) {
        assert(delivered.has(type), 'Offline worker did not serve ' + type);
      }
    }
    return page;
  }

  const first = await open(base + '?q=high', false);
  await first.waitForFunction(() => navigator.serviceWorker?.controller?.state === 'activated', null, { timeout: 120000 });
  const shell = await first.evaluate(async () => {
    const { scope } = await navigator.serviceWorker.ready;
    const prefix = 'epoch-2027:' + encodeURIComponent(scope) + ':';
    const keys = (await caches.keys()).filter(k => k.startsWith(prefix));
    if (keys.length !== 1) throw new Error('Expected one installed release, got ' + keys.join(', '));
    const requests = await (await caches.open(keys[0])).keys();
    return { scope, version: keys[0].slice(prefix.length), urls: requests.map(r => r.url) };
  });
  assert.equal(shell.scope, base);
  assert(shell.urls.includes(base));
  assert.equal(shell.urls.filter(url => url.endsWith('.bin')).length, 1);
  assert(shell.urls.every(url => url.startsWith(base) && !new URL(url).search));
  assert.equal(shell.urls.filter(url => url.endsWith('.mp3')).length, 3);
  assert.equal(shell.urls.filter(url => url.endsWith('.webp')).length, 11);
  for (const name of ['photography.html', 'photography-ja.html', 'photography-en.html', 'en.html', 'ja.html', 'THIRD_PARTY_NOTICES.md']) assert(shell.urls.includes(base + name));
  console.log('First visit:', shell.scope, shell.version, shell.urls.length, 'cached files');
  await first.click('#btn-start');
  await first.waitForFunction(() => window.__ember.state().playing && window.__ember.state().globalTime > 1);
  await first.evaluate(() => window.__ember.seek(window.__ember.director.totalDuration - 12.8));
  await first.waitForTimeout(500);
  await first.screenshot({ path: join(out, 'prod_finale.png') });

  // Clear HTTP cache, close the only client, then reopen offline without a warm reload.
  await (await ctx.newCDPSession(first)).send('Network.clearBrowserCache');
  await first.close();
  await ctx.setOffline(true);
  const reopened = await open(base + '?q=low', true);
  assert.equal(await reopened.evaluate(() => window.__ember.state().quality), 'low');
  await reopened.click('#btn-start');
  await reopened.waitForFunction(() => window.__ember.state().playing && window.__ember.state().globalTime > 1);
  await reopened.waitForFunction(() => window.__ember.audio.voiceLevel > .01, null, { timeout: 2500 });
  await reopened.evaluate(() => window.__ember.audio.prepareNarration());
  assert.equal(await reopened.evaluate(async () => (await window.__ember.renderer.scenery.ready()).length), 11);
  assert.equal(await reopened.evaluate(() => window.__ember.audio.recordings.size), 32);
  assert.equal(await reopened.evaluate(() => window.__ember.audio.orchestra.size), 3);
  assert.deepEqual(errors, []);
  console.log('Offline reopen and playback passed');
} finally {
  await browser.close();
}
