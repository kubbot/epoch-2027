import { describe, expect, it } from 'vitest';
import { harbourScore, nearestPort, PORTS } from '../src/show/harbour';
import { T, legacyToGlobal } from '../src/show/timeline';
import { YEAR_WEEKS } from '../src/show/year2026';

describe('harbour choreography', () => {
  it('fires from all three decks and keeps every apex inside the show', () => {
    const score = harbourScore();
    expect(new Set(score.map(f => f.port)).size).toBe(3);
    for (const f of score) {
      const [x, y] = PORTS[f.port];
      expect(nearestPort(x)).toBe(f.port);
      expect(f.at - f.dur).toBeGreaterThan(T.detonate);
      expect(f.at).toBeLessThan(T.free);
      expect(f.y).toBeGreaterThan(y);
      expect(f.shell.seed).toBeDefined();
    }
  });

  it('leaves the last ascent alone, then opens one streamer per week', () => {
    const score = harbourScore();
    const main = score.filter(f => f.shell.streamers);
    expect(main).toHaveLength(1);
    const [hero] = main;
    expect(hero.shell.streamers).toBe(YEAR_WEEKS.length);
    expect(legacyToGlobal(hero.at)).toBeCloseTo(218.39);
    expect(score.filter(f => f.at >= hero.at - hero.dur && f.at < hero.at)).toEqual([]);
    expect(score.filter(f => f.at >= hero.at && f.shell.sfx === 'bigboom')).toHaveLength(1);
    expect(new Set(score.filter(f => f.at > hero.at).map(f => f.port)).size).toBe(3);
  });
});
