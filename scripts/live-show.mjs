// Real-time playback QA, including DOM captions, audio clock and all RAFs.
// Set RECORD=1 to retain a timestamped JPEG sequence for the full performance.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const root = process.env.DEV_ARTIFACT_DIR;
assert(root, 'Set DEV_ARTIFACT_DIR to the test output directory');
const start = Number(process.argv[2] || 0);
const end = Number(process.argv[3] || 220.14);
const record = process.env.RECORD === '1';
const output = join(root, 'live-' + start);
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: [
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required',
] });
try {
  const viewport = record ? { width: 720, height: 1280 } : { width: 360, height: 640 };
  const page = await browser.newPage({ viewport,
    isMobile: true, hasTouch: true, deviceScaleFactor: record ? 1 : 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.goto((process.env.EMBER_BASE || 'http://127.0.0.1:5273') + '/?q=high');
  await page.waitForFunction(() => window.__ember || window.__emberError);
  assert.equal(await page.evaluate(() => !!window.__emberError), false);
  assert.match(await page.title(), /EPOCH 2027/);
  assert.equal(await page.locator('vite-error-overlay').count(), 0);
  const session = await page.context().newCDPSession(page);
  const stamps = [];
  if (record) {
    // Chrome screencast records CSS pixels. Double fixed sizes for the 720p
    // export so it matches 360 x 640 @2x; viewport units already scale.
    const rules = await page.evaluate(() => Array.from(document.styleSheets)
      .flatMap(sheet => Array.from(sheet.cssRules, rule => rule.cssText)).join('\n'));
    await page.addStyleTag({ content: rules.replace(/(\d*\.?\d+)px/g, (_, n) => (2 * Number(n)) + 'px') });
    await page.addStyleTag({ content: '#hud, #yc-read, #freeui { display:none !important }' });
    session.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      session.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
      const index = stamps.length;
      stamps.push(metadata.timestamp);
      writeFileSync(join(output, index + '.jpg'), Buffer.from(data, 'base64'));
    });
    await session.send('Page.startScreencast', { format: 'jpeg', maxWidth: 720, maxHeight: 1280, quality: 95, everyNthFrame: 1 });
  }
  const result = await page.evaluate(async ([start, end]) => {
    const e = window.__ember;
    await e.start(start);
    const samples = [], weeks = new Set(), speech = new Set();
    const startWall = performance.now();
    while (true) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      const s = e.state(), clock = e.audio.scoreTime(s.phase);
      const now = performance.timeOrigin + performance.now();
      if (s.globalTime > start && clock !== null) {
        samples.push([now, s.globalTime, clock - s.time, s.resScale]);
        if (e.audio.voiceLevel > .01) {
          const line = document.querySelector('#captions .cap.visible');
          if (s.phase === 'year') speech.add(s.time < 3.4 ? 'intro' : s.time >= 71.24 ? 'outro' : document.querySelector('#month-date').textContent);
          else if (line) speech.add(line.textContent);
        }
        if (s.phase === 'year' && s.time >= 3.4 && s.time < 71.24) weeks.add(1 + Math.floor((s.time - 3.4) / 1.28));
      }
      if (s.globalTime >= end || performance.now() - startWall > (end - start + 10) * 1000) {
        return { samples, weeks: weeks.size, voiced: speech.size, state: s, audio: e.audio.ctx?.state };
      }
    }
  }, [start, end]);
  if (record) await session.send('Page.stopScreencast');
  const { samples, weeks, state, audio } = result;
  const percentile = (values, p) => values.sort((a, b) => a - b)[Math.floor(values.length * p)];
  const drift = samples.map(s => Math.abs(s[2]) * 1000);
  const duration = samples.at(-1)[0] - samples[0][0];
  const summary = { start, end, frames: samples.length, captures: stamps.length, weeks, voiced: result.voiced,
    avgFps: (samples.length - 1) * 1000 / duration, p99DriftMs: percentile(drift, .99),
    maxDriftMs: Math.max(...drift), audio, errors, finished: state.globalTime, minScale: Math.min(...samples.map(s => s[3])) };
  writeFileSync(join(output, 'timing.json'), JSON.stringify({ summary, samples, stamps }));
  console.log(JSON.stringify(summary));
  assert.deepEqual(errors, []);
  assert.equal(audio, 'running');
  assert(state.globalTime >= end);
  if (start === 0 && end >= 76.14) assert.equal(weeks, 53);
  if (start === 0 && end >= 220.14) assert.equal(result.voiced, 32);
  assert(summary.p99DriftMs < 40);
} finally {
  await browser.close();
}
