import { useQuery } from '@tanstack/react-query';
import type { OpenApiDocument } from './apiReference';

export const PUBLISHED_CONTRACT_PATH = '/openapi-v1.json';
const API_CONTRACT_QUERY_KEY = ['published-openapi-contract'] as const;

async function fetchPublishedContract(signal: AbortSignal): Promise<OpenApiDocument> {
  const response = await fetch(PUBLISHED_CONTRACT_PATH, { signal });
  if (!response.ok) throw new Error(`OpenAPI contract answered ${response.status}`);
  return (await response.json()) as OpenApiDocument;
}

export function useApiContract() {
  return useQuery({
    queryKey: API_CONTRACT_QUERY_KEY,
    queryFn: ({ signal }) => fetchPublishedContract(signal),
    staleTime: 'static',
    retry: false,
  });
}
