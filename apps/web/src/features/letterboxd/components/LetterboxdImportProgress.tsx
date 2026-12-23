import clsx from 'clsx';
import type { LetterboxdImport } from '@/features/letterboxd/api/letterboxdApi';
import { importPercent, importProgressText } from '@/features/letterboxd/utils/importProgress';
import ProgressBar from '@/shared/components/ProgressBar';
import { useTranslation } from '@/shared/i18n';
import styles from './LetterboxdImportProgress.module.css';

export default function LetterboxdImportProgress({
  started,
  hint,
  inWindow = false,
}: Readonly<{ started: LetterboxdImport; hint: string; inWindow?: boolean }>) {
  const { t } = useTranslation();
  const waiting = started.status === 'waiting';
  return (
    <div className={clsx(styles.root, inWindow && styles.inWindow)}>
      <p className={clsx(styles.text, inWindow && styles.lead)}>{importProgressText(started, t)}</p>
      {started.phase === 'reading' ? (
        !waiting && <ProgressBar value={null} />
      ) : (
        <ProgressBar value={importPercent(started)} tone={waiting ? 'warning' : 'success'} />
      )}
      {!waiting && <p className={styles.text}>{hint}</p>}
    </div>
  );
}
