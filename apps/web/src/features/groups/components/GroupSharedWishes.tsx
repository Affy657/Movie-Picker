import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link } from 'react-router';
import { Check, Film, Plus } from 'lucide-react';
import AvatarStack from '@/shared/components/AvatarStack';
import IconButton from '@/shared/components/IconButton';
import InlineError from '@/shared/components/InlineError';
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
import { useExpandableList } from '@/features/groups/hooks/useExpandableList';
import styles from './GroupSharedWishes.module.css';

const ROW_SIZE = 7;
const ROW_SIZE_ON_PHONE = 4;
const STACKED_FACES = 3;
const STACKED_FACES_ON_PHONE = 2;

interface WishError {
  key: string;
  message: string;
}

const wishKey = (wish: GroupSharedWish) => `${wish.mediaType}-${wish.tmdbId}`;

function WishTile({
  wish,
  group,
  faces,
  onError,
  onRetry,
}: Readonly<{
  wish: GroupSharedWish;
  group: FriendGroupDetail;
  faces: number;
  onError: (message: string) => void;
  onRetry: () => void;
}>) {
  const { t } = useTranslation();
  const addItem = useAddGroupWatchlistItem();
  const linkRef = useRef<HTMLAnchorElement>(null);
  const focusAfterAdd = useRef(false);
  const src = posterSrcAtSize(posterImageSrc(wish.posterPath), 'w342');
  const state: MoviePageLocationState = { fromApp: true, seed: wish };
  const people = wish.memberIds.flatMap((userId) => {
    const member = group.members.find((candidate) => candidate.userId === userId);
    return member
      ? [{ key: member.userId, avatarId: member.avatarId, pseudo: member.displayName }]
      : [];
  });

  useEffect(() => {
    if (!wish.inGroupWatchlist || !focusAfterAdd.current) return;
    focusAfterAdd.current = false;
    const focusLost = !document.activeElement || document.activeElement === document.body;
    if (focusLost) linkRef.current?.focus();
  }, [wish.inGroupWatchlist]);

  const add = (event: MouseEvent<HTMLButtonElement>) => {
    focusAfterAdd.current = document.activeElement === event.currentTarget;
    onRetry();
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
      {
        onError: (err) => {
          focusAfterAdd.current = false;
          onError(getErrorMessage(err, t('groups.wishes.addError')));
        },
      }
    );
  };

  return (
    <li className={styles.item}>
      <Link ref={linkRef} to={ROUTES.moviePage(wish)} state={state} className={styles.tile}>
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
            loading={addItem.isPending}
            className={styles.add}
            onClick={add}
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
  const { listRef, expanded, expand } = useExpandableList<HTMLUListElement>();
  const [error, setError] = useState<WishError | null>(null);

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
  const folded = !expanded && wishes.length > rowSize + 1;
  const shown = folded ? wishes.slice(0, rowSize) : wishes;
  const count = listCountLabel(wishes.length, t);

  return (
    <GroupSection title={t('groups.wishes.title')}>
      <ul ref={listRef} className={styles.grid}>
        {shown.map((wish) => (
          <WishTile
            key={wishKey(wish)}
            wish={wish}
            group={group}
            faces={isMobile ? STACKED_FACES_ON_PHONE : STACKED_FACES}
            onError={(message) => setError({ key: wishKey(wish), message })}
            onRetry={() => setError((current) => (current?.key === wishKey(wish) ? null : current))}
          />
        ))}
        {folded ? (
          <li>
            <button
              type="button"
              className={styles.moreTile}
              aria-label={t('groups.watchlist.seeAll', { count })}
              onClick={() => expand(rowSize)}
            >
              <span className={styles.more}>
                <span>{t('groups.watchlist.seeAllShort')}</span>
                <span className={styles.moreCount}>{count}</span>
              </span>
            </button>
          </li>
        ) : null}
      </ul>
      {error ? (
        <p className="error" role="alert">
          {error.message}
        </p>
      ) : null}
    </GroupSection>
  );
}
