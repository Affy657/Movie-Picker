import { lazy, Suspense, useState } from 'react';
import { FileUp } from 'lucide-react';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import sharedStyles from '@/shared/components/SettingsSection.module.css';
import { useTranslation, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import type {
  LetterboxdImport,
  LetterboxdImports,
  LetterboxdPendingChoice,
} from '@/features/letterboxd/api/letterboxdApi';
import LetterboxdChoicesModal from '@/features/letterboxd/components/LetterboxdChoicesModal';
import LetterboxdImportProgress from '@/features/letterboxd/components/LetterboxdImportProgress';
import LetterboxdImportReport from '@/features/letterboxd/components/LetterboxdImportReport';
import { useLetterboxdChoicesSettled } from '@/features/letterboxd/hooks/useLetterboxdChoicesSettled';
import { exportFailedText, isImportActive } from '@/features/letterboxd/utils/importProgress';
import { pendingChoicesOf } from '@/features/letterboxd/utils/syncReport';

const LetterboxdExportDialog = lazy(
  () => import('@/features/letterboxd/components/LetterboxdExportDialog')
);

function importedFileText(
  finished: LetterboxdImport,
  locale: string,
  t: Translate
): string | undefined {
  const watched = finished.lists.find((list) => list.target === 'watched');
  if (!watched) return undefined;
  const count = watched.totalOnLetterboxd;
  const date = new Date(finished.finishedAt ?? finished.startedAt).toLocaleDateString(locale, {
    dateStyle: 'medium',
  });
  return pluralizeCount(
    count,
    'auth.account.letterboxd.export.importedOne',
    'auth.account.letterboxd.export.imported',
    t,
    { date, count: new Intl.NumberFormat(locale).format(count) }
  );
}

export default function LetterboxdFileRow({
  imports,
  expected,
}: Readonly<{ imports: LetterboxdImports | undefined; expected: boolean }>) {
  const { t, locale } = useTranslation();
  const settleChoices = useLetterboxdChoicesSettled();
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<LetterboxdPendingChoice[] | null>(null);
  const last = imports?.export ?? null;
  const running = isImportActive(last) ? last : null;
  const finished = last?.status === 'succeeded' ? last : null;
  const failure = last?.status === 'failed' ? exportFailedText(last, t) : null;
  const imported = finished ? importedFileText(finished, locale, t) : undefined;

  return (
    <div className={sharedStyles.row}>
      <FileUp size={ICON_SIZE.xl} aria-hidden className={sharedStyles.rowIcon} />
      <div className={sharedStyles.rowMain}>
        <p className={sharedStyles.rowLabel}>{t('auth.account.letterboxd.export.rowLabel')}</p>
        {running && (
          <LetterboxdImportProgress
            started={running}
            hint={t('auth.account.letterboxd.importLeavePage')}
          />
        )}
        {!running && !imported && (
          <p className={sharedStyles.rowSub}>{t('auth.account.letterboxd.export.rowHint')}</p>
        )}
        {finished && (
          <LetterboxdImportReport
            report={finished}
            summary={imported}
            onOpenChoices={() => setChoices(pendingChoicesOf(finished))}
          />
        )}
        {failure && (
          <p className={sharedStyles.rowSub} role="alert">
            {failure}
          </p>
        )}
      </div>
      {!running && (
        <Button
          type="button"
          variant={expected ? 'primary' : 'secondary'}
          onClick={() => setOpen(true)}
        >
          {t(
            imports?.watchedFileImported
              ? 'auth.account.letterboxd.export.openAgain'
              : 'auth.account.letterboxd.export.open'
          )}
        </Button>
      )}
      {open && (
        <Suspense fallback={null}>
          <LetterboxdExportDialog onClose={() => setOpen(false)} />
        </Suspense>
      )}
      {choices && (
        <LetterboxdChoicesModal
          open
          fromExport
          choices={choices}
          onClose={() => setChoices(null)}
          onConfirmed={(result) => {
            setChoices(null);
            settleChoices(result);
          }}
        />
      )}
    </div>
  );
}
