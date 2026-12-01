import type { ApiSchemas } from '@/shared/api/contract';
import type { Translate } from '@/shared/i18n';
import { genreLabel, sharesAnyGenre } from '@/shared/utils/tmdbGenres';

export type ImposedTheme = ApiSchemas['ImposedThemeResponse'];

export type ImposedPerson = ApiSchemas['ImposedPersonResponse'];

export const MAX_IMPOSED_GENRES = 3;

export const IMPOSED_THEME_EARLIEST_YEAR = 1870;

export const IMPOSED_THEME_LATEST_YEAR = 2100;

export const IMPOSABLE_GENRE_IDS: readonly number[] = [
  27, 53, 28, 16, 35, 80, 18, 14, 9648, 10749, 878, 37, 12, 10751, 36, 10752, 10402, 99, 10770,
];

export const IMPOSABLE_DECADES: readonly number[] = [
  1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020,
];

type Themed = { imposedTheme?: ImposedTheme | null } | null | undefined;

type TitleFacts = {
  genreIds?: readonly number[] | null;
  year?: string | null;
  tmdbId?: number | null;
  mediaType?: string | null;
};

export function isEmptyTheme(theme: ImposedTheme): boolean {
  return (
    theme.genreIds.length === 0 && theme.yearFrom == null && theme.yearTo == null && !theme.person
  );
}

export function isCreditedTo(person: ImposedPerson, title: TitleFacts): boolean {
  if (title.tmdbId == null) return false;
  const ids = title.mediaType === 'tv' ? person.seriesIds : person.movieIds;
  return ids.includes(title.tmdbId);
}

export function imposedThemeOf(config: Themed): ImposedTheme | null {
  const theme = config?.imposedTheme;
  return theme && !isEmptyTheme(theme) ? theme : null;
}

export function imposedDecade(theme: ImposedTheme): number | null {
  const { yearFrom, yearTo } = theme;
  if (yearFrom == null || yearTo == null) return null;
  return yearFrom % 10 === 0 && yearTo === yearFrom + 9 ? yearFrom : null;
}

function releaseYear(year: string | null | undefined): number | null {
  const parsed = Number.parseInt(year ?? '', 10);
  return Number.isNaN(parsed) ? null : parsed;
}

export function admitsTitle(theme: ImposedTheme, title: TitleFacts): boolean {
  const genreIds = title.genreIds ?? [];
  const hasGenre =
    theme.genreIds.length === 0 ||
    genreIds.length === 0 ||
    sharesAnyGenre(genreIds, theme.genreIds);
  const year = releaseYear(title.year);
  const inPeriod =
    year == null ||
    ((theme.yearFrom == null || year >= theme.yearFrom) &&
      (theme.yearTo == null || year <= theme.yearTo));
  return hasGenre && inPeriod && (!theme.person || isCreditedTo(theme.person, title));
}

export function withImposedTheme<T extends TitleFacts>(
  movies: T[],
  theme: ImposedTheme | null
): Array<T | (T & { excludedFromWheel: true; offTheme: true })> {
  if (!theme) return movies;
  return movies.map((movie) =>
    admitsTitle(theme, movie) ? movie : { ...movie, excludedFromWheel: true, offTheme: true }
  );
}

export type ImposedThemeRequest = ApiSchemas['ImposedThemeRequest'];

export function isSameImposedTheme(a: ImposedTheme | null, b: ImposedTheme | null): boolean {
  if (!a || !b) return a === b;
  return (
    a.yearFrom === b.yearFrom &&
    a.yearTo === b.yearTo &&
    a.genreIds.length === b.genreIds.length &&
    a.genreIds.every((id) => b.genreIds.includes(id)) &&
    (a.person?.id ?? null) === (b.person?.id ?? null)
  );
}

export function imposedThemeRequest(theme: ImposedTheme | null): ImposedThemeRequest {
  if (!theme) return { genreIds: [] };
  const { person, ...rest } = theme;
  return person ? { ...rest, personId: person.id } : rest;
}

function shortDecade(decade: number) {
  return {
    decade: decade >= 1920 && decade < 2000 ? String(decade % 100) : String(decade),
    year: decade,
  };
}

export function decadeLabel(decade: number, t: Translate): string {
  return t('events.imposedTheme.decadeShort', shortDecade(decade));
}

function periodLabel(theme: ImposedTheme, t: Translate): string | null {
  const { yearFrom, yearTo } = theme;
  const decade = imposedDecade(theme);
  if (decade != null) return t('events.imposedTheme.decade', shortDecade(decade));
  if (yearFrom != null && yearTo != null) {
    return yearFrom === yearTo
      ? t('events.imposedTheme.singleYear', { year: yearFrom })
      : t('events.imposedTheme.range', { from: yearFrom, to: yearTo });
  }
  if (yearFrom != null) return t('events.imposedTheme.from', { year: yearFrom });
  if (yearTo != null) return t('events.imposedTheme.until', { year: yearTo });
  return null;
}

function genresLabel(genreIds: readonly number[], locale: string): string | null {
  if (genreIds.length === 0) return null;
  const french = locale.startsWith('fr');
  const labels = genreIds.map((id) => {
    const label = genreLabel(id, locale);
    return french ? label.toLocaleLowerCase(locale) : label;
  });
  return new Intl.ListFormat(locale, { type: 'disjunction' }).format(labels);
}

function capitalized(text: string, locale: string): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

function personLabel(person: ImposedPerson, t: Translate): string {
  return t(person.directs ? 'events.imposedTheme.byPerson' : 'events.imposedTheme.withPerson', {
    name: person.name,
  });
}

function themeParts(theme: ImposedTheme, t: Translate, locale: string): string[] {
  return [genresLabel(theme.genreIds, locale), periodLabel(theme, t)].filter(
    (part): part is string => !!part
  );
}

export function describeImposedTheme(theme: ImposedTheme, t: Translate, locale: string): string {
  const parts = themeParts(theme, t, locale);
  if (theme.person) parts.push(personLabel(theme.person, t));
  return capitalized(parts.join(', '), locale);
}

export function imposedThemeChips(theme: ImposedTheme, t: Translate, locale: string): string[] {
  const chips = themeParts(theme, t, locale).map((part) => capitalized(part, locale));
  return theme.person ? [...chips, theme.person.name] : chips;
}
