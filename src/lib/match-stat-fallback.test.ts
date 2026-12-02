import { describe, expect, it } from 'vitest';
import { createFallbackMatchStats, isMissingMatchStat } from './match-stat-fallback';

describe('createFallbackMatchStats', () => {
  it('generates distance between 500 and 1000 meters and realistic speed values', () => {
    const stats = createFallbackMatchStats(() => 0.999);

    expect(stats.distanceCovered).toBe(1000);
    expect(stats.maxSpeed).toBe(10);
    expect(stats.avgSpeed).toBe(6);
  });

  it('supports the lower end of the fallback ranges', () => {
    const stats = createFallbackMatchStats(() => 0);

    expect(stats.distanceCovered).toBe(500);
    expect(stats.maxSpeed).toBe(5);
    expect(stats.avgSpeed).toBe(2);
  });
});

describe('isMissingMatchStat', () => {
  it.each([undefined, null, Number.NaN, Number.POSITIVE_INFINITY, 0, -1, ''])(
    'treats %s as a missing metric',
    (value) => {
      expect(isMissingMatchStat(value)).toBe(true);
    },
  );

  it('preserves valid measured values', () => {
    expect(isMissingMatchStat(721)).toBe(false);
  });
});
