import { useRef, useState, type ReactNode } from 'react';
import { Check, ExternalLink, FileUp } from 'lucide-react';
import LetterboxdChoicesModal from '@/features/letterboxd/components/LetterboxdChoicesModal';
import {
  useLetterboxdExportImport,
  type ExportTargets,
} from '@/features/letterboxd/hooks/useLetterboxdExportImport';
import type {
  LetterboxdExport,
  LetterboxdImport,
  LetterboxdList,
  LetterboxdListReport,
  LetterboxdPendingChoice,
} from '@/features/letterboxd/api/letterboxdApi';
import LetterboxdImportProgress from '@/features/letterboxd/components/LetterboxdImportProgress';
import { useLetterboxdChoicesSettled } from '@/features/letterboxd/hooks/useLetterboxdChoicesSettled';
import { exportFailedText } from '@/features/letterboxd/utils/importProgress';
import {
  filmsAddedText,
  pendingChoicesOf,
  pendingChoicesText,
  unmatchedTitlesOf,
  unmatchedTitlesText,
} from '@/features/letterboxd/utils/syncReport';
import Button, { buttonClass } from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import { ICON_SIZE } from '@/shared/components/iconSize';
import LinkButton from '@/shared/components/LinkButton';
import { ModalActions } from '@/shared/components/Modal';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import ToggleRow from '@/shared/components/ToggleRow';
import { useTranslation, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import styles from './LetterboxdExportDialog.module.css';

const LETTERBOXD_EXPORT_PAGE = 'https://letterboxd.com/settings/data/';
const ACCEPTED_FILES = '.zip,.csv,application/zip,text/csv';

function ChooseStep({
  error,
  onFiles,
}: Readonly<{ error: string | null; onFiles: (files: File[]) => void }>) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <ol className={styles.steps}>
        <li>
          <p className={styles.stepText}>{t('auth.account.letterboxd.export.stepExport')}</p>
          <a
            href={LETTERBOXD_EXPORT_PAGE}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass({ size: 'sm' })}
          >
            <ExternalLink size={ICON_SIZE.sm} aria-hidden />
            {t('auth.account.letterboxd.export.exportLink')}
          </a>
        </li>
        <li>
          <p className={styles.stepText}>{t('auth.account.letterboxd.export.stepFile')}</p>
          <input
            ref={input}
            type="file"
            accept={ACCEPTED_FILES}
            multiple
            className="visually-hidden"
            aria-label={t('auth.account.letterboxd.export.chooseFile')}
            onChange={(event) => onFiles([...(event.target.files ?? [])])}
          />
          <Button size="sm" variant="primary" onClick={() => input.current?.click()}>
            <FileUp size={ICON_SIZE.sm} aria-hidden />
            {t('auth.account.letterboxd.export.chooseFile')}
          </Button>
          <p className={styles.hint}>{t('auth.account.letterboxd.export.unzippedHint')}</p>
        </li>
      </ol>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </>
  );
}

function SummaryStep({
  exported,
  targets,
  onChange,
}: Readonly<{
  exported: LetterboxdExport;
  targets: ExportTargets;
  onChange: (targets: ExportTargets) => void;
}>) {
  const { t } = useTranslation();
  if (exported.watched.length + exported.watchlist.length === 0)
    return <p className={styles.lead}>{t('auth.account.letterboxd.export.nothingFound')}</p>;
  return (
    <>
      <p className={styles.lead}>{t('auth.account.letterboxd.export.found')}</p>
      <div className={styles.targets}>
        {exported.watched.length > 0 && (
          <ToggleRow
            title={t('watched.title')}
            description={pluralizeCount(
              exported.watched.length,
              'auth.account.letterboxd.export.filmsOne',
              'auth.account.letterboxd.export.films',
              t
            )}
            checked={targets.watched}
            onChange={(watched) => onChange({ ...targets, watched })}
          />
        )}
        {exported.watchlist.length > 0 && (
          <ToggleRow
            title={t('watchlist.title')}
            description={pluralizeCount(
              exported.watchlist.length,
              'auth.account.letterboxd.export.filmsOne',
              'auth.account.letterboxd.export.films',
              t
            )}
            checked={targets.watchlist}
            onChange={(watchlist) => onChange({ ...targets, watchlist })}
          />
        )}
      </div>
      <p className={styles.hint}>{t('auth.account.letterboxd.export.noDuplicate')}</p>
    </>
  );
}

function TallyLine({
  list,
  confirmed,
}: Readonly<{ list: LetterboxdListReport; confirmed: number }>) {
  const { t } = useTranslation();
  return (
    <p className={styles.tally}>
      <span className={styles.tallyIcon}>
        <Check size={ICON_SIZE.sm} aria-hidden />
      </span>
      <span>
        {t('auth.account.letterboxd.export.tally', {
          list: t(list.target === 'watched' ? 'watched.title' : 'watchlist.title'),
          added: filmsAddedText(list.added + confirmed, t),
          already: pluralizeCount(
            list.alreadyPresent,
            'auth.account.letterboxd.export.alreadyPresentOne',
            'auth.account.letterboxd.export.alreadyPresent',
            t
          ),
        })}
      </span>
    </p>
  );
}

