import { fetchApi } from '@/shared/api/client';
import type { ServiceHistory } from './serviceHistory';

export const SERVICE_HISTORY_QUERY_KEY = ['service-status-history'] as const;

export function fetchServiceHistory({ signal }: { signal?: AbortSignal } = {}) {
  return fetchApi<ServiceHistory>('/status/history', { signal });
}
