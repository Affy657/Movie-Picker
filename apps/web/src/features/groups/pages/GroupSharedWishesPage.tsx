import { useParams } from 'react-router';
import { Film } from 'lucide-react';
import BackLink from '@/shared/components/BackLink';
import EmptyState from '@/shared/components/EmptyState';
import InlineError from '@/shared/components/InlineError';
import PageLayout from '@/shared/components/PageLayout';
import { Skeleton, SkeletonScreen } from '@/shared/components/Skeleton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { isNotFoundError } from '@/shared/api/apiError';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { useNoindexPage } from '@/shared/hooks/usePageSeo';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useGroupSharedWishes } from '@/features/events/hooks/useGroupWatchlist';
import { listCountLabel } from '@/features/library/utils/listCount';
import type { FriendGroupDetail } from '@/features/groups/api/groupsApi';
import GroupNotFound from '@/features/groups/components/GroupNotFound';
import GroupWishGrid from '@/features/groups/components/GroupWishGrid';
import { useGroup } from '@/features/groups/hooks/useGroups';
import styles from './GroupSharedWishesPage.module.css';

const STACKED_FACES = 3;
const SKELETON_TILES = 8;

function WishesBody({
  group,
  query,
}: Readonly<{ group: FriendGroupDetail; query: ReturnType<typeof useGroupSharedWishes> }>) {
  const { t } = useTranslation();

  if (query.isError && !query.data) {
    return (
      <InlineError
        message={t('groups.wishes.loadError')}
        retryLabel={t('common.retry')}
        onRetry={() => void query.refetch()}
      />
    );
  }

  if (!query.data) {
    return (
      <SkeletonScreen label={t('groups.page.loading')} className={styles.grid}>
        {Array.from({ length: SKELETON_TILES }, (_, index) => (
          <Skeleton key={index} className={styles.skeletonTile} />
        ))}
      </SkeletonScreen>
    );
  }

  if (query.data.length === 0) {
    return <EmptyState icon={<Film size={ICON_SIZE['3xl']} />} title={t('groups.wishes.empty')} />;
  }

  return (
    <GroupWishGrid
      wishes={query.data}
      group={group}
      faces={STACKED_FACES}
      className={styles.grid}
    />
  );
}

function HeaderBackLink({
  group,
  failed,
}: Readonly<{ group: FriendGroupDetail | undefined; failed: boolean }>) {
  const { t } = useTranslation();
  if (group) return <BackLink to={ROUTES.group(group.id)}>{group.name}</BackLink>;
  if (failed) return <BackLink to={ROUTES.groups}>{t('groups.page.back')}</BackLink>;
  return <Skeleton variant="text" width="8rem" />;
}

export default function GroupSharedWishesPage() {
  const { t } = useTranslation();
  const { groupId = '' } = useParams();
  const { user } = useAuth();
  const query = useGroup(groupId, { enabled: !!user });
  const group = query.data;
  const wishes = useGroupSharedWishes(user ? groupId : '');
  const count = wishes.data?.length ?? 0;
  const title = t('groups.wishes.title');
  useNoindexPage(
    pageTitle(group ? `${title}, ${group.name}` : title),
    ROUTES.groupSharedWishes(groupId)
  );

  if (query.isError && isNotFoundError(query.error)) return <GroupNotFound />;

  return (
    <PageLayout className={styles.layout}>
      <header className={styles.header}>
        <HeaderBackLink group={group} failed={query.isError} />
        <h1 className={styles.title}>{title}</h1>
        {count > 0 ? <p className={styles.meta}>{listCountLabel(count, t)}</p> : null}
      </header>
      {query.isError && !group ? (
        <InlineError
          message={t('groups.page.loadError')}
          retryLabel={t('groups.page.retry')}
          onRetry={() => void query.refetch()}
        />
      ) : null}
      {group ? <WishesBody group={group} query={wishes} /> : null}
    </PageLayout>
  );
}
