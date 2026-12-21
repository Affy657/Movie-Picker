import { fetchApi } from '@/shared/api/client';
import type { ApiSchemas } from '@/shared/api/contract';

export type AdminSession = ApiSchemas['AdminSessionResponse'];
export type AdminUsage = ApiSchemas['AdminUsageResponse'];
export type AdminFunnelStep = ApiSchemas['AdminFunnelStepResponse'];
export type AdminAccountsPage = ApiSchemas['AdminAccountsPageResponse'];
export type AdminAccount = ApiSchemas['AdminAccountResponse'];
export type AdminAuditPage = ApiSchemas['AdminAuditPageResponse'];
export type AdminAuditEntry = ApiSchemas['AdminAuditEntryResponse'];

export type AdminAccountKind = 'all' | 'members' | 'guests';
export type AdminAccountAge = '7d' | '30d' | 'all';
export type AdminAccountSort = 'newest' | 'last_seen';

export type AdminAccountFilters = {
  kind: AdminAccountKind;
  createdWithin: AdminAccountAge;
  sort: AdminAccountSort;
  q: string;
};

export const ADMIN_USAGE_DAYS = 30;
export const ADMIN_PAGE_SIZE = 20;

export function fetchAdminSession(): Promise<AdminSession> {
  return fetchApi<AdminSession>('/admin/session');
}

export function fetchAdminUsage(days: number): Promise<AdminUsage> {
  return fetchApi<AdminUsage>(
    `/admin/usage?${new URLSearchParams({ days: String(days) }).toString()}`
  );
}

export function fetchAdminAccounts(
  filters: AdminAccountFilters,
  cursor: string | null
): Promise<AdminAccountsPage> {
  const params = new URLSearchParams({
    kind: filters.kind,
    createdWithin: filters.createdWithin,
    sort: filters.sort,
    limit: String(ADMIN_PAGE_SIZE),
  });
  if (filters.q) params.set('q', filters.q);
  if (cursor) params.set('cursor', cursor);
  return fetchApi<AdminAccountsPage>(`/admin/accounts?${params.toString()}`);
}

export function fetchAdminAudit(before: number | null): Promise<AdminAuditPage> {
  const params = new URLSearchParams({ limit: String(ADMIN_PAGE_SIZE) });
  if (before !== null) params.set('before', String(before));
  return fetchApi<AdminAuditPage>(`/admin/audit?${params.toString()}`);
}
