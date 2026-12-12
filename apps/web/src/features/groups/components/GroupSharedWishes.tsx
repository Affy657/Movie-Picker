import { useState } from 'react';
import { Link } from 'react-router';
import { Check, Film, Plus } from 'lucide-react';
import AvatarStack from '@/shared/components/AvatarStack';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { getErrorMessage } from '@/shared/api/apiError';
import { useTranslation } from '@/shared/i18n';
import { posterImageSrc, posterSrcAtSize } from '@/shared/utils/posterUrl';
import { ROUTES } from '@/app/routes';
import type { GroupSharedWish } from '@/features/events/api/groupWatchlistApi';
import {
  useAddGroupWatchlistItem,
  useGroupSharedWishes,
} from '@/features/events/hooks/useGroupWatchlist';
import type { MoviePageLocationState } from '@/features/movies/hooks/useOpenMoviePage';
import type { FriendGroupDetail } from '@/features/groups/api/groupsApi';
import GroupSection from '@/features/groups/components/GroupSection';
import styles from './GroupSharedWishes.module.css';

const FIRST_WISHES = 6;
const STACKED_FACES = 3;

function WishTile({
  wish,
  group,
  adding,
  onAdd,
}: Readonly<{
  wish: GroupSharedWish;
  group: FriendGroupDetail;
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
      <span className={styles.who}>
        <AvatarStack people={people} max={STACKED_FACES} size="xs" />
        <span>{t('groups.wishes.members', { count: wish.memberIds.length })}</span>
      </span>
      {wish.inGroupWatchlist ? (
        <Chip size="sm" tone="success" icon={Check} className={styles.added}>
          {t('groups.wishes.added')}
        </Chip>
      ) : (
        <Button
          variant="soft"
          size="sm"
          fullWidth
          loading={adding}
          aria-label={t('groups.wishes.addAria', { title: wish.title })}
          onClick={() => onAdd(wish)}
        >
          <Plus size={ICON_SIZE.sm} aria-hidden />
          {t('groups.wishes.add')}
        </Button>
      )}
    </li>
  );
}

export default function GroupSharedWishes({ group }: Readonly<{ group: FriendGroupDetail }>) {
  const { t } = useTranslation();
  const query = useGroupSharedWishes(group.id);
  const addItem = useAddGroupWatchlistItem();
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wishes = query.data ?? [];
  if (wishes.length === 0) return null;

  const shown = expanded ? wishes : wishes.slice(0, FIRST_WISHES);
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
            adding={adding(wish)}
            onAdd={add}
          />
        ))}
      </ul>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {shown.length < wishes.length ? (
        <Button variant="ghost" size="sm" className={styles.more} onClick={() => setExpanded(true)}>
          {t('groups.wishes.showAll', { count: wishes.length })}
        </Button>
      ) : null}
    </GroupSection>
  );
}
