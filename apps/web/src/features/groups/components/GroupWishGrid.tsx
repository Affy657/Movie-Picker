import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Check, Film, Plus } from 'lucide-react';
import AvatarStack from '@/shared/components/AvatarStack';
import IconButton from '@/shared/components/IconButton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { getErrorMessage } from '@/shared/api/apiError';
import { useTranslation } from '@/shared/i18n';
import { posterImageSrc, posterSrcAtSize } from '@/shared/utils/posterUrl';
import { ROUTES } from '@/app/routes';
import type { GroupSharedWish } from '@/features/events/api/groupWatchlistApi';
import { useAddGroupWatchlistItem } from '@/features/events/hooks/useGroupWatchlist';
import type { MoviePageLocationState } from '@/features/movies/hooks/useOpenMoviePage';
import type { FriendGroupDetail } from '@/features/groups/api/groupsApi';
import styles from './GroupWishGrid.module.css';

const wishKey = (wish: GroupSharedWish) => `${wish.mediaType}-${wish.tmdbId}`;

function WishTile({
  wish,
  group,
  faces,
}: Readonly<{
  wish: GroupSharedWish;
  group: FriendGroupDetail;
  faces: number;
}>) {
  const { t } = useTranslation();
  const addItem = useAddGroupWatchlistItem();
  const [error, setError] = useState<string | null>(null);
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
      {
        onError: (err) => {
          focusAfterAdd.current = false;
          setError(getErrorMessage(err, t('groups.wishes.addError')));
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
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </li>
  );
}

export default function GroupWishGrid({
  wishes,
  group,
  faces,
  className,
  children,
}: Readonly<{
  wishes: readonly GroupSharedWish[];
  group: FriendGroupDetail;
  faces: number;
  className?: string;
  children?: ReactNode;
}>) {
  return (
    <ul className={className}>
      {wishes.map((wish) => (
        <WishTile key={wishKey(wish)} wish={wish} group={group} faces={faces} />
      ))}
      {children}
    </ul>
  );
}
