import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { joinEvent } from '@/features/events/api/eventsApi';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import {
  acceptGroupInvitation,
  answerGroupPoll,
  cancelGroupInvitation,
  closeGroupPoll,
  createGroup,
  createGroupInviteLink,
  declineGroupInvitation,
  deleteGroup,
  disableGroupInviteLink,
  fetchGroup,
  fetchGroupInvitableUsers,
  fetchGroupInvitePreview,
  fetchGroupMembers,
  fetchGroupRanking,
  inviteToGroup,
  joinGroupByLink,
  leaveGroup,
  openGroupPoll,
  removeGroupMember,
  renameGroup,
  retitleGroupPoll,
  type FriendGroupDetail,
  type GroupPoll,
  type GroupPollChoice,
  type GroupPollRequest,
} from '@/features/groups/api/groupsApi';
import { invalidateAllExcept } from '@/shared/api/invalidateAllExcept';
import { invalidateMyNights } from '@/shared/api/invalidateMyNights';
import { useAnalytics } from '@/shared/hooks/useAnalytics';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { setStoredParticipant } from '@/shared/utils/eventIdentityStorage';

function forgetGroup(queryClient: QueryClient, groupId: string): Promise<void> {
  return Promise.all([
    invalidateAllExcept(queryClient, queryKeys.groups.all, [
      queryKeys.groups.detail(groupId),
      queryKeys.groups.ranking(groupId),
      queryKeys.groups.members(groupId),
      queryKeys.groups.invitable(groupId),
      queryKeys.groups.watchlist(groupId),
    ]),
    queryClient.invalidateQueries({ queryKey: queryKeys.myEvents.list }),
  ]).then(() => undefined);
}

export function useGroup(groupId: string | undefined, { enabled = true } = {}) {
  const id = groupId ?? '';
  return useQuery({
    queryKey: queryKeys.groups.detail(id),
    queryFn: ({ signal }) => fetchGroup(id, signal),
    enabled: enabled && !!groupId,
  });
}

export function useGroupRanking(groupId: string) {
  return useQuery({
    queryKey: queryKeys.groups.ranking(groupId),
    queryFn: ({ signal }) => fetchGroupRanking(groupId, signal),
    enabled: !!groupId,
  });
}

export function useCreateGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => createGroup(name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.groups.mine }),
  });
}

export function useRenameGroup(groupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => renameGroup(groupId, name),
    onSuccess: () => invalidateMyNights(queryClient),
  });
}

export function useDeleteGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (groupId: string) => deleteGroup(groupId),
    onSuccess: (_result, groupId) => forgetGroup(queryClient, groupId),
  });
}

export function useLeaveGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (groupId: string) => leaveGroup(groupId),
    onSuccess: (_result, groupId) => forgetGroup(queryClient, groupId),
  });
}

export function useAnswerGroupInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ groupId, accept }: { groupId: string; accept: boolean }) => {
      if (accept) await acceptGroupInvitation(groupId);
      else await declineGroupInvitation(groupId);
    },
    onSuccess: (_result, { accept }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.notifications.inbox }),
        accept
          ? invalidateMyNights(queryClient)
          : queryClient.invalidateQueries({ queryKey: queryKeys.groups.mine }),
      ]).then(() => undefined),
  });
}

export function useGroupMembers(groupId: string) {
  return useQuery({
    queryKey: queryKeys.groups.members(groupId),
    queryFn: ({ signal }) => fetchGroupMembers(groupId, signal),
  });
}

export function useGroupInvitableUsers(groupId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.groups.invitable(groupId),
    queryFn: ({ signal }) => fetchGroupInvitableUsers(groupId, signal),
    staleTime: 30_000,
    enabled,
  });
}

