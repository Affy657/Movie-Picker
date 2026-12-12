import { Link } from 'react-router';
import InlineError from '@/shared/components/InlineError';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import { useGroupSharedWishes } from '@/features/events/hooks/useGroupWatchlist';
import { listCountLabel } from '@/features/library/utils/listCount';
import type { FriendGroupDetail } from '@/features/groups/api/groupsApi';
import GroupSection from '@/features/groups/components/GroupSection';
import GroupWishGrid from '@/features/groups/components/GroupWishGrid';
import styles from './GroupSharedWishes.module.css';

const ROW_SIZE = 7;
const ROW_SIZE_ON_PHONE = 4;
const STACKED_FACES = 3;
const STACKED_FACES_ON_PHONE = 2;

export default function GroupSharedWishes({ group }: Readonly<{ group: FriendGroupDetail }>) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const query = useGroupSharedWishes(group.id);

  if (query.isError && !query.data) {
    return (
      <GroupSection title={t('groups.wishes.title')}>
        <InlineError
          message={t('groups.wishes.loadError')}
          retryLabel={t('common.retry')}
          onRetry={() => void query.refetch()}
        />
      </GroupSection>
    );
  }

  const wishes = query.data ?? [];
  if (wishes.length === 0) return null;

  const rowSize = isMobile ? ROW_SIZE_ON_PHONE : ROW_SIZE;
  const folded = wishes.length > rowSize + 1;
  const count = listCountLabel(wishes.length, t);

  return (
    <GroupSection title={t('groups.wishes.title')}>
      <GroupWishGrid
        wishes={folded ? wishes.slice(0, rowSize) : wishes}
        group={group}
        faces={isMobile ? STACKED_FACES_ON_PHONE : STACKED_FACES}
        className={styles.grid}
      >
        {folded ? (
          <li>
            <Link
              to={ROUTES.groupSharedWishes(group.id)}
              className={styles.moreTile}
              aria-label={t('groups.watchlist.seeAll', { count })}
            >
              <span className={styles.more}>
                <span>{t('groups.watchlist.seeAllShort')}</span>
                <span className={styles.moreCount}>{count}</span>
              </span>
            </Link>
          </li>
        ) : null}
      </GroupWishGrid>
    </GroupSection>
  );
}
