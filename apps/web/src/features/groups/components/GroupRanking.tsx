import { useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { Link } from 'react-router';
import { Star } from 'lucide-react';
import Avatar from '@/shared/components/Avatar';
import Dropdown from '@/shared/components/Dropdown';
import InfoBubble from '@/shared/components/InfoBubble';
import ProgressBar from '@/shared/components/ProgressBar';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useLocale, useTranslation, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import type { RatingScale } from '@/shared/types/theme';
import { formatRating } from '@/shared/utils/formatRating';
import { ROUTES } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type {
  FriendGroupDetail,
  FriendGroupMember,
  FriendGroupMemberStats,
} from '@/features/groups/api/groupsApi';
import {
  RANKING_MINIMUMS,
  RANKING_STATS,
  rankMembers,
  type RankedMember,
  type RankingStat,
  type UnrankedMember,
} from '@/features/groups/utils/groupRanking';
import styles from './GroupRanking.module.css';

const PERCENT = 100;

export interface Formatting {
  t: Translate;
  locale: string;
  scale: RatingScale;
}

function scoreText(stat: RankingStat, entry: RankedMember, { locale, scale }: Formatting): string {
  switch (stat) {
    case 'rating':
      return formatRating(entry.stats.proposalsAverageRating ?? 0, scale, locale, { decimals: 1 });
    case 'generous':
      return formatRating(entry.stats.averageRatingGiven ?? 0, scale, locale, { decimals: 1 });
    case 'votes':
      return new Intl.NumberFormat(locale, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(entry.score);
    case 'flair':
    case 'fresh':
      return new Intl.NumberFormat(locale, { style: 'percent' }).format(entry.score / PERCENT);
    case 'wins':
    case 'presence':
    case 'host':
      return new Intl.NumberFormat(locale).format(entry.score);
  }
}

function detailText(stat: RankingStat, stats: FriendGroupMemberStats, t: Translate): string {
  switch (stat) {
    case 'rating':
      return pluralizeCount(
        stats.ratedWinningCount,
        'groups.ranking.details.ratedFilmsOne',
        'groups.ranking.details.ratedFilms',
        t
      );
    case 'wins':
      return pluralizeCount(
        stats.proposedCount,
        'groups.ranking.details.proposedOne',
        'groups.ranking.details.proposed',
        t
      );
    case 'votes':
      return pluralizeCount(
        stats.proposedCount,
        'groups.ranking.details.votesPerFilmOne',
        'groups.ranking.details.votesPerFilm',
        t
      );
    case 'flair':
      return t('groups.ranking.details.votesOnWinner', {
        part: stats.upVotesOnWinner,
        count: stats.upVotesCast,
      });
    case 'fresh':
      return pluralizeCount(
        stats.proposedCount,
        'groups.ranking.details.freshOne',
        'groups.ranking.details.fresh',
        t,
        { part: stats.freshProposalCount }
      );
    case 'presence':
      return pluralizeCount(
        stats.nightsAttended,
        'groups.ranking.details.presenceOne',
        'groups.ranking.details.presence',
        t
      );
    case 'host':
      return pluralizeCount(
        stats.nightsHosted,
        'groups.ranking.details.hostedOne',
        'groups.ranking.details.hosted',
        t
      );
    case 'generous':
      return pluralizeCount(
        stats.ratingsGiven,
        'groups.ranking.details.ratingsGivenOne',
        'groups.ranking.details.ratingsGiven',
        t
      );
  }
}

function reasonText({ reason, stats }: UnrankedMember, t: Translate): string {
  switch (reason) {
    case 'notEnoughRatedFilms':
      return stats.ratedWinningCount === 0
        ? t('groups.ranking.reasons.noRatedFilm')
        : pluralizeCount(
            stats.ratedWinningCount,
            'groups.ranking.reasons.notEnoughRatedFilmsOne',
            'groups.ranking.reasons.notEnoughRatedFilms',
            t,
            { min: RANKING_MINIMUMS.ratedFilms }
          );
    case 'notEnoughVotes':
      return stats.upVotesCast === 0
        ? t('groups.ranking.reasons.noVote')
        : pluralizeCount(
            stats.upVotesCast,
            'groups.ranking.reasons.notEnoughVotesOne',
            'groups.ranking.reasons.notEnoughVotes',
            t,
            { min: RANKING_MINIMUMS.upVotes }
          );
    case 'notEnoughRatings':
      return stats.ratingsGiven === 0
        ? t('groups.ranking.reasons.noRating')
        : pluralizeCount(
            stats.ratingsGiven,
            'groups.ranking.reasons.notEnoughRatingsOne',
            'groups.ranking.reasons.notEnoughRatings',
            t,
            { min: RANKING_MINIMUMS.ratingsGiven }
          );
    case 'noWinningFilm':
    case 'noProposal':
    case 'noNight':
      return t(`groups.ranking.reasons.${reason}`);
  }
}

function rankedDetail(stat: RankingStat, entry: RankedMember, t: Translate): string {
  const detail = detailText(stat, entry.stats, t);
  return entry.tied ? t('groups.ranking.tied', { detail }) : detail;
}

function Score({ stat, children }: Readonly<{ stat: RankingStat; children: ReactNode }>) {
  return (
    <>
      {children}
      {stat === 'rating' || stat === 'generous' ? (
        <Star size={ICON_SIZE.sm} aria-hidden className={styles.star} />
      ) : null}
    </>
  );
}

export function RankingScore({
  stat,
  entry,
  formatting,
}: Readonly<{ stat: RankingStat; entry: RankedMember; formatting: Formatting }>) {
  return <Score stat={stat}>{scoreText(stat, entry, formatting)}</Score>;
}

interface RankingBoardProps {
  stat: RankingStat;
  members: readonly FriendGroupMemberStats[];
  people: ReadonlyMap<string, FriendGroupMember>;
  viewerId: string | undefined;
  formatting: Formatting;
}

function RankingBoard({
  stat,
  members,
  people,
  viewerId,
  formatting,
}: Readonly<RankingBoardProps>) {
  const { t } = formatting;
  const { ranked, unranked } = rankMembers(stat, members, formatting.scale);
  const nameOf = (member: FriendGroupMember) =>
    member.userId === viewerId ? t('groups.members.you') : member.displayName;

  return (
    <>
      {ranked.length > 0 ? (
        <ol className={styles.rows} aria-label={t('groups.ranking.rankedAria')}>
          {ranked.map((entry) => {
            const member = people.get(entry.stats.userId);
            if (!member) return null;
            return (
              <li
                key={member.userId}
                className={clsx(
                  styles.row,
                  entry.rank === 1 && styles.leader,
                  member.userId === viewerId && styles.viewer
                )}
              >
                <span className={styles.rank}>{entry.rank}</span>
                <Avatar
                  avatarId={member.avatarId}
                  pseudo={member.displayName}
                  size="md"
                  frame={member.avatarFrame}
                />
                <span className={styles.who}>
                  <MemberName handle={member.handle} className={styles.name}>
                    {nameOf(member)}
                  </MemberName>
                  <span className={styles.detail}>{rankedDetail(stat, entry, t)}</span>
                </span>
                <ProgressBar
                  value={entry.share}
                  tone="primary"
                  className={styles.bar}
                  label={
                    <span className={styles.value}>
                      <Score stat={stat}>{scoreText(stat, entry, formatting)}</Score>
                    </span>
                  }
                />
              </li>
            );
          })}
        </ol>
      ) : (
        <p className={styles.nobody}>{t('groups.ranking.nobody')}</p>
      )}
      {unranked.length > 0 ? (
        <div>
          <p className={styles.unrankedLabel}>{t('groups.ranking.unranked')}</p>
          <ul className={styles.rows}>
            {unranked.map((entry) => {
              const member = people.get(entry.stats.userId);
              if (!member) return null;
              return (
                <li key={member.userId} className={clsx(styles.row, styles.off)}>
                  <span className={styles.rank} />
                  <Avatar
                    avatarId={member.avatarId}
                    pseudo={member.displayName}
                    size="md"
                    frame={member.avatarFrame}
                  />
                  <span className={styles.who}>
                    <MemberName handle={member.handle} className={styles.name}>
                      {nameOf(member)}
                    </MemberName>
                    <span className={styles.detail}>{reasonText(entry, t)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </>
  );
}

export function MemberName({
  handle,
  className,
  children,
}: Readonly<{ handle: string | null; className: string | undefined; children: ReactNode }>) {
  if (!handle) return <span className={className}>{children}</span>;
  return (
    <Link to={ROUTES.profile(handle)} className={clsx(className, styles.nameLink)}>
      {children}
    </Link>
  );
}

export default function GroupRanking({
  group,
  members,
  viewerId,
  initialStat,
}: Readonly<{
  group: FriendGroupDetail;
  members: readonly FriendGroupMemberStats[];
  viewerId: string | undefined;
  initialStat: RankingStat;
}>) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { user } = useAuth();
  const [stat, setStat] = useState<RankingStat>(initialStat);

  return (
    <div className={styles.panel}>
      <Dropdown
        ariaLabel={t('groups.ranking.statAria')}
        value={stat}
        options={RANKING_STATS.map((key) => ({
          value: key,
          label: t(`groups.ranking.stats.${key}.label`),
        }))}
        onChange={setStat}
        className={styles.picker}
      />
      <div className={styles.question}>
        <h3 className={styles.questionText}>{t(`groups.ranking.stats.${stat}.question`)}</h3>
        <InfoBubble label={t('groups.ranking.howAria')}>
          {t(`groups.ranking.stats.${stat}.how`)}
        </InfoBubble>
      </div>
      <RankingBoard
        stat={stat}
        members={members}
        people={new Map(group.members.map((member) => [member.userId, member]))}
        viewerId={viewerId}
        formatting={{ t, locale, scale: user?.ratingScale ?? 'five' }}
      />
    </div>
  );
}
