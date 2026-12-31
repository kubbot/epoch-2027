import { readFileSync } from 'node:fs';
import { weekPortraits } from '../src/show/weekPortraits';
import { describe, it, expect } from 'vitest';
import {
  YEAR_WEEKS, YEAR_CATS, YEAR_DUR, YEAR_INTRO, WEEK_DUR, YEAR_OUTRO, YEAR_OUTRO_START, yearWeekAt, YEAR_MONTH_LABELS,
} from '../src/show/year2026';

describe('2026 week-by-week review', () => {
  it('covers all 53 ISO weeks in order with valid date ranges', () => {
    expect(YEAR_WEEKS).toHaveLength(53);
    YEAR_WEEKS.forEach((w, i) => {
      expect(w.week).toBe(i + 1);
      expect(w.start).toMatch(/^\d{2}\.\d{2}$/);
      expect(w.end).toMatch(/^\d{2}\.\d{2}$/);
      expect(w.month).toBeGreaterThanOrEqual(1);
      expect(w.month).toBeLessThanOrEqual(12);
      expect(YEAR_CATS[w.category]).toBeTruthy();
      expect(YEAR_MONTH_LABELS[w.month - 1]).toBeTruthy();
    });
    expect(YEAR_WEEKS[0].start).toBe('01.01');
    expect(YEAR_WEEKS[52].end).toBe('12.31');
  });

  it('links each cut to sources dated within its ISO week', () => {
    const ledger = readFileSync(new URL('../docs/calendar-sources.md', import.meta.url), 'utf8');
    const rows = ledger.split('\n').filter(line => line.startsWith('| W'));
    expect(rows).toHaveLength(YEAR_WEEKS.length);
    YEAR_WEEKS.forEach(({ week, start, end }, i) => {
      const [, label, dates, title, sources] = rows[i].split('|').map(s => s.trim());
      expect(label).toBe('W' + String(week).padStart(2, '0'));
      expect(title).toBe(weekPortraits[i].title);
      expect(sources).toContain('](https://');
      for (const value of dates.split(' / ')) {
        const match = /^(\d{2})\.(\d{2})(?:–(\d{2}))?(?: 起)?$/.exec(value);
        expect(match, label).not.toBeNull();
        const [, month, first, last = first] = match!;
        expect(month + '.' + first >= start && month + '.' + last <= end, label).toBe(true);
      }
    });
  });

  it('gives every week a headline and a firework', () => {
    for (const w of YEAR_WEEKS) {
      expect(w.headline.length).toBeGreaterThan(5);
      expect(w.headline.length).toBeLessThanOrEqual(28);
      if (w.also) expect(w.also.length).toBeLessThanOrEqual(32);
      expect(w.scale).toBeGreaterThan(0.5);
      expect(w.scale).toBeLessThanOrEqual(1.0);
      expect(w.shell).toBeTruthy();
    }
    const majors = YEAR_WEEKS.filter((w) => w.major);
    expect(majors.length).toBeGreaterThanOrEqual(12);
    expect(majors.length).toBeLessThanOrEqual(22);
  });

  it('starts a new month exactly 12 times and assigns months monotonically', () => {
    const starts = YEAR_WEEKS.filter((w) => w.monthStart);
    expect(starts).toHaveLength(12);
    let prev = 0;
    for (const w of YEAR_WEEKS) {
      expect(w.month).toBeGreaterThanOrEqual(prev);
      prev = w.month;
    }
    expect(YEAR_WEEKS[0].month).toBe(1);
    expect(YEAR_WEEKS[52].month).toBe(12);
  });

  it('keeps timing constants consistent', () => {
    expect(YEAR_DUR).toBeCloseTo(YEAR_INTRO + 53 * WEEK_DUR + YEAR_OUTRO, 6);
    expect(YEAR_OUTRO_START).toBeCloseTo(YEAR_INTRO + 53 * WEEK_DUR, 6);
    expect(yearWeekAt(0)).toBe(0);
    expect(yearWeekAt(YEAR_INTRO)).toBe(0);
    expect(yearWeekAt(YEAR_INTRO + WEEK_DUR + 0.01)).toBe(1);
    expect(yearWeekAt(YEAR_OUTRO_START + 1)).toBe(52);
  });

  it('carries the six anchor events of the show', () => {
    const all = YEAR_WEEKS.flatMap((w) => [w.headline, w.also]).join(' | ');
    expect(all).toContain('阿耳忒弥斯 II 发射');
    expect(all).toContain('世界杯开幕');
    expect(all).toContain('日全食');
    expect(all).toContain('一光日');
    expect(all).toContain('纳维–斯托克斯');
    expect(all).toContain('黎曼猜想');
  });
});
