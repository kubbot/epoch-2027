import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { weeklyCopy } from '../src/i18n/weeks';
import { YEAR_CATS, YEAR_MONTH_LABELS, YEAR_WEEKS } from '../src/show/year2026';

describe('2026 weekly calendar copy', () => {
  it('reads the original Chinese text and groupings from the show', () => {
    YEAR_WEEKS.forEach((week, index) => {
      expect(weeklyCopy('zh', index)).toEqual({
        month: YEAR_MONTH_LABELS[week.month - 1],
        category: YEAR_CATS[week.category].label,
        detail: week.headline,
        also: week.also,
      });
    });
  });

  it('translates both lines of all 53 weeks and keeps their month and category', () => {
    expect(YEAR_WEEKS).toHaveLength(53);
    const months = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' });
    YEAR_WEEKS.forEach(({ month, category }, index) => {
      const en = weeklyCopy('en', index);
      const ja = weeklyCopy('ja', index);
      expect(en.month).toBe(months.format(Date.UTC(2026, month - 1, 1)));
      expect(ja.month).toBe(`${month}月`);
      expect(en.category).toBe(YEAR_CATS[category].en);
      expect(ja.category).toMatch(/^(宇宙|科学|AI|地球|国際|スポーツ|文化|健康)$/);
      for (const line of ['detail', 'also'] as const) {
        expect(en[line], `W${index + 1} ${line}`).toMatch(/[A-Za-z]/);
        expect(en[line]).not.toMatch(/\p{Script=Han}/u);
        expect(ja[line], `W${index + 1} ${line}`).toMatch(/[ぁ-んァ-ン]/);
      }
    });
  });

  it('distinguishes reported findings, preliminary results and pending reviews', () => {
    const en = (week: number) => weeklyCopy('en', week - 1);
    const ja = (week: number) => weeklyCopy('ja', week - 1);
    expect(en(16).detail).toContain('could');
    expect(ja(16).detail).toContain('可能性');
    expect(en(17).detail).toContain('official competition');
    expect(ja(17).detail).toContain('公式レース');
    expect(en(22).also).toContain('Median overall survival');
    expect(ja(22).also).toContain('全生存期間の中央値');
    expect(en(23).also).toContain('immune response');
    expect(ja(23).also).toContain('免疫反応');
    expect(en(28).detail).toContain('temporarily');
    expect(ja(28).detail).toContain('一時解除');
    expect(en(31).detail).toContain('initially');
    expect(ja(31).detail).toContain('速報値');
    for (const [week, line] of [[37, 'detail'], [47, 'also']] as const) {
      expect(en(week)[line]).toContain('review');
      expect(ja(week)[line]).toContain('検証');
    }
    expect(en(42).also).toContain('May 20, 2027');
    expect(ja(42).also).toContain('2027年5月20日');
    expect(en(49).also).toContain('1.5 trillion');
    expect(ja(49).also).toContain('1兆5000億');
  });
});

const credits = (lang: string) => readFileSync(new URL(`../public/photography${lang}.html`, import.meta.url), 'utf8');
const photos = (html: string) => Array.from(
  html.matchAll(/<a\b[^>]*href="(https:\/\/(?:commons\.wikimedia\.org|www\.flickr\.com)\/[^"]+)"[^>]*>([^<]+)<\/a>/g),
  ([, url, title]) => ({ url, title }),
);

describe('localized photography credits', () => {
  const originals = photos(credits(''));
  for (const language of ['en', 'ja']) {
    it(`keeps the nine photo credits, original artwork terms and return language in ${language}`, () => {
      const html = credits('-' + language);
      expect(originals).toHaveLength(9);
      expect(photos(html)).toEqual(originals);
      for (const name of ['Dennis Wong', 'Michael Elleray', 'Yoshikazu TAKADA', 'sergejf', 'Benny Ang', 'Linh_rOm',
        'AngeliSherpa', 'Debasish biswas kolkata', 'Ortisa', 'CUBXXW', 'JARVIS', 'ImageGen', 'Sound']) {
        expect(html).toContain(name);
      }
      expect(html).not.toMatch(/pexels|kowloon\.webp/i);
      expect(html).toContain('href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0');
      expect(html).toContain('href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0');
      expect(html).toContain('href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0');
      expect(html).toContain('href="./THIRD_PARTY_NOTICES.md"');
      expect(html).toContain('href="https://github.com/kubbot/epoch-2027/blob/main/docs/months.md"');
      expect(html).toContain(`<html lang="${language}">`);
      expect(html).toContain(`href="./?lang=${language}"`);
    });
  }
});
