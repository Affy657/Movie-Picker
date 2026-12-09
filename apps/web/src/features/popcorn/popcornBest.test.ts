import { afterEach, describe, expect, it } from 'vitest';
import {
  POPCORN_BEST_KEY,
  POPCORN_DAY_KEY,
  readPopcornBest,
  readPopcornDayBest,
  recordPopcornDayScore,
  recordPopcornScore,
} from './popcornBest';

afterEach(() => {
  localStorage.clear();
});

describe('popcorn best score', () => {
  it('reads zero when nothing was played on this device', () => {
    expect(readPopcornBest()).toBe(0);
  });

  it('ignores a stored value that is not a score', () => {
    localStorage.setItem(POPCORN_BEST_KEY, 'beaucoup');
    expect(readPopcornBest()).toBe(0);
  });

  it('keeps a score that beats the record', () => {
    expect(recordPopcornScore(120)).toBe(true);
    expect(readPopcornBest()).toBe(120);
  });

  it('leaves the record alone when the score does not beat it', () => {
    recordPopcornScore(300);
    expect(recordPopcornScore(300)).toBe(false);
    expect(recordPopcornScore(80)).toBe(false);
    expect(readPopcornBest()).toBe(300);
  });

  it('never records an empty run', () => {
    expect(recordPopcornScore(0)).toBe(false);
    expect(localStorage.getItem(POPCORN_BEST_KEY)).toBeNull();
  });
});

describe('popcorn best score of the day', () => {
  it('starts at zero and keeps the best score of the day', () => {
    expect(readPopcornDayBest('2026-12-09')).toBe(0);
    expect(recordPopcornDayScore('2026-12-09', 300)).toBe(true);
    expect(recordPopcornDayScore('2026-12-09', 200)).toBe(false);
    expect(readPopcornDayBest('2026-12-09')).toBe(300);
  });

  it('forgets yesterday once a new day starts', () => {
    recordPopcornDayScore('2026-12-09', 300);
    expect(readPopcornDayBest('2026-12-10')).toBe(0);
    expect(recordPopcornDayScore('2026-12-10', 50)).toBe(true);
    expect(readPopcornDayBest('2026-12-10')).toBe(50);
  });

  it('ignores a stored value that is not a day score', () => {
    localStorage.setItem(POPCORN_DAY_KEY, '{"day":3}');
    expect(readPopcornDayBest('2026-12-09')).toBe(0);
    localStorage.setItem(POPCORN_DAY_KEY, 'pas du json');
    expect(readPopcornDayBest('2026-12-09')).toBe(0);
  });
});
