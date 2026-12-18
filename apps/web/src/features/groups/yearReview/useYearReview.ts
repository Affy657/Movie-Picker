import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { fetchPersonalYearReview } from './personalYearReviewApi';
import {
  fetchGroupYearReview,
  fetchGroupYearReviewYears,
  fetchSharedYearReview,
  shareGroupYearReview,
  stopSharingGroupYearReview,
  type GroupYearReview,
} from './yearReviewApi';

export function useGroupYearReview(groupId: string, year: number, { enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.groups.yearReview(groupId, year),
    queryFn: ({ signal }) => fetchGroupYearReview(groupId, year, signal),
    enabled: enabled && !!groupId,
    retry: false,
  });
}

export function useGroupYearReviewYears(groupId: string) {
  const { data } = useQuery({
    queryKey: queryKeys.groups.yearReviewYears(groupId),
    queryFn: ({ signal }) => fetchGroupYearReviewYears(groupId, signal),
    enabled: !!groupId,
    retry: false,
  });
  return data?.years ?? [];
}

export function usePersonalYearReview(year: number, { enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.groups.personalYearReview(year),
    queryFn: ({ signal }) => fetchPersonalYearReview(year, signal),
    enabled,
    retry: false,
  });
}

export function useSharedYearReview(slug: string) {
  return useQuery({
    queryKey: queryKeys.groups.sharedYearReview(slug),
    queryFn: ({ signal }) => fetchSharedYearReview(slug, signal),
    enabled: !!slug,
    retry: false,
  });
}

function useShareSlugUpdate(groupId: string, year: number) {
  const queryClient = useQueryClient();
  return (shareSlug: string | null) =>
    queryClient.setQueryData<GroupYearReview>(
      queryKeys.groups.yearReview(groupId, year),
      (review) => (review ? { ...review, shareSlug } : review)
    );
}

export function useShareGroupYearReview(groupId: string, year: number) {
  const setShareSlug = useShareSlugUpdate(groupId, year);
  return useMutation({
    mutationFn: () => shareGroupYearReview(groupId, year),
    onSuccess: ({ slug }) => setShareSlug(slug),
  });
}

export function useStopSharingGroupYearReview(groupId: string, year: number) {
  const setShareSlug = useShareSlugUpdate(groupId, year);
  return useMutation({
    mutationFn: () => stopSharingGroupYearReview(groupId, year),
    onSuccess: () => setShareSlug(null),
  });
}
