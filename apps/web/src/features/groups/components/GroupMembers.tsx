import { useExpandableList } from '@/features/groups/hooks/useExpandableList';
import { ROUTES } from '@/app/routes';
import Avatar from '@/shared/components/Avatar';
import LinkButton from '@/shared/components/LinkButton';
import Chip from '@/shared/components/Chip';
import PersonRow from '@/shared/components/PersonRow';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useLocale, useTranslation } from '@/shared/i18n';
import type { LocaleCode } from '@/shared/i18n/locales';
import type { FriendGroupDetail, FriendGroupMember } from '@/features/groups/api/groupsApi';
import GroupSection from '@/features/groups/components/GroupSection';
import { splitUpcomingNights } from '@/features/groups/utils/groupNights';
import styles from './GroupMembers.module.css';

const FIRST_MEMBERS = 8;
const FIRST_MEMBERS_ON_PHONE = 5;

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
        : t('groups.page.notJoined', { day });
    },
  };
}

export default function GroupMembersPanel({
  group,
  viewerId,
}: Readonly<{ group: FriendGroupDetail; viewerId: string | undefined }>) {
  const { t } = useTranslation();
  const presence = useMembersPresence(group, viewerId);
  const isMobile = useIsMobile();
  const { listRef, expanded, expand } = useExpandableList<HTMLUListElement>();
  const firstShown = isMobile ? FIRST_MEMBERS_ON_PHONE : FIRST_MEMBERS;
  const shown = expanded ? presence.members : presence.members.slice(0, firstShown);
  return (
    <GroupSection title={t('groups.page.members')}>
      <ul ref={listRef} className={styles.rows}>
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
        <LinkButton size="sm" className={styles.more} onClick={() => expand(firstShown)}>
          {t('groups.page.membersShowAll', { count: presence.members.length })}
        </LinkButton>
      ) : null}
    </GroupSection>
  );
}
