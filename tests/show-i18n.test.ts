import { describe, expect, it } from 'vitest';
import { showCopy } from '../src/i18n/show';
import { MONTHS } from '../src/show/months';
import { CAPTIONS, CHAPTERS } from '../src/show/timeline';

describe('localized show copy', () => {
  it('preserves the Chinese film, including the on-screen marathon unit and Gaia summary', () => {
    const zh = showCopy('zh');
    expect(zh.chapters).toEqual(CHAPTERS.map(c => c.label));
    expect(zh.captions).toEqual(CAPTIONS);
    expect(zh.months.map(({ brief, ...m }) => m)).toEqual(
      MONTHS.map((m, i) => i === 3 ? { ...m, unit: '马拉松' } : m),
    );
    expect(zh.months[11].brief).toBe('盖亚用这些观测，画出了银河系。');
    expect(zh.opening).toBe('这一年，我们飞得比以往更远。');
    expect(zh.outro).toBe('四个人，看着地球落到月亮背后。');
    expect(zh.predictionLabel).toBe('2027 猜想');
    expect(zh.forecastLabel).toBe('2027 预报');
  });

  for (const locale of ['zh', 'en', 'ja'] as const) {
    const copy = showCopy(locale);
    it(`${locale} keeps calendar dates, chapter order and caption cues in sync with the score`, () => {
      expect(copy.months.map(m => m.date)).toEqual(MONTHS.map(m => m.date));
      expect(copy.chapters).toHaveLength(CHAPTERS.length);
      expect(copy.chapters.at(-1)).toBe('2027');
      expect(copy.captions).toHaveLength(CAPTIONS.length);
      copy.captions.forEach((c, i) => {
        const original = CAPTIONS[i];
        for (const field of ['start', 'end', 'future', 'forecast'] as const) {
          expect(c[field]).toBe(original[field]);
        }
        expect(Boolean(c.figure)).toBe(Boolean(original.figure));
        expect(Boolean(c.sub)).toBe(Boolean(original.sub));
        expect(c.title.trim()).toBeTruthy();
        expect(c.tag.trim()).toBeTruthy();
      });
      expect(copy.forecastLabel).not.toBe(copy.predictionLabel);
      expect(copy.captions.find(c => c.forecast)?.figure).toMatch(/6.*23/);
      expect(copy.byline).toContain('JARVIS');
    });

    it(`${locale} supplies short film text and complete reading-mode copy`, () => {
      copy.months.forEach((m, i) => {
        expect(m.hero).toBe(i === 8 && locale === 'en' ? '1' : MONTHS[i].hero);
        for (const line of [m.brief, m.title, m.detail, m.extra]) expect(line.trim()).toBeTruthy();
        expect(m.brief).not.toContain('\n');
        expect(m.detail).toContain('\n');
        expect(m.brief.length).toBeLessThanOrEqual(locale === 'en' ? 50 : 24);
      });
    });
  }

  it('distinguishes a prize offer, an unreviewed proposal and a machine check', () => {
    const en = showCopy('en'), ja = showCopy('ja');
    expect(en.months[8].unit).toBe('million USD');
    expect(ja.months[8].unit).toBe('万ドル');
    expect(en.months[8].brief).toContain('under review');
    expect(ja.months[8].brief).toContain('検証中');
    expect(en.captions[12].title).toContain('proposed proof');
    expect(en.captions[12].sub).toContain('reviewing');
    expect(ja.captions[12].title).toContain('証明案');
    expect(ja.captions[12].sub).toContain('検証');
    expect(JSON.stringify(en)).not.toMatch(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u);
  });
});
