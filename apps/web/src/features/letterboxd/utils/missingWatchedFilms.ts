import type { UserProfile } from '@/features/auth/types';
import type { LetterboxdImport, LetterboxdImports } from '@/features/letterboxd/api/letterboxdApi';
import { isImportActive } from '@/features/letterboxd/utils/importProgress';
import { syncsWithLetterboxd } from '@/features/letterboxd/utils/letterboxdSync';

function readEveryWatchedFilm(sync: LetterboxdImport | null): boolean {
  const watched = sync?.lists.find((list) => list.target === 'watched');
  return sync?.status === 'succeeded' && !!watched && !watched.incomplete && !watched.partial;
}

export function missesWatchedFilms(
  user: UserProfile | null | undefined,
  imports: LetterboxdImports | undefined
): boolean {
  if (!imports || !syncsWithLetterboxd(user, 'watched')) return false;
  if (imports.watchedFileImported || isImportActive(imports.export)) return false;
  const connecting = isImportActive(imports.sync) && !imports.sync?.automatic;
  return !connecting && !readEveryWatchedFilm(imports.sync);
}
