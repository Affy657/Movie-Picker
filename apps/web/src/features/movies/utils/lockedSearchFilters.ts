import type { MovieSearchFilters, MovieSearchItem } from '@/features/movies/api/moviesApi';

export type LockedSearchFilters = {
  label: string;
  chips: readonly string[];
  filters: { genreIds: readonly number[]; yearFrom: number | null; yearTo: number | null };
  admits: (item: MovieSearchItem) => boolean;
};

function boundOf(
  own: number | undefined,
  locked: number | null,
  pick: (a: number, b: number) => number
): number | undefined {
  if (locked == null) return own;
  return own === undefined ? locked : pick(own, locked);
}

export function withLockedFilters(
  filters: MovieSearchFilters,
  locked: LockedSearchFilters | undefined
): MovieSearchFilters {
  if (!locked) return filters;
  const ownGenres = filters.genreIds ?? [];
  const lockedGenres = locked.filters.genreIds;
  let genreIds = filters.genreIds;
  if (ownGenres.length === 0) genreIds = lockedGenres.length > 0 ? [...lockedGenres] : undefined;
  return {
    ...filters,
    genreIds,
    yearFrom: boundOf(filters.yearFrom, locked.filters.yearFrom, Math.max),
    yearTo: boundOf(filters.yearTo, locked.filters.yearTo, Math.min),
  };
}
