import { useCallback, useState } from 'react';
import {
  readLetterboxdExport,
  startLetterboxdExportImport,
  type LetterboxdExport,
  type LetterboxdImport,
  type LetterboxdList,
} from '@/features/letterboxd/api/letterboxdApi';
import {
  useFollowLetterboxdImport,
  useLetterboxdImports,
} from '@/features/letterboxd/hooks/useLetterboxdImports';
import { isImportActive } from '@/features/letterboxd/utils/importProgress';
import { ApiError } from '@/shared/api/apiError';
import { useTranslation } from '@/shared/i18n';

export const LETTERBOXD_EXPORT_MAX_FILE_BYTES = 12_000_000;

export type ExportTargets = Record<LetterboxdList, boolean>;

type OwnStep =
  | { kind: 'choose'; error: string | null }
  | { kind: 'reading' }
  | { kind: 'summary'; exported: LetterboxdExport; starting: boolean }
  | { kind: 'started'; importId: string };

export type ExportImportStep =
  | Exclude<OwnStep, { kind: 'started' }>
  | { kind: 'importing'; started: LetterboxdImport }
  | { kind: 'done'; finished: LetterboxdImport };

function stepOf(own: OwnStep, last: LetterboxdImport | null | undefined): ExportImportStep {
  if (own.kind !== 'started') return own;
  if (last?.id !== own.importId) return { kind: 'reading' };
  return isImportActive(last)
    ? { kind: 'importing', started: last }
    : { kind: 'done', finished: last };
}

export function useLetterboxdExportImport() {
  const { t } = useTranslation();
  const follow = useFollowLetterboxdImport();
  const [own, setOwn] = useState<OwnStep>({ kind: 'choose', error: null });
  const last = useLetterboxdImports(own.kind === 'started')?.export;

  const refuse = useCallback(
    (error: unknown) =>
      setOwn({
        kind: 'choose',
        error: ApiError.is(error) ? error.message : t('auth.account.letterboxd.export.readError'),
      }),
    [t]
  );

  const read = useCallback(
    async (files: readonly File[]) => {
      if (files.length === 0) return;
      if (files.some((file) => file.size > LETTERBOXD_EXPORT_MAX_FILE_BYTES)) {
        setOwn({ kind: 'choose', error: t('auth.account.letterboxd.export.tooLarge') });
        return;
      }
      setOwn({ kind: 'reading' });
      try {
        setOwn({ kind: 'summary', exported: await readLetterboxdExport(files), starting: false });
      } catch (error) {
        refuse(error);
      }
    },
    [refuse, t]
  );

  const start = useCallback(
    async (exported: LetterboxdExport, targets: ExportTargets) => {
      setOwn({ kind: 'summary', exported, starting: true });
      try {
        const { import: started } = await startLetterboxdExportImport({
          watched: targets.watched ? exported.watched : [],
          watchlist: targets.watchlist ? exported.watchlist : [],
        });
        if (!started) return;
        await follow(started);
        setOwn({ kind: 'started', importId: started.id });
      } catch (error) {
        refuse(error);
      }
    },
    [follow, refuse]
  );

  const restart = useCallback(() => setOwn({ kind: 'choose', error: null }), []);

  return { step: stepOf(own, last), read, start, restart };
}
