import { apiPath, fetchApi } from '@/shared/api/client';
import type { ApiRoute } from '@/shared/api/apiRoutes';
import type { ApiSchemas } from '@/shared/api/contract';

export type AdminSession = ApiSchemas['AdminSessionResponse'];
export type AdminUsage = ApiSchemas['AdminUsageResponse'];
export type AdminFunnelStep = ApiSchemas['AdminFunnelStepResponse'];
export type AdminAccountsPage = ApiSchemas['AdminAccountsPageResponse'];
export type AdminAccount = ApiSchemas['AdminAccountResponse'];
export type AdminAuditPage = ApiSchemas['AdminAuditPageResponse'];
export type AdminAuditEntry = ApiSchemas['AdminAuditEntryResponse'];
export type AdminPhotoReport = ApiSchemas['AdminPhotoReportResponse'];
type AdminPhotoReports = ApiSchemas['AdminPhotoReportsResponse'];
export type AdminFailedNotification = ApiSchemas['AdminFailedNotificationResponse'];
type AdminFailedNotifications = ApiSchemas['AdminFailedNotificationsResponse'];
type AdminAccountsSearch = ApiSchemas['AdminAccountsSearchRequest'];
type AdminRemovePhoto = ApiSchemas['AdminRemovePhotoRequest'];
type AdminSuspendAccount = ApiSchemas['AdminSuspendAccountRequest'];

export type PhotoRule = AdminRemovePhoto['rule'];
type NotificationType = AdminFailedNotification['type'];
export type AccountRule = AdminSuspendAccount['rule'];

export type AdminDecision<Rule extends AccountRule> = { rule: Rule; note: string };

export type AdminAccountKind = 'members' | 'guests' | 'suspended' | 'all';
export type AdminAccountAge = '7d' | '30d' | 'all';
export type AdminAccountSort = 'newest' | 'last_seen';

export type AdminAccountFilters = {
  kind: AdminAccountKind;
  createdWithin: AdminAccountAge;
  sort: AdminAccountSort;
  q: string;
};

export const ADMIN_USAGE_PERIODS = ['7', '30', '90'] as const;
export type AdminUsagePeriod = (typeof ADMIN_USAGE_PERIODS)[number];

export const ADMIN_ACCOUNTS_PAGE_SIZE = 10;
const ADMIN_AUDIT_PAGE_SIZE = 20;
export const ADMIN_ACCOUNT_SEARCH_MAX_LENGTH = 100;
export const ADMIN_NOTE_MAX_LENGTH = 300;

export const PHOTO_RULES = [
  'violent_sexual_hateful',
  'person_without_consent',
  'impersonation',
  'illegal',
] as const satisfies readonly PhotoRule[];

export const ACCOUNT_RULES = [
  ...PHOTO_RULES,
  'spam_or_bot',
] as const satisfies readonly AccountRule[];

export const NOTIFICATION_TYPES = [
  'newfollower',
  'movieadded',
  'moviepicked',
  'participantjoined',
  'eventdeleted',
  'eventreminder1h',
  'eventreminder24h',
  'eventinvitation',
  'eventpending',
  'moviepickedmanually',
  'letterboxdreconciliationpending',
  'eventdatechanged',
  'ratingreminder',
  'listinvitation',
  'groupinvitation',
  'groupnight',
  'removedfromevent',
  'hostrolereceived',
  'grouppoll',
  'yearreview',
  'streamingarrival',
] as const satisfies readonly NotificationType[];

export function fetchAdminSession(): Promise<AdminSession> {
  return fetchApi<AdminSession>('/admin/session');
}

export function fetchAdminUsage(days: AdminUsagePeriod): Promise<AdminUsage> {
  return fetchApi<AdminUsage>(`/admin/usage?${new URLSearchParams({ days }).toString()}`);
}

export function fetchAdminAccounts(
  filters: AdminAccountFilters,
  cursor: string | null
): Promise<AdminAccountsPage> {
  const search: AdminAccountsSearch = {
    kind: filters.kind,
    createdWithin: filters.createdWithin,
    sort: filters.sort,
    limit: ADMIN_ACCOUNTS_PAGE_SIZE,
    ...(filters.q ? { q: filters.q } : {}),
    ...(cursor ? { cursor } : {}),
  };
  return fetchApi<AdminAccountsPage>('/admin/accounts/search', {
    method: 'POST',
    body: JSON.stringify(search),
  });
}

export function fetchAdminAudit(before: number | null): Promise<AdminAuditPage> {
  const params = new URLSearchParams({ limit: String(ADMIN_AUDIT_PAGE_SIZE) });
  if (before !== null) params.set('before', String(before));
  return fetchApi<AdminAuditPage>(`/admin/audit?${params.toString()}`);
}

function decisionBody<Rule extends AccountRule>({ rule, note }: AdminDecision<Rule>) {
  const written = note.trim();
  return JSON.stringify(written ? { rule, note: written } : { rule });
}

function postDecision(path: ApiRoute, body: string): Promise<void> {
  return fetchApi<void>(path, { method: 'POST', body });
}

export function fetchAdminReports(): Promise<AdminPhotoReports> {
  return fetchApi<AdminPhotoReports>('/admin/reports');
}

export function removeReportedPhoto(id: string, decision: AdminDecision<PhotoRule>): Promise<void> {
  return postDecision(apiPath('admin', 'reports', id, 'remove'), decisionBody(decision));
}

export function dismissReport(id: string): Promise<void> {
  return postDecision(apiPath('admin', 'reports', id, 'dismiss'), '{}');
}

export function fetchFailedNotifications(): Promise<AdminFailedNotifications> {
  return fetchApi<AdminFailedNotifications>('/admin/notifications/failed');
}

export function resendNotification(id: string): Promise<void> {
  return postDecision(apiPath('admin', 'notifications', id, 'resend'), '{}');
}

export function dismissNotification(id: string): Promise<void> {
  return postDecision(apiPath('admin', 'notifications', id, 'dismiss'), '{}');
}

export function suspendAccount(id: string, decision: AdminDecision<AccountRule>): Promise<void> {
  return postDecision(apiPath('admin', 'accounts', id, 'suspend'), decisionBody(decision));
}

export function reactivateAccount(id: string): Promise<void> {
  return postDecision(apiPath('admin', 'accounts', id, 'reactivate'), '{}');
}
