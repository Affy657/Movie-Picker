import { describe, expect, it } from 'vitest';
import {
  HOME_FILTER_GENRE_IDS,
  HOME_FILTER_THEMES,
  discoverQuery,
  hasHomeFilters,
  homeFiltersSearch,
  matchesHomeFilters,
  readHomeFilters,
  setHomeFilter,
} from './homeFilters';

describe('readHomeFilters', () => {
  it('reads one choice per family from the address', () => {
    expect(
      readHomeFilters(new URLSearchParams('genre=27&plateforme=netflix&decennie=1990'))
    ).toEqual({ genre: 27, provider: 'netflix', decade: '1990' });
  });

  it('ignores a value the home page does not offer', () => {
    expect(
      readHomeFilters(
        new URLSearchParams('genre=10770&plateforme=hulu&decennie=1950&theme=annees-80')
      )
    ).toEqual({});
  });

  it('keeps the theme when an address carries a genre and a theme', () => {
    expect(readHomeFilters(new URLSearchParams('genre=35&theme=zombies'))).toEqual({
      theme: 'zombies',
    });
  });
});

describe('homeFiltersSearch', () => {
  it('writes the filters back in a stable order', () => {
    expect(homeFiltersSearch({ decade: '1990', provider: 'netflix', genre: 27 })).toBe(
      '?genre=27&plateforme=netflix&decennie=1990'
    );
  });

  it('writes nothing without a filter', () => {
    expect(homeFiltersSearch({})).toBe('');
  });
});

describe('setHomeFilter', () => {
  it('replaces the genre with a theme, and the other way round', () => {
    expect(setHomeFilter({ genre: 27, provider: 'netflix' }, 'theme', 'zombies')).toEqual({
      theme: 'zombies',
      provider: 'netflix',
    });
    expect(setHomeFilter({ theme: 'zombies' }, 'genre', 35)).toEqual({ genre: 35 });
  });

  it('removes a filter', () => {
    expect(setHomeFilter({ genre: 27, decade: '1980' }, 'decade', undefined)).toEqual({
      genre: 27,
    });
  });
});

describe('discoverQuery', () => {
  it('asks the discover section for every filter', () => {
    expect(discoverQuery({ genre: 27, provider: 'netflix', decade: '1990' })).toEqual({
      section: 'discover',
      genreIds: [27],
      provider: 'netflix',
      decade: '1990',
    });
  });

  it('lets a row narrow the filters further', () => {
    expect(discoverQuery({ genre: 27 }, { recent: true, provider: 'canal-plus' })).toEqual({
      section: 'discover',
      genreIds: [27],
      provider: 'canal-plus',
      recent: true,
    });
  });
});

describe('filter choices', () => {
  it('offers the eighteen film genres, TV films left out', () => {
    expect(HOME_FILTER_GENRE_IDS).toHaveLength(18);
    expect(HOME_FILTER_GENRE_IDS).not.toContain(10770);
  });

  it('leaves the decade themes to the decade filter', () => {
    expect(HOME_FILTER_THEMES).not.toContain('annees-80');
    expect(HOME_FILTER_THEMES).not.toContain('classiques');
    expect(HOME_FILTER_THEMES).toContain('zombies');
  });

  it('knows when the home page is filtered', () => {
    expect(hasHomeFilters({})).toBe(false);
    expect(hasHomeFilters({ decade: '2020' })).toBe(true);
  });
});

describe('matchesHomeFilters', () => {
  it('keeps a film of the genre and the decade', () => {
    expect(
      matchesHomeFilters({ genreIds: [27, 53], year: '1996' }, { genre: 27, decade: '1990' })
    ).toBe(true);
    expect(matchesHomeFilters({ genreIds: [35], year: '1996' }, { genre: 27 })).toBe(false);
    expect(matchesHomeFilters({ genreIds: [27], year: '2001' }, { decade: '1990' })).toBe(false);
  });

  it('puts every film before 1970 in the oldest decade', () => {
    expect(matchesHomeFilters({ year: '1954' }, { decade: 'before-1970' })).toBe(true);
    expect(matchesHomeFilters({ year: '' }, { decade: 'before-1970' })).toBe(false);
  });
});
