import { describe, expect, it } from 'vitest';
import { letterboxdRatingFreshFor } from './useLetterboxdRating';

describe('letterboxdRatingFreshFor', () => {
  it('keeps a rating for an hour', () => {
    expect(
      letterboxdRatingFreshFor({
        average: 3.9,
        count: 10,
        url: 'https://letterboxd.com/film/heat/',
      })
    ).toBe(60 * 60 * 1000);
  });

  it('asks again after two minutes when Letterboxd gave no rating', () => {
    expect(letterboxdRatingFreshFor(null)).toBe(2 * 60 * 1000);
  });
});
