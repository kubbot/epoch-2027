import { describe, expect, it } from 'vitest';
import { weekAngle, weekPortraits } from '../src/show/weekPortraits';
import { YEAR_WEEKS } from '../src/show/year2026';

describe('week-by-week portrait edit', () => {
  it('gives all 53 beats a short cut, with full detail for the reader', () => {
    expect(weekPortraits).toHaveLength(53);
    for (const { week, headline } of YEAR_WEEKS) {
      const { title, detail, shell } = weekPortraits[week - 1];
      expect(title.length).toBeGreaterThan(3);
      expect(title.length).toBeLessThanOrEqual(23);
      expect(shell).toBeTruthy();
      expect(detail).toBe(headline);
    }
    expect(weekPortraits[1].title).toContain('Crew-11');
    expect(weekPortraits[1].detail).toContain('1 月 8 日 NASA');
    expect(weekPortraits[1].detail).toContain('提前返航');
    expect(YEAR_WEEKS[1].also).toContain('Cloud-9');
    expect(YEAR_WEEKS[2].also).toContain('2025 年');
    expect(weekPortraits[13].detail).toContain('再度飞向月球');
    expect(weekPortraits[13].detail).not.toContain('月球轨道');
    expect(weekPortraits[36].detail).toContain('待核');
    expect(weekPortraits[36].title).toContain('待核');
    expect(YEAR_WEEKS[46].also).toContain('证明公布，待学界审阅');
    expect(weekPortraits[46].title).toContain('一光日');
    expect(weekPortraits[52].title).toContain('2026');
  });

  it('keeps event qualifications and projected numbers consistent with the short cuts', () => {
    expect(weekPortraits[16].title).toContain('正式比赛');
    expect(weekPortraits[27].title).toContain('暂时');
    expect(weekPortraits[27].detail).toContain('暂时');
    expect(YEAR_WEEKS[48].also).toContain('1.5 万亿');
    for (const i of [16, 23, 28]) {
      const { score, detail } = weekPortraits[i];
      expect(score).not.toBe('');
      expect(detail + YEAR_WEEKS[i].also).toContain(score);
    }
  });

  it('keeps attacks, outbreaks and natural disasters quiet', () => {
    for (const week of [9, 11, 20, 21, 26, 30, 31, 35]) {
      expect(weekPortraits[week - 1].mood).toBe('quiet');
    }
  });

  it('spaces four groups of thirteen on an open dial and closes at midnight', () => {
    const slots = YEAR_WEEKS.map((_, i) => Math.round(weekAngle(i) * 28 / Math.PI));
    const expected = Array.from({ length: 56 }, (_, i) => i + 1).filter(n => ![14, 28, 42].includes(n));
    expect(slots).toEqual(expected);
    expect(weekAngle(52)).toBeCloseTo(2 * Math.PI, 8);
  });
});
