import { describe, expect, it } from 'vitest';
import { withLockedFilters, type LockedSearchFilters } from './lockedSearchFilters';

const horrorOfThe80s: LockedSearchFilters = {
  label: 'Imposé par l’hôte',
  chips: ['Horreur', 'Années 80'],
  filters: { genreIds: [27], yearFrom: 1980, yearTo: 1989 },
  admits: () => true,
};

describe('withLockedFilters', () => {
  it('leaves the filters of a free search as they are', () => {
    const filters = { genreIds: [35], voteMin: 7 };

    expect(withLockedFilters(filters, undefined)).toBe(filters);
  });

  it('adds the locked genres and period to a search without its own', () => {
    expect(withLockedFilters({ voteMin: 7 }, horrorOfThe80s)).toEqual({
      voteMin: 7,
      genreIds: [27],
      yearFrom: 1980,
      yearTo: 1989,
    });
  });

  it('keeps the narrowest period and the genres the person picked', () => {
    expect(
      withLockedFilters({ genreIds: [53], yearFrom: 1970, yearTo: 1985 }, horrorOfThe80s)
    ).toEqual({ genreIds: [53], yearFrom: 1980, yearTo: 1985 });
  });

  it('adds nothing a theme does not impose', () => {
    const onlyAPeriod = {
      ...horrorOfThe80s,
      filters: { genreIds: [], yearFrom: 1995, yearTo: null },
    };

    expect(withLockedFilters({}, onlyAPeriod)).toEqual({
      genreIds: undefined,
      yearFrom: 1995,
      yearTo: undefined,
    });
  });
});
