import { describe, expect, it } from 'vitest';
import { popcornDailyRandom, popcornDayKey } from './popcornDaily';

describe('popcornDayKey', () => {
  it('follows the calendar day in Paris', () => {
    expect(popcornDayKey(new Date('2026-12-09T22:59:00Z'))).toBe('2026-12-09');
    expect(popcornDayKey(new Date('2026-12-09T23:01:00Z'))).toBe('2026-12-10');
    expect(popcornDayKey(new Date('2026-07-01T21:59:00Z'))).toBe('2026-07-01');
    expect(popcornDayKey(new Date('2026-07-01T22:01:00Z'))).toBe('2026-07-02');
  });
});

describe('popcornDailyRandom', () => {
  it('gives everyone the same numbers on the same day', () => {
    const first = popcornDailyRandom('2026-12-09');
    const second = popcornDailyRandom('2026-12-09');
    const values = Array.from({ length: 5 }, () => first());
    expect(Array.from({ length: 5 }, () => second())).toEqual(values);
    for (const value of values) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('changes from one day to the next', () => {
    const today = popcornDailyRandom('2026-12-09');
    const tomorrow = popcornDailyRandom('2026-12-10');
    expect([today(), today(), today()]).not.toEqual([tomorrow(), tomorrow(), tomorrow()]);
  });
});
