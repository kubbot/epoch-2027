// Real taps, chapter navigation, speech alignment and opt-in gift rooms.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const base = (process.env.EMBER_BASE || 'http://127.0.0.1:5273').replace(/\/+$/, '');
const browser = await chromium.launch({ channel: 'chrome', args: [
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=document-user-activation-required',
] });

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  let connections = 0;
  await ctx.routeWebSocket(/^wss:/, socket => { connections++; socket.close(); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base + '/?q=high', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => !!window.__ember);
  const state = () => page.evaluate(() => window.__ember.state());
  const chapters = page.locator('#chapter-list button');
  const tap = async id => {
    if (id === 'chapters-open') await page.touchscreen.tap(195, 325);
    await page.locator('#' + id).tap();
  };
  const hear = (text, future) => page.waitForFunction(([text, future]) => {
    const line = document.querySelector('#captions .cap.visible');
    return line?.textContent.includes(text) && line.classList.contains('future') === future &&
      window.__ember.audio.voiceLevel > .01;
  }, [text, future], { timeout: 15000 });
  assert.equal(await chapters.count(), 7);
  await tap('entry-more');
  await tap('btn-letter');
  await hear('地球', false);
  assert((await state()).globalTime >= 76.14);
  await tap('chapters-open');
  await page.waitForFunction(() => window.__ember.audio.ctx.state === 'suspended');
  const paused = await state();
  await page.waitForTimeout(350);
  assert.equal((await state()).globalTime, paused.globalTime);
  await page.keyboard.press('Escape');
  await page.waitForFunction(t => window.__ember.state().globalTime > t + .15, paused.globalTime);
  await tap('chapters-open');
  await chapters.nth(5).tap();
  await hear('公交车', true);
  assert((await state()).globalTime > 178);
  await tap('chapters-open');
  await chapters.nth(6).tap();
  await page.waitForFunction(() => window.__ember.state().globalTime >= 196);
  await tap('chapters-open');
  await tap('play-free');
  await page.waitForFunction(() => window.__ember.state().free);
  const create = async duo => {
    await tap('btn-gift-open');
    assert.equal(await page.isChecked('#g-duo'), false);
    await page.fill('#g-name', '星星');
    if (duo) await page.check('#g-duo');
    await tap('btn-generate');
    await page.waitForSelector('#gift-result:not([hidden])');
    await page.locator('#link-details summary').tap();
    const link = await page.innerText('#link-box');
    assert.equal(new URL(link).origin, new URL(base).origin);
    assert(link.includes('#g='));
    const room = (await state()).room;
    assert.equal(Boolean(room), duo);
    if (duo) assert.equal(await page.evaluate(() => window.__ember.duo.room.name), '');
    await page.locator('#sheet button[data-close]').tap();
    await page.waitForSelector('#sheet', { state: 'hidden' });
    return room;
  };
  await create(false);
  assert.equal(connections, 0);
  assert.notEqual(await create(true), await create(true));
  await create(false);
  assert.equal(await page.evaluate(() => window.__ember.duo.connected), false);
  assert.deepEqual(errors, []);
  console.log('Letter shortcut, pause/resume, future caption with voice, finale, free play and opt-in rooms passed');
} finally {
  await browser.close();
}
