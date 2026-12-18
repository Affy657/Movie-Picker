import { useState } from 'react';
import { ROUTES } from '@/app/routes';
import type { FriendWatched } from '@/features/movies/api/moviesApi';
import SeenByLine from '@/features/movies/components/SeenByLine';
import { useFriendsWatched } from '@/features/movies/hooks/useFriendsWatched';
import Avatar from '@/shared/components/Avatar';
import PersonRow from '@/shared/components/PersonRow';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import { useTranslation } from '@/shared/i18n';
import type { MovieMediaType } from '@/shared/types/movie';
import type { RatingScale } from '@/shared/types/theme';
import { formatRating } from '@/shared/utils/formatRating';
import styles from './FriendsWatched.module.css';

function FriendRating({ friend, scale }: Readonly<{ friend: FriendWatched; scale: RatingScale }>) {
  const { t, locale } = useTranslation();
  if (friend.rating == null)
    return <span className={styles.notRated}>{t('movies.watchers.notRated')}</span>;
  const value = formatRating(friend.rating, scale, locale);
  return (
    <span className={styles.rating}>
      <span className="visually-hidden">
        {t('movies.watchers.friendRating', { name: friend.displayName, value })}
      </span>
      <span aria-hidden>{value}</span>
    </span>
  );
}

export default function FriendsWatched({
  tmdbId,
  mediaType,
  signedIn,
  scale,
}: Readonly<{ tmdbId: number; mediaType: MovieMediaType; signedIn: boolean; scale: RatingScale }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const friends = useFriendsWatched(tmdbId, mediaType, signedIn).data ?? [];
  if (friends.length === 0) return null;
  return (
    <>
      <SeenByLine
        friends
        people={friends.map((friend) => ({
          key: friend.handle,
          name: friend.displayName,
          avatarId: friend.avatarId,
          frame: friend.avatarFrame,
        }))}
        onOpen={() => setOpen(true)}
      />
      <ResponsiveDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('movies.watchers.friendsTitle')}
        size="sm"
      >
        <ul className={styles.rows}>
          {friends.map((friend) => (
            <PersonRow
              key={friend.handle}
              to={ROUTES.profile(friend.handle)}
              avatar={
                <Avatar
                  avatarId={friend.avatarId}
                  pseudo={friend.displayName}
                  frame={friend.avatarFrame}
                  size="sm"
                />
              }
              name={friend.displayName}
              action={<FriendRating friend={friend} scale={scale} />}
            />
          ))}
        </ul>
      </ResponsiveDialog>
    </>
  );
}