function outcomeLine(finished: LetterboxdImport, t: Translate): string {
  if (finished.status !== 'succeeded') return exportFailedText(finished, t);
  return pluralizeCount(
    finished.total,
    'auth.account.letterboxd.export.finishedOne',
    'auth.account.letterboxd.export.finished',
    t
  );
}

function DoneStep({
  finished,
  confirmed,
  onChoose,
}: Readonly<{ finished: LetterboxdImport; confirmed: ConfirmedCounts; onChoose: () => void }>) {
  const { t } = useTranslation();
  const pendingCount = pendingChoicesOf(finished).length;
  const unmatched = unmatchedTitlesOf(finished);
  return (
    <>
      <output className={finished.status === 'succeeded' ? styles.lead : styles.error}>
        {outcomeLine(finished, t)}
      </output>
      <Card padding="none" surface="sunken" className={styles.report}>
        {finished.lists.map((list) => (
          <TallyLine key={list.target} list={list} confirmed={confirmed[list.target]} />
        ))}
        {pendingCount > 0 && (
          <LinkButton size="sm" className={styles.reportAction} onClick={onChoose}>
            {pendingChoicesText(pendingCount, t)}
          </LinkButton>
        )}
        {unmatched.length > 0 && (
          <details className={styles.unmatched}>
            <summary>{unmatchedTitlesText(unmatched.length, t)}</summary>
            <ul className={styles.unmatchedList}>
              {unmatched.map((title) => (
                <li key={title}>{title}</li>
              ))}
            </ul>
          </details>
        )}
      </Card>
    </>
  );
}

type ConfirmedCounts = Record<LetterboxdList, number>;

const NONE_CONFIRMED: ConfirmedCounts = { watched: 0, watchlist: 0 };

const ALL_TARGETS: ExportTargets = { watched: true, watchlist: true };

export default function LetterboxdExportDialog({ onClose }: Readonly<{ onClose: () => void }>) {
  const { t } = useTranslation();
  const flow = useLetterboxdExportImport();
  const [targets, setTargets] = useState<ExportTargets>(ALL_TARGETS);
  const settleChoices = useLetterboxdChoicesSettled();
  const [choices, setChoices] = useState<LetterboxdPendingChoice[] | null>(null);
  const [confirmed, setConfirmed] = useState(NONE_CONFIRMED);
  const { step } = flow;

  if (choices) {
    return (
      <LetterboxdChoicesModal
        open
        fromExport
        choices={choices}
        onClose={() => setChoices(null)}
        onConfirmed={(result) => {
          setChoices(null);
          setConfirmed((before) => ({
            watched: before.watched + result.watchedAdded,
            watchlist: before.watchlist + result.added,
          }));
          settleChoices(result);
        }}
      />
    );
  }

  let body: ReactNode = null;
  let footer: ReactNode = null;
  switch (step.kind) {
    case 'choose':
      body = <ChooseStep error={step.error} onFiles={(files) => void flow.read(files)} />;
      footer = <Button onClick={onClose}>{t('common.cancel')}</Button>;
      break;
    case 'reading':
      body = <p className={styles.lead}>{t('auth.account.letterboxd.export.reading')}</p>;
      footer = <Button onClick={onClose}>{t('common.cancel')}</Button>;
      break;
    case 'summary': {
      const chosen =
        (targets.watched && step.exported.watched.length > 0) ||
        (targets.watchlist && step.exported.watchlist.length > 0);
      body = <SummaryStep exported={step.exported} targets={targets} onChange={setTargets} />;
      footer = (
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            disabled={!chosen || step.starting}
            onClick={() => void flow.start(step.exported, targets)}
          >
            {t('auth.account.letterboxd.export.start')}
          </Button>
        </>
      );
      break;
    }
    case 'importing':
      body = (
        <LetterboxdImportProgress
          inWindow
          started={step.started}
          hint={t('auth.account.letterboxd.importCloseWindow')}
        />
      );
      footer = <Button onClick={onClose}>{t('common.close')}</Button>;
      break;
    case 'done':
      body = (
        <DoneStep
          finished={step.finished}
          confirmed={confirmed}
          onChoose={() => setChoices(pendingChoicesOf(step.finished))}
        />
      );
      footer = (
        <>
          {step.finished.status !== 'succeeded' && (
            <Button onClick={flow.restart}>{t('auth.account.letterboxd.export.again')}</Button>
          )}
          <Button variant="primary" onClick={onClose}>
            {t('common.close')}
          </Button>
        </>
      );
      break;
  }

  return (
    <ResponsiveDialog
      open
      title={t('auth.account.letterboxd.export.title')}
      onClose={onClose}
      footer={<ModalActions>{footer}</ModalActions>}
    >
      <div aria-live={step.kind === 'importing' ? 'off' : 'polite'}>{body}</div>
    </ResponsiveDialog>
  );
}
