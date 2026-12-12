import { useId, useState } from 'react';
import { CalendarCheck, Check, ChevronDown, ChevronUp, CircleHelp, Crown, X } from 'lucide-react';
import AvatarStack from '@/shared/components/AvatarStack';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import LinkButton from '@/shared/components/LinkButton';
import SegmentedRadioGroup, { type SegmentedOption } from '@/shared/components/SegmentedRadioGroup';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useLocale, useTranslation, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { formatEventDateLong, formatEventTime } from '@/shared/utils/formatMyEventsListDate';
import EventDateBlock from '@/features/events/components/EventDateBlock';
import type {
  FriendGroupMember,
  GroupPollChoice,
  GroupPollSlot as Slot,
} from '@/features/groups/api/groupsApi';
import { personName, viewerFirst } from '@/features/groups/utils/groupLabels';
import { answerOf, peopleWho, slotTally } from '@/features/groups/utils/groupPoll';
import styles from './GroupPoll.module.css';

const STACKED_FACES = 4;

function choiceOptions(t: Translate): SegmentedOption<GroupPollChoice>[] {
  return [
    {
      value: 'available',
      label: t('groups.poll.available'),
      icon: <Check size={ICON_SIZE.sm} aria-hidden />,
      tone: 'success',
    },
    {
      value: 'maybe',
      label: t('groups.poll.maybe'),
      icon: <CircleHelp size={ICON_SIZE.sm} aria-hidden />,
      tone: 'warning',
    },
    {
      value: 'unavailable',
      label: t('groups.poll.unavailable'),
      icon: <X size={ICON_SIZE.sm} aria-hidden />,
      tone: 'error',
    },
  ];
}

function countLabels(slot: Slot, t: Translate): string[] {
  const tally = slotTally(slot);
  return [
    tally.available > 0
      ? pluralizeCount(
          tally.available,
          'groups.poll.availableCountOne',
          'groups.poll.availableCount',
          t
        )
      : null,
    tally.maybe > 0
      ? pluralizeCount(tally.maybe, 'groups.poll.maybeCountOne', 'groups.poll.maybeCount', t)
      : null,
    tally.unavailable > 0
      ? pluralizeCount(
          tally.unavailable,
          'groups.poll.unavailableCountOne',
          'groups.poll.unavailableCount',
          t
        )
      : null,
  ].filter((label): label is string => label !== null);
}

function Who({
  slot,
  members,
  viewerId,
  id,
}: Readonly<{
  slot: Slot;
  members: readonly FriendGroupMember[];
  viewerId: string | undefined;
  id: string;
}>) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const list = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' });
  const answered = new Set(slot.answers.map((answer) => answer.userId));
  const namesOf = (ids: readonly string[]) =>
    list.format(
      viewerFirst(
        members.filter((member) => ids.includes(member.userId)),
        viewerId
      ).map((member) => personName(member, viewerId, t))
    );
  const rows: [string, string[]][] = [
    [t('groups.poll.whoAvailable'), peopleWho(slot, 'available')],
    [t('groups.poll.whoMaybe'), peopleWho(slot, 'maybe')],
    [t('groups.poll.whoUnavailable'), peopleWho(slot, 'unavailable')],
    [
      t('groups.poll.whoPending'),
      members.filter((member) => !answered.has(member.userId)).map((member) => member.userId),
    ],
  ];
  return (
    <ul id={id} className={styles.who}>
      {rows
        .filter(([, ids]) => ids.length > 0)
        .map(([label, ids]) => (
          <li key={label}>
            <b>{label}</b> {namesOf(ids)}
          </li>
        ))}
    </ul>
  );
}

export default function GroupPollSlot({
  slot,
  members,
  viewerId,
  best,
  canDecide,
  onAnswer,
  onKeep,
}: Readonly<{
  slot: Slot;
  members: readonly FriendGroupMember[];
  viewerId: string | undefined;
  best: boolean;
  canDecide: boolean;
  onAnswer: (choice: GroupPollChoice | null) => void;
  onKeep: () => void;
}>) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const whoId = useId();
  const [showWho, setShowWho] = useState(false);
  const mine = answerOf(slot, viewerId);
  const when = formatEventDateLong(slot.date, slot.time, locale, t('events.detail.dateTimeJoiner'));
  const counts = countLabels(slot, t);
  const free = members.filter((member) => peopleWho(slot, 'available').includes(member.userId));

  return (
    <li className={styles.slot} data-started={slot.hasStarted || undefined}>
      <EventDateBlock date={slot.date} className={styles.date} />
      <div className={styles.slotInfo}>
        <p className={styles.slotTime}>
          <span className="visually-hidden">{when}</span>
          <span aria-hidden>{formatEventTime(slot.time)}</span>
          {best ? (
            <Chip tone="success" size="sm" icon={Crown}>
              {t('groups.poll.best')}
            </Chip>
          ) : null}
          {slot.hasStarted ? (
            <Chip tone="muted" size="sm">
              {t('groups.poll.started')}
            </Chip>
          ) : null}
        </p>
        {slot.note ? <p className={styles.slotNote}>{slot.note}</p> : null}
        <p className={styles.slotCount}>
          <AvatarStack
            people={free.map((member) => ({
              key: member.userId,
              avatarId: member.avatarId,
              frame: member.avatarFrame,
              pseudo: member.displayName,
            }))}
            max={STACKED_FACES}
          />
          {counts.length > 0 ? (
            counts.map((label) => <span key={label}>{label}</span>)
          ) : (
            <span>{t('groups.poll.slotNobody')}</span>
          )}
          {counts.length > 0 ? (
            <LinkButton
              size="sm"
              aria-expanded={showWho}
              aria-controls={whoId}
              aria-label={t('groups.poll.whoAria', { slot: when })}
              onClick={() => setShowWho((shown) => !shown)}
            >
              {t('groups.poll.who')}
              {showWho ? (
                <ChevronUp size={ICON_SIZE.sm} aria-hidden />
              ) : (
                <ChevronDown size={ICON_SIZE.sm} aria-hidden />
              )}
            </LinkButton>
          ) : null}
        </p>
      </div>
      <div className={styles.slotActions}>
        <SegmentedRadioGroup
          options={choiceOptions(t)}
          value={mine}
          onChange={(choice) => onAnswer(choice === mine ? null : choice)}
          ariaLabel={t('groups.poll.answerAria', { slot: when })}
          size="sm"
          disabled={slot.hasStarted}
          className={styles.answers}
        />
        {canDecide && !slot.hasStarted ? (
          <Button
            size="sm"
            variant={best ? 'primary' : 'secondary'}
            aria-label={t('groups.poll.keepAria', { slot: when })}
            onClick={onKeep}
          >
            <CalendarCheck size={ICON_SIZE.sm} aria-hidden />
            {t('groups.poll.keep')}
          </Button>
        ) : null}
      </div>
      {showWho ? <Who slot={slot} members={members} viewerId={viewerId} id={whoId} /> : null}
    </li>
  );
}
