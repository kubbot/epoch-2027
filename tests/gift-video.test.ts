import { readFileSync } from 'node:fs';
import { BufferSource, EncodedPacketSink, Input, MP4 } from 'mediabunny';
import { describe, expect, it, vi } from 'vitest';
import { locationAt } from '../src/show/locations';
import { legacyToGlobal, T } from '../src/show/timeline';
import { canRenderGiftVideo, GIFT_FPS, GIFT_FRAMES, renderGiftVideo } from '../src/social/gift-video';
import { fitGiftText } from '../src/social/gift-video-layout';

describe('Personal film', () => {
  it('uses the procedural skyline and a stereo instrumental mix exactly as long as the picture', async () => {
    expect(locationAt(legacyToGlobal(T.free))).toBeNull();
    const audio = readFileSync(new URL('../src/assets/gift/finale.m4a', import.meta.url));
    const input = new Input({ formats: [MP4], source: new BufferSource(audio) });
    try {
      const track = (await input.getPrimaryAudioTrack())!;
      expect(await track.getCodec()).toBe('aac');
      expect(await track.getNumberOfChannels()).toBe(2);
      expect(await track.getSampleRate()).toBe(48000);
      const packets = new EncodedPacketSink(track);
      let end = 0;
      for await (const packet of packets.packets()) {
        if (packet.timestamp < 0) continue;
        expect(packet.timestamp).toBeCloseTo(end, 6);
        end += packet.duration;
      }
      expect(end).toBeCloseTo(12.8, 6);
      expect(end).toBeCloseTo(GIFT_FRAMES / GIFT_FPS, 6);
    } finally {
      input.dispose();
    }
  });

  it('honors cancellation before triggering any browser work', async () => {
    expect(canRenderGiftVideo()).toBe(false);
    const onProgress = vi.fn();
    const controller = new AbortController();
    controller.abort();
    await expect(renderGiftVideo({ name: 'Kit' }, { signal: controller.signal, onProgress }))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(onProgress).not.toHaveBeenCalled();
  });

  it('rejects remote photos before loading assets or opening a canvas', async () => {
    const fetch = vi.fn();
    try {
      vi.stubGlobal('fetch', fetch);
      for (const key of ['document', 'WebGL2RenderingContext', 'VideoEncoder', 'VideoFrame', 'File'])
        vi.stubGlobal(key, {});
      await expect(renderGiftVideo({ name: 'Kit', photos: ['https://example.org/photo.jpg'] },
        { signal: new AbortController().signal, onProgress: vi.fn() })).rejects.toThrow('invalid-gift');
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Portrait typography', () => {
  const segmenter = new Intl.Segmenter();
  const measure = (text: string, size: number) => Array.from(segmenter.segment(text)).length * size;

  it('balances lines and keeps names, punctuation and emoji together', () => {
    expect(fitGiftText('愿你眼里有光，心中有海', 62, 5, measure).lines)
      .toEqual(['愿你眼里有光，', '心中有海']);
    expect(fitGiftText('Charlotte Amelia', 130, 2, measure).lines).toEqual(['Charlotte', 'Amelia']);
    expect(fitGiftText('🌌👨‍👩‍👧‍👦新年', 130, 2, measure, 260).lines).toEqual(['🌌👨‍👩‍👧‍👦', '新年']);
  });

  it('fits maximum-length wishes and signatures in the portrait safe area', () => {
    for (const [text, rows, size] of [
      ['海'.repeat(60), 5, 62], ['W'.repeat(60), 5, 62],
      ['明'.repeat(16) + ' より', 1, 40], ['山'.repeat(16), 2, 130],
    ] as const) {
      const fit = fitGiftText(text, size, rows, measure);
      expect(fit.lines.length).toBeLessThanOrEqual(rows);
      expect(fit.lines.join('')).toEqual(text);
      for (const line of fit.lines) expect(measure(line, fit.size)).toBeLessThanOrEqual(598);
    }
  });
});
