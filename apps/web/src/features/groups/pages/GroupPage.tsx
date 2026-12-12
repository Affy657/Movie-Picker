import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import clsx from 'clsx';
import { CalendarClock, CalendarPlus, Plus, UserPlus, Users } from 'lucide-react';
import AvatarStack from '@/shared/components/AvatarStack';
import FadedBanner from '@/shared/components/FadedBanner';
import BackLink from '@/shared/components/BackLink';
import Button, { buttonClass } from '@/shared/components/Button';
import ConfirmDialog from '@/shared/components/ConfirmDialog';
import EmptyState from '@/shared/components/EmptyState';
import ErrorState from '@/shared/components/ErrorState';
import InlineError from '@/shared/components/InlineError';
import PageLayout from '@/shared/components/PageLayout';
import { Skeleton, SkeletonScreen } from '@/shared/components/Skeleton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { getErrorMessage, isNotFoundError } from '@/shared/api/apiError';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { useNoindexPage } from '@/shared/hooks/usePageSeo';
import { useLocale, useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useOpenCreateEvent } from '@/features/events/components/create-event/createEventDialogContext';
import { firstName } from '@/features/library/utils/listMembers';
import type {
  FriendGroupCover,
  FriendGroupDetail,
  GroupPollSlot,
} from '@/features/groups/api/groupsApi';
import GroupFigures from '@/features/groups/components/GroupFigures';
import GroupFormDialog from '@/features/groups/components/GroupFormDialog';
import GroupHistory from '@/features/groups/components/GroupHistory';
import GroupMembersPanel from '@/features/groups/components/GroupMembers';
import GroupMembersDialog from '@/features/groups/components/GroupMembersDialog';
import GroupNextNight from '@/features/groups/components/GroupNextNight';
import GroupPollCard from '@/features/groups/components/GroupPollCard';
import GroupPollDialog from '@/features/groups/components/GroupPollDialog';
import GroupRankingSummary from '@/features/groups/components/GroupRankingSummary';
import GroupSection from '@/features/groups/components/GroupSection';
import GroupSettingsMenu, {
  type GroupDialog,
} from '@/features/groups/components/GroupSettingsMenu';
import GroupSharedWishes from '@/features/groups/components/GroupSharedWishes';
import GroupWatchlist from '@/features/groups/components/GroupWatchlist';
import GroupYearReviewCard from '@/features/groups/yearReview/GroupYearReviewCard';
import GroupUpcomingNights, {
  GroupOnHoldNights,
} from '@/features/groups/components/GroupUpcomingNights';
import { useArrivalFlag } from '@/features/groups/hooks/useArrivalFlag';
import { useDeleteGroup, useGroup, useLeaveGroup } from '@/features/groups/hooks/useGroups';
import { peoplePhrase, personName, viewerFirst } from '@/features/groups/utils/groupLabels';
import { splitUpcomingNights } from '@/features/groups/utils/groupNights';
import styles from './GroupPage.module.css';
import { useRecordRecentPage } from '@/shared/commands/recentPages';

const ARRIVAL_FLAG = 'openMembers';
const NAMED_MEMBERS = 6;
const NAMED_MEMBERS_ON_PHONE = 4;
const STACKED_FACES = 6;
const TWO_COLUMNS_QUERY = '(min-width: 64rem)';

function GroupBanner({ cover }: Readonly<{ cover: FriendGroupCover }>) {
  const { t } = useTranslation();
  return (
    <FadedBanner
      imageUrl={cover.backdropUrl}
      fromTmdb
      credit={{
        title: cover.title,
        to: ROUTES.moviePage({
          tmdbId: cover.tmdbId,
          mediaType: cover.mediaType,
          title: cover.title,
        }),
        ariaLabel: t('groups.page.coverCredit', { title: cover.title }),
      }}
    />
  );
}

