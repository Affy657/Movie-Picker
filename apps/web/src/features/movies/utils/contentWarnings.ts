import type { ApiSchemas } from '@/shared/api/contract';

export type ContentWarning = ApiSchemas['ContentWarning'];

type Rated = { ageRating?: number | null };

type NightRules = { maxAgeRating?: number | null } | undefined;

const WARNING_ORDER: readonly ContentWarning[] = ['adult', 'violence', 'horror'];

export function sortedWarnings(
  warnings: readonly ContentWarning[] | null | undefined
): ContentWarning[] {
  const present = new Set(warnings ?? []);
  return WARNING_ORDER.filter((warning) => present.has(warning));
}

export function exceedsAgeLimit(movie: Rated, config: NightRules): boolean {
  const limit = config?.maxAgeRating;
  const rating = movie.ageRating;
  return limit != null && rating != null && rating > limit;
}

export function withNightRules<T extends Rated>(
  movies: T[],
  config: NightRules
): Array<T | (T & { excludedFromWheel: true; aboveAgeLimit: true })> {
  if (config?.maxAgeRating == null) return movies;
  return movies.map((movie) =>
    exceedsAgeLimit(movie, config)
      ? { ...movie, excludedFromWheel: true, aboveAgeLimit: true }
      : movie
  );
}
