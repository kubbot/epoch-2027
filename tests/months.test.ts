import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MONTHS } from '../src/show/months';

describe('2026 monthly highlights', () => {
  it('places one real event date in each month, in order', () => {
    expect(MONTHS).toHaveLength(12);
    MONTHS.forEach(({ date, detail, extra }, index) => {
      expect(date).toMatch(/^\d{2}\.\d{2}$/);
      const [month, day] = date.split('.').map(Number);
      expect(month).toBe(index + 1);
      const lastDay = new Date(Date.UTC(2026, month, 0)).getUTCDate();
      expect(day).toBeGreaterThan(0);
      expect(day).toBeLessThanOrEqual(lastDay);
      expect(detail.startsWith(`${month} 月 ${day} 日`)).toBe(true);
      const extraDay = Number(/^(\d+) 日/.exec(extra)?.[1]);
      expect(extraDay).toBeGreaterThan(0);
      expect(extraDay).toBeLessThanOrEqual(lastDay);
    });
  });

  it('keeps the large number, title and supporting lines short for portrait screens', () => {
    for (const { hero, unit, title, detail, extra } of MONTHS) {
      expect(hero).toMatch(/^\d+(?:[.:–]\d+)*$/);
      expect(hero.length).toBeLessThanOrEqual(7);
      expect(unit.length).toBeLessThanOrEqual(4);
      expect(title.length).toBeGreaterThanOrEqual(7);
      expect(title.length).toBeLessThanOrEqual(16);
      expect(detail.length).toBeGreaterThanOrEqual(20);
      expect(detail.length).toBeLessThanOrEqual(34);
      expect(extra.length).toBeLessThanOrEqual(24);
      expect(extra).toMatch(/^[^。！？\n]+。$/);
    }
  });

  it('keeps record scope, prize status and timing visible on screen', () => {
    expect(MONTHS[1].title).toContain('谷爱凌两届冬奥');
    expect(MONTHS[1].detail).toContain('三金三银');
    expect(MONTHS[3].title).toContain('正式比赛');
    expect(MONTHS[7].detail).toContain('最长约');
    expect(MONTHS[8].title).toContain('悬赏');
    expect(MONTHS[8].detail).toMatch(/待.*审阅/);
    expect(MONTHS[9].detail).toContain('明年 5 月 20 日');
    expect(MONTHS[10].title).toContain('一光日');
    expect(MONTHS[11].detail).toContain('观测');
  });

  it('documents the number and both dates with a source for each story', () => {
    const source = readFileSync(new URL('../docs/months.md', import.meta.url), 'utf8');
    const rows = source.split('\n').filter(line => /^\| \d{2}\.\d{2} /.test(line));
    expect(rows).toHaveLength(MONTHS.length);
    MONTHS.forEach(({ date, hero, unit, extra }, index) => {
      const [, mainDate, value, main, other] = rows[index].split('|').map(s => s.trim());
      expect(mainDate).toBe(date);
      expect(value).toBe([hero, unit].join(' ').trim());
      const secondDay = extra.split(' ')[0].padStart(2, '0');
      expect(other.startsWith(date.slice(0, 3) + secondDay + ' ')).toBe(true);
      for (const story of [main, other]) {
        expect(story).toMatch(/\]\(https:\/\/[^\s)]+\)/);
      }
    });
  });
});