function GroupNotFound() {
  const { t } = useTranslation();
  return (
    <PageLayout>
      <ErrorState
        icon={<Users size={ICON_SIZE['4xl']} />}
        title={t('groups.page.notFoundTitle')}
        message={t('groups.page.notFoundMessage')}
        actions={
          <Link to={ROUTES.groups} className={buttonClass({ variant: 'primary' })}>
            {t('groups.page.back')}
          </Link>
        }
      />
    </PageLayout>
  );
}

function GroupLoading() {
  const { t } = useTranslation();
  return (
    <PageLayout className={styles.layout}>
      <h1 className="visually-hidden">{t('groups.title')}</h1>
      <SkeletonScreen label={t('groups.page.loading')} className={styles.skeleton}>
        <Skeleton variant="text" width="40%" />
        <Skeleton variant="block" className={styles.heroSkeleton} />
      </SkeletonScreen>
    </PageLayout>
  );
}

function GroupDialogs({
  group,
  dialog,
  onClose,
  onError,
}: Readonly<{
  group: FriendGroupDetail;
  dialog: GroupDialog | null;
  onClose: () => void;
  onError: (message: string) => void;
}>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const deleteGroup = useDeleteGroup();
  const leaveGroup = useLeaveGroup();

  const settle = async (action: Promise<void>, fallback: string) => {
    try {
      await action;
      onClose();
      void navigate(ROUTES.groups, { replace: true });
    } catch (error) {
      onClose();
      onError(getErrorMessage(error, fallback));
    }
  };

  return (
    <>
      {dialog === 'rename' ? (
        <GroupFormDialog group={group} onClose={onClose} onSaved={onClose} />
      ) : null}
      {dialog === 'members' ? <GroupMembersDialog group={group} onClose={onClose} /> : null}
      {group.role === 'owner' ? (
        <ConfirmDialog
          open={dialog === 'delete'}
          title={t('groups.delete.title', { name: group.name })}
          message={t('groups.delete.message')}
          confirmLabel={t('groups.delete.confirm')}
          cancelLabel={t('groups.delete.cancel')}
          loading={deleteGroup.isPending}
          onConfirm={() => void settle(deleteGroup.mutateAsync(group.id), t('groups.delete.error'))}
          onCancel={onClose}
          testId="delete-group-dialog"
        />
      ) : (
        <ConfirmDialog
          open={dialog === 'leave'}
          title={t('groups.leave.title', { name: group.name })}
          message={t('groups.leave.message', { owner: firstName(group.ownerDisplayName) })}
          confirmLabel={t('groups.leave.confirm')}
          cancelLabel={t('groups.leave.cancel')}
          loading={leaveGroup.isPending}
          onConfirm={() => void settle(leaveGroup.mutateAsync(group.id), t('groups.leave.error'))}
          onCancel={onClose}
          testId="leave-group-dialog"
        />
      )}
    </>
  );
}

function GroupPeople({
  group,
  viewerId,
}: Readonly<{ group: FriendGroupDetail; viewerId: string | undefined }>) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const isMobile = useIsMobile();
  const members = viewerFirst(group.members, viewerId);
  const names = members.map((member) => personName(member, viewerId, t));
  return (
    <p className={styles.people}>
      <AvatarStack
        people={members.map((member) => ({
          key: member.userId,
          avatarId: member.avatarId,
          frame: member.avatarFrame,
          pseudo: member.displayName,
        }))}
        max={STACKED_FACES}
        size="sm"
        className={styles.faces}
      />
      <span>
        {peoplePhrase(
          names,
          members.length,
          isMobile ? NAMED_MEMBERS_ON_PHONE : NAMED_MEMBERS,
          locale,
          t
        )}
      </span>
    </p>
  );
}

