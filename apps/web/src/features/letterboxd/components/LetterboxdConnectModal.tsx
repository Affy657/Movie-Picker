import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import { Bookmark, Check, Clock, Eye, Import, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useAsyncAction } from '@/shared/hooks/useAsyncAction';
import { useAnalytics } from '@/shared/hooks/useAnalytics';
import { useTranslation } from '@/shared/i18n';
import InfoBubble from '@/shared/components/InfoBubble';
import {
  startLetterboxdSync,
  type LetterboxdConfirmResult,
  type LetterboxdImport,
  type LetterboxdPendingChoice,
} from '@/features/letterboxd/api/letterboxdApi';
import {
  importErrorOf,
  listChangesText,
  pendingChoicesOf,
  reportedLists,
  syncErrorMessage,
  unmatchedTitlesOf,
} from '@/features/letterboxd/utils/syncReport';
import {
  useFollowLetterboxdImport,
  useLetterboxdImports,
} from '@/features/letterboxd/hooks/useLetterboxdImports';
import { useLetterboxdChoicesSettled } from '@/features/letterboxd/hooks/useLetterboxdChoicesSettled';
import { isImportActive } from '@/features/letterboxd/utils/importProgress';
import { missesWatchedFilms } from '@/features/letterboxd/utils/missingWatchedFilms';
import LetterboxdChoicesModal from './LetterboxdChoicesModal';
import LetterboxdImportProgress from './LetterboxdImportProgress';
import styles from './LetterboxdConnectModal.module.css';
import Modal, { ModalActions, ModalBody, ModalFooter } from '@/shared/components/Modal';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import Card from '@/shared/components/Card';

const LetterboxdExportDialog = lazy(
  () => import('@/features/letterboxd/components/LetterboxdExportDialog')
);

interface LetterboxdConnectModalProps {
  open: boolean;
  onClose: () => void;
}

function ReadListRow({
  icon: Icon,
  title,
  detail,
}: Readonly<{ icon: LucideIcon; title: string; detail: string }>) {
  return (
    <div className={styles.list}>
      <Icon size={ICON_SIZE.md} aria-hidden className={styles.listIcon} />
      <div>
        <p className={styles.listTitle}>{title}</p>
        <p className={styles.listDetail}>{detail}</p>
      </div>
    </div>
  );
}

function ConnectFormModal({
  onClose,
  onStarted,
  failure,
}: Readonly<{
  onClose: () => void;
  onStarted: (importId: string) => void;
  failure: string | null;
}>) {
  const { t } = useTranslation();
  const { patchProfile } = useAuth();
  const { track } = useAnalytics();
  const follow = useFollowLetterboxdImport();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [username, setUsername] = useState('');
  const [notStarted, setNotStarted] = useState(false);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const connectAction = useCallback(async () => {
    await patchProfile({ letterboxdUsername: username.trim() });
    track('letterboxd_connected');
    const started = await startLetterboxdSync(false);
    if (started.import) await follow(started.import);
    return started;
  }, [follow, patchProfile, username, track]);

  const {
    run: runConnect,
    loading: connecting,
    error: connectError,
  } = useAsyncAction(connectAction, t('auth.account.letterboxd.connectFallbackError'));

  const handleSubmit = async () => {
    const started = await runConnect();
    if (!started) return;
    if (started.import) onStarted(started.import.id);
    else setNotStarted(true);
  };

  const error =
    connectError ?? (notStarted ? t('auth.account.letterboxd.syncDeferred') : null) ?? failure;

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      column
      titleId={titleId}
      title={t('auth.account.letterboxd.connectTitle')}
    >
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
      >
        <ModalBody className={styles.body}>
          <div className={styles.introRow}>
            <p className={styles.intro}>{t('auth.account.letterboxd.connectIntro')}</p>
            <InfoBubble label={t('auth.account.letterboxd.helpTitle')}>
              <p>{t('auth.account.letterboxd.helpSync')}</p>
              <p>{t('auth.account.letterboxd.helpSafety')}</p>
              <p>{t('auth.account.letterboxd.helpUsername')}</p>
            </InfoBubble>
          </div>

          <div className={styles.fieldCol}>
            <label className={styles.fieldLabel} htmlFor="letterboxd-connect-username">
              {t('auth.account.letterboxd.usernameLabel')}
            </label>
            <input
              ref={inputRef}
              id="letterboxd-connect-username"
              type="text"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t('auth.account.letterboxd.usernamePlaceholder')}
              maxLength={40}
              disabled={connecting}
            />
          </div>

          <div className={styles.lists}>
            <ReadListRow
              icon={Bookmark}
              title={t('watchlist.title')}
              detail={t('auth.account.letterboxd.connectWatchlist')}
            />
            <ReadListRow
              icon={Eye}
              title={t('watched.title')}
              detail={t('auth.account.letterboxd.connectWatched')}
            />
          </div>

          {!connecting && error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </ModalBody>

        <ModalFooter>
          <ModalActions>
            <Button type="button" onClick={onClose} disabled={connecting}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={connecting || username.trim().length === 0}
            >
              <Import size={ICON_SIZE.md} aria-hidden />
              <span>
                {connecting
                  ? t('auth.account.letterboxd.connectSubmitting')
                  : t('auth.account.letterboxd.connectSubmit')}
              </span>
            </Button>
          </ModalActions>
        </ModalFooter>
      </form>
    </Modal>
  );
}

