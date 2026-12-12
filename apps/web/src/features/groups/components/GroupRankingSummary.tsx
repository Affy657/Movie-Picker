import { useState } from 'react';
import clsx from 'clsx';
import Avatar from '@/shared/components/Avatar';
import LinkButton from '@/shared/components/LinkButton';
import Dropdown from '@/shared/components/Dropdown';
import InlineError from '@/shared/components/InlineError';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import { useLocale, useTranslation } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import type { RatingScale } from '@/shared/types/theme';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type { FriendGroupDetail, FriendGroupMemberStats } from '@/features/groups/api/groupsApi';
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

function firstRankedStat(
  members: readonly FriendGroupMemberStats[],
  scale: RatingScale
): RankingStat {
  return (
    RANKING_STATS.find((key) => rankMembers(key, members, scale).ranked.length > 0) ?? 'rating'
  );
}

export default function GroupRankingSummary({
  group,
  viewerId,
}: Readonly<{ group: FriendGroupDetail; viewerId: string | undefined }>) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { user } = useAuth();
  const [chosen, setChosen] = useState<RankingStat | null>(null);
  const [open, setOpen] = useState(false);
  const query = useGroupRanking(group.id);
  const ranking = query.data;
  if (!query.isError && (!ranking || ranking.nightCount === 0)) return null;

  const formatting: Formatting = { t, locale, scale: user?.ratingScale ?? 'five' };
  const people = new Map(group.members.map((member) => [member.userId, member]));
  const members = ranking?.members ?? [];
  const stat = chosen ?? firstRankedStat(members, formatting.scale);
  const top = rankMembers(stat, members, formatting.scale).ranked.slice(0, TOP_SIZE);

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
            onChange={setChosen}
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
          <LinkButton size="sm" className={styles.all} onClick={() => setOpen(true)}>
            {t('groups.ranking.seeAll')}
          </LinkButton>
        </>
      )}
      {ranking ? (
        <ResponsiveDialog
          open={open}
          title={t('groups.ranking.title')}
          detail={pluralizeCount(
            ranking.nightCount,
            'groups.ranking.nightsOne',
            'groups.ranking.nights',
            t
          )}
          size="lg"
          sheetSize="lg"
          fixedHeight="lg"
          onClose={() => setOpen(false)}
        >
          {open ? (
            <GroupRanking
              group={group}
              members={ranking.members}
              viewerId={viewerId}
              initialStat={stat}
            />
          ) : null}
        </ResponsiveDialog>
      ) : null}
    </GroupSection>
  );
}
