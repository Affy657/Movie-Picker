import { describe, expect, it } from 'vitest';
import { t } from '@/shared/i18n';
import {
  admitsTitle,
  describeImposedTheme,
  imposedDecade,
  imposedThemeChips,
  imposedThemeOf,
  imposedThemeRequest,
  isSameImposedTheme,
  withImposedTheme,
  type ImposedTheme,
} from './imposedTheme';

const horrorOrThrillerFromThe80s: ImposedTheme = {
  genreIds: [27, 53],
  yearFrom: 1980,
  yearTo: 1989,
  person: null,
};

const carpenter = {
  id: 11770,
  name: 'John Carpenter',
  profileUrl: null,
  directs: true,
  movieIds: [948, 1091],
  seriesIds: [4194],
};

const cage = { ...carpenter, id: 2963, name: 'Nicolas Cage', directs: false };

const horrorFromThe80sByCarpenter: ImposedTheme = {
  genreIds: [27],
  yearFrom: 1980,
  yearTo: 1989,
  person: carpenter,
};

const onlyCage: ImposedTheme = { genreIds: [], yearFrom: null, yearTo: null, person: cage };

describe('an imposed person', () => {
  it('ends the description with the director, or starts it with the actor', () => {
    expect(describeImposedTheme(horrorFromThe80sByCarpenter, t, 'fr')).toBe(
      'Horreur, années 80, de John Carpenter'
    );
    expect(describeImposedTheme(onlyCage, t, 'fr')).toBe('Avec Nicolas Cage');
  });

  it('shows the person as a locked chip by name', () => {
    expect(imposedThemeChips(horrorFromThe80sByCarpenter, t, 'fr')).toEqual([
      'Horreur',
      'Années 80',
      'John Carpenter',
    ]);
  });

  it('admits only the titles of the person, film or series', () => {
    const theme = { ...onlyCage, person: carpenter };
    expect(admitsTitle(theme, { tmdbId: 1091, mediaType: 'movie' })).toBe(true);
    expect(admitsTitle(theme, { tmdbId: 4194, mediaType: 'tv' })).toBe(true);
    expect(admitsTitle(theme, { tmdbId: 4194, mediaType: 'movie' })).toBe(false);
    expect(admitsTitle(theme, { tmdbId: 238, mediaType: 'movie' })).toBe(false);
    expect(admitsTitle(theme, { mediaType: 'movie' })).toBe(false);
  });

  it('is a theme of its own', () => {
    expect(imposedThemeOf({ imposedTheme: onlyCage })).toBe(onlyCage);
  });

  it('changes the theme when another person is chosen', () => {
    expect(isSameImposedTheme(onlyCage, { ...onlyCage, person: carpenter })).toBe(false);
    expect(isSameImposedTheme(onlyCage, { ...onlyCage, person: { ...cage } })).toBe(true);
    expect(isSameImposedTheme(onlyCage, { ...onlyCage, person: null })).toBe(false);
  });

  it('sends the person by its id', () => {
    expect(imposedThemeRequest(horrorFromThe80sByCarpenter)).toEqual({
      genreIds: [27],
      yearFrom: 1980,
      yearTo: 1989,
      personId: 11770,
    });
    expect(imposedThemeRequest(null)).toEqual({ genreIds: [] });
  });
});

describe('describeImposedTheme', () => {
  it('names the genres then the decade', () => {
    expect(describeImposedTheme(horrorOrThrillerFromThe80s, t, 'fr')).toBe(
      'Horreur ou thriller, années 80'
    );
  });

  it('lists three genres as alternatives', () => {
    expect(
      describeImposedTheme(
        { genreIds: [35, 16, 10751], yearFrom: 2000, yearTo: 2009, person: null },
        t,
        'fr'
      )
    ).toBe('Comédie, animation ou familial, années 2000');
  });

  it('names a single genre alone', () => {
    expect(
      describeImposedTheme({ genreIds: [37], yearFrom: null, yearTo: null, person: null }, t, 'fr')
    ).toBe('Western');
  });

  it.each([
    [{ yearFrom: 1995, yearTo: 2005 }, 'De 1995 à 2005'],
    [{ yearFrom: 1995, yearTo: null }, 'À partir de 1995'],
    [{ yearFrom: null, yearTo: 1990 }, 'Jusqu’à 1990'],
    [{ yearFrom: 1999, yearTo: 1999 }, 'En 1999'],
    [{ yearFrom: 1960, yearTo: 1969 }, 'Années 60'],
  ])('names a period without genres', (period, expected) => {
    expect(describeImposedTheme({ genreIds: [], ...period, person: null }, t, 'fr')).toBe(expected);
  });
});

describe('imposedDecade', () => {
  it('recognises a whole decade', () => {
    expect(imposedDecade(horrorOrThrillerFromThe80s)).toBe(1980);
    expect(imposedDecade({ genreIds: [], yearFrom: 1995, yearTo: 2005, person: null })).toBeNull();
    expect(imposedDecade({ genreIds: [], yearFrom: 1980, yearTo: null, person: null })).toBeNull();
  });
});

describe('imposedThemeOf', () => {
  it('reads no theme from a night without one', () => {
    expect(imposedThemeOf(undefined)).toBeNull();
    expect(imposedThemeOf({ imposedTheme: null })).toBeNull();
    expect(
      imposedThemeOf({ imposedTheme: { genreIds: [], yearFrom: null, yearTo: null, person: null } })
    ).toBeNull();
    expect(imposedThemeOf({ imposedTheme: horrorOrThrillerFromThe80s })).toEqual(
      horrorOrThrillerFromThe80s
    );
  });
});

describe('admitsTitle', () => {
  it('admits a title with one of the genres released in the period', () => {
    expect(admitsTitle(horrorOrThrillerFromThe80s, { genreIds: [27, 878], year: '1982' })).toBe(
      true
    );
  });

  it('refuses a title of another genre or released outside the period', () => {
    expect(admitsTitle(horrorOrThrillerFromThe80s, { genreIds: [18, 80], year: '1984' })).toBe(
      false
    );
    expect(admitsTitle(horrorOrThrillerFromThe80s, { genreIds: [27], year: '1972' })).toBe(false);
  });

  it('gives the benefit of the doubt to a title without genres or year', () => {
    expect(admitsTitle(horrorOrThrillerFromThe80s, { genreIds: [], year: '1982' })).toBe(true);
    expect(admitsTitle(horrorOrThrillerFromThe80s, { genreIds: [27], year: '' })).toBe(true);
  });

  it('admits a series whose grouped genre covers an imposed film genre', () => {
    expect(
      admitsTitle(
        { genreIds: [878], yearFrom: null, yearTo: null, person: null },
        { genreIds: [10765], year: '2016' }
      )
    ).toBe(true);
  });
});

describe('withImposedTheme', () => {
  const movies = [
    { id: 'thing', year: '1982', genreIds: [27], excludedFromWheel: false },
    { id: 'godfather', year: '1972', genreIds: [18, 80], excludedFromWheel: false },
  ];

  it('keeps out of the draw the titles outside the theme', () => {
    const screened = withImposedTheme(movies, horrorOrThrillerFromThe80s);

    expect(screened[0]).toEqual(movies[0]);
    expect(screened[1]).toEqual({ ...movies[1], excludedFromWheel: true, offTheme: true });
  });

  it('leaves every title as it is when the night imposes nothing', () => {
    expect(withImposedTheme(movies, null)).toBe(movies);
  });
});