function GroupHeader({
  group,
  viewerId,
  showPeople,
  onNewNight,
  onProposeDates,
  onOpen,
}: Readonly<{
  group: FriendGroupDetail;
  viewerId: string | undefined;
  showPeople: boolean;
  onNewNight: () => void;
  onProposeDates: () => void;
  onOpen: (dialog: GroupDialog) => void;
}>) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const isOwner = group.role === 'owner';
  const size = isMobile ? 'sm' : 'md';
  const canPropose = !group.availabilityPoll;
  const stacked = isMobile && isOwner && canPropose;
  const secondary = (
    <>
      {isOwner ? (
        <Button
          variant="secondary"
          size={size}
          className={styles.sideAction}
          onClick={() => onOpen('members')}
        >
          <UserPlus size={ICON_SIZE.md} aria-hidden />
          {t('groups.page.invite')}
        </Button>
      ) : null}
      {canPropose ? (
        <Button
          variant="secondary"
          size={size}
          className={styles.sideAction}
          aria-label={isMobile ? t('groups.poll.propose') : undefined}
          onClick={onProposeDates}
        >
          <CalendarClock size={ICON_SIZE.md} aria-hidden />
          {isMobile ? t('groups.poll.proposeShort') : t('groups.poll.propose')}
        </Button>
      ) : null}
    </>
  );
  return (
    <header className={styles.header}>
      <div className={styles.identity}>
        <BackLink to={ROUTES.groups}>{t('groups.page.back')}</BackLink>
        <h1 className={styles.title}>{group.name}</h1>
        {showPeople ? <GroupPeople group={group} viewerId={viewerId} /> : null}
      </div>
      <div className={clsx(styles.actions, stacked && styles.actionsStacked)}>
        {stacked ? null : secondary}
        <Button variant="primary" size={size} className={styles.mainAction} onClick={onNewNight}>
          <Plus size={ICON_SIZE.md} aria-hidden />
          {t('groups.page.groupNight')}
        </Button>
        <GroupSettingsMenu isOwner={isOwner} onOpen={onOpen} />
        {stacked ? secondary : null}
      </div>
    </header>
  );
}

function GroupUpcoming({
  group,
  viewerId,
  onNewNight,
  onProposeDates,
  onKeepSlot,
}: Readonly<{
  group: FriendGroupDetail;
  viewerId: string | undefined;
  onNewNight: () => void;
  onProposeDates: () => void;
  onKeepSlot: (slot: GroupPollSlot) => void;
}>) {
  const { t } = useTranslation();
  const { next, later, onHold } = splitUpcomingNights(group.upcomingNights);
  const poll = group.availabilityPoll;
  return (
    <GroupSection title={t('groups.page.upcoming')}>
      {poll ? (
        <GroupPollCard group={group} poll={poll} viewerId={viewerId} onKeep={onKeepSlot} />
      ) : null}
      {next ? <GroupNextNight night={next} group={group} viewerId={viewerId} /> : null}
      {!next && !poll ? (
        <EmptyState
          compact
          icon={<CalendarPlus size={ICON_SIZE['2xl']} />}
          message={t('groups.page.noNight')}
          actions={
            <>
              <Button variant="primary" onClick={onNewNight}>
                <Plus size={ICON_SIZE.md} aria-hidden />
                {t('groups.page.newNight')}
              </Button>
              <Button variant="secondary" onClick={onProposeDates}>
                <CalendarClock size={ICON_SIZE.md} aria-hidden />
                {t('groups.poll.emptyPropose')}
              </Button>
            </>
          }
        />
      ) : null}
      {later.length > 0 ? <GroupUpcomingNights nights={later} /> : null}
      {onHold.length > 0 ? <GroupOnHoldNights nights={onHold} /> : null}
    </GroupSection>
  );
}

function GroupBlocks({
  twoColumns,
  upcoming,
  watchlist,
  wishes,
  history,
  members,
  figures,
  yearReview,
  ranking,
}: Readonly<{
  twoColumns: boolean;
  upcoming: ReactNode;
  watchlist: ReactNode;
  wishes: ReactNode;
  history: ReactNode;
  members: ReactNode;
  figures: ReactNode;
  yearReview: ReactNode;
  ranking: ReactNode;
}>) {
  if (!twoColumns) {
    return (
      <>
        {figures}
        {upcoming}
        {yearReview}
        {members}
        {watchlist}
        {wishes}
        {history}
        {ranking}
      </>
    );
  }
  return (
    <div className={styles.columns}>
      <div className={styles.main}>
        {upcoming}
        {watchlist}
        {wishes}
        {history}
      </div>
      <div className={styles.side}>
        {members}
        {figures}
        {yearReview}
        {ranking}
      </div>
    </div>
  );
}

