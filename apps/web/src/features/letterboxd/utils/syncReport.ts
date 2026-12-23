import { API_ERROR_REASONS } from '@/shared/api/apiError';
import type { Translate, TranslationKey } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import type {
  LetterboxdImport,
  LetterboxdList,
  LetterboxdListReport,
  LetterboxdPendingChoice,
  LetterboxdSyncReport,
} from '@/features/letterboxd/api/letterboxdApi';

export const LETTERBOXD_MAX_CHOICES = 300;

const LIST_REPORT_KEYS: Record<
  LetterboxdList,
  { changes: TranslationKey; truncatedOne: TranslationKey; truncated: TranslationKey }
> = {
  watchlist: {
    changes: 'auth.account.letterboxd.reportChanges',
    truncatedOne: 'auth.account.letterboxd.reportTruncatedOne',
    truncated: 'auth.account.letterboxd.reportTruncated',
  },
  watched: {
    changes: 'auth.account.letterboxd.reportWatchedChanges',
    truncatedOne: 'auth.account.letterboxd.reportWatchedPartialOne',
    truncated: 'auth.account.letterboxd.reportWatchedPartial',
  },
};

export function filmsAddedText(count: number, t: Translate): string {
  return pluralizeCount(
    count,
    'auth.account.letterboxd.filmsAddedOne',
    'auth.account.letterboxd.filmsAdded',
    t
  );
}

function filmsRemovedText(count: number, t: Translate): string {
  return pluralizeCount(
    count,
    'auth.account.letterboxd.filmsRemovedOne',
    'auth.account.letterboxd.filmsRemoved',
    t
  );
}

export function pendingChoicesText(count: number, t: Translate): string {
  return pluralizeCount(
    count,
    'auth.account.letterboxd.reportPendingOne',
    'auth.account.letterboxd.reportPending',
    t
  );
}

export function unmatchedTitlesText(count: number, t: Translate): string {
  return pluralizeCount(
    count,
    'auth.account.letterboxd.reportUnmatchedOne',
    'auth.account.letterboxd.reportUnmatched',
    t
  );
}

export function pendingChoicesOf(report: LetterboxdSyncReport): LetterboxdPendingChoice[] {
  return report.lists.flatMap((list) => list.pendingChoices);
}

function changed(list: LetterboxdListReport): boolean {
  return list.added > 0 || list.removed > 0;
}

export function listChanged(report: LetterboxdSyncReport, target: LetterboxdList): boolean {
  return report.lists.some((list) => list.target === target && changed(list));
}

export function syncMeasureOf(report: LetterboxdSyncReport): {
  changed: boolean;
  pendingChoices: number;
} {
  return {
    changed: report.lists.some(changed),
    pendingChoices: pendingChoicesOf(report).length,
  };
}

export function isWatchedChoice(choice: LetterboxdPendingChoice): boolean {
  return choice.target === 'watched';
}

export function reportedLists(report: LetterboxdSyncReport): LetterboxdListReport[] {
  return report.lists.filter((list) => !list.incomplete || changed(list));
}

export function listChangesText(list: LetterboxdListReport, t: Translate): string {
  const added = filmsAddedText(list.added, t);
  const changes = list.removed === 0 ? added : `${added}, ${filmsRemovedText(list.removed, t)}`;
  const latestOnly = list.target === 'watched' && list.partial && list.added > 0;
  return t(
    latestOnly
      ? 'auth.account.letterboxd.reportWatchedLatest'
      : LIST_REPORT_KEYS[list.target].changes,
    { changes }
  );
}

export function truncatedLists(report: LetterboxdSyncReport): LetterboxdListReport[] {
  return report.lists.filter((list) => list.totalTruncated > 0);
}

export function finishedText(report: LetterboxdSyncReport, t: Translate): string {
  const total = (count: (list: LetterboxdListReport) => number) =>
    report.lists.reduce((sum, list) => sum + count(list), 0);
  const added = filmsAddedText(
    total((list) => list.added),
    t
  );
  const removed = total((list) => list.removed);
  return removed === 0
    ? t('auth.account.letterboxd.importFinished', { added })
    : t('auth.account.letterboxd.importFinishedWithRemovals', {
        added,
        removed: filmsRemovedText(removed, t),
      });
}

export function listTruncatedText(list: LetterboxdListReport, t: Translate): string {
  const keys = LIST_REPORT_KEYS[list.target];
  return pluralizeCount(list.totalTruncated, keys.truncatedOne, keys.truncated, t);
}

export function unmatchedTitlesOf(report: LetterboxdSyncReport): string[] {
  return [...new Set(report.lists.flatMap((list) => list.unmatchedTitles))];
}

export function importErrorOf(finished: Pick<LetterboxdImport, 'error' | 'lists'>): string | null {
  return finished.error ?? finished.lists.find((list) => list.error !== null)?.error ?? null;
}

const SYNC_ERROR_KEYS: Record<string, TranslationKey> = {
  [API_ERROR_REASONS.letterboxdWatchlistIncomplete]: 'apiErrors.letterboxd_watchlist_incomplete',
  [API_ERROR_REASONS.letterboxdWatchedIncomplete]: 'apiErrors.letterboxd_watched_incomplete',
  [API_ERROR_REASONS.letterboxdSyncUnavailable]: 'apiErrors.letterboxd_sync_unavailable',
  [API_ERROR_REASONS.letterboxdSyncFailed]: 'apiErrors.letterboxd_sync_failed',
};

export function syncErrorMessage(stored: string | null, t: Translate): string | null {
  if (stored === null) return null;
  const key = SYNC_ERROR_KEYS[stored];
  return key ? t(key) : stored;
}
