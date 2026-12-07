import { afterEach, describe, expect, it } from 'vitest';
import { POPCORN_BEST_KEY, readPopcornBest, recordPopcornScore } from './popcornBest';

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
