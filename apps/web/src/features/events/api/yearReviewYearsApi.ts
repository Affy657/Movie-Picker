import { apiPath, fetchApi } from '@/shared/api/client';
import type { ApiSchemas } from '@/shared/api/contract';

export type YearReviewYears = ApiSchemas['YearReviewYearsResponse'];

export function fetchMyYearReviewYears(signal?: AbortSignal): Promise<YearReviewYears> {
  return fetchApi<YearReviewYears>(apiPath('users', 'me', 'year-reviews'), { signal });
}
