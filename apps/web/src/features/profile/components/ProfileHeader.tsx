import type { ReactNode } from 'react';
import { Link } from 'react-router';
import Avatar from '@/shared/components/Avatar';
import { useTranslation } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import SupporterBadge from '@/features/profile/components/SupporterBadge';
import type { PublicProfile } from '@/features/profile/api/profileApi';
import styles from './ProfileHeader.module.css';

type FollowTab = 'following' | 'followers';

interface PublicLists {
  count: number;
  to: string;
}

interface Props {
  profile: PublicProfile;
  lists?: PublicLists | null;
  figures?: ReactNode;
  onOpenFollowModal: (tab: FollowTab) => void;
  tools?: ReactNode;
  children?: ReactNode;
}

export default function ProfileHeader({
  profile,
  lists,
  figures,
  onOpenFollowModal,
  tools,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();

  return (
    <section className={styles.header} aria-labelledby="profile-heading">
      <Avatar
        avatarId={profile.avatarId}
        pseudo={profile.displayName}
        size="xl"
        frame={profile.avatarFrame}
        animateFrame
        className={styles.avatar}
        priority
      />

      <div className={styles.identity}>
        <div className={styles.nameRow}>
          <div className={styles.nameLine}>
            <h1 id="profile-heading" className={styles.name}>
              {profile.displayName}
            </h1>
            {profile.isSupporter && <SupporterBadge className={styles.supporter} />}
          </div>

          <div className={styles.actions}>
            {children}
            {tools ? <div className={styles.tools}>{tools}</div> : null}
          </div>
        </div>

        <p className={styles.handle}>@{profile.handle}</p>

        {profile.bio && <p className={styles.bio}>{profile.bio}</p>}

        <div className={styles.social}>
          <button
            type="button"
            className={styles.followCount}
            aria-haspopup="dialog"
            onClick={() => onOpenFollowModal('following')}
          >
            <span className={styles.count}>{profile.followingCount}</span>{' '}
            {t('profile.follow.following')}
          </button>
          <button
            type="button"
            className={styles.followCount}
            aria-haspopup="dialog"
            onClick={() => onOpenFollowModal('followers')}
          >
            <span className={styles.count}>{profile.followersCount}</span>{' '}
            {t('profile.follow.followers')}
          </button>
          {lists && lists.count > 0 && (
            <Link to={lists.to} className={styles.followCount}>
              <span className={styles.count}>{lists.count}</span>{' '}
              {pluralizeCount(lists.count, 'profile.follow.listOne', 'profile.follow.lists', t)}
            </Link>
          )}
        </div>

        {figures ? <div className={styles.figures}>{figures}</div> : null}
      </div>
    </section>
  );
}
