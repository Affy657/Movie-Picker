import { useId, useState } from 'react';
import { CalendarClock, Ellipsis, Pencil, Trash2 } from 'lucide-react';
import Card from '@/shared/components/Card';
import ConfirmDialog from '@/shared/components/ConfirmDialog';
import IconButton from '@/shared/components/IconButton';
import InlineError from '@/shared/components/InlineError';
import LinkButton from '@/shared/components/LinkButton';
import { MenuItem, MenuPanel } from '@/shared/components/Menu';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { getErrorMessage } from '@/shared/api/apiError';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useMenuState } from '@/shared/hooks/useMenuState';
import { useLocale, useTranslation, type Translate } from '@/shared/i18n';
import type { LocaleCode } from '@/shared/i18n/locales';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { formatMyEventsListDate } from '@/shared/utils/formatMyEventsListDate';
import type {
  FriendGroupDetail,
  GroupPoll,
  GroupPollChoice,
  GroupPollSlot as Slot,
} from '@/features/groups/api/groupsApi';
import { useGroupPollActions } from '@/features/groups/hooks/useGroups';
import { peoplePhrase, personName } from '@/features/groups/utils/groupLabels';
import { bestSlotIds, respondentIds } from '@/features/groups/utils/groupPoll';
import GroupPollRenameDialog from './GroupPollRenameDialog';
import GroupPollSlot from './GroupPollSlot';
import styles from './GroupPoll.module.css';

const SLOTS_ON_PHONE = 2;
const NAMED_WAITING = 3;

type PollDialog = 'rename' | 'cancel';

function authorLine(
  group: FriendGroupDetail,
  poll: GroupPoll,
  viewerId: string | undefined,
  t: Translate
): string {
  const title = poll.title;
  if (poll.authorId === viewerId) {
    const count = poll.slots.length;
    return title
      ? t('groups.poll.byYouTitled', { count, title })
      : t('groups.poll.byYou', { count });
  }
  if (poll.canDecide) return t('groups.poll.authorLeft');
  const author = group.members.find((member) => member.userId === poll.authorId);
  if (!author) {
    return title ? t('groups.poll.byFormerTitled', { title }) : t('groups.poll.byFormer');
  }
  const name = personName(author, viewerId, t);
  return title
    ? t('groups.poll.byAuthorTitled', { name, title })
    : t('groups.poll.byAuthor', { name });
}

function progressLine(
  group: FriendGroupDetail,
  poll: GroupPoll,
  viewerId: string | undefined,
  { locale, t, named }: { locale: LocaleCode; t: Translate; named: boolean }
): string {
  const answered = respondentIds(poll);
  const total = group.members.length;
  const count = group.members.filter((member) => answered.has(member.userId)).length;
  if (count === 0) return t('groups.poll.nobodyAnswered');
  if (count === total) return t('groups.poll.everyoneAnswered');
  if (!named) {
    return pluralizeCount(count, 'groups.poll.answeredOne', 'groups.poll.answered', t, { total });
  }
  const waiting = group.members
    .filter((member) => !answered.has(member.userId))
    .map((member) =>
      member.userId === viewerId ? t('groups.poll.youWaiting') : personName(member, viewerId, t)
    );
  return pluralizeCount(count, 'groups.poll.answeredWaitingOne', 'groups.poll.answeredWaiting', t, {
    total,
    names: peoplePhrase(waiting, waiting.length, NAMED_WAITING, locale, t),
  });
}

function PollMenu({ onOpen }: Readonly<{ onOpen: (dialog: PollDialog) => void }>) {
  const { t } = useTranslation();
  const menu = useMenuState();
  const label = t('groups.poll.menu');
  const pick = (dialog: PollDialog) => () => {
    menu.close();
    onOpen(dialog);
  };
  return (
    <div ref={menu.containerRef} className={styles.menu}>
      <IconButton {...menu.triggerProps} size="sm" ariaLabel={label} showTitle={false}>
        <Ellipsis aria-hidden size={ICON_SIZE.md} />
      </IconButton>
      {menu.open ? (
        <MenuPanel {...menu.panelProps} ariaLabel={label}>
          <MenuItem
            icon={<Pencil aria-hidden size={ICON_SIZE.sm} />}
            aria-haspopup="dialog"
            onClick={pick('rename')}
          >
            {t('groups.poll.rename')}
          </MenuItem>
          <MenuItem
            tone="danger"
            icon={<Trash2 aria-hidden size={ICON_SIZE.sm} />}
            aria-haspopup="dialog"
            onClick={pick('cancel')}
          >
            {t('groups.poll.cancel')}
          </MenuItem>
        </MenuPanel>
      ) : null}
    </div>
  );
}

