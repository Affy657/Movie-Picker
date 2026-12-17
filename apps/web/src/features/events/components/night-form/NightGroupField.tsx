import { useId } from 'react';
import AvatarStack from '@/shared/components/AvatarStack';
import { ChoiceCard, ChoiceGroup } from '@/shared/components/ChoiceCard';
import { useTranslation, type Translate } from '@/shared/i18n';
import type { FriendGroupSummary } from '@/features/events/api/myGroupsApi';
import styles from './NightForm.module.css';

const NO_GROUP = '';

type NightGroupFieldProps = {
  groups: ReadonlyArray<FriendGroupSummary>;
  groupId: string | null;
  onChange: (groupId: string | null) => void;
  disabled?: boolean;
  viewerId?: string;
};

type NightGroupChoicesProps = NightGroupFieldProps & {
  ariaLabel?: string;
  ariaLabelledBy?: string;
  notifiesMembers?: boolean;
};

function membersLabel(group: FriendGroupSummary, t: Translate): string {
  if (group.memberCount === 1) return t('groups.membersCountOne');
  return t('groups.membersCount', { count: group.memberCount });
}

function notifiedLabel(group: FriendGroupSummary, t: Translate): string {
  const others = group.memberCount - 1;
  if (others > 1) return t('events.form.groupNotifiedMany', { count: others });
  if (others === 1) return t('events.form.groupNotifiedOne');
  return t('events.create.groupHintAlone');
}

function facesOf(group: FriendGroupSummary, viewerId: string | undefined) {
  return group.memberPreview
    .filter((person) => person.userId !== viewerId)
    .map((person) => ({
      key: person.userId,
      avatarId: person.avatarId,
      pseudo: person.displayName,
      frame: person.avatarFrame,
    }));
}

export function NightGroupChoices({
  groups,
  groupId,
  onChange,
  disabled = false,
  viewerId,
  ariaLabel,
  ariaLabelledBy,
  notifiesMembers = true,
}: Readonly<NightGroupChoicesProps>) {
  const { t } = useTranslation();
  return (
    <ChoiceGroup
      value={groupId ?? NO_GROUP}
      onChange={(value) => onChange(value === NO_GROUP ? null : value)}
      ariaLabel={ariaLabel}
      ariaLabelledBy={ariaLabelledBy}
    >
      <ChoiceCard
        value={NO_GROUP}
        indicator
        disabled={disabled}
        title={t('events.form.whoNone')}
        description={notifiesMembers ? t('events.form.whoNoneHint') : undefined}
      />
      {groups.map((group) => (
        <ChoiceCard
          key={group.id}
          value={group.id}
          indicator
          disabled={disabled}
          title={group.name}
          description={notifiesMembers ? notifiedLabel(group, t) : membersLabel(group, t)}
          trailing={<AvatarStack people={facesOf(group, viewerId)} size="sm" />}
        />
      ))}
    </ChoiceGroup>
  );
}

export default function NightGroupField({
  groups,
  groupId,
  onChange,
  disabled = false,
  viewerId,
}: Readonly<NightGroupFieldProps>) {
  const { t } = useTranslation();
  const labelId = useId();
  if (groups.length === 0) return null;

  return (
    <div className={styles.block}>
      <span id={labelId} className={styles.blockTitle}>
        {t('events.form.who')}
      </span>
      <NightGroupChoices
        groups={groups}
        groupId={groupId}
        onChange={onChange}
        disabled={disabled}
        viewerId={viewerId}
        ariaLabelledBy={labelId}
      />
    </div>
  );
}
