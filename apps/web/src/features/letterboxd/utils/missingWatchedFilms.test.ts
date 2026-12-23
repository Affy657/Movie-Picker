import { describe, expect, it } from 'vitest';
import type { LetterboxdImports } from '@/features/letterboxd/api/letterboxdApi';
import { letterboxdImport, letterboxdListReport } from '@/mocks/handlers';
import { buildUserProfile } from '@/test-utils/userProfile';
import { missesWatchedFilms } from './missingWatchedFilms';

const LINKED = buildUserProfile({ userId: 'u1', letterboxdUsername: 'cinephile' });

function imports(known: Partial<LetterboxdImports> = {}): LetterboxdImports {
  return { sync: null, export: null, watchedFileImported: false, ...known };
}

function watchedRead(report: Parameters<typeof letterboxdListReport>[1] = {}) {
  return letterboxdImport({ lists: [letterboxdListReport('watched', report)] });
}

describe('missesWatchedFilms', () => {
  it.each([
    ['before any sync', imports()],
    ['when Letterboxd gave the diary alone', imports({ sync: watchedRead({ partial: true }) })],
    ['when Letterboxd refused the list', imports({ sync: watchedRead({ incomplete: true }) })],
    [
      'during the daily sync',
      imports({ sync: letterboxdImport({ status: 'running', automatic: true }) }),
    ],
    [
      'after a file import that broke off',
      imports({ export: letterboxdImport({ kind: 'export', status: 'failed' }) }),
    ],
  ])('says so %s', (_, known) => {
    expect(missesWatchedFilms(LINKED, known)).toBe(true);
  });

  it.each([
    ['once the file was imported', imports({ watchedFileImported: true })],
    ['when every watched film was read', imports({ sync: watchedRead() })],
    [
      'while the file is being imported',
      imports({ export: letterboxdImport({ kind: 'export', status: 'running' }) }),
    ],
    ['while the first import runs', imports({ sync: letterboxdImport({ status: 'running' }) })],
    ['before the server answered', undefined],
  ])('stays silent %s', (_, known) => {
    expect(missesWatchedFilms(LINKED, known)).toBe(false);
  });

  it('stays silent without Letterboxd, or with the films vus sync off', () => {
    expect(missesWatchedFilms(null, imports())).toBe(false);
    expect(missesWatchedFilms({ ...LINKED, letterboxdUsername: null }, imports())).toBe(false);
    expect(missesWatchedFilms({ ...LINKED, letterboxdSyncWatched: false }, imports())).toBe(false);
  });
});
