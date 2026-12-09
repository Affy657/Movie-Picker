import { apiPath, fetchApi } from '@/shared/api/client';
import type { ApiSchemas } from '@/shared/api/contract';

export type PersonalYearReview = ApiSchemas['PersonalYearReviewResponse'];

export function fetchPersonalYearReview(
  year: number,
  signal?: AbortSignal
): Promise<PersonalYearReview> {
  return fetchApi<PersonalYearReview>(apiPath('users', 'me', 'year-reviews', year), { signal });
}