export default function GroupPollCard({
  group,
  poll,
  viewerId,
  onKeep,
}: Readonly<{
  group: FriendGroupDetail;
  poll: GroupPoll;
  viewerId: string | undefined;
  onKeep: (slot: Slot) => void;
}>) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const isMobile = useIsMobile();
  const headingId = useId();
  const actions = useGroupPollActions(group.id);
  const [dialog, setDialog] = useState<PollDialog | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState<{ slotId: string; choice: GroupPollChoice | null } | null>(
    null
  );
  const [cancelError, setCancelError] = useState<string | null>(null);
  const best = bestSlotIds(poll);
  const hidden = isMobile && !expanded ? Math.max(0, poll.slots.length - SLOTS_ON_PHONE) : 0;
  const shown = poll.slots.slice(0, poll.slots.length - hidden);
  const lastSlot = poll.slots.at(-1);

  const answer = (slotId: string, choice: GroupPollChoice | null) => {
    setFailed(null);
    actions.answer.mutate(
      { pollId: poll.id, slotId, choice },
      { onError: () => setFailed({ slotId, choice }) }
    );
  };

  const cancel = () => {
    setCancelError(null);
    actions.close.mutate(poll.id, {
      onSuccess: () => setDialog(null),
      onError: (error) => {
        setDialog(null);
        setCancelError(getErrorMessage(error, t('groups.poll.cancelConfirm.error')));
      },
    });
  };

  return (
    <Card
      as="article"
      radius="lg"
      padding="none"
      className={styles.card}
      aria-labelledby={headingId}
    >
      <header className={styles.head}>
        <span className={styles.icon} aria-hidden>
          <CalendarClock size={ICON_SIZE.lg} />
        </span>
        <div className={styles.headText}>
          <h3 id={headingId} className={styles.heading}>
            {t('groups.poll.heading')}
          </h3>
          <p className={styles.meta}>
            {authorLine(group, poll, viewerId, t)}{' '}
            {progressLine(group, poll, viewerId, { locale, t, named: !isMobile })}
          </p>
        </div>
        {poll.canDecide ? <PollMenu onOpen={setDialog} /> : null}
      </header>

      <ul className={styles.slots}>
        {shown.map((slot) => (
          <GroupPollSlot
            key={slot.id}
            slot={slot}
            members={group.members}
            viewerId={viewerId}
            best={best.has(slot.id)}
            canDecide={poll.canDecide}
            onAnswer={(choice) => answer(slot.id, choice)}
            onKeep={() => onKeep(slot)}
          />
        ))}
      </ul>

      {failed ? (
        <InlineError
          className={styles.error}
          message={t('groups.poll.answerError')}
          retryLabel={t('groups.poll.retry')}
          onRetry={() => answer(failed.slotId, failed.choice)}
        />
      ) : null}
      {cancelError ? (
        <p className={`error ${styles.error}`} role="alert">
          {cancelError}
        </p>
      ) : null}

      <footer className={styles.foot}>
        <span>{poll.canDecide ? t('groups.poll.deciderFoot') : t('groups.poll.memberFoot')}</span>
        {lastSlot ? (
          <span>
            {t('groups.poll.closes', { date: formatMyEventsListDate(lastSlot.date, locale) })}
          </span>
        ) : null}
        {isMobile && poll.slots.length > SLOTS_ON_PHONE ? (
          <LinkButton
            size="sm"
            aria-expanded={expanded}
            onClick={() => setExpanded((open) => !open)}
          >
            {expanded
              ? t('groups.poll.showLess')
              : pluralizeCount(hidden, 'groups.poll.showMoreOne', 'groups.poll.showMore', t)}
          </LinkButton>
        ) : null}
      </footer>

      {dialog === 'rename' ? (
        <GroupPollRenameDialog groupId={group.id} poll={poll} onClose={() => setDialog(null)} />
      ) : null}
      <ConfirmDialog
        open={dialog === 'cancel'}
        title={t('groups.poll.cancelConfirm.title')}
        message={t('groups.poll.cancelConfirm.message')}
        confirmLabel={t('groups.poll.cancelConfirm.confirm')}
        cancelLabel={t('groups.poll.cancelConfirm.keep')}
        loading={actions.close.isPending}
        onConfirm={cancel}
        onCancel={() => setDialog(null)}
        testId="cancel-poll-dialog"
      />
    </Card>
  );
}
