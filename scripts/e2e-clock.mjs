// Exercise real Chrome's gesture requirement, held reading and frozen HDR frames.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { join } from 'node:path';
const out = process.env.DEV_ARTIFACT_DIR || '.shots';
const browser = await chromium.launch({ channel: 'chrome', args: [
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=document-user-activation-required',
] });
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const base = process.env.EMBER_BASE || 'http://127.0.0.1:5273';
  await page.goto(base + '/?q=high&auto=1&t=3.4');
  await page.waitForFunction(() => window.__ember?.state().time > 5);
  const state = () => page.evaluate(() => {
    const e = window.__ember;
    return { time: e.state().time, ctx: e.audio.ctx?.state, phase: e.state().phase, muted: e.state().muted };
  });
  const before = await state();
  assert.equal(before.ctx, 'suspended', 'Chrome did not enforce the autoplay restriction');
  await page.mouse.move(164, 325);
  await page.locator('#hud-sound').click();
  await page.waitForFunction(() => window.__ember.audio.ctx?.state === 'running');
  const audible = await state();
  assert.equal(audible.muted, false);
  await page.waitForTimeout(650);
  assert((await state()).time > audible.time + .4, 'transport froze on delayed unlock');
  const read = page.locator('#yc-read');
  await read.hover();
  await page.mouse.down();
  await page.waitForFunction(() => window.__ember.audio.ctx?.state === 'suspended');
  const held = await state();
  await page.waitForTimeout(540);
  assert.equal((await state()).time, held.time);
  assert.equal(await read.getAttribute('aria-pressed'), 'true');
  await page.mouse.up();
  await page.waitForFunction(() => window.__ember.audio.ctx?.state === 'running');
  await page.waitForTimeout(420);
  assert((await state()).time > held.time + .2);
  await page.locator('#hud-replay').click();
  await page.waitForFunction(() => window.__ember.state().time < 2);
  assert.equal((await state()).phase, 'year');
  await page.evaluate(async () => {
    const e = window.__ember;
    await e.director.setGift({ name: '一路同行的你', blessing: '愿每一次出发都有想去的地方每一次团聚都有想见的人每一个平常的日子都有好消息和好天气' });
    e.seek(207.34);
  });
  await page.waitForTimeout(650);
  await page.screenshot({ path: join(out, 'long-blessing.png') });
  // Playwright crops the composited page to the element's bounds. Keep
  // the CSS progress bar / caption fades out of the WebGL comparison.
  await page.addStyleTag({ content: '#ui { visibility: hidden !important }' });
  const canvas = page.locator('#stage');
  await page.evaluate(() => window.__ember.seek(219.05));
  const frame = await canvas.screenshot({ path: join(out, 'frozen.png') });
  await page.waitForTimeout(400);
  assert(frame.equals(await canvas.screenshot({ path: join(out, 'frozen-later.png') })), 'frozen exposure drifted');
  await page.evaluate(() => window.__ember.seek(219.05));
  assert(frame.equals(await canvas.screenshot({ path: join(out, 'frozen-seek.png') })), 'seek did not reproduce frame');
  assert.deepEqual(errors, []);
  console.log({ initial: before.ctx, unlocked: audible.ctx, held: held.ctx,
    replay: true, stableExposure: true, deterministic: true });
} finally {
  await browser.close();
}
