import { describe, expect, it } from 'vitest';
import {
  ARTEMIS_EARTH, ECLIPSE, MOON, SHAPE_INDEX, ZERO_HEIGHTS, artemisPath, buildActShapes,
} from '../src/show/shapes';

const layers = buildActShapes();

// The low quality renderer only draws the first 20,480 points in each array.
function sample(layer: number, fn: (x: number, y: number, ink: number) => void) {
  const points = layers[layer];
  for (let i = 0; i < 20480 * 4; i += 4) fn(points[i], points[i + 1], points[i + 3]);
}

describe('act geometry at the lowest particle budget', () => {
  it('begins and ends at Earth with two distinct contacts near the lunar limb', () => {
    expect(artemisPath(false, 0)).toEqual(ARTEMIS_EARTH);
    expect(artemisPath(true, 1)).toEqual(ARTEMIS_EARTH);
    for (const [x, y] of [artemisPath(false, 1), artemisPath(true, 0)]) {
      expect(Math.hypot(x - MOON.cx, y - MOON.cy)).toBeCloseTo(1.25, 1);
    }
  });

  it('retains the crossbar and diagonal of the 4 and both counters of the 8', () => {
    let diagonal = 0, bar = 0, holes = 0;
    sample(SHAPE_INDEX.text48, (x, y) => {
      if (x < -0.70 && y > 3.44) diagonal++;
      if (x < -0.70 && y > 3.13 && y < 3.23) bar++;
      if (Math.abs(x - 0.55) < 0.13 && Math.abs(Math.abs(y - 3.42) - 0.35) < 0.13) holes++;
    });
    expect(bar).toBeGreaterThan(100);
    expect(diagonal).toBeGreaterThan(100);
    expect(holes).toBe(0);
  });

  it('separates the eclipse plumes from the dark disc', () => {
    let inner = Infinity, outer = 0;
    sample(SHAPE_INDEX.eclipseRim, (x, y) => {
      const r = Math.hypot(x - ECLIPSE.cx, y - ECLIPSE.cy);
      inner = Math.min(inner, r);
      outer = Math.max(outer, r);
    });
    expect(inner).toBeGreaterThan(ECLIPSE.R);
    expect(outer).toBeGreaterThan(ECLIPSE.R * 1.7);
  });

  it('maps 24 signal marks onto six four-hour cues', () => {
    const ticks = new Set<number>(), major = new Set<number>();
    sample(SHAPE_INDEX.beamLine, (_, y, ink) => {
      const k = Math.round((y - 0.54) / 0.19);
      ticks.add(k);
      if (ink > 0) major.add(k);
    });
    expect(ticks.size).toBe(24);
    expect([...major]).toEqual([4, 8, 12, 16, 20, 24]);
  });

  it('keeps all 14 bright nodes clear of the blue lattice', () => {
    const nodes = ZERO_HEIGHTS.map(() => 0);
    let blueClearance = Infinity;
    sample(SHAPE_INDEX.zeros, (x, y, ink) => {
      if (ink < 0) blueClearance = Math.min(blueClearance, Math.abs(x));
      if (ink > 0.4) {
        const k = ZERO_HEIGHTS.findIndex((h) => Math.abs(h - y) < 0.04);
        if (k >= 0) nodes[k]++;
      }
    });
    expect(nodes).toHaveLength(14);
    expect(Math.min(...nodes)).toBeGreaterThan(50);
    expect(blueClearance).toBeGreaterThan(0.23);
  });
});
