import type { ApiSchemas } from '@/shared/api/contract';

export type ContentWarning = ApiSchemas['ContentWarning'];

type Warned = { contentWarnings?: readonly ContentWarning[] | null };

type NightRules = { hideAdultTitles?: boolean | null } | undefined;

const WARNING_ORDER: readonly ContentWarning[] = ['adult', 'violence', 'horror'];

export function sortedWarnings(
  warnings: readonly ContentWarning[] | null | undefined
): ContentWarning[] {
  const present = new Set(warnings ?? []);
  return WARNING_ORDER.filter((warning) => present.has(warning));
}

export function hidesAdultTitle(movie: Warned, config: NightRules): boolean {
  return !!config?.hideAdultTitles && (movie.contentWarnings ?? []).includes('adult');
}

export function withNightRules<T extends Warned>(
  movies: T[],
  config: NightRules
): Array<T | (T & { excludedFromWheel: true; hiddenAsAdult: true })> {
  if (!config?.hideAdultTitles) return movies;
  return movies.map((movie) =>
    hidesAdultTitle(movie, config)
      ? { ...movie, excludedFromWheel: true, hiddenAsAdult: true }
      : movie
  );
}
