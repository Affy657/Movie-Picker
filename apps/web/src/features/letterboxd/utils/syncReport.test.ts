import { describe, expect, it } from 'vitest';
import { letterboxdListReport } from '@/mocks/handlers';
import { t as translate, type TranslationKey } from '@/shared/i18n';
import type { LetterboxdSyncReport } from '@/features/letterboxd/api/letterboxdApi';
import {
  listChanged,
  listChangesText,
  pendingChoicesOf,
  reportedLists,
  syncMeasureOf,
  truncatedLists,
  unmatchedTitlesOf,
} from './syncReport';

function reportOf(lists: LetterboxdSyncReport['lists']): LetterboxdSyncReport {
  return { lists };
}

const fr = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate(key, params, 'fr');

const CHOICE = {
  rowIndex: 1,
  title: 'Alien',
  year: '1979',
  letterboxdSlug: 'alien',
  target: 'watched' as const,
  rating: null,
  watchedOn: null,
  candidates: [],
};

describe('syncReport', () => {
  it('reports every list read, and an unread one only for what it still changed', () => {
    const report = reportOf([
      letterboxdListReport('watchlist', { incomplete: true, removed: 2 }),
      letterboxdListReport('watched', { incomplete: true }),
    ]);

    expect(reportedLists(report).map((list) => list.target)).toEqual(['watchlist']);
  });

  it('tells which list changed', () => {
    const report = reportOf([
      letterboxdListReport('watchlist'),
      letterboxdListReport('watched', { removed: 1 }),
    ]);

    expect([listChanged(report, 'watchlist'), listChanged(report, 'watched')]).toEqual([
      false,
      true,
    ]);
    expect(syncMeasureOf(report)).toEqual({ changed: true, pendingChoices: 0 });
  });

  it('gathers the choices, the unmatched titles and the truncated lists of all the lists', () => {
    const report = reportOf([
      letterboxdListReport('watchlist', { unmatchedTitles: ['Heat (1995)'], totalTruncated: 3 }),
      letterboxdListReport('watched', {
        unmatchedTitles: ['Heat (1995)', 'Ran (1985)'],
        pendingChoices: [CHOICE],
      }),
    ]);

    expect(pendingChoicesOf(report)).toEqual([CHOICE]);
    expect(unmatchedTitlesOf(report)).toEqual(['Heat (1995)', 'Ran (1985)']);
    expect(truncatedLists(report).map((list) => list.target)).toEqual(['watchlist']);
  });

  it.each([
    ['watchlist', { added: 138 }, 'À voir\u00a0: 138 films ajoutés.'],
    ['watchlist', { added: 1, removed: 2 }, 'À voir\u00a0: 1 film ajouté, 2 retirés.'],
    [
      'watched',
      { added: 12, partial: true },
      'Films vus\u00a0: 12 films ajoutés, les derniers de votre journal.',
    ],
    ['watched', { partial: true }, 'Films vus\u00a0: 0 films ajoutés.'],
    ['watched', { added: 12 }, 'Films vus\u00a0: 12 films ajoutés.'],
  ] as const)('sums up the %s list with %o', (target, changes, text) => {
    expect(listChangesText(letterboxdListReport(target, changes), fr)).toBe(text);
  });
});
