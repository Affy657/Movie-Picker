import type {
  LetterboxdImport,
  LetterboxdImports,
  LetterboxdList,
} from '@/features/letterboxd/api/letterboxdApi';
import type { Translate } from '@/shared/i18n';

type ProgressOf = Pick<LetterboxdImport, 'status' | 'phase' | 'done' | 'total'>;

export function isImportActive(
  started: Pick<LetterboxdImport, 'status'> | null | undefined
): boolean {
  return started?.status === 'running' || started?.status === 'waiting';
}

export function hasActiveImport(imports: LetterboxdImports | undefined): boolean {
  return isImportActive(imports?.sync) || isImportActive(imports?.export);
}

export function importPercent({ done, total }: Pick<LetterboxdImport, 'done' | 'total'>): number {
  return total > 0 ? Math.floor((done / total) * 100) : 0;
}

export function importPercentOfList(
  imports: LetterboxdImports | undefined,
  target: LetterboxdList
): number | null {
  const filling = [imports?.sync, imports?.export].find(
    (started) =>
      isImportActive(started) &&
      !started?.automatic &&
      started?.lists.some((list) => list.target === target)
  );
  return filling ? importPercent(filling) : null;
}

export function importProgressText(
  { status, phase, done, total }: ProgressOf,
  t: Translate
): string {
  const counts = { done: String(done), total: String(total) };
  if (phase === 'reading') {
    return status === 'waiting'
      ? t('auth.account.letterboxd.importWaitingForProfile')
      : t('auth.account.letterboxd.importReading');
  }
  if (status === 'waiting') return t('auth.account.letterboxd.importWaitingForCatalogue', counts);
  return total === 1
    ? t('auth.account.letterboxd.importProgressOne', counts)
    : t('auth.account.letterboxd.importProgress', counts);
}

export function exportFailedText(
  { done, total }: Pick<LetterboxdImport, 'done' | 'total'>,
  t: Translate
): string {
  return t('auth.account.letterboxd.export.failed', { done: String(done), total: String(total) });
}
