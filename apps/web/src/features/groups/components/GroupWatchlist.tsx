import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Dices, Film, ListPlus, Plus } from 'lucide-react';
import Button from '@/shared/components/Button';
import EmptyState from '@/shared/components/EmptyState';
import InlineError from '@/shared/components/InlineError';
import { Skeleton, SkeletonScreen } from '@/shared/components/Skeleton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useTranslation, type Translate } from '@/shared/i18n';
import { posterImageSrc, posterSrcAtSize } from '@/shared/utils/posterUrl';
import { ROUTES } from '@/app/routes';
import type { GroupWatchlistItem } from '@/features/events/api/groupWatchlistApi';
import ProposeToEventModal from '@/features/events/components/ProposeToEventModal';
import { useGroupWatchlist } from '@/features/events/hooks/useGroupWatchlist';
import RandomPickDialog from '@/features/library/components/RandomPickDialog';
import type { LibraryEntry } from '@/features/library/hooks/useLibraryToolbar';
import { listCountLabel } from '@/features/library/utils/listCount';
import { firstName, itemContributor } from '@/features/library/utils/listMembers';
import { ContributorBadge } from '@/features/movies/components/movieCardParts';
import { useOpenMoviePage } from '@/features/movies/hooks/useOpenMoviePage';
import type { MoviePageLocationState } from '@/features/movies/hooks/useOpenMoviePage';
import GroupSection from '@/features/groups/components/GroupSection';
import styles from './GroupWatchlist.module.css';

export const ADD_FILM_ON_ARRIVAL = 'addFilm';

const ROW_SIZE = 7;
const ROW_SIZE_ON_PHONE = 4;

function tileLabel(item: GroupWatchlistItem, viewerId: string | undefined, t: Translate): string {
  const author = item.addedBy;
  if (!author) return item.title;
  if (author.userId === viewerId) return t('groups.watchlist.tileByYou', { title: item.title });
  return t('groups.watchlist.tileBy', { title: item.title, name: firstName(author.displayName) });
}

function WatchlistTile({
  item,
  viewerId,
}: Readonly<{ item: GroupWatchlistItem; viewerId: string | undefined }>) {
  const { t } = useTranslation();
  const src = posterSrcAtSize(posterImageSrc(item.posterPath), 'w342');
  const contributor = itemContributor(item.addedBy, viewerId, t);
  const state: MoviePageLocationState = { fromApp: true, seed: item };
  return (
    <li>
      <Link
        to={ROUTES.moviePage(item)}
        state={state}
        className={styles.tile}
        aria-label={tileLabel(item, viewerId, t)}
      >
        <span className={styles.poster}>
          {src ? (
            <img src={src} alt="" className={styles.image} loading="lazy" decoding="async" />
          ) : (
            <Film size={ICON_SIZE.xl} aria-hidden />
          )}
        </span>
        <span className={styles.name}>{item.title}</span>
        {contributor ? (
          <span className={styles.badge}>
            <ContributorBadge contributor={contributor} />
          </span>
        ) : null}
      </Link>
    </li>
  );
}

function WatchlistRow({
  groupId,
  items,
  viewerId,
}: Readonly<{ groupId: string; items: GroupWatchlistItem[]; viewerId: string | undefined }>) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const count = listCountLabel(items.length, t);
  return (
    <ul className={styles.row}>
      {items.slice(0, isMobile ? ROW_SIZE_ON_PHONE : ROW_SIZE).map((item) => (
        <WatchlistTile key={`${item.mediaType}-${item.tmdbId}`} item={item} viewerId={viewerId} />
      ))}
      <li>
        <Link
          to={ROUTES.groupWatchlist(groupId)}
          className={styles.tile}
          aria-label={t('groups.watchlist.seeAll', { count })}
        >
          <span className={styles.more}>
            <span>{t('groups.watchlist.seeAllShort')}</span>
            <span className={styles.moreCount}>{count}</span>
          </span>
        </Link>
      </li>
    </ul>
  );
}

function WatchlistBody({
  groupId,
  query,
  viewerId,
  onAdd,
}: Readonly<{
  groupId: string;
  query: ReturnType<typeof useGroupWatchlist>;
  viewerId: string | undefined;
  onAdd: () => void;
}>) {
  const { t } = useTranslation();
  if (query.isError) {
    return (
      <InlineError
        message={t('groups.watchlist.loadError')}
        retryLabel={t('groups.page.retry')}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!query.data) {
    return (
      <SkeletonScreen label={t('groups.watchlist.loading')}>
        <Skeleton variant="block" className={styles.skeleton} />
      </SkeletonScreen>
    );
  }
  if (query.data.items.length === 0) {
    return (
      <EmptyState
        compact
        icon={<ListPlus size={ICON_SIZE['2xl']} />}
        message={t('groups.watchlist.emptyMessage')}
        actions={
          <Button variant="primary" onClick={onAdd}>
            <Plus size={ICON_SIZE.md} aria-hidden />
            {t('groups.watchlist.add')}
          </Button>
        }
      />
    );
  }
  return <WatchlistRow groupId={groupId} items={query.data.items} viewerId={viewerId} />;
}

export default function GroupWatchlist({
  groupId,
  viewerId,
}: Readonly<{ groupId: string; viewerId: string | undefined }>) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const openMoviePage = useOpenMoviePage();
  const query = useGroupWatchlist(groupId);
  const [picking, setPicking] = useState(false);
  const [proposed, setProposed] = useState<LibraryEntry | null>(null);
  const items = query.data?.items ?? [];
  const addFilm = () =>
    void navigate(ROUTES.groupWatchlist(groupId), { state: { [ADD_FILM_ON_ARRIVAL]: true } });

  return (
    <GroupSection
      title={t('groups.watchlist.name')}
      actions={
        items.length > 0 ? (
          <>
            {isMobile ? null : (
              <Button variant="secondary" size="sm" onClick={() => setPicking(true)}>
                <Dices size={ICON_SIZE.md} aria-hidden />
                {t('groups.watchlist.pick')}
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={addFilm}>
              <Plus size={ICON_SIZE.md} aria-hidden />
              {isMobile ? t('groups.watchlist.addShort') : t('groups.watchlist.add')}
            </Button>
          </>
        ) : undefined
      }
    >
      <WatchlistBody groupId={groupId} query={query} viewerId={viewerId} onAdd={addFilm} />
      {picking ? (
        <RandomPickDialog
          open={proposed === null}
          items={items}
          scope="list"
          onClose={() => setPicking(false)}
          onPropose={setProposed}
          onOpenDetails={openMoviePage}
        />
      ) : null}
      {proposed ? (
        <ProposeToEventModal open movie={proposed} onClose={() => setProposed(null)} />
      ) : null}
    </GroupSection>
  );
}
