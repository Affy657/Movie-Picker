import { lazy, Suspense, useState } from 'react';
import { FileUp } from 'lucide-react';
import Button from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import { ICON_SIZE } from '@/shared/components/iconSize';
import sharedStyles from '@/shared/components/SettingsSection.module.css';
import { useTranslation } from '@/shared/i18n';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type { LetterboxdPendingChoice } from '@/features/letterboxd/api/letterboxdApi';
import LetterboxdChoicesModal from '@/features/letterboxd/components/LetterboxdChoicesModal';
import LetterboxdImportProgress from '@/features/letterboxd/components/LetterboxdImportProgress';
import LetterboxdImportReport from '@/features/letterboxd/components/LetterboxdImportReport';
import { useLetterboxdChoicesSettled } from '@/features/letterboxd/hooks/useLetterboxdChoicesSettled';
import { useLetterboxdImports } from '@/features/letterboxd/hooks/useLetterboxdImports';
import { exportFailedText, isImportActive } from '@/features/letterboxd/utils/importProgress';
import { pendingChoicesOf } from '@/features/letterboxd/utils/syncReport';

const LetterboxdExportDialog = lazy(
  () => import('@/features/letterboxd/components/LetterboxdExportDialog')
);

export default function LetterboxdExportSection() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const settleChoices = useLetterboxdChoicesSettled();
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<LetterboxdPendingChoice[] | null>(null);
  const last = useLetterboxdImports(user !== null)?.export ?? null;
  const running = isImportActive(last) ? last : null;
  const finished = last?.status === 'succeeded' ? last : null;
  const failure = last?.status === 'failed' ? exportFailedText(last, t) : null;

  return (
    <Card padding="none" elevation="sm" className={sharedStyles.card}>
      <p className={sharedStyles.cardTitle}>
        <span>{t('auth.account.letterboxd.export.cardTitle')}</span>
      </p>
      <div className={`${sharedStyles.row} ${sharedStyles.noDivider}`}>
        <FileUp size={ICON_SIZE.xl} aria-hidden className={sharedStyles.rowIcon} />
        <div className={sharedStyles.rowMain}>
          <p className={sharedStyles.rowLabel}>{t('auth.account.letterboxd.export.rowLabel')}</p>
          {running ? (
            <LetterboxdImportProgress
              started={running}
              hint={t('auth.account.letterboxd.importLeavePage')}
            />
          ) : (
            <p className={sharedStyles.rowSub}>{t('auth.account.letterboxd.export.rowHint')}</p>
          )}
          {finished && (
            <LetterboxdImportReport
              report={finished}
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
          <Button type="button" onClick={() => setOpen(true)}>
            {t('auth.account.letterboxd.export.open')}
          </Button>
        )}
      </div>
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
    </Card>
  );
}