function ImportingModal({
  started,
  onClose,
}: Readonly<{ started: LetterboxdImport; onClose: () => void }>) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      column
      titleId={titleId}
      title={t('auth.account.letterboxd.connectTitle')}
    >
      <ModalBody>
        <LetterboxdImportProgress
          inWindow
          started={started}
          hint={t('auth.account.letterboxd.importCloseWindow')}
        />
      </ModalBody>
      <ModalFooter>
        <ModalActions>
          <Button type="button" onClick={onClose}>
            {t('common.close')}
          </Button>
        </ModalActions>
      </ModalFooter>
    </Modal>
  );
}

function ReportChangesRow({ text }: Readonly<{ text: string }>) {
  return (
    <span className={styles.reportRow}>
      <span className={styles.reportIconOk}>
        <Check size={ICON_SIZE.sm} aria-hidden />
      </span>
      <span>{text}</span>
    </span>
  );
}

function DoneModal({
  onClose,
  report,
  confirmedCount,
  undecidedTitles,
  onImportFile,
}: Readonly<{
  onClose: () => void;
  report: LetterboxdImport;
  confirmedCount: number;
  undecidedTitles: string[];
  onImportFile: (() => void) | null;
}>) {
  const { t } = useTranslation();
  const titleId = useId();
  const syncError = syncErrorMessage(importErrorOf(report), t);
  const unmatchedTitles = unmatchedTitlesOf(report);
  const unmatchedCount = unmatchedTitles.length;
  const undecidedCount = undecidedTitles.length;

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      column
      title={t('auth.account.letterboxd.doneTitle')}
      titleId={titleId}
    >
      <ModalBody className={styles.body}>
        <Card padding="none" surface="sunken" className={styles.report}>
          {syncError && (
            <span className={styles.reportRow}>
              <span className={styles.reportIcon}>
                <TriangleAlert size={ICON_SIZE.sm} aria-hidden />
              </span>
              <span>{syncError}</span>
            </span>
          )}
          {reportedLists(report).map((list) => (
            <ReportChangesRow key={list.target} text={listChangesText(list, t)} />
          ))}
          {confirmedCount > 0 && (
            <span className={styles.reportRow}>
              <span className={styles.reportIconOk}>
                <Check size={ICON_SIZE.sm} aria-hidden />
              </span>
              <span>
                {confirmedCount === 1
                  ? t('auth.account.letterboxd.doneConfirmedOne')
                  : t('auth.account.letterboxd.doneConfirmed', { count: confirmedCount })}
              </span>
            </span>
          )}
          {unmatchedCount > 0 && (
            <span className={styles.reportRow}>
              <span className={styles.reportIcon}>
                <TriangleAlert size={ICON_SIZE.sm} aria-hidden />
              </span>
              <span>
                {unmatchedCount === 1
                  ? t('auth.account.letterboxd.doneUnmatchedOne')
                  : t('auth.account.letterboxd.doneUnmatched', { count: unmatchedCount })}
              </span>
            </span>
          )}
          {unmatchedCount > 0 && (
            <details className={styles.unmatched}>
              <summary>{t('auth.account.letterboxd.doneUnmatchedListToggle')}</summary>
              <ul className={styles.unmatchedList}>
                {unmatchedTitles.map((title) => (
                  <li key={title}>{title}</li>
                ))}
              </ul>
            </details>
          )}
          {undecidedCount > 0 && (
            <span className={styles.reportRow}>
              <span className={styles.reportIcon}>
                <Clock size={ICON_SIZE.sm} aria-hidden />
              </span>
              <span>
                {undecidedCount === 1
                  ? t('auth.account.letterboxd.doneUndecidedOne')
                  : t('auth.account.letterboxd.doneUndecided', { count: undecidedCount })}
              </span>
            </span>
          )}
          {undecidedCount > 0 && (
            <details className={styles.unmatched}>
              <summary>{t('auth.account.letterboxd.doneUndecidedListToggle')}</summary>
              <ul className={styles.unmatchedList}>
                {undecidedTitles.map((title) => (
                  <li key={title}>{title}</li>
                ))}
              </ul>
            </details>
          )}
        </Card>

        <p className={styles.note}>
          {t(
            onImportFile
              ? 'auth.account.letterboxd.doneFileNote'
              : 'auth.account.letterboxd.doneFooterNote'
          )}
        </p>
      </ModalBody>

      <ModalFooter>
        <ModalActions>
          {onImportFile ? (
            <>
              <Button type="button" onClick={onClose}>
                {t('auth.account.letterboxd.doneLater')}
              </Button>
              <Button type="button" variant="primary" onClick={onImportFile}>
                {t('auth.account.letterboxd.export.open')}
              </Button>
            </>
          ) : (
            <Button type="button" variant="primary" onClick={onClose}>
              <Eye size={ICON_SIZE.sm} aria-hidden />
              <span>{t('auth.account.letterboxd.doneCta')}</span>
            </Button>
          )}
        </ModalActions>
      </ModalFooter>
    </Modal>
  );
}

