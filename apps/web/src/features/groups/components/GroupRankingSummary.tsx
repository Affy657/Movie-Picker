import { useState } from 'react';
import clsx from 'clsx';
import Avatar from '@/shared/components/Avatar';
import Button from '@/shared/components/Button';
import Dropdown from '@/shared/components/Dropdown';
import InlineError from '@/shared/components/InlineError';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import { useLocale, useTranslation } from '@/shared/i18n';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type { FriendGroupDetail } from '@/features/groups/api/groupsApi';
import GroupRanking, {
  MemberName,
  RankingScore,
  type Formatting,
} from '@/features/groups/components/GroupRanking';
import GroupSection from '@/features/groups/components/GroupSection';
import { useGroupRanking } from '@/features/groups/hooks/useGroups';
import { RANKING_STATS, rankMembers, type RankingStat } from '@/features/groups/utils/groupRanking';
import styles from './GroupRankingSummary.module.css';

const TOP_SIZE = 3;

export default function GroupRankingSummary({
  group,
  viewerId,
}: Readonly<{ group: FriendGroupDetail; viewerId: string | undefined }>) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { user } = useAuth();
  const [stat, setStat] = useState<RankingStat>('rating');
  const [open, setOpen] = useState(false);
  const query = useGroupRanking(group.id);
  const ranking = query.data;
  if (!query.isError && (!ranking || ranking.nightCount === 0)) return null;

  const formatting: Formatting = { t, locale, scale: user?.ratingScale ?? 'five' };
  const people = new Map(group.members.map((member) => [member.userId, member]));
  const top = ranking
    ? rankMembers(stat, ranking.members, formatting.scale).ranked.slice(0, TOP_SIZE)
    : [];

  return (
    <GroupSection title={t('groups.ranking.title')}>
      {query.isError ? (
        <InlineError
          message={t('groups.ranking.loadError')}
          retryLabel={t('groups.ranking.retry')}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <Dropdown
            ariaLabel={t('groups.ranking.statAria')}
            value={stat}
            options={RANKING_STATS.map((key) => ({
              value: key,
              label: t(`groups.ranking.stats.${key}.label`),
            }))}
            onChange={setStat}
          />
          {top.length > 0 ? (
            <ol className={styles.top} aria-label={t('groups.ranking.podiumAria')}>
              {top.map((entry) => {
                const member = people.get(entry.stats.userId);
                if (!member) return null;
                const isViewer = member.userId === viewerId;
                return (
                  <li key={member.userId} className={clsx(styles.row, isViewer && styles.viewer)}>
                    <span className={styles.rank}>{entry.rank}</span>
                    <Avatar
                      avatarId={member.avatarId}
                      pseudo={member.displayName}
                      size="sm"
                      frame={member.avatarFrame}
                    />
                    <MemberName handle={member.handle} className={styles.name}>
                      {isViewer ? t('groups.members.you') : member.displayName}
                    </MemberName>
                    <span className={styles.value}>
                      <RankingScore stat={stat} entry={entry} formatting={formatting} />
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className={styles.nobody}>{t('groups.ranking.nobody')}</p>
          )}
          <Button variant="ghost" size="sm" className={styles.all} onClick={() => setOpen(true)}>
            {t('groups.ranking.seeAll')}
          </Button>
        </>
      )}
      <ResponsiveDialog
        open={open}
        title={t('groups.ranking.title')}
        size="lg"
        sheetSize="lg"
        onClose={() => setOpen(false)}
      >
        {open ? <GroupRanking group={group} viewerId={viewerId} initialStat={stat} /> : null}
      </ResponsiveDialog>
    </GroupSection>
  );
}
