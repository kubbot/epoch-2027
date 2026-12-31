import { describe, it, expect } from 'vitest';
import { ACTS, CAPTIONS, LETTER, CHAPTERS, T, TOTAL_DURATION, actIndexAt, legacyToGlobal, globalToLegacy } from '../src/show/timeline';
import { YEAR_DUR } from '../src/show/year2026';
import { SHAPE_NAMES, SHAPE_INDEX, SHAPE_LAYERS } from '../src/show/shapes';

describe('show timeline', () => {
  it('has contiguous, ordered acts starting at 0', () => {
    expect(ACTS[0].start).toBe(0);
    for (let i = 0; i < ACTS.length; i++) {
      expect(ACTS[i].end).toBeGreaterThan(ACTS[i].start);
      if (i > 0) expect(ACTS[i].start).toBe(ACTS[i - 1].end);
    }
    expect(ACTS[ACTS.length - 1].end).toBe(T.free);
    expect(T.free).toBe(154);
  });

  it('maps times to acts correctly', () => {
    expect(actIndexAt(0)).toBe(0);
    expect(actIndexAt(9.99)).toBe(0);
    expect(actIndexAt(10)).toBe(1);
    expect(actIndexAt(130)).toBe(6);
    expect(actIndexAt(160)).toBe(6);
  });

  it('maps legacy and global clocks', () => {
    expect(YEAR_DUR).toBeGreaterThan(70);
    expect(TOTAL_DURATION).toBeCloseTo(YEAR_DUR + (T.free - 10), 6);
    expect(legacyToGlobal(10)).toBeCloseTo(YEAR_DUR, 6);
    expect(globalToLegacy(YEAR_DUR + 3)).toBe(13);
    expect(legacyToGlobal(T.finale)).toBeCloseTo(YEAR_DUR + 120, 6);
  });

  it('exposes 7 HUD chapters covering the whole experience', () => {
    expect(CHAPTERS[0].id).toBe('year');
    expect(CHAPTERS).toHaveLength(7);
    expect(CHAPTERS[0].start).toBe(0);
    expect(CHAPTERS[0].end).toBeCloseTo(YEAR_DUR, 6);
    for (let i = 1; i < CHAPTERS.length; i++) {
      expect(CHAPTERS[i].start).toBeCloseTo(CHAPTERS[i - 1].end, 4);
    }
    expect(CHAPTERS[CHAPTERS.length - 1].end).toBeCloseTo(TOTAL_DURATION, 6);
    expect(TOTAL_DURATION).toBeGreaterThan(200);
  });

  it('orders key story beats', () => {
    expect(T.collapse).toBeLessThan(T.silence);
    expect(T.silence).toBeLessThan(T.finale);
    expect(T.finale).toBeLessThan(T.detonate);
    expect(T.detonate).toBeLessThan(T.free);
  });

  it('keeps captions inside the main show and non-overlapping', () => {
    const sorted = [...CAPTIONS].sort((a, b) => a.start - b.start);
    for (let i = 0; i < sorted.length; i++) {
      expect(sorted[i].start).toBeLessThan(sorted[i].end);
      expect(sorted[i].start).toBeGreaterThanOrEqual(T.act1);
      expect(sorted[i].end).toBeLessThanOrEqual(146.95);
      if (i > 0) expect(sorted[i].start).toBeGreaterThanOrEqual(sorted[i - 1].end);
      expect(sorted[i].title.length).toBeGreaterThan(2);
    }
  });

  it('gives the listener a full letter and gives the last fireworks the stage', () => {
    expect(LETTER[0].text).toContain('JARVIS');
    expect(LETTER).toHaveLength(20);
    expect(LETTER[2].at).toBeGreaterThan(YEAR_DUR);
    expect(CAPTIONS.filter(c => c.future).length).toBeGreaterThanOrEqual(4);
    expect(LETTER.at(-1)!.until).toBeLessThan(legacyToGlobal(146.95));
    for (const c of LETTER) expect(c.until - c.at).toBeGreaterThan(3);
  });

  it('declares a contiguous set of formation shape layers', () => {
    expect(SHAPE_LAYERS).toBe(SHAPE_NAMES.length);
    SHAPE_NAMES.forEach((n, i) => expect(SHAPE_INDEX[n]).toBe(i));
    expect(SHAPE_INDEX.text2027).toBe(8);
    expect(SHAPE_INDEX.name).toBe(9);
    expect(SHAPE_INDEX.blessing).toBe(10);
    expect(SHAPE_INDEX.probe).toBe(14);
  });
});
