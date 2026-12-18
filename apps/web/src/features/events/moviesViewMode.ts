import { safeLocalStorageGet, safeLocalStorageSet } from '@/shared/utils/safeStorage';

export type MoviesViewMode = 'grid' | 'list';

const STORAGE_KEY = 'movies-view';

export function readMoviesViewMode(): MoviesViewMode {
  return safeLocalStorageGet(STORAGE_KEY) === 'grid' ? 'grid' : 'list';
}

export function persistMoviesViewMode(mode: MoviesViewMode): void {
  safeLocalStorageSet(STORAGE_KEY, mode);
}
