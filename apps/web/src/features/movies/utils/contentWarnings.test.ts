import { describe, expect, it } from 'vitest';
import {
  exceedsAgeLimit,
  sortedWarnings,
  warningsBesideAgeLimit,
  withNightRules,
} from './contentWarnings';

describe('contentWarnings', () => {
  it('lists the warnings in a stable order, without duplicates', () => {
    expect(sortedWarnings(['horror', 'adult', 'violence', 'horror'])).toEqual([
      'adult',
      'violence',
      'horror',
    ]);
  });

  it('treats a title without warnings as having none', () => {
    expect(sortedWarnings(undefined)).toEqual([]);
    expect(sortedWarnings(null)).toEqual([]);
  });

  it.each([
    [16, 18, true],
    [16, 16, false],
    [12, 16, true],
    [0, 10, true],
    [0, 0, false],
    [12, null, false],
    [null, 18, false],
  ])('with a limit of %s, a title rated %s exceeds it: %s', (maxAgeRating, ageRating, expected) => {
    expect(exceedsAgeLimit({ ageRating }, { maxAgeRating })).toBe(expected);
  });

  it('applies no limit when the night has no rules', () => {
    expect(exceedsAgeLimit({ ageRating: 18 }, undefined)).toBe(false);
  });

  it('keeps out of the draw the titles above the age limit, and leaves the others as they are', () => {
    const sixteen = { id: 's', excludedFromWheel: false, ageRating: 16 };
    const ten = { id: 't', excludedFromWheel: false, ageRating: 10 };
    const horror = { id: 'h', excludedFromWheel: true, ageRating: null };

    expect(withNightRules([sixteen, ten, horror], { maxAgeRating: 12 })).toEqual([
      { ...sixteen, excludedFromWheel: true, aboveAgeLimit: true },
      ten,
      horror,
    ]);
  });

  it('returns the same list when the night has no age limit', () => {
    const movies = [{ id: 'a', ageRating: 18 }];

    expect(withNightRules(movies, { maxAgeRating: null })).toBe(movies);
    expect(withNightRules(movies, undefined)).toBe(movies);
  });

  it('drops the 18+ warning once the age limit chip already says the rating', () => {
    expect(
      warningsBesideAgeLimit({ contentWarnings: ['adult', 'violence'], aboveAgeLimit: true })
    ).toEqual(['violence']);
  });

  it('keeps every warning of a movie within the age limit', () => {
    expect(warningsBesideAgeLimit({ contentWarnings: ['adult', 'violence'] })).toEqual([
      'adult',
      'violence',
    ]);
  });
});