function GroupLoadError({ error, onRetry }: Readonly<{ error: unknown; onRetry: () => void }>) {
  const { t } = useTranslation();
  if (isNotFoundError(error)) return <GroupNotFound />;
  return (
    <PageLayout className={styles.layout}>
      <h1 className="visually-hidden">{t('groups.title')}</h1>
      <InlineError
        message={t('groups.page.loadError')}
        retryLabel={t('groups.page.retry')}
        onRetry={onRetry}
      />
    </PageLayout>
  );
}

function nightFromSlot(group: FriendGroupDetail, slot: GroupPollSlot) {
  const poll = group.availabilityPoll;
  return {
    groupId: group.id,
    fromPoll: {
      pollId: poll?.id ?? '',
      title: poll?.title ?? null,
      date: slot.date,
      time: slot.time,
    },
  };
}

export default function GroupPage() {
  const { t } = useTranslation();
  const { groupId = '' } = useParams();
  const { user } = useAuth();
  const openCreateEvent = useOpenCreateEvent();
  const openMembersOnArrival = useArrivalFlag(ARRIVAL_FLAG);
  const [dialog, setDialog] = useState<GroupDialog | null>(openMembersOnArrival ? 'members' : null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [proposing, setProposing] = useState(false);
  const twoColumns = useMediaQuery(TWO_COLUMNS_QUERY);
  const query = useGroup(groupId, { enabled: !!user });
  const group = query.data;
  useNoindexPage(pageTitle(group?.name ?? t('groups.title')), ROUTES.group(groupId));
  useRecordRecentPage(
    group ? { to: ROUTES.group(group.id), label: group.name, kind: 'group' } : null
  );

  if (query.isError) {
    return <GroupLoadError error={query.error} onRetry={() => void query.refetch()} />;
  }

  if (!group) return <GroupLoading />;

  const newNight = () => openCreateEvent({ groupId: group.id });
  const proposeDates = () => setProposing(true);
  const keepSlot = (slot: GroupPollSlot) => openCreateEvent(nightFromSlot(group, slot));
  const { cover } = group;

  return (
    <PageLayout className={clsx(styles.layout, cover && styles.layoutWithBanner)}>
      {cover ? <GroupBanner cover={cover} /> : null}
      <div className={clsx(styles.content, cover && styles.overBanner)}>
        <GroupHeader
          group={group}
          viewerId={user?.userId}
          showPeople={!twoColumns}
          onNewNight={newNight}
          onProposeDates={proposeDates}
          onOpen={setDialog}
        />

        {actionError ? (
          <p className="error" role="alert">
            {actionError}
          </p>
        ) : null}

        <GroupBlocks
          twoColumns={twoColumns}
          upcoming={
            <GroupUpcoming
              group={group}
              viewerId={user?.userId}
              onNewNight={newNight}
              onProposeDates={proposeDates}
              onKeepSlot={keepSlot}
            />
          }
          watchlist={<GroupWatchlist groupId={group.id} viewerId={user?.userId} />}
          wishes={<GroupSharedWishes group={group} />}
          history={<GroupHistory nights={group.pastNights} />}
          members={<GroupMembersPanel group={group} viewerId={user?.userId} />}
          figures={<GroupFigures stats={group.stats} />}
          yearReview={<GroupYearReviewCard groupId={group.id} />}
          ranking={<GroupRankingSummary group={group} viewerId={user?.userId} />}
        />
      </div>

      <GroupDialogs
        group={group}
        dialog={dialog}
        onClose={() => setDialog(null)}
        onError={setActionError}
      />
      {proposing ? (
        <GroupPollDialog groupId={group.id} onClose={() => setProposing(false)} />
      ) : null}
    </PageLayout>
  );
}
