// DEV_ARTIFACT_DIR=<managed output> node scripts/audio-render.mjs
// Render the real score + director events into OfflineAudioContext. This checks
// sample levels and cue timing, not a phone's speaker or real-time frame pacing.
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const out = process.env.DEV_ARTIFACT_DIR;
assert(out, 'Set DEV_ARTIFACT_DIR to the external test output directory');
await mkdir(out, { recursive: true });
const origin = process.env.EPOCH_URL || 'http://127.0.0.1:5273';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  // An empty same-origin document keeps this check independent of the GPU.
  await page.route('**/audio-check.html', route => route.fulfill({ contentType: 'text/html', body: '<title>Audio check</title>' }));
  await page.goto(new URL('/audio-check.html', origin).href);
  const chunks = [];
  await page.exposeFunction('pushPCM', b64 => { chunks.push(Buffer.from(b64, 'base64')); });
  const result = await page.evaluate(async () => {
    // This isolated document does not get Vite's injected client.
    await import('/@vite/env');
    const { AudioEngine } = await import('/src/audio/engine.ts');
    const { Director } = await import('/src/show/director.ts');
    const { LETTER, TOTAL_DURATION, T, legacyToGlobal, globalToLegacy } = await import('/src/show/timeline.ts');
    const rate = 48000;
    const ctx = new OfflineAudioContext(2, Math.ceil((TOTAL_DURATION + 2) * rate), rate);
    const engine = new AudioEngine();
    engine.ctx = ctx;
    engine.buildGraph();
    await engine.prepareNarration();
    const cues = [];
    let t = 0, freeAt = Infinity;
    const noop = () => {};
    const stage = {
      resetTrails: noop, update: noop, sparks: { spawn: noop, clear: noop },
      fluid: { enabled: false, clear: noop, splat: noop },
      ribbons: { spawn: () => null, clear: noop },
    };
    const transport = {
      unlock: noop,
      startYearScore: start => engine.startYearScore(start),
      startFreeMusic: () => { freeAt = engine.yearBase + t + 0.25; },
      scoreTime: phase => phase === 'year' ? t : globalToLegacy(t),
      sfx(name, opts) {
        cues.push({ name, t, opts });
      },
      duck(gain, length) {
        engine.music.gain.setTargetAtTime(gain, engine.yearBase + t, Math.max(0.03, length / 3));
      },
    };
    const director = new Director(stage, transport);
    director.haptic = noop;
    await director.startShow(0);
    await Promise.resolve();
    if (engine.orchestra.size !== 3) throw new Error('Missing orchestral movement');
    if (engine.recordings.size !== LETTER.length) throw new Error('Incomplete narration');
    for (const [i, cue] of LETTER.entries()) {
      const buffer = await engine.recordings.get(i);
      if (!buffer || buffer.duration < 1 || buffer.duration > cue.until - cue.at + .04) {
        throw new Error('Check length of line ' + i + ': ' + buffer?.duration);
      }
    }
    engine.clearScoreTimer();
    const startupSources = engine.voices.size;
    for (let frame = 1; frame <= Math.ceil(TOTAL_DURATION * 60); frame++) {
      t = frame / 60;
      director.step(1 / 60);
    }
    // The offline clock can outrun wall time. Advance the same look-ahead
    // queue in four-second steps, always scheduling against its original time.
    let next = 0;
    const pump = () => {
      engine.pumpMusic();
      while (next < cues.length && engine.yearBase + cues[next].t < ctx.currentTime + 8) {
        const cue = cues[next++];
        engine.scheduleSfx(cue.name, cue.opts, engine.yearBase + cue.t + 0.006);
      }
      if (freeAt < ctx.currentTime + 8) {
        engine.scheduleFreeCycle(freeAt);
        freeAt = Infinity;
      }
    };
    pump();
    let pause = ctx.suspend(4);
    const rendering = ctx.startRendering();
    for (let at = 4; at < TOTAL_DURATION; at += 4) {
      await pause;
      pump();
      if (at + 4 < TOTAL_DURATION) pause = ctx.suspend(at + 4);
      await ctx.resume();
    }
    const audio = await rendering;
    if (next !== cues.length || engine.notes.length !== 0) throw Error('Unscheduled events remain');
    const channels = [audio.getChannelData(0), audio.getChannelData(1)];
    const first = Math.round(engine.yearBase * rate);
    const frames = audio.length - first;
    const db = v => Number((20 * Math.log10(Math.max(v, 1e-9))).toFixed(2));
    const windows = [];
    let peak = 0, sum = 0, clipped = 0;
    const block = rate / 100; // 10 ms
    for (let i = first; i < audio.length; i += block) {
      const count = Math.min(block, audio.length - i);
      let power = 0, max = 0;
      for (const ch of channels) {
        for (let j = i; j < i + count; j++) {
          if (!Number.isFinite(ch[j])) throw Error('Non-finite sample');
          power += ch[j] ** 2;
          max = Math.max(max, Math.abs(ch[j]));
          if (Math.abs(ch[j]) >= 1) clipped++;
        }
      }
      peak = Math.max(peak, max);
      sum += power;
      windows.push([db(Math.sqrt(power / (count * 2))), db(max)]);
    }
    const hits = [T.detonate, 149.2, 152.25].map(legacy => {
      const target = legacyToGlobal(legacy);
      const event = cues.find(c => c.name === 'bigboom' && Math.abs(c.t - target) < 0.1);
      if (!event) throw Error('Missing attack at ' + target);
      const i = Math.round(target * 100);
      const before = Math.max(...windows.slice(i - 12, i).map(([r]) => r));
      const attack = windows.slice(i, i + 12).map(([r]) => r);
      return {
        target, cueDelayMs: Math.round((event.t - target) * 1000),
        crestMs: 10 * attack.indexOf(Math.max(...attack)),
        riseDb: Number((Math.max(...attack) - before).toFixed(2)),
      };
    });
    // Keep transfer buffers bounded even when exporting the entire stereo mix.
    for (let i = first; i < audio.length; i += 12000) {
      const count = Math.min(12000, audio.length - i);
      const bytes = new Uint8Array(count * 4);
      const view = new DataView(bytes.buffer);
      for (let k = 0; k < count; k++) {
        for (let c = 0; c < 2; c++) view.setInt16(4 * k + c * 2, channels[c][i + k] * 32767, true);
      }
      await window.pushPCM(btoa(String.fromCharCode(...bytes)));
    }
    return { rate, frames, peakDbFS: db(peak), rmsDbFS: db(Math.sqrt(sum / (2 * frames))), clipped, hits,
      startupSources, sfxCount: cues.length, windowMs: 10, windowsRmsAndPeakDbFS: windows };
  });
  const { rate, frames, windowsRmsAndPeakDbFS, ...summary } = result;
  const pcm = Buffer.concat(chunks);
  assert.equal(pcm.length, frames * 4);
  const header = Buffer.alloc(44);
  header.write('RIFF');
  header.writeUInt32LE(pcm.length + 36, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  await writeFile(join(out, 'score.wav'), Buffer.concat([header, pcm]));
  await writeFile(join(out, 'score-audit.json'), JSON.stringify(result));
  console.log(JSON.stringify(summary));
  assert.equal(summary.clipped, 0);
  assert(summary.startupSources > 0 && summary.startupSources < 200);
  assert(summary.peakDbFS < -0.5 && summary.rmsDbFS > -42);
  for (const hit of summary.hits) {
    assert(Math.abs(hit.cueDelayMs) <= 17);
    assert(hit.crestMs <= 100 && hit.riseDb > 3);
  }
} finally {
  await browser.close();
}
