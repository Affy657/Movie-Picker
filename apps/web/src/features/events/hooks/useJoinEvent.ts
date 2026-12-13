import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { joinEvent, joinEventAsGuest } from '@/features/events/api/eventsApi';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useAnalytics } from '@/shared/hooks/useAnalytics';
import { invalidateMyNights } from '@/shared/api/invalidateMyNights';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { setStoredParticipant } from '@/shared/utils/eventIdentityStorage';
import { rememberGuestName, rememberGuestReturnToken } from '@/shared/utils/guestReturnLink';

export type JoinedParticipant = {
  participantId: string;
  pseudo: string;
  isNew: boolean;
};

export function useJoinEvent(slug: string): (firstName?: string) => Promise<JoinedParticipant> {
  const { user, guest } = useAuth();
  const { track } = useAnalytics();
  const queryClient = useQueryClient();

  return useCallback(
    async (firstName?: string) => {
      const typed = firstName?.trim();
      let joined;
      if (user || guest) {
        const pseudo =
          (user ? user.displayName.trim() : typed || guest?.displayName) || 'Participant';
        joined = await joinEvent(slug, pseudo);
      } else {
        const asGuest = await joinEventAsGuest(slug, typed ?? '');
        rememberGuestReturnToken(asGuest.returnToken);
        await queryClient.invalidateQueries({ queryKey: queryKeys.auth.me });
        joined = asGuest;
      }
      if (!user && typed) rememberGuestName(typed);
      const { id, pseudo } = joined.participant;
      setStoredParticipant(slug, id, pseudo);
      void invalidateMyNights(queryClient);
      void queryClient.invalidateQueries({ queryKey: queryKeys.event.detail(slug) });
      track('event_joined');
      return { participantId: id, pseudo, isNew: joined.isNew };
    },
    [user, guest, slug, track, queryClient]
  );
}
