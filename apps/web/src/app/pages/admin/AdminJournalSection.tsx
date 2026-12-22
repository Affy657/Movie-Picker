import { useInfiniteQuery } from '@tanstack/react-query';
import { ScrollText, ShieldAlert, ShieldCheck } from 'lucide-react';
import clsx from 'clsx';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import EmptyState from '@/shared/components/EmptyState';
import InlineError from '@/shared/components/InlineError';
import { Skeleton, SkeletonScreen } from '@/shared/components/Skeleton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation, type Translate } from '@/shared/i18n';
import AdminSection from './AdminSection';
import { formatAdminDateTime } from './adminDates';
import { fetchAdminAudit, type AdminAuditEntry, type AdminAuditPage } from './adminApi';
import styles from './AdminPage.module.css';

const SESSION_METHODS = ['email', 'google', 'github', 'passkey'] as const;

const KNOWN_ACTIONS = [
  'console_access_denied',
  'admin_passkey_added',
  'admin_passkey_removed',
  'admin_password_reset',
] as const satisfies readonly AdminAuditEntry['action'][];

type SessionMethod = (typeof SESSION_METHODS)[number];

type KnownAction = (typeof KNOWN_ACTIONS)[number];

function isSessionMethod(reason: string | null): reason is SessionMethod {
  return reason !== null && (SESSION_METHODS as readonly string[]).includes(reason);
}

function knownActionOf(entry: AdminAuditEntry): KnownAction | null {
  return KNOWN_ACTIONS.find((action) => action === entry.action) ?? null;
}

function titleOf(entry: AdminAuditEntry, t: Translate): string {
  const action = knownActionOf(entry);
  return action ? t(`admin.journal.actions.${action}`) : t('admin.journal.unknownAction');
}

function detailOf(entry: AdminAuditEntry, t: Translate): string | null {
  if (knownActionOf(entry) !== 'console_access_denied') return null;
  const method = isSessionMethod(entry.reason) ? entry.reason : 'unknown';
  return t(`admin.journal.sessionMethods.${method}`);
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

function JournalEntry({ entry }: Readonly<{ entry: AdminAuditEntry }>) {
  const { t, locale } = useTranslation();
  const detail = detailOf(entry, t);
  return (
    <li className={styles.entry}>
      <span className={styles.entryWhen}>{formatAdminDateTime(entry.at, locale)}</span>
      <div className={styles.entryMain}>
        <p className={styles.entryTitle}>{titleOf(entry, t)}</p>
        {detail ? <p className={styles.entryDetail}>{detail}</p> : null}
        {entry.traceId ? (
          <span className={styles.entryTrace}>
            {t('admin.journal.trace', { id: entry.traceId })}
          </span>
        ) : null}
      </div>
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
