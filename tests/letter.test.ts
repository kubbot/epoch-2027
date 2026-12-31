import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { letterBytes } from '../src/audio/letter';
import { LETTER } from '../src/show/timeline';

describe('narration delivery', () => {
  it('keeps three cold starts independent and preserves all MP3 bytes with one request', async () => {
    const dir = 'src/assets/letter/';
    const clips = readdirSync(dir).filter(name => name.endsWith('.mp3')).sort().map(name => readFileSync(dir + name));
    expect(clips).toHaveLength(LETTER.length);
    const entries = [0, 1, 14, 30];
    const bank = Buffer.concat(clips.filter((_, i) => !entries.includes(i)));
    const fetch = vi.fn(async () => new Response(new Uint8Array(bank)));
    vi.stubGlobal('fetch', fetch);
    try {
      for (const i of entries) expect(Buffer.from(await letterBytes(i)).equals(clips[i])).toBe(true);
      expect(fetch).not.toHaveBeenCalled();
      const all = await Promise.all(LETTER.map((_, i) => letterBytes(i)));
      all.forEach((bytes, i) => expect(Buffer.from(bytes).equals(clips[i])).toBe(true));
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
