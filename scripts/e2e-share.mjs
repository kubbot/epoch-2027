// Two independent documents, real taps and download. The OS share picker and
// public relays are deliberately unavailable to this isolated rehearsal.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base = (process.env.EMBER_BASE || 'http://127.0.0.1:5274').replace(/\/+$/, '');
const dir = process.env.DEV_ARTIFACT_DIR || '.shots';
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: [
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist',
  '--autoplay-policy=document-user-activation-required',
] });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  let connections = 0;
  const errors = [];
  await ctx.routeWebSocket(/^wss:/, ws => { connections++; ws.close(); });
  await ctx.addInitScript(() => {
    window.captures = [];
    Object.defineProperties(navigator, {
      share: { value: async ({ files, url }) => {
        window.captures.push(files ? { size: files[0].size, type: files[0].type, url } : { url });
        throw new DOMException('Cancelled by recipient', 'AbortError');
      } },
      canShare: { value: data => data.files?.[0] instanceof File },
      clipboard: { value: { writeText: async () => { window.copied = true; } } },
    });
  });
  const newPage = async () => {
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    p.on('request', req => {
      if (req.url().includes('#g=') || req.url().includes(encodeURIComponent('小满'))) errors.push('Gift in request');
    });
    return p;
  };
  const shot = async (page, id) => page.screenshot({ path: dir + '/' + id + '.jpg', quality: 92 });
  const stage = p => p.evaluate(() => window.__ember.state());
  const ready = p => p.waitForFunction(() => !!window.__ember);
  const a = await newPage();
  await a.goto(base + '/?gift=1');
  await ready(a);
  await a.fill('#g-name', '小满');
  await a.locator('#blessing-ideas button').first().tap();
  await a.fill('#g-sender', '阿澈');
  await a.check('#g-duo');
  await a.waitForTimeout(450);
  await shot(a, 'create');
  await a.tap('#btn-generate');
  await a.waitForSelector('#gift-result:not([hidden])');
  await a.waitForTimeout(400);
  await shot(a, 'share');
  const link = await a.textContent('#link-box');
  assert(link.includes('#g=') && !link.includes('?gift'));
  await a.tap('#btn-share');
  assert.equal(await a.evaluate(() => window.captures[0].url), link);
  assert.equal(await a.evaluate(() => window.copied), undefined);
  await a.tap('#btn-preview');
  await a.waitForSelector('#sheet', { state: 'hidden' });
  const initialConnections = connections;
  const b = await newPage();
  await b.goto(link);
  await ready(b);
  assert((await stage(b)).time >= 131);
  assert((await stage(b)).muted && !(await stage(b)).room);
  await b.waitForTimeout(1300);
  await shot(b, 'open');
  assert.equal((await stage(b)).giftName, '小满');
  assert.equal(await b.isVisible('#entry'), false);
  await b.tap('#gift-sound');
  await b.waitForFunction(() => !window.__ember.state().muted && window.__ember.audio.ctx.state === 'running');
  await b.waitForFunction(() => document.querySelector('#hud').classList.contains('quiet'));
  await b.tap('#gift-dedication');
  await b.waitForSelector('#gift-result:not([hidden])', {timeout: 2500});
  assert(await b.evaluate(() => document.querySelector('#hud').classList.contains('quiet')));
  assert.match(await b.textContent('#result-wish'), /零点/);
  assert.equal(await b.textContent('#link-box'), link);
  assert.equal((await stage(b)).room, '');
  await b.tap('#btn-new');
  assert.equal(await b.inputValue('#g-name'), '');
  assert.equal(await b.inputValue('#g-blessing'), '');
  assert.equal(await b.inputValue('#g-sender'), '');
  assert.equal(await b.isChecked('#g-duo'), false);
  await b.tap('#sheet button[data-close]');
  await b.waitForSelector('#sheet', { state: 'hidden' });
  await b.tap('#duo-action');
  await b.tap('#duo-consent [value=join]');
  await a.waitForFunction(() => window.__ember.duo.canReplay, undefined, {timeout: 12000});
  await b.waitForFunction(() => window.__ember.duo.canReplay);
  assert.equal((await stage(a)).room, (await stage(b)).room);
  await a.tap('#duo-action');
  await b.waitForFunction(() => window.__ember.duo.replayState === 'invited');
  await a.tap('#duo-cancel');
  await b.waitForFunction(() => window.__ember.duo.replayState === 'idle');
  await b.tap('#duo-action');
  await a.waitForFunction(() => window.__ember.duo.replayState === 'invited');
  await a.tap('#duo-action');
  await b.waitForFunction(() => window.__ember.duo.replayState === 'countdown');
  await shot(b, 'duo');
  await Promise.all([a,b].map(p => p.waitForFunction(() => window.__ember.duo.replayState === 'idle'
    && window.__ember.state().time < 134, undefined, {timeout: 7000})));
  const gap = Math.abs((await stage(a)).time - (await stage(b)).time);
  assert(gap < .75, 'local replay gap ' + gap);
  console.log('Two documents: consent, cancel, mutual replay, isolated gap', gap, 'mocked sockets', connections, initialConnections);
  await a.close();
  await b.waitForFunction(() => window.__ember.state().time > 141);
  await shot(b, 'dedication');
  await b.tap('#gift-hotspot');
  assert.equal(await b.textContent('#link-box'), link);
  await b.tap('#btn-video');
  await b.tap('#btn-cancel-video');
  await b.tap('#btn-video');
  await b.waitForSelector('#download-video', { timeout: 180000 });
  await shot(b, 'ready');
  const download = b.waitForEvent('download');
  await b.tap('#download-video');
  const saved = await download;
  const file = dir + '/' + saved.suggestedFilename();
  await saved.saveAs(file);
  await b.tap('#btn-share-video');
  const capture = await b.evaluate(() => window.captures.at(-1));
  assert(!capture.url);
  assert.equal(capture.size, fs.statSync(file).size);
  assert(!await b.evaluate(() => window.copied));
  await b.tap('#btn-edit');
  assert(await b.isHidden('#video-ready'));
  assert.equal(await b.getAttribute('#download-video', 'href'), null);
  assert.equal(await b.inputValue('#g-name'), '小满');
  assert.deepEqual(errors, []);
  console.log('Direct entry, sound, copy boundary, new recipient, cancel, video file handoff and edit passed', capture);
} finally { await browser.close(); }