export function useGroupMemberActions(groupId: string) {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.members(groupId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.invitable(groupId) }),
    ]).then(() => undefined);
  const invite = useMutation({
    mutationFn: (userId: string) => inviteToGroup(groupId, userId),
    onSettled: refresh,
  });
  const cancelInvitation = useMutation({
    mutationFn: (userId: string) => cancelGroupInvitation(groupId, userId),
    onSettled: refresh,
  });
  const removeMember = useMutation({
    mutationFn: (userId: string) => removeGroupMember(groupId, userId),
    onSettled: () => invalidateMyNights(queryClient),
  });
  const createLink = useMutation({
    mutationFn: () => createGroupInviteLink(groupId),
    onSettled: refresh,
  });
  const disableLink = useMutation({
    mutationFn: () => disableGroupInviteLink(groupId),
    onSettled: refresh,
  });
  return { invite, cancelInvitation, removeMember, createLink, disableLink };
}

export function useGroupInvitePreview(token: string, viewerId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.groups.invitePreview(token, viewerId),
    queryFn: ({ signal }) => fetchGroupInvitePreview(token, signal),
    enabled,
  });
}

export function useJoinGroupByLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => joinGroupByLink(token),
    onSuccess: () =>
      Promise.all([
        invalidateMyNights(queryClient),
        queryClient.invalidateQueries({ queryKey: queryKeys.notifications.inbox }),
      ]).then(() => undefined),
  });
}

export function useJoinGroupNight() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { track } = useAnalytics();
  return useMutation({
    mutationFn: (slug: string) => joinEvent(slug, user?.displayName.trim() || 'Participant'),
    onSuccess: (joined, slug) => {
      setStoredParticipant(slug, joined.participant.id, joined.participant.pseudo);
      track('event_joined');
      return Promise.all([
        invalidateMyNights(queryClient),
        queryClient.invalidateQueries({ queryKey: queryKeys.event.detail(slug) }),
      ]).then(() => undefined);
    },
  });
}

type PollAnswer = { pollId: string; slotId: string; choice: GroupPollChoice | null };

function withAnswer(
  poll: GroupPoll,
  slotId: string,
  userId: string,
  choice: GroupPollChoice | null
) {
  return {
    ...poll,
    slots: poll.slots.map((slot) => {
      if (slot.id !== slotId) return slot;
      const others = slot.answers.filter((answer) => answer.userId !== userId);
      return { ...slot, answers: choice ? [...others, { userId, choice }] : others };
    }),
  };
}

export function useGroupPollActions(groupId: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const key = queryKeys.groups.detail(groupId);
  const setPoll = (update: (poll: GroupPoll | null) => GroupPoll | null) =>
    queryClient.setQueryData<FriendGroupDetail>(key, (group) =>
      group ? { ...group, availabilityPoll: update(group.availabilityPoll) } : group
    );
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });

  const open = useMutation({
    mutationFn: (request: GroupPollRequest) => openGroupPoll(groupId, request),
    onSuccess: (poll) => setPoll(() => poll),
    onSettled: refresh,
  });
  const answerSeq = useRef(0);
  const isLatest = (seq: number | undefined) => seq === answerSeq.current;
  const answer = useMutation({
    mutationFn: ({ pollId, slotId, choice }: PollAnswer) =>
      answerGroupPoll(groupId, pollId, slotId, choice),
    onMutate: async ({ slotId, choice }: PollAnswer) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<FriendGroupDetail>(key)?.availabilityPoll ?? null;
      const userId = user?.userId;
      if (userId) setPoll((poll) => (poll ? withAnswer(poll, slotId, userId, choice) : poll));
      answerSeq.current += 1;
      return { before, seq: answerSeq.current };
    },
    onError: (_error, _answer, context) => {
      if (context && isLatest(context.seq)) setPoll(() => context.before);
      void refresh();
    },
    onSuccess: (poll, _answer, context) => {
      if (isLatest(context.seq)) setPoll(() => poll);
    },
  });
  const retitle = useMutation({
    mutationFn: ({ pollId, title }: { pollId: string; title: string | null }) =>
      retitleGroupPoll(groupId, pollId, title),
    onSuccess: (poll) => setPoll(() => poll),
    onSettled: refresh,
  });
  const close = useMutation({
    mutationFn: (pollId: string) => closeGroupPoll(groupId, pollId),
    onSuccess: () => setPoll(() => null),
    onSettled: refresh,
  });
  return { open, answer, retitle, close };
}
