import { useState } from 'react';
import { ROUTES } from '@/app/routes';
import Avatar from '@/shared/components/Avatar';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import PersonRow from '@/shared/components/PersonRow';
import { useLocale, useTranslation } from '@/shared/i18n';
import type { LocaleCode } from '@/shared/i18n/locales';
import type { FriendGroupDetail, FriendGroupMember } from '@/features/groups/api/groupsApi';
import GroupSection from '@/features/groups/components/GroupSection';
import { splitUpcomingNights } from '@/features/groups/utils/groupNights';
import styles from './GroupMembers.module.css';

const FIRST_MEMBERS = 8;

function weekdayOf(isoDate: string, locale: LocaleCode): string | null {
  const [year, month, day] = isoDate.split('-').map((part) => Number.parseInt(part, 10));
  if (!year || !month || !day) return null;
  return new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(
    new Date(year, month - 1, day)
  );
}

function useMembersPresence(group: FriendGroupDetail, viewerId: string | undefined) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { next } = splitUpcomingNights(group.upcomingNights);
  const day = next ? weekdayOf(next.date, locale) : null;
  const coming = new Set(group.nextNightParticipantIds);
  const members = [...group.members].sort(
    (a, b) => Number(b.role === 'owner') - Number(a.role === 'owner')
  );
  return {
    members,
    comes: (member: FriendGroupMember) => day !== null && coming.has(member.userId),
    nameOf: (member: FriendGroupMember) =>
      member.userId === viewerId ? t('groups.members.you') : member.displayName,
    presenceOf: (member: FriendGroupMember) => {
      if (day === null) return null;
      return coming.has(member.userId)
        ? t('groups.page.comes', { day })
        : t('groups.page.notJoined');
    },
  };
}

export default function GroupMembersPanel({
  group,
  viewerId,
}: Readonly<{ group: FriendGroupDetail; viewerId: string | undefined }>) {
  const { t } = useTranslation();
  const presence = useMembersPresence(group, viewerId);
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? presence.members : presence.members.slice(0, FIRST_MEMBERS);
  return (
    <GroupSection title={t('groups.page.members')}>
      <ul className={styles.rows}>
        {shown.map((member) => {
          const line = presence.presenceOf(member);
          return (
            <PersonRow
              key={member.userId}
              avatar={
                <Avatar
                  avatarId={member.avatarId}
                  pseudo={member.displayName}
                  size="md"
                  frame={member.avatarFrame}
                />
              }
              name={presence.nameOf(member)}
              badges={
                member.role === 'owner' ? (
                  <Chip size="sm">{t('groups.members.ownerBadge')}</Chip>
                ) : null
              }
              detail={
                line ? (
                  <span className={presence.comes(member) ? styles.comes : undefined}>{line}</span>
                ) : null
              }
              to={member.handle ? ROUTES.profile(member.handle) : undefined}
              className={styles.row}
            />
          );
        })}
      </ul>
      {shown.length < presence.members.length ? (
        <Button variant="ghost" size="sm" className={styles.more} onClick={() => setExpanded(true)}>
          {t('groups.page.membersShowAll', { count: presence.members.length })}
        </Button>
      ) : null}
    </GroupSection>
  );
}
