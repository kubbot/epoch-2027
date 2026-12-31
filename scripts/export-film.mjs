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
  segment: { type: 'string' }, crf: { type: 'string' }, trailer: { type: 'boolean' },
} });
if (args.help) {
  console.log(`node scripts/export-film.mjs --url http://127.0.0.1:5274/ --out .shots/film.mp4 --audio .shots/score.wav
  --trailer            Render the 30-second First Light trailer at 30 fps with the same full mix.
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
// Source time and destination frame count for the 30-second cut. The first
// spoken line bridges a harbour, the volcanic cone and the snow ridge.
const teaser = [
  [0, 39], [15.1, 29], [30.4, 34], [81.3, 354], [199.2, 375], [217.833333, 69],
];
const audioEdits = [[0, 102], ...teaser.slice(3)];
const editFrames = args.trailer && teaser.flatMap(([at, count]) =>
  Array.from({ length: count }, (_, i) => frameAt(at) + i));
if (args.trailer) {
  assert(fps === 30 && !args.start && !args.end, 'Trailer uses a fixed 30-second edit at 30 fps');
  assert.equal(editFrames.length, 900);
  assert.equal(audioEdits.reduce((n, [,count]) => n + count, 0), editFrames.length);
}
function audioInput(first, stop) {
  if (!audio) return [];
  if (!args.trailer) return ['-ss', String(first / fps), '-t', String((stop - first) / fps), '-i', audio];
  const fades = audioEdits.map(([at, count], i) => {
    const fade = i === audioEdits.length - 1 ? .42 : .09;
    return '[1:a]atrim=start=' + at + ':duration=' + count / fps +
      ',asetpts=PTS-STARTPTS,afade=t=in:d=0.025,afade=t=out:st=' + (count / fps - fade) + ':d=' + fade + '[a' + i + ']';
  });
  const tracks = audioEdits.map((_, i) => '[a' + i + ']').join('');
  return ['-i', audio, '-filter_complex', fades.join(';') + ';' + tracks + 'concat=n=' + fades.length + ':v=0:a=1[mix]'];
}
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
    if (!['document', 'script', 'stylesheet', 'font', 'image'].includes(response.request().resourceType()) ||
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
    #yearui .month-caption { bottom: 8.5vh }
    #yearui *, #captions * {transition:none!important;animation-play-state:paused!important}
  ` });
  if (args.trailer) {
    await page.addStyleTag({ content: `
      #yearui,#captions{display:none!important}
      #credit{position:fixed;inset:auto 0 6vh;padding-block:15vh 4vh;text-align:center;
        color:#fff0d5;letter-spacing:.39em;text-indent:.39em;font:400 17px var(--display);
        background:linear-gradient(transparent,#02091be6);opacity:0}
      #credit small{display:block;font:400 9px var(--sans);letter-spacing:.3em;margin-top:9px}
      #credit.silence{inset:42% 0 auto;padding:0;background:none;letter-spacing:.02em;
        text-indent:0;font:400 41px/1.3 var(--display);color:#fffaf0}
      #credit.silence small{color:#bdcde2;font-size:10px;letter-spacing:.23em}
    ` });
  }
  const duration = await page.evaluate(async ({ scale, fps, trailer }) => {
    if (window.__emberError) throw Error(window.__emberError);
    const { director: d, renderer, ui } = window.__ember;
    await renderer.scenery.ready();
    renderer.resize(innerWidth, innerHeight, scale);
    ui.hideEntryImmediate();
    // One reset only. Drive the normal cue queue, physics, trails and UI by
    // absolute simulation ticks. Audio is mixed separately at original speed.
    d.debugSeek(0);
    d.playing = true;
    d.fastForward = true;
    d.haptic = () => {};
    const credit = trailer && document.createElement('div');
    if (credit) {
      credit.id = 'credit';
      credit.className = 'silence';
      credit.innerHTML = '40 minutes<small>WITHOUT A SIGNAL</small>';
      document.body.append(credit);
    }
    const substeps = Math.ceil(60 / fps);
    let tick = 0;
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
      }
      if (credit && capture) {
        const s = frame / fps;
        if (s >= 217.8 && credit.className) {
          credit.className = '';
          credit.innerHTML = 'EPOCH 2027<small>JARVIS  /  CUBXXW</small>';
        }
        const fade = s < 217.8 ? Math.min((s - 81.6) / .5, (85.1 - s) / .6) : Math.min((s - 217.9) / .45, (220.14 - s) / .24);
        credit.style.opacity = String(Math.max(0, Math.min(1, fade)));
        document.body.style.opacity = String(Math.min(1, Math.max(0, (220.14 - s) / .35)));
      }
      if (renderer.gl.isContextLost() || renderer.gl.getError()) throw Error('WebGL failed at ' + frame);
    };
    await document.fonts.ready;
    return d.totalDuration;
  }, { scale, fps, trailer: args.trailer });
  const start = Number(args.start ?? 0), end = Number(args.end ?? duration);
  assert(0 <= start && start < end && end <= duration + 1e-6, 'Invalid interval for ' + duration + 's film');
  const first = frameAt(start), stop = editFrames ? editFrames.length : frameAt(end);
  assert(stop > first, 'No frames in interval');
  if (audio) {
    const track = probe(audio).find(s => s.codec_type === 'audio');
    assert(track && Number(track.duration) + .001 >= end, 'Supply a full show mix beginning at time zero');
  }
  const source = (await Promise.all(resources)).sort();
  assert.deepEqual(errors, []);
  const build = digest(JSON.stringify([source, digest(readFileSync(new URL(import.meta.url))),
    browser.version(), url.href, width, fps, crf, !!args.trailer])).slice(0, 16);
  const dir = output + '.parts/' + build;
  mkdirSync(dir, { recursive: true });
  console.log({ output, width, height, fps, first, stop, build, audio: !!audio });
  const parts = [];
  let cursor = 0;
  let previous = -1;
  const draw = async (frame, capture) => {
    const sourceFrame = editFrames ? editFrames[frame] : frame;
    // Keep the physical state continuous across cuts, even at the lunar blackout.
    while (sourceFrame - previous > 2 * fps) {
      previous += 2 * fps;
      await page.evaluate(i => window.renderFilmFrame(i, false), previous);
    }
    await page.evaluate(([i, show]) => window.renderFilmFrame(i, show), [sourceFrame, capture]);
    previous = sourceFrame;
  };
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
    ...audioInput(first, stop),
    '-map', '0:v:0', '-c:v', 'copy', ...(audio ? ['-map', args.trailer ? '[mix]' : '1:a:0', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000'] : []),
    '-metadata', 'title=EPOCH 2027 / JARVIS / CUBXXW',
    '-metadata', 'comment=Photo credits, sources & changes: https://epoch-2027.netlify.app/photography.html | City photographs (CC BY 2.0): Dennis Wong, Michael Elleray, Linh_rOm, Yoshikazu TAKADA, Benny Ang, sergejf. Khumbu Icefall and Hillary Step photographs and adapted shots: AngeliSherpa and Debasish biswas kolkata / Ortisa (CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/). Archive photography, reframed with motion, lighting and animation. Two original ImageGen views. Original images, score and narration by CUBXXW via ImageGen & Sound (CC BY 4.0 where licensable, https://creativecommons.org/licenses/by/4.0/).',
    '-movflags', '+faststart', target,
  ]);
  verify(target, stop - first, !!audio);
  renameSync(target, output);
  console.log('Saved', output, stop - first, 'frames;', (stop - first) / fps, 'seconds');
} finally {
  await browser.close();
}
