import { apiPath, fetchApi } from '@/shared/api/client';
import type { ApiSchemas } from '@/shared/api/contract';

export type Person = ApiSchemas['PersonResponse'];

export type PersonCredits = ApiSchemas['PersonCreditsResponse'];

export async function searchPeople(
  query: string,
  opts?: { signal?: AbortSignal }
): Promise<Person[]> {
  const params = new URLSearchParams({ q: query.trim() });
  const raw = await fetchApi<Partial<ApiSchemas['PeopleSearchResponse']>>(
    `/people/search?${params.toString()}`,
    opts?.signal ? { signal: opts.signal } : undefined
  );
  return Array.isArray(raw.people) ? raw.people : [];
}

export async function fetchPersonCredits(
  personId: number,
  opts?: { signal?: AbortSignal }
): Promise<PersonCredits> {
  const raw = await fetchApi<PersonCredits>(
    apiPath('people', personId, 'credits'),
    opts?.signal ? { signal: opts.signal } : undefined
  );
  return { person: raw.person, credits: Array.isArray(raw.credits) ? raw.credits : [] };
}
