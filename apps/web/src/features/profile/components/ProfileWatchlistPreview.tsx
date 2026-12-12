import clsx from 'clsx';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { ROUTES } from '@/app/routes';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import Card from '@/shared/components/Card';
import InlineError from '@/shared/components/InlineError';
import { ICON_SIZE } from '@/shared/components/iconSize';
import type { RatingScale } from '@/shared/types/theme';
import { posterImageSrc } from '@/shared/utils/posterUrl';
import MoviePreviewRow from '@/features/movies/components/MoviePreviewRow';
import MovieBrowseCard, {
  type MovieLibraryActions,
} from '@/features/movies/components/MovieBrowseCard';
import PosterFan from '@/features/movies/components/PosterFan';
import WatchlistSkeleton from '@/features/library/components/WatchlistSkeleton';
import {
  WATCHLIST_PREVIEW_TAKE,
  fetchUserWatchlistPreview,
  type UserWatchlistItem,
} from '@/features/profile/api/profileApi';
import ProfileHiddenNotice from '@/features/profile/components/ProfileHiddenNotice';
import styles from './ProfileWatchlistPreview.module.css';

interface Props {
  handle: string;
  count: number;
  isHidden: boolean;
  isOwnProfile: boolean;
  isMobile: boolean;
  wide: boolean;
  library: MovieLibraryActions;
  ratingScale?: RatingScale;
  onOpenDetails: (item: UserWatchlistItem) => void;
}

function HiddenNotice({ className }: Readonly<{ className?: string }>) {
  const { t } = useTranslation();
  return (
    <ProfileHiddenNotice
      label={t('profile.watchlist.hidden')}
      to={ROUTES.watchlist}
      className={className}
    />
  );
}

export default function ProfileWatchlistPreview({
  handle,
  count,
  isHidden,
  isOwnProfile,
  isMobile,
  wide,
  library,
  ratingScale,
  onOpenDetails,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: queryKeys.profile.watchlist(handle, WATCHLIST_PREVIEW_TAKE),
    queryFn: ({ signal }) => fetchUserWatchlistPreview(handle, signal),
    enabled: count > 0,
  });

  const items = query.data ?? [];
  const to = isOwnProfile ? ROUTES.watchlist : ROUTES.profileWatchlist(handle);
  const heading = isOwnProfile ? t('profile.watchlist.mine') : t('profile.watchlist.theirs');
  const countLabel =
    count === 0
      ? t('profile.watchlist.empty')
      : pluralizeCount(count, 'profile.watchlist.countOne', 'profile.watchlist.count', t);

  if (isMobile) {
    return (
      <div className={styles.mobile}>
        <Card as={Link} to={to} interactive padding="none" radius="lg" className={styles.row}>
          <PosterFan
            layout="spread"
            srcs={items.map((item) => posterImageSrc(item.posterPath))}
            className={styles.fan}
          />
          <span className={styles.rowText}>
            <span className={styles.rowTitle}>{heading}</span>
            <span className={styles.rowCount}>{countLabel}</span>
          </span>
          <ChevronRight size={ICON_SIZE.md} className={styles.chevron} aria-hidden />
        </Card>
        {isHidden && <HiddenNotice />}
      </div>
    );
  }

  const gridClassName = clsx(styles.grid, wide && styles.gridWide);

  function renderPosters() {
    if (count === 0) return <p className={styles.empty}>{countLabel}</p>;
    if (query.isLoadingError) {
      return (
        <InlineError
          message={t('profile.watchlist.previewLoadError')}
          retryLabel={t('common.retry')}
          onRetry={() => void query.refetch()}
        />
      );
    }
    if (query.isPending) {
      return (
        <WatchlistSkeleton
          label={t('profile.watchlist.loading')}
          gridClassName={gridClassName}
          count={WATCHLIST_PREVIEW_TAKE}
        />
      );
    }
    return (
      <ul className={gridClassName}>
        {items.map((item) => (
          <MovieBrowseCard
            key={`${item.mediaType}|${item.tmdbId}`}
            item={item}
            ratingScale={ratingScale}
            hasHover={library.hasHover}
            isLoggedIn={library.isLoggedIn}
            inWatchlist={library.has(item)}
            onToggleWatchlist={() => library.toggle(item)}
            onProposeToEvent={() => library.propose(item)}
            onOpenDetails={() => onOpenDetails(item)}
          />
        ))}
      </ul>
    );
  }

  return (
    <MoviePreviewRow
      heading={heading}
      headingCount={count > 0 ? count : undefined}
      seeAllTo={to}
      seeAllLabel={t('profile.watchlist.seeAll')}
      toolbar={isHidden ? <HiddenNotice className={styles.toolbar} /> : undefined}
    >
      {renderPosters()}
    </MoviePreviewRow>
  );
}
