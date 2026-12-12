import { useState } from 'react';
import { Link } from 'react-router';
import { Check, Film, Plus } from 'lucide-react';
import AvatarStack from '@/shared/components/AvatarStack';
import IconButton from '@/shared/components/IconButton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { getErrorMessage } from '@/shared/api/apiError';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useTranslation } from '@/shared/i18n';
import { posterImageSrc, posterSrcAtSize } from '@/shared/utils/posterUrl';
import { ROUTES } from '@/app/routes';
import type { GroupSharedWish } from '@/features/events/api/groupWatchlistApi';
import {
  useAddGroupWatchlistItem,
  useGroupSharedWishes,
} from '@/features/events/hooks/useGroupWatchlist';
import { listCountLabel } from '@/features/library/utils/listCount';
import type { MoviePageLocationState } from '@/features/movies/hooks/useOpenMoviePage';
import type { FriendGroupDetail } from '@/features/groups/api/groupsApi';
import GroupSection from '@/features/groups/components/GroupSection';
import styles from './GroupSharedWishes.module.css';

const ROW_SIZE = 7;
const ROW_SIZE_ON_PHONE = 4;
const STACKED_FACES = 3;
const STACKED_FACES_ON_PHONE = 2;

function WishTile({
  wish,
  group,
  faces,
  adding,
  onAdd,
}: Readonly<{
  wish: GroupSharedWish;
  group: FriendGroupDetail;
  faces: number;
  adding: boolean;
  onAdd: (wish: GroupSharedWish) => void;
}>) {
  const { t } = useTranslation();
  const src = posterSrcAtSize(posterImageSrc(wish.posterPath), 'w342');
  const state: MoviePageLocationState = { fromApp: true, seed: wish };
  const people = wish.memberIds.flatMap((userId) => {
    const member = group.members.find((candidate) => candidate.userId === userId);
    return member
      ? [{ key: member.userId, avatarId: member.avatarId, pseudo: member.displayName }]
      : [];
  });
  return (
    <li className={styles.item}>
      <Link to={ROUTES.moviePage(wish)} state={state} className={styles.tile}>
        <span className={styles.poster}>
          {src ? (
            <img src={src} alt="" className={styles.image} loading="lazy" decoding="async" />
          ) : (
            <Film size={ICON_SIZE.xl} aria-hidden />
          )}
        </span>
        <span className={styles.name}>{wish.title}</span>
      </Link>
      <span className={styles.overlay}>
        <AvatarStack
          people={people}
          max={faces}
          size="xs"
          ariaLabel={t('groups.wishes.members', { count: wish.memberIds.length })}
          className={styles.who}
        />
        {wish.inGroupWatchlist ? (
          <span className={styles.added}>
            <Check size={ICON_SIZE.xs} aria-hidden />
            <span className="visually-hidden">{t('groups.wishes.added')}</span>
          </span>
        ) : (
          <IconButton
            ariaLabel={t('groups.wishes.addAria', { title: wish.title })}
            tone="onPoster"
            shape="round"
            size="xs"
            loading={adding}
            className={styles.add}
            onClick={() => onAdd(wish)}
          >
            <Plus size={ICON_SIZE.sm} aria-hidden />
          </IconButton>
        )}
      </span>
    </li>
  );
}

export default function GroupSharedWishes({ group }: Readonly<{ group: FriendGroupDetail }>) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const query = useGroupSharedWishes(group.id);
  const addItem = useAddGroupWatchlistItem();
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wishes = query.data ?? [];
  if (wishes.length === 0) return null;

  const rowSize = isMobile ? ROW_SIZE_ON_PHONE : ROW_SIZE;
  const folded = !expanded && wishes.length > rowSize + 1;
  const shown = folded ? wishes.slice(0, rowSize) : wishes;
  const add = (wish: GroupSharedWish) => {
    setError(null);
    addItem.mutate(
      {
        groupId: group.id,
        item: {
          tmdbId: wish.tmdbId,
          mediaType: wish.mediaType,
          title: wish.title,
          year: wish.year,
          posterPath: wish.posterPath,
          genreIds: wish.genreIds,
          voteAverage: wish.voteAverage,
          runtimeMinutes: wish.runtimeMinutes,
        },
      },
      { onError: (err) => setError(getErrorMessage(err, t('groups.wishes.addError'))) }
    );
  };
  const adding = (wish: GroupSharedWish) =>
    addItem.isPending &&
    addItem.variables.item.tmdbId === wish.tmdbId &&
    addItem.variables.item.mediaType === wish.mediaType;

  return (
    <GroupSection title={t('groups.wishes.title')}>
      <ul className={styles.grid}>
        {shown.map((wish) => (
          <WishTile
            key={`${wish.mediaType}-${wish.tmdbId}`}
            wish={wish}
            group={group}
            faces={isMobile ? STACKED_FACES_ON_PHONE : STACKED_FACES}
            adding={adding(wish)}
            onAdd={add}
          />
        ))}
        {folded ? (
          <li>
            <button
              type="button"
              className={styles.moreTile}
              aria-label={t('groups.wishes.showAll', { count: wishes.length })}
              onClick={() => setExpanded(true)}
            >
              <span className={styles.more}>
                <span>{t('groups.watchlist.seeAllShort')}</span>
                <span className={styles.moreCount}>{listCountLabel(wishes.length, t)}</span>
              </span>
            </button>
          </li>
        ) : null}
      </ul>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </GroupSection>
  );
}
