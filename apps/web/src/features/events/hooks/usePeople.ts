import { useQuery } from '@tanstack/react-query';
import { fetchPersonCredits, searchPeople } from '@/features/events/api/peopleApi';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { useTranslation } from '@/shared/i18n';

export const PERSON_SEARCH_MIN_CHARS = 3;

const PERSON_SEARCH_DEBOUNCE_MS = 300;

const PERSON_CACHE_MS = 30 * 60 * 1000;

export function usePeopleSearch(query: string) {
  const { locale } = useTranslation();
  const trimmed = query.trim();
  const debounced = useDebouncedValue(trimmed, PERSON_SEARCH_DEBOUNCE_MS);
  const enabled = debounced.length >= PERSON_SEARCH_MIN_CHARS;
  const search = useQuery({
    queryKey: queryKeys.movies.peopleSearch(debounced, locale),
    queryFn: ({ signal }) => searchPeople(debounced, { signal }),
    enabled,
    staleTime: PERSON_CACHE_MS,
    retry: false,
  });
  return {
    people: enabled ? (search.data ?? []) : [],
    failed: enabled && search.isError,
    settled: enabled && search.isSuccess && debounced === trimmed,
  };
}

export function usePersonCredits(personId: number | null) {
  const { locale } = useTranslation();
  const credits = useQuery({
    queryKey: queryKeys.movies.personCredits(personId ?? 0, locale),
    queryFn: ({ signal }) => fetchPersonCredits(personId ?? 0, { signal }),
    enabled: personId != null,
    staleTime: PERSON_CACHE_MS,
    retry: false,
  });
  return personId == null ? undefined : credits.data;
}
