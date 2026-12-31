// Produce three actual browser downloads for a private proof or a local draft.
// All names are fictional. Nothing leaves the preview origin.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = (process.env.EMBER_BASE || 'http://127.0.0.1:5274').replace(/\/+$/, '') + '/';
const dir = process.env.DEV_ARTIFACT_DIR || '.shots';
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: [
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist',
] });
try {
  for (const [id, path, name, wish] of [
    ['zh', '', '小满', '零点，一起看烟花吗？'],
    ['en', 'en.html', 'Mia', 'Fireworks at midnight, just us?'],
    ['ja', 'ja.html', '美咲', '午前0時、一緒に花火を見ない？'],
  ]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
    await page.routeWebSocket(/^wss:/, ws => ws.close());
    page.on('pageerror', err => console.error(err));
    await page.goto(root + path + '?gift=1');
    await page.fill('#g-name', name);
    await page.fill('#g-blessing', wish);
    await page.click('#btn-generate');
    await page.click('#btn-video');
    await page.waitForSelector('#video-making:not([hidden]), #video-ready:not([hidden]), #video-note:not([hidden])');
    await page.waitForSelector('#video-making[hidden]', { state: 'attached', timeout: 240000 });
    assert(await page.isVisible('#download-video'), await page.textContent('#video-note'));
    const download = page.waitForEvent('download');
    await page.click('#download-video');
    const item = await download;
    const target = dir + '/gift-' + id + (item.suggestedFilename().endsWith('mp4') ? '.mp4' : '.webm');
    await item.saveAs(target);
    const size = fs.statSync(target).size;
    assert(size > 100000);
    console.log(id, size, target);
    await page.close();
  }
} finally { await browser.close(); }
