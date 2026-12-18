import { useCallback, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import {
  deleteEvent,
  postEventClose,
  removeEventParticipant,
} from '@/features/events/api/eventsApi';
import { getStoredParticipant, removeStoredParticipant } from '@/shared/utils/eventIdentityStorage';
import { getErrorMessage } from '@/shared/api/apiError';
import { invalidateMyNights } from '@/shared/api/invalidateMyNights';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import { useAnalytics } from '@/shared/hooks/useAnalytics';
import { useMyGroups } from '@/features/events/hooks/useMyGroups';
import type { MyEventSummary } from '@/features/events/types';

export type NightGroupTarget = Pick<MyEventSummary, 'slug' | 'title' | 'groupId'>;

export function useMyEventsActions() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { track } = useAnalytics();

  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState<{ slug: string; participantId: string } | null>(
    null
  );
  const [confirmClose, setConfirmClose] = useState<{
    slug: string;
    title: string;
    keepsDrawnFilms: boolean;
  } | null>(null);
  const [nightGroupTarget, setNightGroupTarget] = useState<NightGroupTarget | null>(null);
  const hasGroups = (useMyGroups().data?.groups.length ?? 0) > 0;
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [closeError, setCloseError] = useState<string | null>(null);
  const invalidateMyEvents = useCallback(() => {
    void invalidateMyNights(queryClient);
  }, [queryClient]);
  const deleteMutation = useMutation({
    mutationFn: (slug: string) => deleteEvent(slug),
    onSuccess: () => {
      invalidateMyEvents();
      setDeleteError(null);
      track('event_deleted');
    },
    onError: (e) => {
      setDeleteError(getErrorMessage(e, t('events.danger.deleteError')));
    },
    onSettled: () => {
      setConfirmDeleteSlug(null);
    },
  });
  const leaveMutation = useMutation({
    mutationFn: ({ slug, participantId }: { slug: string; participantId: string }) =>
      removeEventParticipant(slug, participantId),
    onSuccess: (_, { slug }) => {
      removeStoredParticipant(slug);
      invalidateMyEvents();
      setLeaveError(null);
      track('event_left');
    },
    onError: (e) => {
      setLeaveError(getErrorMessage(e, t('events.participants.leaveError')));
    },
    onSettled: () => {
      setConfirmLeave(null);
    },
  });
  const closeMutation = useMutation({
    mutationFn: (slug: string) => postEventClose(slug),
    onSuccess: () => {
      invalidateMyEvents();
      setCloseError(null);
    },
    onError: (e) => {
      setCloseError(getErrorMessage(e, t('events.wheel.closeError')));
    },
    onSettled: () => {
      setConfirmClose(null);
    },
  });
  const handleLeaveEvent = useCallback(
    (slug: string) => {
      const stored = getStoredParticipant(slug);
      if (!stored) {
        void navigate(ROUTES.eventDetail(slug));
        return;
      }
      setLeaveError(null);
      setConfirmLeave({ slug, participantId: stored.participantId });
    },
    [navigate]
  );

  const handleReuseEvent = useCallback(
    (slug: string, title: string) => {
      void navigate(ROUTES.createEvent, {
        state: { reuseEventSlug: slug, reuseEventTitle: title },
      });
    },
    [navigate]
  );

  const handleDeleteEvent = useCallback((slug: string) => {
    setDeleteError(null);
    setConfirmDeleteSlug(slug);
  }, []);

  const handleCloseWithoutMovie = useCallback((slug: string, title: string) => {
    setCloseError(null);
    setConfirmClose({ slug, title, keepsDrawnFilms: false });
  }, []);

  const handleFinishNight = useCallback((slug: string, title: string) => {
    setCloseError(null);
    setConfirmClose({ slug, title, keepsDrawnFilms: true });
  }, []);

  const chooseGroupFor = useCallback(
    (event: MyEventSummary) =>
      event.isCreator && hasGroups
        ? () =>
            setNightGroupTarget({ slug: event.slug, title: event.title, groupId: event.groupId })
        : undefined,
    [hasGroups]
  );

  return {
    nightGroupTarget,
    setNightGroupTarget,
    chooseGroupFor,
    confirmDeleteSlug,
    setConfirmDeleteSlug,
    confirmLeave,
    setConfirmLeave,
    confirmClose,
    setConfirmClose,
    deleteError,
    leaveError,
    closeError,
    deleteMutation,
    leaveMutation,
    closeMutation,
    handleLeaveEvent,
    handleReuseEvent,
    handleDeleteEvent,
    handleCloseWithoutMovie,
    handleFinishNight,
    setDeleteError,
    setLeaveError,
    setCloseError,
  };
}

export type MyEventsActions = ReturnType<typeof useMyEventsActions>;
