import ConfirmDialog from '@/shared/components/ConfirmDialog';
import NightGroupDialog from '@/features/events/components/NightGroupDialog';
import type { MyEventSummary } from '@/features/events/types';
import { useTranslation } from '@/shared/i18n';
import type { MyEventsActions } from './useMyEventsActions';

interface MyEventsConfirmDialogsProps {
  actions: MyEventsActions;
  historyEvents: MyEventSummary[];
}

export default function MyEventsConfirmDialogs({
  actions,
  historyEvents,
}: Readonly<MyEventsConfirmDialogsProps>) {
  const { t } = useTranslation();
  const {
    nightGroupTarget,
    setNightGroupTarget,
    confirmDeleteSlug,
    setConfirmDeleteSlug,
    deleteMutation,
    confirmLeave,
    setConfirmLeave,
    leaveMutation,
    confirmClose,
    setConfirmClose,
    closeMutation,
    setDeleteError,
    setLeaveError,
    setCloseError,
  } = actions;
  const finishing = confirmClose?.keepsDrawnFilms === true;
  const closeTitle = confirmClose?.title ?? '';

  return (
    <>
      {nightGroupTarget ? (
        <NightGroupDialog
          slug={nightGroupTarget.slug}
          title={nightGroupTarget.title}
          groupId={nightGroupTarget.groupId ?? null}
          onClose={() => setNightGroupTarget(null)}
        />
      ) : null}
      <ConfirmDialog
        open={confirmDeleteSlug !== null}
        title={t('events.danger.deleteConfirmTitle')}
        message={t('events.danger.deleteConfirmMessage', {
          title: historyEvents.find((e) => e.slug === confirmDeleteSlug)?.title ?? '',
        })}
        confirmLabel={t('events.danger.deleteConfirmAction')}
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (confirmDeleteSlug) deleteMutation.mutate(confirmDeleteSlug);
        }}
        onCancel={() => {
          setConfirmDeleteSlug(null);
          setDeleteError(null);
        }}
      />
      <ConfirmDialog
        open={confirmLeave !== null}
        title={t('events.participants.leaveConfirmTitle')}
        message={t('events.participants.leaveConfirm')}
        confirmLabel={t('events.participants.leaveConfirmAction')}
        loading={leaveMutation.isPending}
        onConfirm={() => {
          if (confirmLeave) leaveMutation.mutate(confirmLeave);
        }}
        onCancel={() => {
          setConfirmLeave(null);
          setLeaveError(null);
        }}
      />
      <ConfirmDialog
        open={confirmClose !== null}
        title={
          finishing
            ? t('events.wheel.finishNightConfirmTitle')
            : t('events.wheel.closeWithoutMovieConfirmTitle')
        }
        message={
          finishing
            ? t('events.wheel.finishNightConfirmMessage', { title: closeTitle })
            : t('events.wheel.closeWithoutMovieConfirmMessage', { title: closeTitle })
        }
        confirmLabel={
          finishing
            ? t('events.wheel.finishNightConfirmAction')
            : t('events.wheel.closeWithoutMovieConfirmAction')
        }
        confirmTone={finishing ? 'default' : 'danger'}
        loading={closeMutation.isPending}
        onConfirm={() => {
          if (confirmClose) closeMutation.mutate(confirmClose.slug);
        }}
        onCancel={() => {
          setConfirmClose(null);
          setCloseError(null);
        }}
      />
    </>
  );
}
