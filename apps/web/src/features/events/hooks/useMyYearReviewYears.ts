import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { fetchMyYearReviewYears } from '@/features/events/api/yearReviewYearsApi';

export function useMyYearReviewYears() {
  const { data } = useQuery({
    queryKey: queryKeys.groups.personalYearReviewYears(),
    queryFn: ({ signal }) => fetchMyYearReviewYears(signal),
    retry: false,
  });
  return data?.years ?? [];
}
