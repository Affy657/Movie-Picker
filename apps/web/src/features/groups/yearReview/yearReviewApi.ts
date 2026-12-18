import { apiPath, fetchApi } from '@/shared/api/client';
import { ROUTES } from '@/app/routes';
import type { ApiSchemas } from '@/shared/api/contract';

export type GroupYearReview = ApiSchemas['GroupYearReviewResponse'];

export type YearReviewFilm = ApiSchemas['YearReviewFilmResponse'];

type YearReviewShare = ApiSchemas['YearReviewShareResponse'];

type YearReviewYears = ApiSchemas['YearReviewYearsResponse'];

export function fetchGroupYearReview(
  groupId: string,
  year: number,
  signal?: AbortSignal
): Promise<GroupYearReview> {
  return fetchApi<GroupYearReview>(apiPath('groups', groupId, 'year-reviews', year), { signal });
}

export function fetchGroupYearReviewYears(
  groupId: string,
  signal?: AbortSignal
): Promise<YearReviewYears> {
  return fetchApi<YearReviewYears>(apiPath('groups', groupId, 'year-reviews'), { signal });
}

export function shareGroupYearReview(groupId: string, year: number): Promise<YearReviewShare> {
  return fetchApi<YearReviewShare>(apiPath('groups', groupId, 'year-reviews', year, 'share'), {
    method: 'POST',
  });
}

export async function stopSharingGroupYearReview(groupId: string, year: number): Promise<void> {
  await fetchApi(apiPath('groups', groupId, 'year-reviews', year, 'share'), { method: 'DELETE' });
}

export function fetchSharedYearReview(
  slug: string,
  signal?: AbortSignal
): Promise<GroupYearReview> {
  return fetchApi<GroupYearReview>(apiPath('year-reviews', slug), { signal });
}

export function yearReviewFrontendUrl(slug: string): string {
  return `${globalThis.location.origin}${ROUTES.yearReview(slug)}`;
}