export default function LetterboxdConnectModal({
  open,
  onClose,
}: Readonly<LetterboxdConnectModalProps>) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const settleChoices = useLetterboxdChoicesSettled();
  const [followedId, setFollowedId] = useState<string | null>(null);
  const [confirmResult, setConfirmResult] = useState<LetterboxdConfirmResult | null>(null);
  const [unresolvedChoices, setUnresolvedChoices] = useState<LetterboxdPendingChoice[]>([]);
  const [importingFile, setImportingFile] = useState(false);
  const imports = useLetterboxdImports(open && followedId !== null);
  const sync = imports?.sync;
  const followed = sync?.id === followedId ? sync : null;

  useEffect(() => {
    if (!open) return;
    setFollowedId(null);
    setConfirmResult(null);
    setUnresolvedChoices([]);
    setImportingFile(false);
  }, [open]);

  if (!open) return null;

  if (importingFile) {
    return (
      <Suspense fallback={null}>
        <LetterboxdExportDialog onClose={onClose} />
      </Suspense>
    );
  }

  if (followed && isImportActive(followed)) {
    return <ImportingModal started={followed} onClose={onClose} />;
  }

  if (followed?.status !== 'succeeded') {
    return (
      <ConnectFormModal
        onClose={onClose}
        onStarted={setFollowedId}
        failure={syncErrorMessage(followed ? importErrorOf(followed) : null, t)}
      />
    );
  }

  const pendingChoices = pendingChoicesOf(followed);
  if (pendingChoices.length > 0 && !confirmResult) {
    return (
      <LetterboxdChoicesModal
        open
        choices={pendingChoices}
        onClose={onClose}
        onConfirmed={(result, unresolved) => {
          setConfirmResult(result);
          setUnresolvedChoices(unresolved);
          settleChoices(result);
        }}
      />
    );
  }

  const confirmedCount = (confirmResult?.added ?? 0) + (confirmResult?.watchedAdded ?? 0);
  const undecidedTitles = unresolvedChoices.map((choice) =>
    choice.year ? `${choice.title} (${choice.year})` : choice.title
  );

  return (
    <DoneModal
      onClose={onClose}
      report={followed}
      confirmedCount={confirmedCount}
      undecidedTitles={undecidedTitles}
      onImportFile={missesWatchedFilms(user, imports) ? () => setImportingFile(true) : null}
    />
  );
}
