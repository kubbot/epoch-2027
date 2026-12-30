import { describe, it, expect } from 'vitest';
import { ACTS, CAPTIONS, T, actIndexAt } from '../src/show/timeline';
import { SHAPE_NAMES, SHAPE_INDEX, SHAPE_LAYERS } from '../src/show/shapes';

describe('show timeline', () => {
  it('has contiguous, ordered acts starting at 0', () => {
    expect(ACTS[0].start).toBe(0);
    for (let i = 0; i < ACTS.length; i++) {
      expect(ACTS[i].end).toBeGreaterThan(ACTS[i].start);
      if (i > 0) expect(ACTS[i].start).toBe(ACTS[i - 1].end);
    }
    expect(ACTS[ACTS.length - 1].end).toBe(T.free);
  });

  it('maps times to acts correctly', () => {
    expect(actIndexAt(0)).toBe(0);
    expect(actIndexAt(9.99)).toBe(0);
    expect(actIndexAt(10)).toBe(1);
    expect(actIndexAt(130)).toBe(6);
    expect(actIndexAt(160)).toBe(6);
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
      expect(sorted[i].end).toBeLessThanOrEqual(T.finale + 1.2);
      if (i > 0) expect(sorted[i].start).toBeGreaterThanOrEqual(sorted[i - 1].end - 0.35);
      expect(sorted[i].title.length).toBeGreaterThan(2);
    }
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
