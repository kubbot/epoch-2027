// Start an unchanged production preview (or Vite). Use --help for examples.
// Each segment is encoded once, directly from Chrome's lossless compositor
// frames. Repeating a command after interruption reuses verified segments.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';

const { values: args } = parseArgs({ options: {
  help: { type: 'boolean' }, url: { type: 'string' }, out: { type: 'string' }, audio: { type: 'string' },
  start: { type: 'string' }, end: { type: 'string' }, width: { type: 'string' }, fps: { type: 'string' },
  segment: { type: 'string' }, crf: { type: 'string' },
} });
if (args.help) {
  console.log(`node scripts/export-film.mjs --url http://127.0.0.1:5274/ --out .shots/film.mp4 --audio .shots/score.wav
  --start 0 --end 5    Export frames with timestamps in [start,end), in seconds. Defaults to the whole show.
  --width 1080         Vertical 9:16. Use 720 for drafts.
  --fps 30             24, 25, 30, 50 or 60 fps. Motion is simulated at 60 Hz or higher.
  --crf 14             H.264 constant quality. Lower means higher quality.
  --segment 10         Save completed segments every 10 seconds beside the output. Rerun to resume.
  --audio score.wav    Optional full-length mix from scripts/audio-render.mjs, starting at time zero.`);
  process.exit(0);
}
const url = new URL(args.url || process.env.EMBER_BASE || 'http://127.0.0.1:5274/');
url.searchParams.set('q', 'high');
const output = resolve(args.out || join(process.env.DEV_ARTIFACT_DIR || '.shots', 'film.mp4'));
assert(output.endsWith('.mp4'), '--out must end in .mp4');
const width = Number(args.width ?? 1080), height = width * 16 / 9;
const fps = Number(args.fps ?? 30), crf = Number(args.crf ?? 14);
const segment = Math.round(Number(args.segment ?? 10) * fps);
assert([720, 1080].includes(width) && [24, 25, 30, 50, 60].includes(fps), 'Unsupported --width or --fps');
assert(Number.isInteger(crf) && crf >= 0 && crf <= 51 && Number.isSafeInteger(segment) && segment > 0);
const audio = args.audio && resolve(args.audio);
const frameAt = t => Math.ceil(t * fps - 1e-7);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const probe = file => JSON.parse(execFileSync('ffprobe', [
  '-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,nb_frames,avg_frame_rate,duration',
  '-of', 'json', file,
], { encoding: 'utf8' })).streams;
function verify(file, count, sound = false) {
  const streams = probe(file);
  const video = streams.find(s => s.codec_type === 'video');
  assert(video?.codec_name === 'h264' && video.width === width && video.height === height, 'Wrong video format');
  assert.equal(Number(video.nb_frames), count);
  assert.equal(video.avg_frame_rate, fps + '/1');
  assert(Math.abs(Number(video.duration) - count / fps) < .001);
  const track = streams.find(s => s.codec_type === 'audio');
  if (sound) assert(track?.codec_name === 'aac' && Math.abs(track.duration - video.duration) < .05, 'Audio duration mismatch');
  else assert(!track);
}

