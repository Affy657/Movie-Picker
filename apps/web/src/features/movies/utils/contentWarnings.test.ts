import { describe, expect, it } from 'vitest';
import { hidesAdultTitle, sortedWarnings, withNightRules } from './contentWarnings';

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

  it('hides an adult title only when the night hides adult titles', () => {
    const adult = { contentWarnings: ['adult' as const] };
    expect(hidesAdultTitle(adult, { hideAdultTitles: true })).toBe(true);
    expect(hidesAdultTitle(adult, { hideAdultTitles: false })).toBe(false);
    expect(hidesAdultTitle(adult, undefined)).toBe(false);
    expect(hidesAdultTitle({ contentWarnings: ['violence'] }, { hideAdultTitles: true })).toBe(
      false
    );
  });

  it('keeps out of the draw the titles the family rule hides, and leaves the others as they are', () => {
    const adult = { id: 'a', excludedFromWheel: false, contentWarnings: ['adult' as const] };
    const horror = { id: 'h', excludedFromWheel: true, contentWarnings: ['horror' as const] };

    expect(withNightRules([adult, horror], { hideAdultTitles: true })).toEqual([
      { ...adult, excludedFromWheel: true, hiddenAsAdult: true },
      horror,
    ]);
  });

  it('returns the same list when the night hides nothing', () => {
    const movies = [{ id: 'a', contentWarnings: ['adult' as const] }];

    expect(withNightRules(movies, { hideAdultTitles: false })).toBe(movies);
    expect(withNightRules(movies, undefined)).toBe(movies);
  });
});
