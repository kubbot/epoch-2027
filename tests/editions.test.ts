import { readFileSync } from 'node:fs';
import { it, expect } from 'vitest';
import { editionUrl, languageOf } from '../src/i18n/locale';
import { LETTER, TOTAL_DURATION } from '../src/show/timeline';

it('opens the intended edition, including clean static hosting URLs', () => {
  for (const lang of ['en', 'ja'] as const) {
    for (const suffix of ['', '/', '.html']) {
      const url = new URL('https://example.org/cinema/' + lang + suffix + '#g=wish');
      expect(languageOf(url)).toBe(lang);
      const next = new URL(editionUrl('zh', url.href));
      expect(next.hash).toBe('#g=wish');
      expect(languageOf(next)).toBe('zh');
    }
    expect(languageOf(new URL('https://example.org/?lang=' + lang))).toBe(lang);
  }
  expect(languageOf(new URL('https://example.org/?lang=xx'))).toBe('zh');
});

it('keeps all translated subtitles on the recorded English cue times', () => {
  const seconds = (s: string) => s.replace(',', '.').split(':').reduce((n, v) => n * 60 + Number(v), 0);
  let reference: string[] | undefined;
  for (const tag of ['en', 'zh', 'ja']) {
    const file = new URL('../docs/subtitles/EPOCH-2027.' + tag + '.srt', import.meta.url);
    const subs = readFileSync(file, 'utf8').trim().split(/\r?\n\r?\n/);
    expect(subs.length).toBe(LETTER.length);
    const times = subs.map((block, i) => {
      const [index, timing, ...lines] = block.split(/\r?\n/);
      expect(Number(index)).toBe(i + 1);
      expect(lines.join('').trim().length).toBeGreaterThan(0);
      const [start, end] = timing.split(' --> ').map(seconds);
      expect(Math.abs(LETTER[i].at - start)).toBeLessThan(.002);
      expect(end).toBeGreaterThan(start);
      expect(end).toBeLessThanOrEqual(LETTER[i + 1]?.at ?? TOTAL_DURATION);
      return timing;
    });
    if (reference) expect(times).toEqual(reference);
    else reference = times;
  }
});
