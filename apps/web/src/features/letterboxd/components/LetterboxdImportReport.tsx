import type { LetterboxdSyncReport } from '@/features/letterboxd/api/letterboxdApi';
import {
  finishedText,
  listTruncatedText,
  pendingChoicesOf,
  pendingChoicesText,
  truncatedLists,
  unmatchedTitlesOf,
  unmatchedTitlesText,
} from '@/features/letterboxd/utils/syncReport';
import LinkButton from '@/shared/components/LinkButton';
import { useTranslation } from '@/shared/i18n';
import styles from './LetterboxdImportReport.module.css';

export default function LetterboxdImportReport({
  report,
  summary,
  onOpenChoices,
}: Readonly<{ report: LetterboxdSyncReport; summary?: string; onOpenChoices: () => void }>) {
  const { t } = useTranslation();
  const pendingCount = pendingChoicesOf(report).length;
  const unmatchedTitles = unmatchedTitlesOf(report);
  return (
    <div className={styles.root}>
      <output className={styles.line}>{summary ?? finishedText(report, t)}</output>
      {pendingCount > 0 && (
        <LinkButton size="sm" className={styles.action} onClick={onOpenChoices}>
          {pendingChoicesText(pendingCount, t)}
        </LinkButton>
      )}
      {unmatchedTitles.length > 0 && (
        <details className={styles.line}>
          <summary className={styles.summary}>
            {unmatchedTitlesText(unmatchedTitles.length, t)}
          </summary>
          <ul className={styles.titles}>
            {unmatchedTitles.map((title) => (
              <li key={title}>{title}</li>
            ))}
          </ul>
        </details>
      )}
      {truncatedLists(report).map((list) => (
        <p key={list.target} className={styles.line}>
          {listTruncatedText(list, t)}
        </p>
      ))}
    </div>
  );
}
