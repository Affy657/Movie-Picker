import { useId, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { ChevronDown, ScrollText, ShieldAlert, ShieldCheck } from 'lucide-react';
import clsx from 'clsx';
import { ROUTES } from '@/app/routes';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import EmptyState from '@/shared/components/EmptyState';
import IconButton from '@/shared/components/IconButton';
import InlineError from '@/shared/components/InlineError';
import { Skeleton, SkeletonScreen } from '@/shared/components/Skeleton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation, type Translate } from '@/shared/i18n';
import { notificationTypeLabel } from './AdminNotificationRow';
import AdminSection from './AdminSection';
import { formatAdminDateTime } from './adminDates';
import {
  ACCOUNT_RULES,
  NOTIFICATION_TYPES,
  fetchAdminAudit,
  type AdminAuditEntry,
  type AdminAuditPage,
} from './adminApi';
import styles from './AdminPage.module.css';

const SESSION_METHODS = ['email', 'google', 'github', 'passkey'] as const;

const KNOWN_ACTIONS = [
  'console_access_denied',
  'admin_passkey_added',
  'admin_passkey_removed',
  'admin_password_reset',
  'admin_photo_removed',
  'admin_photo_dismissed',
  'admin_account_suspended',
  'admin_account_reactivated',
  'admin_notification_resent',
  'admin_notification_dismissed',
] as const satisfies readonly AdminAuditEntry['action'][];

const DECISIONS: ReadonlySet<KnownAction> = new Set([
  'admin_photo_removed',
  'admin_photo_dismissed',
  'admin_account_suspended',
  'admin_account_reactivated',
  'admin_notification_resent',
  'admin_notification_dismissed',
]);

const PHOTO_KINDS = ['avatar', 'banner'] as const;

const DISMISSAL_CAUSES = ['event_gone'] as const;

const NOTE_FIELD = 'note=';

type KnownAction = (typeof KNOWN_ACTIONS)[number];

function isOneOf<Value extends string>(
  list: readonly Value[],
  value: string | null | undefined
): value is Value {
  return value !== null && value !== undefined && (list as readonly string[]).includes(value);
}

function knownActionOf(entry: AdminAuditEntry): KnownAction | null {
  return KNOWN_ACTIONS.find((action) => action === entry.action) ?? null;
}

function titleOf(entry: AdminAuditEntry, t: Translate): string {
  const action = knownActionOf(entry);
  return action ? t(`admin.journal.actions.${action}`) : t('admin.journal.unknownAction');
}

type DecisionReason = { fields: ReadonlyMap<string, string>; note: string | null };

function decisionReasonOf(reason: string): DecisionReason {
  const noteAt = reason.startsWith(NOTE_FIELD) ? 0 : reason.indexOf(` ${NOTE_FIELD}`);
  const structured = noteAt < 0 ? reason : reason.slice(0, noteAt);
  const note =
    noteAt < 0 ? null : reason.slice(reason.indexOf(NOTE_FIELD, noteAt) + NOTE_FIELD.length);
  const fields = new Map<string, string>();
  for (const field of structured.split(' ')) {
    const equals = field.indexOf('=');
    if (equals > 0) fields.set(field.slice(0, equals), field.slice(equals + 1));
  }
  return { fields, note };
}

function decisionDetailOf(reason: DecisionReason, t: Translate): string | null {
  const kind = reason.fields.get('kind');
  const rule = reason.fields.get('rule');
  const notificationType = reason.fields.get('type');
  const cause = reason.fields.get('cause');
  const parts = [
    isOneOf(PHOTO_KINDS, kind) ? t(`admin.journal.photoKinds.${kind}`) : null,
    isOneOf(ACCOUNT_RULES, rule) ? t(`admin.rules.${rule}`) : null,
    isOneOf(NOTIFICATION_TYPES, notificationType)
      ? notificationTypeLabel(notificationType, t)
      : null,
    isOneOf(DISMISSAL_CAUSES, cause) ? t(`admin.journal.causes.${cause}`) : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(', ') : null;
}

type EntryDetail = { detail: string | null; note: string | null };

function detailOf(entry: AdminAuditEntry, t: Translate): EntryDetail {
  const action = knownActionOf(entry);
  if (action === 'console_access_denied') {
    const method = isOneOf(SESSION_METHODS, entry.reason) ? entry.reason : 'unknown';
    return { detail: t(`admin.journal.sessionMethods.${method}`), note: null };
  }
  if (action === null || !DECISIONS.has(action) || !entry.reason) {
    return { detail: null, note: null };
  }
  const reason = decisionReasonOf(entry.reason);
  return {
    detail: decisionDetailOf(reason, t),
    note: reason.note ? t('admin.journal.note', { note: reason.note }) : null,
  };
}

function ChainChip({ page }: Readonly<{ page: AdminAuditPage | undefined }>) {
  const { t } = useTranslation();
  if (!page) return null;
  if (page.chain === 'intact') {
    return (
      <Chip size="sm" tone="success" icon={ShieldCheck}>
        {t('admin.journal.intact')}
      </Chip>
    );
  }
  return (
    <Chip size="sm" tone="danger" icon={ShieldAlert}>
      {page.brokenAtSeq === null
        ? t('admin.journal.brokenSomewhere')
        : t('admin.journal.broken', { seq: page.brokenAtSeq })}
    </Chip>
  );
}

function EntryTarget({ entry }: Readonly<{ entry: AdminAuditEntry }>) {
  const { t } = useTranslation();
  if (entry.isTargetDeleted) return <>, {t('admin.journal.targetDeleted')}</>;
  if (!entry.targetHandle) return null;
  return (
    <>
      ,{' '}
      <Link to={ROUTES.profile(entry.targetHandle)} className={styles.entryTarget}>
        @{entry.targetHandle}
      </Link>
    </>
  );
}

function JournalEntry({ entry }: Readonly<{ entry: AdminAuditEntry }>) {
  const { t, locale } = useTranslation();
  const { detail, note } = detailOf(entry, t);
  const traceId = useId();
  const [traceShown, setTraceShown] = useState(false);
  return (
    <li className={styles.entry}>
      <span className={styles.entryWhen}>{formatAdminDateTime(entry.at, locale)}</span>
      <div className={styles.entryMain}>
        <p className={styles.entryTitle}>
          {titleOf(entry, t)}
          <EntryTarget entry={entry} />
        </p>
        {detail ? <p className={styles.entryDetail}>{detail}</p> : null}
        {note ? <p className={styles.entryDetail}>{note}</p> : null}
        {entry.traceId ? (
          <span id={traceId} className={styles.entryTrace} hidden={!traceShown}>
            {traceShown ? t('admin.journal.trace', { id: entry.traceId }) : null}
          </span>
        ) : null}
      </div>
      {entry.traceId ? (
        <IconButton
          size="sm"
          ariaLabel={t(traceShown ? 'admin.journal.hideTrace' : 'admin.journal.showTrace')}
          aria-expanded={traceShown}
          aria-controls={traceId}
          onClick={() => setTraceShown(!traceShown)}
        >
          <ChevronDown size={ICON_SIZE.md} aria-hidden className={styles.traceChevron} />
        </IconButton>
      ) : null}
    </li>
  );
}

function useAdminAudit() {
  return useInfiniteQuery({
    queryKey: queryKeys.admin.audit,
    queryFn: ({ pageParam }) => fetchAdminAudit(pageParam),
    initialPageParam: null as number | null,
    getNextPageParam: (last: AdminAuditPage) => last.nextBefore,
  });
}

function JournalBody({ journal }: Readonly<{ journal: ReturnType<typeof useAdminAudit> }>) {
  const { t } = useTranslation();
  if (journal.isPending) {
    return (
      <SkeletonScreen label={t('admin.loading')} className={styles.skeleton}>
        <Skeleton variant="text" className={styles.skeletonLine} />
        <Skeleton variant="text" className={styles.skeletonLine} />
      </SkeletonScreen>
    );
  }
  if (journal.isError) {
    return (
      <InlineError
        message={t('admin.journal.loadError')}
        retryLabel={t('common.retry')}
        onRetry={() => void journal.refetch()}
      />
    );
  }
  const entries = journal.data.pages.flatMap((page) => page.items);
  if (entries.length === 0) {
    return (
      <EmptyState
        compact
        icon={<ScrollText size={ICON_SIZE['2xl']} aria-hidden />}
        title={t('admin.journal.empty')}
      />
    );
  }
  return (
    <>
      <ol className={styles.entries}>
        {entries.map((entry) => (
          <JournalEntry key={entry.seq} entry={entry} />
        ))}
      </ol>
      {journal.hasNextPage ? (
        <div className={clsx(styles.listFoot, styles.listFootEnd)}>
          <Button
            size="sm"
            loading={journal.isFetchingNextPage}
            onClick={() => void journal.fetchNextPage()}
          >
            {t('admin.journal.more')}
          </Button>
        </div>
      ) : null}
    </>
  );
}

export default function AdminJournalSection() {
  const { t } = useTranslation();
  const journal = useAdminAudit();
  return (
    <AdminSection
      title={t('admin.journal.title')}
      aside={<ChainChip page={journal.data?.pages[0]} />}
    >
      <JournalBody journal={journal} />
    </AdminSection>
  );
}