const viewport = { width: 360, height: 640 };
const scale = width / viewport.width;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--force-color-profile=srgb',
] });
try {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
  const session = await page.context().newCDPSession(page);
  const errors = [], resources = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  // Hash the assets actually served, so a newer build cannot silently inherit older frames.
  page.on('response', response => {
    const path = new URL(response.url()).pathname;
    if (!['document', 'script', 'stylesheet', 'font'].includes(response.request().resourceType()) ||
        path.startsWith('/@vite/')) return;
    resources.push(response.body().then(bytes => digest(bytes)).catch(error => { errors.push(error.message); }));
  });
  await page.addInitScript(() => {
    // The regular RAF loop would advance between captures and reduce resolution.
    window.requestAnimationFrame = () => 0;
    let seed = 2027;
    Math.random = () => {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      return (seed >>> 0) / 4294967296;
    };
  });
  await page.goto(url.href, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__ember || !!window.__emberError, undefined, { polling: 50 });
  await page.addStyleTag({ content: `
    #ui > :not(#yearui):not(#captions), #yc-read, .yc-read, #chapters, #entry, #hud, #freeui,
    #year-sheet {display:none!important}
    #yearui .month-extra {
      display:block; position:absolute; top:20vh; left:0; right:0; margin:0 auto;
      font-size:13px; line-height:1.55; padding-top:1.1vh; text-shadow:0 1px 6px #000;
    }
    #yearui *, #captions * {transition:none!important;animation-play-state:paused!important}
  ` });
  const duration = await page.evaluate(async ({ scale, fps }) => {
    if (window.__emberError) throw Error(window.__emberError);
    const { director: d, renderer, ui } = window.__ember;
    renderer.resize(innerWidth, innerHeight, scale);
    ui.hideEntryImmediate();
    // One reset only. Drive the normal cue queue, physics, trails and UI by
    // absolute simulation ticks. Audio is mixed separately at original speed.
    d.debugSeek(0);
    d.playing = true;
    d.fastForward = true;
    d.haptic = () => {};
    const substeps = Math.ceil(60 / fps);
    let tick = 0;
    const card = document.querySelector('#year-card');
    const detail = document.querySelector('#month-detail');
    const extra = document.querySelector('#month-extra');
    let month = '';
    window.renderFilmFrame = (frame, capture) => {
      const last = frame * substeps;
      for (; tick <= last; tick++) {
        const target = tick / (substeps * fps);
        const dt = target - d.globalTime();
        if (dt > 0) d.step(dt);
        // The year-to-main handoff resets the clock to the chapter boundary.
        const remainder = target - d.globalTime();
        if (remainder > 1e-7) d.step(remainder);
        if (Math.abs(target - d.globalTime()) > 1e-6) throw Error('Clock drift at ' + target);
        renderer.render(d.buildFrame(), !capture || tick < last);
        if (tick % substeps !== 0) continue;
        ui.update(d);
        // The live player reveals the second story on hold. In the film
        // reserve that space only when it clears both the title and safe edge.
        if (extra && !card.hidden && month !== extra.textContent) {
          month = extra.textContent;
          const rect = extra.getBoundingClientRect();
          const fits = rect.top >= detail.getBoundingClientRect().bottom + 5 &&
            rect.bottom < innerHeight * .97 && extra.scrollWidth <= extra.clientWidth;
          extra.style.visibility = fits ? 'visible' : 'hidden';
        }
      }
      if (renderer.gl.isContextLost() || renderer.gl.getError()) throw Error('WebGL failed at ' + frame);
    };
    await document.fonts.ready;
    return d.totalDuration;
  }, { scale, fps });
  const start = Number(args.start ?? 0), end = Number(args.end ?? duration);
  assert(0 <= start && start < end && end <= duration + 1e-6, 'Invalid interval for ' + duration + 's film');
  const first = frameAt(start), stop = frameAt(end);
  assert(stop > first, 'No frames in interval');
  if (audio) {
    const track = probe(audio).find(s => s.codec_type === 'audio');
    assert(track && Number(track.duration) + .001 >= end, 'Supply a full show mix beginning at time zero');
  }
  const source = (await Promise.all(resources)).sort();
  assert.deepEqual(errors, []);
  const build = digest(JSON.stringify([source, digest(readFileSync(new URL(import.meta.url))),
    browser.version(), url.href, width, fps, crf])).slice(0, 16);
  const dir = output + '.parts/' + build;
  mkdirSync(dir, { recursive: true });
  console.log({ output, width, height, fps, first, stop, build, audio: !!audio });
  const parts = [];
  let cursor = 0;
  const draw = (frame, capture) => page.evaluate(([i, show]) => window.renderFilmFrame(i, show), [frame, capture]);
  for (let from = first; from < stop; from += segment) {
    const to = Math.min(from + segment, stop);
    const part = from + '-' + to + '.mp4';
    const file = join(dir, part);
    parts.push('file ' + part + '\nduration ' + (to - from) / fps + '\n');
    if (existsSync(file)) {
      verify(file, to - from);
      console.log('Reusing', part);
      continue;
    }
    // Restore the cue queue and frame history after a cut or interrupted run.
    // No JPEGs or partial MP4 frames are ever used as simulation input.
    while (cursor < from) {
      cursor = Math.min(cursor + fps * 2, from);
      await draw(cursor - 1, false);
    }
    const partial = file + '.' + process.pid + '.partial.mp4';
    const encoder = spawn('ffmpeg', [
      '-v', 'error', '-nostdin', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-threads', '2', '-c:v', 'png', '-i', 'pipe:0',
      '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709', '-pix_fmt', 'yuv420p',
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
      '-c:v', 'libx264', '-preset', 'fast', '-crf', String(crf), '-video_track_timescale', String(fps * 1000),
      '-an', partial,
    ], { stdio: ['pipe', 'ignore', 'inherit'] });
    const closed = once(encoder, 'close');
    encoder.stdin.on('error', err => errors.push(err.message));
    const began = performance.now();
    try {
      for (let frame = from; frame < to; frame++) {
        await draw(frame, true);
        const { data } = await session.send('Page.captureScreenshot', {
          format: 'png', optimizeForSpeed: true, fromSurface: true, captureBeyondViewport: true,
          clip: { x: 0, y: 0, ...viewport, scale },
        });
        assert.deepEqual(errors, []);
        const png = Buffer.from(data, 'base64');
        assert(png.readUInt32BE(16) === width && png.readUInt32BE(20) === height, 'Unexpected compositor size');
        if (!encoder.stdin.write(png)) await once(encoder.stdin, 'drain');
        cursor = frame + 1;
        if ((frame + 1) % (fps * 2) === 0) console.log('Frame', frame + 1, '/', stop);
      }
      encoder.stdin.end();
      assert.equal((await closed)[0], 0, 'Encoding failed');
    } finally {
      if (encoder.exitCode === null) encoder.kill();
    }
    verify(partial, to - from);
    renameSync(partial, file);
    console.log('Saved', part, 'in', ((performance.now() - began) / 1000).toFixed(1), 'seconds');
  }

  const list = join(dir, first + '-' + stop + '.ffconcat');
  writeFileSync(list, 'ffconcat version 1.0\n' + parts.join(''));
  const target = join(dir, 'final-' + process.pid + '.mp4');
  execFileSync('ffmpeg', [
    '-nostdin', '-v', 'error', '-y', '-f', 'concat', '-safe', '1', '-i', list,
    ...(audio ? ['-ss', String(first / fps), '-t', String((stop - first) / fps), '-i', audio] : []),
    '-map', '0:v:0', '-c:v', 'copy', ...(audio ? ['-map', '1:a:0', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000'] : []),
    '-movflags', '+faststart', target,
  ]);
  verify(target, stop - first, !!audio);
  renameSync(target, output);
  console.log('Saved', output, stop - first, 'frames;', (stop - first) / fps, 'seconds');
} finally {
  await browser.close();
}
