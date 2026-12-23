import { useMemo, useState } from 'react';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import Button from '@/shared/components/Button';
import EmptyState from '@/shared/components/EmptyState';
import InlineError from '@/shared/components/InlineError';
import { Skeleton, SkeletonScreen } from '@/shared/components/Skeleton';
import { TabPanel } from '@/shared/components/Tabs';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useTranslation } from '@/shared/i18n';
import AdminSection from './AdminSection';
import AdminAccountRow, { type AccountDecision } from './AdminAccountRow';
import AdminAccountsToolbar from './AdminAccountsToolbar';
import AdminConfirmDialog from './AdminConfirmDialog';
import AdminDecisionDialog from './AdminDecisionDialog';
import {
  ACCOUNT_RULES,
  ADMIN_ACCOUNTS_PAGE_SIZE,
  fetchAdminAccounts,
  reactivateAccount,
  suspendAccount,
  type AdminAccount,
  type AdminAccountAge,
  type AdminAccountFilters,
  type AdminAccountKind,
  type AdminAccountsPage,
  type AdminAccountSort,
} from './adminApi';
import styles from './AdminPage.module.css';

const SEARCH_DEBOUNCE_MS = 300;
const TABS_ID = 'admin-accounts';

function isExactEmail(query: string): boolean {
  return query.indexOf('@') > 0;
}

function useAdminAccounts(filters: AdminAccountFilters) {
  return useInfiniteQuery({
    queryKey: queryKeys.admin.accounts(filters),
    queryFn: ({ pageParam }) => fetchAdminAccounts(filters, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last: AdminAccountsPage) => last.nextCursor,
    placeholderData: keepPreviousData,
  });
}

type ListFootProps = {
  shown: number;
  total: number;
  byEmail: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onMore: () => void;
};

function ListFoot({
  shown,
  total,
  byEmail,
  hasMore,
  loadingMore,
  onMore,
}: Readonly<ListFootProps>) {
  const { t } = useTranslation();
  if (byEmail && total === 1) {
    return <p className={styles.listFoot}>{t('admin.accounts.foundByEmail')}</p>;
  }
  const remaining = total - shown;
  return (
    <div className={styles.listFoot}>
      <span>{t('admin.accounts.shown', { shown, total })}</span>
      {hasMore ? (
        <Button size="sm" loading={loadingMore} onClick={onMore}>
          {t('admin.accounts.more', {
            count:
              remaining > 0
                ? Math.min(ADMIN_ACCOUNTS_PAGE_SIZE, remaining)
                : ADMIN_ACCOUNTS_PAGE_SIZE,
          })}
        </Button>
      ) : null}
    </div>
  );
}

type AdminAccountsQuery = ReturnType<typeof useAdminAccounts>;

function handleOf(account: AdminAccount): string {
  return `@${account.handle ?? account.displayName}`;
}

function DecisionDialog({
  decision,
  onClose,
}: Readonly<{ decision: AccountDecision; onClose: () => void }>) {
  const { t } = useTranslation();
  const { account } = decision;
  const handle = handleOf(account);
  if (decision.kind === 'reactivate') {
    return (
      <AdminConfirmDialog
        title={t('admin.accounts.reactivateTitle', { handle })}
        message={t('admin.accounts.reactivateMessage', { handle })}
        confirmLabel={t('admin.accounts.reactivate')}
        write={() => reactivateAccount(account.id)}
        onClose={onClose}
      />
    );
  }
  return (
    <AdminDecisionDialog
      title={t('admin.accounts.suspendTitle', { handle })}
      intro={t('admin.accounts.suspendIntro', { handle })}
      rules={ACCOUNT_RULES}
      confirmLabel={t('admin.accounts.suspend')}
      write={(chosen) => suspendAccount(account.id, chosen)}
      onClose={onClose}
    />
  );
}

function AccountsList({
  accounts,
  byEmail,
  onDecide,
}: Readonly<{
  accounts: AdminAccountsQuery;
  byEmail: boolean;
  onDecide: (decision: AccountDecision) => void;
}>) {
  const { t } = useTranslation();
  const { user } = useAuth();

  if (accounts.isPending) {
    return (
      <SkeletonScreen label={t('admin.loading')} className={styles.skeleton}>
        <Skeleton variant="text" className={styles.skeletonLine} />
        <Skeleton variant="text" className={styles.skeletonLine} />
        <Skeleton variant="text" className={styles.skeletonLine} />
      </SkeletonScreen>
    );
  }
  if (accounts.isError) {
    return (
      <InlineError
        message={t('admin.accounts.loadError')}
        retryLabel={t('common.retry')}
        onRetry={() => void accounts.refetch()}
      />
    );
  }

  const items = accounts.data.pages.flatMap((page) => page.items);
  const total = accounts.data.pages[0]?.total ?? 0;
  if (items.length === 0) {
    return (
      <EmptyState
        compact
        icon={<Users size={ICON_SIZE['2xl']} aria-hidden />}
        title={byEmail ? t('admin.accounts.noneByEmail') : t('admin.accounts.none')}
      />
    );
  }

  return (
    <>
      <ul className={styles.accountList}>
        {items.map((account) => (
          <AdminAccountRow
            key={account.id}
            account={account}
            actionable={!account.isGuest && account.id !== user?.userId}
            onDecide={onDecide}
          />
        ))}
      </ul>
      <ListFoot
        shown={items.length}
        total={total}
        byEmail={byEmail}
        hasMore={accounts.hasNextPage}
        loadingMore={accounts.isFetchingNextPage}
        onMore={() => void accounts.fetchNextPage()}
      />
    </>
  );
}

export default function AdminAccountsSection() {
  const { t } = useTranslation();
  const [kind, setKind] = useState<AdminAccountKind>('all');
  const [createdWithin, setCreatedWithin] = useState<AdminAccountAge>('all');
  const [sort, setSort] = useState<AdminAccountSort>('newest');
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);
  const filters = useMemo(() => ({ kind, createdWithin, sort, q }), [kind, createdWithin, sort, q]);
  const accounts = useAdminAccounts(filters);
  const [decision, setDecision] = useState<AccountDecision | null>(null);

  return (
    <AdminSection title={t('admin.accounts.title')}>
      <AdminAccountsToolbar
        idBase={TABS_ID}
        kind={kind}
        onKind={setKind}
        counts={accounts.data?.pages[0]?.counts}
        search={search}
        onSearch={setSearch}
        sort={sort}
        onSort={setSort}
        createdWithin={createdWithin}
        onCreatedWithin={setCreatedWithin}
      />
      <TabPanel idBase={TABS_ID} tabKey={kind} active className={styles.accountPanel}>
        <AccountsList
          accounts={accounts}
          byEmail={isExactEmail(q) && !accounts.isPlaceholderData}
          onDecide={setDecision}
        />
      </TabPanel>
      {decision ? <DecisionDialog decision={decision} onClose={() => setDecision(null)} /> : null}
    </AdminSection>
  );
}
