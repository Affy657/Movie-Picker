import { describe, expect, it } from 'vitest';
import { popcornWeeklyRandom, popcornWeekKey } from './popcornWeekly';

describe('popcornWeekKey', () => {
  it('names the week by its Monday in Paris', () => {
    expect(popcornWeekKey(new Date('2026-12-09T12:00:00Z'))).toBe('2026-12-07');
    expect(popcornWeekKey(new Date('2026-12-06T22:59:00Z'))).toBe('2026-11-30');
    expect(popcornWeekKey(new Date('2026-12-06T23:01:00Z'))).toBe('2026-12-07');
    expect(popcornWeekKey(new Date('2026-12-13T22:30:00Z'))).toBe('2026-12-07');
    expect(popcornWeekKey(new Date('2027-01-01T10:00:00Z'))).toBe('2026-12-28');
    expect(popcornWeekKey(new Date('2026-07-05T21:59:00Z'))).toBe('2026-06-29');
    expect(popcornWeekKey(new Date('2026-07-05T22:01:00Z'))).toBe('2026-07-06');
  });
});

describe('popcornWeeklyRandom', () => {
  it('gives everyone the same numbers in the same week', () => {
    const first = popcornWeeklyRandom('2026-12-07');
    const second = popcornWeeklyRandom('2026-12-07');
    const values = Array.from({ length: 5 }, () => first());
    expect(Array.from({ length: 5 }, () => second())).toEqual(values);
    for (const value of values) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('changes from one week to the next', () => {
    const thisWeek = popcornWeeklyRandom('2026-12-07');
    const nextWeek = popcornWeeklyRandom('2026-12-14');
    expect([thisWeek(), thisWeek(), thisWeek()]).not.toEqual([nextWeek(), nextWeek(), nextWeek()]);
  });
});
