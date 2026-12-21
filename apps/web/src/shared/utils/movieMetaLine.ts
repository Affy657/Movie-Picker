import { genreLabel } from '@/shared/utils/tmdbGenres';

const MAX_META_GENRES = 2;

export function metaGenresLabel(genreIds: number[] | undefined, locale: string): string | null {
  if (!genreIds?.length) return null;
  return genreIds
    .slice(0, MAX_META_GENRES)
    .map((id) => genreLabel(id, locale))
    .join(', ');
}
